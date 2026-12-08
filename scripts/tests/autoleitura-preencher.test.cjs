const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '../../plugins/cemig-browser/autoleitura-preencher.js'), 'utf8');

test('procura a UC na página seguinte sem repetir clique nem selecionar outra UC', () => {
  const window = {};
  window.top = window;
  const body = { innerText: 'Nº da unidade consumidora: 123456' };
  let nextClicks = 0;
  let selectionClicks = 0;
  const control = (label, click) => ({
    innerText: label,
    click,
    getClientRects: () => [1],
    getAttribute: () => null,
  });
  const next = control('Próximo', () => nextClicks++);
  const target = control('Nº da unidade consumidora: 654321', () => selectionClicks++);
  let controls = [next];
  const context = vm.createContext({
    window,
    document: { body, querySelectorAll: (selector) => selector === 'button,a,[role=button]' ? controls : [] },
    location: { origin: 'https://atendimento.cemig.com.br', pathname: '/portal/services/inform-reading' },
    getComputedStyle: () => ({ visibility: 'visible' }),
    __ANDRADE_CONFIG__: { uc: '654321', leitura: '100', dataLocal: '02/12/2026' },
  });
  const run = () => vm.runInContext(script, context);

  assert.equal(run(), 'SELECIONANDO_UC');
  assert.equal(run(), 'UC_NAO_CONFIRMADA');
  assert.equal(nextClicks, 1);
  assert.equal(selectionClicks, 0);

  controls = [target];
  body.innerText = target.innerText;
  assert.equal(run(), 'SELECIONANDO_UC');
  assert.equal(selectionClicks, 1);
  assert.equal(run(), 'UC_NAO_CONFIRMADA');
  assert.equal(selectionClicks, 1);
});

test('reconhece a UC com pontos, espaços, barra e traços sem selecionar outra', () => {
  for (const numero of ['654.321', '654-321', '654 321', '654/321', '654–321']) {
    const window = {}; window.top = window;
    let clicks = 0;
    const target = { innerText: `Nº da unidade consumidora: ${numero}`,
      getClientRects: () => [1], getAttribute: () => null, click: () => clicks++ };
    const result = vm.runInNewContext(script, {
      window, document: { body: { innerText: target.innerText },
        querySelectorAll: selector => selector === 'button,a,[role=button]' ? [target] : [] },
      location: { origin: 'https://atendimento.cemig.com.br', pathname: '/portal/services/inform-reading' },
      getComputedStyle: () => ({ visibility: 'visible' }),
      __ANDRADE_CONFIG__: { uc: '654321', leitura: '100', dataLocal: '03/12/2026' },
    });
    assert.equal(result, 'SELECIONANDO_UC', numero);
    assert.equal(clicks, 1, numero);
  }
});

test('resolve o aviso de cookies antes de tocar na seleção de UC', () => {
  const window = {}; window.top = window;
  let clicks = 0;
  const cookie = { textContent: 'Rejeitar cookies', getClientRects: () => [1],
    click: () => clicks++ };
  const context = vm.createContext({ window,
    document: { querySelectorAll: selector => selector === 'button' ? [cookie] : [] },
    location: { origin: 'https://atendimento.cemig.com.br', pathname: '/portal/services/inform-reading' },
    getComputedStyle: () => ({ visibility: 'visible' }),
    __ANDRADE_CONFIG__: { uc: '654321', leitura: '100', dataLocal: '03/12/2026' },
  });
  assert.equal(vm.runInContext(script, context), 'SELECIONANDO_UC');
  assert.equal(vm.runInContext(script, context), 'SELECIONANDO_UC');
  assert.equal(clicks, 1);
});

test('marca a UC exata na página de seleção e confirma Selecionar uma única vez', () => {
  const window = {}; window.top = window;
  let marked = 0, confirmed = 0;
  let rowClicks = 0;
  const card = { innerText: 'Nº da unidade consumidora: 654.321', getClientRects: () => [1],
    click() { rowClicks++; radio.checked = true; marked++; } };
  const radio = { checked: false, parentElement: card, getAttribute: () => null,
    click() { this.checked = true; marked++; } };
  const select = { innerText: 'Selecionar', getClientRects: () => [1],
    getAttribute: () => null, click: () => confirmed++ };
  const context = vm.createContext({ window,
    document: { body: { innerText: card.innerText }, querySelectorAll: selector =>
      selector === 'input[type="radio"],[role="radio"]' ? [radio] :
        selector === 'button,a,[role=button]' ? [select] : [] },
    location: { origin: 'https://atendimento.cemig.com.br', pathname: '/portal/consumer-units' },
    getComputedStyle: () => ({ visibility: 'visible' }),
    __ANDRADE_CONFIG__: { uc: '654321', leitura: '100', dataLocal: '03/12/2026' },
  });
  const run = () => vm.runInContext(script, context);
  assert.equal(run(), 'SELECIONANDO_UC');
  assert.equal(marked, 1); assert.equal(confirmed, 0);
  assert.equal(rowClicks, 1);
  assert.equal(run(), 'SELECIONANDO_UC');
  assert.equal(confirmed, 1);
  run(); assert.equal(confirmed, 1);
});

