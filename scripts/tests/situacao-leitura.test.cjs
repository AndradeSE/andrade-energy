const { test } = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('node:fs');
const vm = require('node:vm');

function load(file) {
  const exports = {};
  vm.runInNewContext(ts.transpile(fs.readFileSync(file, 'utf8'), { module: ts.ModuleKind.CommonJS }), { exports, Date });
  return exports;
}

const { situacaoLeitura: situacao } = load('utils/situacao-leitura.ts');
const { janelaLeitura, proximaLeituraDaUnidade } = load('utils/janela-leitura.ts');
const janela = { inicio:'2026-12-02', fim:'2026-12-07', programada:'2026-12-08', permitida:true, texto:'Prazo aberto' };
const enviada = { estado:'ENVIADA', protocolo_cemig:'123456', data_programada:'2026-12-08' };
test('sem protocolo conserva prazo e permite registro',()=>{const r=situacao(janela,[{...enviada,protocolo_cemig:null}]);assert.equal(r.texto,'Prazo aberto');assert.equal(r.enviadaNestaJanela,false)});
test('leitura protocolada substitui prazo pelo mesmo texto nas duas telas',()=>{const r=situacao(janela,[enviada]);assert.match(r.texto,/Sua leitura de dezembro já foi enviada/);assert.equal(r.enviadaNestaJanela,true);assert.doesNotMatch(r.texto,/Prazo aberto/)});
test('competência seguinte informa novo período e libera registro',()=>{const r=situacao({...janela,inicio:'2027-01-02',fim:'2027-01-07',programada:'2027-01-08'},[enviada]);assert.match(r.texto,/02.01.2027 e 07.01.2027/);assert.equal(r.enviadaNestaJanela,false)});
test('formulário não confirma leitura recebida como protocolo',()=>assert.equal(situacao(janela,[{...enviada,estado:'RECEBIDA',protocolo_cemig:null}]).texto,'Prazo aberto'));

test('anexo de novembro abre a janela de dezembro cinco dias antes do prazo', () => {
  const data = proximaLeituraDaUnidade([], 'uc', '123', [
    { dadosFatura: { uc: '123', proximaLeitura: '10/11/2026' } },
  ], '2026-12-08');
  assert.equal(data, '2026-12-10');
  assert.equal(janelaLeitura(data, '2026-12-03').permitida, false);
  assert.equal(janelaLeitura(data, '2026-12-04').inicio, '2026-12-04');
  assert.equal(janelaLeitura(data, '2026-12-04').permitida, true);
  assert.equal(janelaLeitura(data, '2026-12-09').permitida, true);
  assert.equal(janelaLeitura(data, '2026-12-10').permitida, false);
});
