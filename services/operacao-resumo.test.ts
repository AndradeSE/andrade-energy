import assert from "node:assert/strict";
import test from "node:test";
import { pendenciasDaOperacao, situacaoContasCemig, situacaoFaltaEnergia, situacaoLeituras, situacaoRateio } from "./operacao-resumo";

test("falta de produção aparece uma única vez e abre a importação", () => {
  assert.deepEqual(pendenciasDaOperacao(["Nenhuma produção importada para a competência.", "1 usina(s) ainda sem fechamento nesta competência."]),
    [{ texto: "Produção do mês não importada", acao: "Importar a conta da usina", rota: "/(tabs)/usinas" }]);
});
test("demais alertas abrem a tela certa e alerta novo não some", () => {
  assert.deepEqual(pendenciasDaOperacao(["1 usina(s) ainda sem fechamento nesta competência.", "Nenhuma fatura emitida para a competência.", "A energia alocada supera a geração registrada.", "Outro aviso"]).map(p => p.rota),
    ["/(tabs)/usinas", "/(tabs)/faturamento", "/operacao/rateio", undefined]);
  assert.deepEqual(pendenciasDaOperacao(undefined), []);
});
test("rateio usa só o mês escolhido e nunca diz que foi enviado", () => {
  const registro = (status: string, competencia = "2026-12-01") => ({ competencia, status, email_status: "" });
  assert.equal(situacaoRateio({ registros: [registro("GERADO")] }, "2026-12")?.texto, "Planilha pronta");
  assert.equal(situacaoRateio({ registros: [registro("GERADO", "2026-11-01")], progresso: { competencia: "2026-12", total: 9, restantes: 7 } }, "2026-12")?.texto, "7 faturas faltam");
  assert.equal(situacaoRateio({ registros: [registro("ERRO")] }, "2026-12")?.texto, "Com erro");
  assert.equal(situacaoRateio({ registros: [] }, "2026-12"), undefined);
});
test("sem resposta do servidor não há situação", () => {
  for (const f of [situacaoLeituras, situacaoContasCemig, situacaoFaltaEnergia]) assert.equal(f(undefined), undefined);
  assert.equal(situacaoLeituras([1, 2])?.texto, "2 para enviar");
  assert.equal(situacaoContasCemig([])?.texto, "Nenhuma conta");
  assert.equal(situacaoContasCemig([{ situacao: "AGUARDANDO_CONFERENCIA" }, { situacao: "A_VENCER" }])?.texto, "1 para conferir");
  assert.equal(situacaoFaltaEnergia([{ estado: "CONFIRMADO" }, { estado: "PENDENTE" }])?.texto, "1 em aberto");
});
