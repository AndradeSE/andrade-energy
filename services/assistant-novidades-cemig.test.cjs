const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// Executa os módulos reais da Solar; só as chamadas autenticadas são substituídas.
function solar({ quitacao, chamados = [], habilitado = true, erro } = {}) {
  const calls = [];
  const cache = new Map();
  const responder = (nome, valor) => async (...args) => { calls.push([nome, args]); if (erro) throw erro; return valor; };
  const vazio = new Proxy({}, { get: (_, nome) => nome === '__esModule' ? undefined : async () => { throw new Error('chamada inesperada: ' + String(nome)); } });
  const faturas = [{ id: 'f1', cliente_id: 'c1', unidade_consumidora_id: 'u1', numero_instalacao: '111122223333', referencia: '11/2026', status: 'EMITIDA', vencimento: '2099-12-10', valor_cemig: 80, somente_conta_cemig: true }];
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const module = { exports: {} }; cache.set(file, module);
    const compiled = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
    const localRequire = spec => {
      if (spec === '../config/api') return { __esModule: true, default: { get: responder('get', { data: quitacao }) } };
      if (spec === './falta-energia.service') return {
        ...load(path.join(__dirname, 'falta-energia.service.ts')),
        listarChamadosDaUsina: responder('usina', chamados), listarChamadosDaUnidade: responder('unidade', { habilitado, chamados }),
      };
      if (spec === './faturas.service') return { listarFaturas: responder('faturas', faturas) };
      if (spec === './app-release-notes') return { appReleaseSummary: () => '' };
      if (spec.endsWith('.service')) return vazio;
      if (spec.startsWith('.')) return load(path.resolve(path.dirname(file), spec + '.ts'));
      return require(spec);
    };
    vm.runInThisContext(require('node:module').wrap(compiled), { filename: file })(module.exports, localRequire, module, file, path.dirname(file));
    return module.exports;
  }
  const api = ['assistant-tools', 'assistant-capabilities', 'assistant-safe-navigation', 'assistant-app-guide', 'assistant-invoice-summary', 'local-assistant-invoices']
    .reduce((todos, nome) => ({ ...todos, ...load(path.join(__dirname, nome + '.ts')) }), {});
  const perguntar = (texto, ctx) => api.executeAssistantTool(api.detectCapability(texto), ctx, texto);
  return { ...api, calls, perguntar };
}
const gerador = { generator: true, plantId: 'p1', role: 'GESTOR' };
const consumidor = { generator: false, unitId: 'u1', unitNumber: '111122223333', clientId: 'c1', role: 'LEITURA' };
const conta = (uc, situacao) => ({ cliente: 'Cliente ' + uc, uc, referencia: '11/2026', vencimento: '2026-12-10', valor: 98.5, situacao });

test('perguntas novas chegam à consulta certa sem roubar as antigas', () => {
  const { detectCapability } = solar();
  for (const [frase, modulo] of [
    ['quais contas foram pagas na Cemig', 'contas-cemig'], ['tem conta da Cemig aguardando conferência das contas', 'contas-cemig'],
    ['a conta da Cemig da UC final 3333 foi paga?', 'contas-cemig'], ['tem chamado de falta de energia?', 'falta-energia'],
    ['estou sem luz', 'falta-energia'], ['qual o protocolo da falta de luz', 'falta-energia'],
    ['abra a conta de luz da Cemig', 'conta-luz'], ['consulte fatura da Cemig', 'conta-luz'], ['qual foi o consumo da conta da Cemig', 'conta-luz'],
    ['consulte rateio', 'operacao'], ['consulte histórico de leituras da UC final 3333', 'leituras'],
  ]) assert.equal(detectCapability(frase)?.module, modulo, frase);
  assert.notEqual(detectCapability('abra o pdf da conta paga da Cemig')?.module, 'contas-cemig');
  assert.equal(detectCapability('como funciona a conferência das contas da Cemig'), undefined);
});

test('Gerador: resultado das contas pagas na Cemig, com filtro por UC', async () => {
  const f = solar({ quitacao: { contas: [conta('111122223333', 'PAGA_NA_CEMIG'), conta('444455556666', 'A_VENCER')] } });
  const tudo = await f.perguntar('quais contas foram pagas na Cemig', gerador);
  assert.match(tudo.text, /pagas: 1 · aguardando conferência: 0 · a vencer: 1/);
  assert.match(tudo.text, /10\/12\/2026 · R\$\s98,50 · Paga na Cemig/);
  assert.equal(tudo.actions[0].route, '/operacao/contas-cemig');
  assert.deepEqual(f.calls[0][1][0], '/usinas/p1/cemig-quitacao');
  const uma = await f.perguntar('a conta da Cemig da UC final 6666 foi paga', gerador);
  assert.match(uma.text, /A vencer/); assert.doesNotMatch(uma.text, /111122223333/);
});

