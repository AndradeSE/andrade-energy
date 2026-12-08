const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '../../plugins/cemig-browser');
const worker = fs.readFileSync(path.join(root, 'CemigAutomationWorker.kt'), 'utf8');
const home = [...worker.matchAll(/evaluateJavascript\("""([\s\S]*?)"""\)/g)]
  .map(m => m[1]).find(s => s.includes('__andradeHomeLeitura'));
const scripts = Object.fromEntries(['preencher', 'confirmar', 'retorno'].map(name =>
  [name, fs.readFileSync(path.join(root, `autoleitura-${name}.js`), 'utf8')]));

test('Home → trocar UC → selecionar → Home → serviço → formulário → reserva → confirmação → autorização → recibo', () => {
  let stage = 'home', homeClicks = 0, selectClicks = 0, confirmations = 0;
  const window = {}; window.top = window;
  const location = { origin: 'https://atendimento.cemig.com.br', pathname: '/portal/home' };
  const config = { uc: '790230801885', leitura: '3412', referencia: 'dezembro/2026',
    dataLocal: '03/12/2026', abrirRevisao: true };
  const header = 'Você está na unidade consumidora Nº: 7.902.308.018-85';
  const body = { innerText: 'Minhas unidades consumidoras' };
  const element = (text, click) => ({ innerText: text, textContent: text,
    getClientRects: () => [1], getAttribute: () => null, contains: () => false,
    click: click || (() => {}), dispatchEvent() {} });
  const go = (next, route, text) => { stage = next; location.pathname = route; body.innerText = text; };
  const service = element('Informar leitura', () => {
    homeClicks++;
    if (homeClicks === 1) go('list', '/portal/consumer-units', row.innerText);
    else go('landing', '/portal/services/inform-reading', header);
  });
  const row = element('Nº da unidade consumidora: 7.902.308.018-85 | Nº instalação: 300000000',
    () => { stage = 'marked'; });
  const select = element('Selecionar', () => {
    selectClicks++; go('home', '/portal/home', 'Minhas unidades consumidoras');
  });
  const open = element('Informar leitura atual', () => { stage = 'form'; });
  const advance = element('Avançar', () => { stage = 'dialog'; });
  const confirm = element('Confirmar leitura', () => { confirmations++; stage = 'consent'; });
  let consentClicks = 0;
  const authorize = element('Estou ciente e quero autorizar', () => {
    consentClicks++; stage = 'receipt';
    body.innerText = `Tudo certo!\nSua solicitação foi registrada com sucesso\nProtocolo\n1281380394\nNúmero da unidade consumidora\n7.902.308.018-85\nPeríodo de referência\ndezembro/2026\nData da autorização\n03/12/2026\nValor estimado\nR$ 58,12`;
  });
  const consent = { ...element('Autorizar faturamento\nAutorizo utilizando as leituras por mim informadas. Estou ciente e posso desistir dessa autorização.'), querySelectorAll: () => [authorize] };
  const dialog = { ...element('Confirmar leitura\nValor estimado R$ 58,12\nA leitura informada somente será aceita se a Cemig não realizar a leitura esse mês.'), querySelectorAll: () => [confirm] };
  function Input(value) { this.value = value; this.dispatchEvent = () => {}; this.getClientRects = () => [1]; }
  Object.defineProperty(Input.prototype, 'value', { get() { return this._value; }, set(v) { this._value = v; } });
  const fields = { 'input#referenceMonth': new Input('dezembro/2026'),
    'input#period': new Input('02/12 a 07/12'), 'input#lastReading': new Input('3000'),
    'input[id^="03 - Leitura consumo"]': new Input('') };
  const document = { body, querySelectorAll(selector) {
    if (selector === '[role="dialog"],dialog') return stage === 'dialog' ? [dialog] : stage === 'consent' ? [consent] : [];
    if (fields[selector]) return ['form', 'dialog', 'consent'].includes(stage) ? [fields[selector]] : [];
    if (selector === 'label,li,div,[role="radio"],mat-radio-button') return ['list', 'marked'].includes(stage) ? [row] : [];
    if (selector === 'button,a,[role=button]' || selector === 'a,button,[role=button]') return stage === 'home' ? [service] : stage === 'marked' ? [select] : [];
    if (selector === 'button') return stage === 'landing' ? [open] : stage === 'form' ? [advance] : [];
    return [];
  } };
  const context = vm.createContext({ window, location, document, __ANDRADE_CONFIG__: config,
    getComputedStyle: () => ({ visibility: 'visible' }), HTMLInputElement: Input,
    Event: function () {} });
  const run = name => vm.runInContext(name === 'home' ? home : scripts[name], context);
  assert.equal(run('home'), 'ABRINDO_SERVICO');
  assert.equal(run('preencher'), 'SELECIONANDO_UC');
  assert.equal(run('preencher'), 'SELECIONANDO_UC');
  assert.equal(selectClicks, 1);
  assert.equal(run('home'), 'ABRINDO_SERVICO');
  assert.equal(homeClicks, 2, 'serviço deve reabrir após retorno à Home na mesma SPA');
  assert.equal(run('preencher'), 'ABRINDO_FORMULARIO');
  assert.equal(run('preencher'), 'AGUARDANDO_CONFIRMACAO');
  assert.equal(fields['input[id^="03 - Leitura consumo"]'].value, '3412');
  assert.equal(run('confirmar'), 'AGUARDANDO_RESERVA');
  assert.equal(confirmations, 0);
  config.envioReservado = true;
  assert.equal(run('confirmar'), 'AGUARDANDO_RETORNO');
  assert.equal(confirmations, 1);
  config.envioReservado = false;
  assert.equal(run('retorno').estado, 'EM_REVISAO');
  assert.equal(consentClicks, 0);
  config.envioReservado = true;
  for (const [key, value] of [['uc', '790230801886'], ['leitura', '3413'], ['referencia', 'novembro/2026']]) {
    const original = config[key]; config[key] = value;
    assert.equal(run('retorno').estado, 'EM_REVISAO', `não autorizar com ${key} divergente`);
    assert.equal(consentClicks, 0);
    config[key] = original;
  }
  assert.equal(run('retorno').estado, 'AGUARDANDO');
  assert.equal(consentClicks, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(run('retorno'))),
    { estado: 'ENVIADA', protocolo: '1281380394', estimativa: 58.12 });
});