test('aguarda a página cinza e retoma a seleção quando a lista aparece', () => {
  const window = {}; window.top = window;
  const body = { innerText: '' };
  let clicks = 0, controls = [];
  const context = vm.createContext({ window,
    document: { body, querySelectorAll: selector => selector === 'button,a,[role=button]' ? controls : [] },
    location: { origin: 'https://atendimento.cemig.com.br', pathname: '/portal/services/inform-reading' },
    getComputedStyle: () => ({ visibility: 'visible' }),
    __ANDRADE_CONFIG__: { uc: '654321', leitura: '100', dataLocal: '03/12/2026' },
  });
  const run = () => vm.runInContext(script, context);
  for (let i = 0; i < 100; i++) assert.equal(run(), 'AGUARDANDO_CARREGAMENTO');
  assert.equal(clicks, 0);
  body.innerText = 'Nº da unidade consumidora: 654.321';
  controls = [{ innerText: body.innerText, getClientRects: () => [1],
    getAttribute: () => null, click: () => clicks++ }];
  assert.equal(run(), 'SELECIONANDO_UC');
  assert.equal(clicks, 1);
});

test('na home aguarda o serviço aparecer e abre Informar leitura só uma vez', () => {
  const worker = fs.readFileSync(path.join(__dirname, '../../plugins/cemig-browser/CemigAutomationWorker.kt'), 'utf8');
  const home = [...worker.matchAll(/evaluateJavascript\("""([\s\S]*?)"""\)/g)]
    .map(match => match[1]).find(value => value.includes('__andradeHomeLeitura'));
  assert.ok(home);
  let controls = [], clicks = 0;
  const context = vm.createContext({ window: {},
    document: { querySelectorAll: () => controls },
    getComputedStyle: () => ({ visibility: 'visible' }),
  });
  const run = () => vm.runInContext(home, context);
  assert.equal(run(), 'AGUARDANDO_CARREGAMENTO');
  controls = [{ innerText: 'Informar leitura', getClientRects: () => [1],
    getAttribute: () => null, click: () => clicks++ }];
  assert.equal(run(), 'ABRINDO_SERVICO');
  assert.equal(run(), 'ABRINDO_SERVICO');
  assert.equal(clicks, 1);
});

test('clica diretamente na linha exata mesmo quando não há input de rádio', () => {
  const window = {}; window.top = window;
  let targetClicks = 0, otherClicks = 0, selectClicks = 0;
  const row = (numero, click) => ({ innerText: `Nº da unidade consumidora: ${numero} | Nº instalação: 300000000`,
    getClientRects: () => [1], contains: () => false, click });
  const target = row('654.321', () => targetClicks++);
  const other = row('654.322', () => otherClicks++);
  const context = vm.createContext({ window,
    document: { body: { innerText: target.innerText + '\n' + other.innerText },
      querySelectorAll: selector => selector === 'label,li,div,[role="radio"],mat-radio-button' ? [target, other] :
        selector === 'button,a,[role=button]' && targetClicks ? [{ innerText: 'Selecionar',
          getClientRects: () => [1], getAttribute: () => null, click: () => selectClicks++ }] : [] },
    location: { origin: 'https://atendimento.cemig.com.br', pathname: '/portal/consumer-units' },
    getComputedStyle: () => ({ visibility: 'visible' }),
    __ANDRADE_CONFIG__: { uc: '654321', leitura: '100', dataLocal: '03/12/2026' },
  });
  const run = () => vm.runInContext(script, context);
  assert.equal(run(), 'SELECIONANDO_UC');
  assert.equal(run(), 'SELECIONANDO_UC');
  run();
  assert.equal(targetClicks, 1);
  assert.equal(otherClicks, 0);
  assert.equal(selectClicks, 1);
});