test('Gerador: sem usina, sem permissão ou sem conexão não inventa resultado', async () => {
  const semUsina = solar(); assert.match((await semUsina.perguntar('contas pagas na Cemig', { generator: true })).text, /Selecione a usina/); assert.equal(semUsina.calls.length, 0);
  assert.match((await solar({ erro: { response: { status: 403 } } }).perguntar('contas pagas na Cemig', gerador)).text, /titular ou ADM/);
  assert.match((await solar({ erro: new Error('rede') }).perguntar('contas pagas na Cemig', gerador)).text, /Não consegui/);
});

test('falta de energia: só cita registro na Cemig quando há protocolo', async () => {
  const chamados = [
    { id: '1', unidade_id: 'u1', estado: 'CONFIRMADO', protocolo: '9988', criado_em: '2026-12-10T15:00:00Z', unidades_consumidoras: { numero: '111122223333' } },
    { id: '2', unidade_id: 'u2', estado: 'PENDENTE', protocolo: null, criado_em: '2026-12-11T15:00:00Z', unidades_consumidoras: { numero: '444455556666' } },
  ];
  const g = await solar({ chamados }).perguntar('tem chamado de falta de energia?', gerador);
  assert.match(g.text, /Registrado na Cemig · protocolo 9988/); assert.match(g.text, /Aguardando envio à Cemig · protocolo ainda não confirmado/);
  assert.equal(g.actions[0].route, '/operacao/falta-de-energia');
  const novo = await solar().perguntar('estou sem luz', consumidor);
  assert.match(novo.text, /não acionei a Cemig/); assert.equal(novo.actions[0].route, '/estou-sem-luz');
  const fora = await solar({ habilitado: false }).perguntar('estou sem luz', consumidor);
  assert.match(fora.text, /116/); assert.equal(fora.actions, undefined);
});

test('Consumidor pergunta da conta paga na Cemig e recebe só a própria fatura', async () => {
  const f = solar(); const r = await f.perguntar('minha conta foi paga na Cemig?', consumidor);
  assert.match(r.text, /Para pagar direto à CEMIG/); assert.doesNotMatch(r.text, /pague somente a fatura Andrade/);
  assert.deepEqual(f.calls.map(c => c[0]), ['faturas']);
});

test('navegação respeita app, usina e papel', () => {
  const { resolveSafeNavigation: ir } = solar();
  const g = { ...gerador };
  assert.equal(ir('abra contas pagas na Cemig', g)?.action?.route, '/operacao/contas-cemig');
  assert.equal(ir('abra falta de energia', g)?.action?.route, '/operacao/falta-de-energia');
  assert.equal(ir('abra contas da Cemig', g)?.action?.route, '/contas-de-luz');
  assert.equal(ir('mostre faturas pagas', g)?.action?.route, '/(tabs)/faturas');
  for (const frase of ['abra contas pagas na Cemig', 'abra falta de energia']) {
    assert.equal(ir(frase, { ...g, companyRole: 'COLABORADOR_GERADOR' })?.action, undefined);
    assert.match(ir(frase, { ...g, plantId: undefined }).text, /Selecione a usina/);
  }
  assert.equal(ir('abra falta de energia', consumidor)?.action?.route, '/estou-sem-luz');
  assert.notEqual(ir('abra contas pagas na Cemig', consumidor)?.action?.route, '/operacao/contas-cemig');
});

test('instrução de pagamento acompanha a situação da fatura', () => {
  const { resumoContaConcessionaria: resumo, latestInvoiceAmountReply: ultima } = solar();
  const so = { somente_conta_cemig: true, status: 'EMITIDA', valor_total: 80 };
  assert.match(resumo(so), /pague apenas a conta original da CEMIG/);
  assert.match(resumo({ status: 'EMITIDA', cobranca_status: 'CEMIG' }), /pague apenas a conta original da CEMIG/);
  assert.match(resumo({ status: 'PAGA', pago_na_cemig: true, somente_conta_cemig: true }), /já consta como paga na CEMIG/);
  assert.doesNotMatch(resumo({ status: 'PAGA' }), /pague/);
  assert.match(resumo({ status: 'EMITIDA' }), /pague somente a fatura Andrade Energy/);
  assert.match(ultima([so]), /pague apenas a conta original da CEMIG/);
  assert.doesNotMatch(ultima([{ ...so, status: 'PAGA_CEMIG' }]), /pague/);
});

test('guia explica as novidades em cada aplicativo', () => {
  const { guideAppAnswer: guia } = solar();
  assert.match(guia('como funciona a conferencia das contas da cemig', 'gerador'), /Um único acesso confere todas/);
  assert.match(guia('como registrar falta de energia', 'gerador'), /Operação → Falta de energia/);
  assert.match(guia('como aviso que estou sem luz', 'consumidor'), /Está sem luz/);
  assert.match(guia('qual conta devo pagar', 'consumidor'), /pague apenas a conta original/);
  assert.match(guia('como atualizar o app', 'consumidor'), /confirme a instalação/);
});

