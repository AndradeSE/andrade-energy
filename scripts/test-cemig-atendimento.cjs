const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const uc = '123456789012';
const home = 'Você está na unidade consumidora Nº: 12.345.678.901-2';
const aberto = home + '\nEstou sem luz\nEstamos trabalhando em uma solicitação aberta de falta de luz para este endereço.';
const painel = 'Acompanhar atendimento\nProtocolo:\n1234567890\nPrevisão de atendimento:\nStatus\nSolicitação criada';
function portal(texto = aberto, dialogs = [], labels = ['Acompanhar atendimento', 'Abrir chamado novamente', 'Enviar']) {
  const clicks = [];
  const window = {};
  window.top = window;
  const element = innerText => ({innerText, getClientRects: () => [1], getAttribute: () => null, click: () => clicks.push(innerText)});
  const location = {origin: 'https://atendimento.cemig.com.br', pathname: '/portal/teste'};
  function run(name, args) {
    const code = fs.readFileSync(path.join(__dirname, '../plugins/cemig-browser/falta-de-luz-' + name + '.js'), 'utf8');
    return vm.runInNewContext(code, {window, location, getComputedStyle: () => ({visibility:'visible'}),
      document: {body:{innerText:texto}, querySelectorAll: selector => (selector.startsWith('button') ? labels : dialogs).map(element)},
      __ANDRADE_CONFIG__: {uc, caminhoFormulario:location.pathname, ...args}});
  }
  return {clicks, location, go: acao => run('navegacao',{acao}), read: () => run('conferencia',{lerProtocolo:true})};
}
for (const [acao, label] of [['acompanhar','Acompanhar atendimento'],['novo','Abrir chamado novamente']]) {
  test(acao + ' aciona só o botão solicitado uma vez', () => {
    const p = portal(); p.go(acao); p.go(acao); assert.deepEqual(p.clicks,[label]);
  });
}
test('sem ação, UC errada, origem externa e ações ambíguas não abrem novo chamado', () => {
  const p = portal(); p.go(); assert.deepEqual(p.clicks, []);
  const externo = portal(); externo.location.origin = 'https://example.org';
  for (const x of [externo,portal(aberto.replace('901-2','901-3')),portal(aberto,[],['Abrir chamado novamente','Abrir chamado novamente'])]) {
    x.go('novo'); assert.deepEqual(x.clicks, []);
  }
});
test('a home só abre Estou sem luz', () => {
  const p = portal(home+'\nServiços essenciais',[],['Estou sem luz','Enviar']);
  p.go('novo'); assert.deepEqual(p.clicks,['Estou sem luz']);
});
test('distingue protocolo de atendimento do número da sessão', () => {
  assert.equal(portal(aberto+'\nNº protocolo: 9999999999',[painel]).read(),'PROTOCOLO:1234567890');
});
test('nega divergências de unidade e de protocolo', () => {
  for (const x of [portal(aberto.replace('901-2','901-3'),[painel]),portal(aberto,[painel,painel.replace('1234567890','1111111111')]),portal(aberto+'\nNº protocolo: 9999999999')])
    assert.equal(x.read(),'PROTOCOLO_NAO_CONFIRMADO');
});
test('mantém a leitura da confirmação de um novo registro', () => {
  assert.equal(portal(home,['Solicitação de falta de luz registrada com sucesso\nNº da unidade consumidora: '+uc+'\nProtocolo: 1234567890']).read(),'PROTOCOLO:1234567890');
});