test('a Solar fica ligada no runtime publicado dos dois aplicativos', () => {
  const ambiente = fs.readFileSync(path.join(__dirname, '../config/environment.ts'), 'utf8');
  const [ligada, voz] = ['isAssistantEnabled', 'supportsAssistantLive'].map(nome => ambiente.slice(ambiente.indexOf('export const ' + nome)).split(';')[0]);
  for (const runtime of ['1.0.16-production-gerador-pdf-print', '1.0.14-production-consumidor-camera']) {
    assert.ok(ligada.includes(runtime), runtime); assert.ok(voz.includes(runtime), runtime);
  }
});

test('funções novas respondem pelo guia conferido, sem passar pela IA online', async () => {
  const { verifiedGuideAnswer, guideAppAnswer } = solar();
  const { answerAssistantConversation } = await import('./assistant-conversation-policy.ts');
  const verified = verifiedGuideAnswer('como funciona a conferencia das contas da cemig', 'gerador');
  const io = { online: async () => ({ text: 'online' }), local: async () => 'local' };
  const base = { mode: 'online', modelReady: false, question: 'x', history: [], context: '' };
  assert.equal((await answerAssistantConversation({ ...base, verified }, io)).text, verified);
  assert.equal((await answerAssistantConversation(base, io)).text, 'online');
  assert.ok(guideAppAnswer('como funciona o rateio', 'gerador'));
  assert.equal(verifiedGuideAnswer('como funciona o rateio', 'gerador'), undefined);
});

test('resposta online aparece sem asteriscos de formatação', () => {
  const fonte = fs.readFileSync(path.join(__dirname, 'assistant-online.ts'), 'utf8');
  const inicio = fonte.indexOf('export function plainConversationText');
  const codigo = ts.transpile(fonte.slice(inicio, fonte.indexOf('export async function answerConversationOnline')).replace('export ', ''));
  const limpar = vm.runInThisContext('(() => {' + codigo + '; return plainConversationText; })()');
  assert.equal(limpar('2. **Automação:**\n   * Na aba **Faturamento**\n   * *Atenção:* revise'), '2. Automação:\n   • Na aba Faturamento\n   • Atenção: revise');
  assert.equal(limpar('2 * 3 = 6'), '2 * 3 = 6');
});

test('consumidor recebe a lista do que foi pago na Cemig e do que falta pagar', () => {
  const { respostaContasPagasCemig: r, resumoContaConcessionaria } = solar();
  const direta = { referencia: '11/2026', vencimento: '2099-12-10', valor_cemig: 80, somente_conta_cemig: true, status: 'EMITIDA' };
  assert.match(r([direta]), /^Nenhuma conta[^]*Para pagar direto à CEMIG:\n11\/2026 · vencimento 10\/12\/2099 · R\$\s80,00$/);
  const paga = r([{ ...direta, status: 'PAGA', pago_na_cemig: true }]);
  assert.match(paga, /já constam como pagas na CEMIG:\n11\/2026/);
  assert.doesNotMatch(paga, /Para pagar/);
  assert.match(resumoContaConcessionaria({ vencimento: null, proxima_leitura: '2026-12-07' }), /Vencimento: não informado\.\nPróxima leitura: 07\/12\/2026\./);
});

test('fatura em aberto inclui a que ainda vai vencer; atrasada só a vencida', () => {
  const { unpaidInvoiceReply: r } = solar();
  const base = { valor_total_unificado: 100, status: 'EMITIDA' };
  const faturas = [
    { ...base, id: '1', referencia: '12/2026', vencimento: '2026-12-20', somente_conta_cemig: true },
    { ...base, id: '2', referencia: '11/2026', vencimento: '2026-11-20' },
    { ...base, id: '3', referencia: '10/2026', status: 'PAGA' },
    { ...base, id: '4', referencia: '09/2026', valor_total_unificado: 0 },
  ];
  const abertas = r('quais faturas tenho em aberto', faturas, '2026-12-11');
  assert.deepEqual([...abertas.invoices].map(f => f.id), ['1', '2']);
  assert.match(abertas.text, /12\/2026 · vencimento 20\/12\/2026 · R\$\s100,00 · pague direto à CEMIG/);
  assert.match(abertas.text, /11\/2026[^\n]*· vencida/);
  assert.deepEqual([...r('tenho fatura atrasada?', faturas, '2026-12-11').invoices].map(f => f.id), ['2']);
  assert.match(r('faturas pendentes', [], '2026-12-11').text, /Não há faturas em aberto/);
});
