import { avisarFatura } from "./lembreteVencimento.service";
import { supabase } from "../../config/supabase";
import { asaasRequest } from "../asaas/asaas.client";
import { abertaNaCemig, aguardaQuitacaoCemig, cobrancasParaCancelar, encerradaForaDaCemig, limiteQuitacaoCemig, quitadaNaCemig, STATUS_PAGA_CEMIG, ucDaFatura, type ContaCemig } from "./quitacaoCemig.policy";
import { pagamentoDiretoCemig } from "./pagamentoCemig.policy";

const hojeSaoPaulo = () => new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
}).format(new Date());

async function usinaDoGerador(usinaId: string, empresaId: string) {
  const { data, error } = await supabase.from("usinas").select("id,titularidade_ucs_recebedoras")
    .eq("id", usinaId).eq("empresa_id", empresaId).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Usina não encontrada.");
  // UC no nome do cliente recebe só a conta Cemig e não é conferida pelo gerador.
  return String(data.titularidade_ucs_recebedoras ?? "GERADOR").toUpperCase() === "GERADOR";
}

async function faturasAguardando(usinaId: string, empresaId: string) {
  const hoje = hojeSaoPaulo();
  const limite = limiteQuitacaoCemig(hoje);
  const pendentes = [];
  const tamanho = 300;
  let ultimoId: string | undefined;
  // O histórico exibido na tela é limitado, mas uma pendência não expira.
  for (;;) {
    const consulta = supabase.from("faturas")
      .select("id,referencia,vencimento,status,numero_instalacao,valor_cemig,valor_total,valor_total_unificado,valor_usina,valor_andrade,fatura_somente_andrade,unidades_consumidoras(numero),cobrancas(id,status,pago_em),asaas_cobrancas(id,asaas_payment_id,status)")
      .eq("empresa_id", empresaId).eq("usina_id", usinaId)
      .gt("valor_cemig", 0).lte("vencimento", limite)
      .or("status.is.null,status.neq.PAGA_CEMIG")
      .order("id", { ascending: true }).limit(tamanho);
    if (ultimoId) consulta.gt("id", ultimoId);
    const { data, error } = await consulta;
    if (error) throw error;
    if (!data?.length) break;
    pendentes.push(...data.filter(fatura => aguardaQuitacaoCemig(fatura, hoje)));
    if (data.length < tamanho) break;
    ultimoId = data[data.length - 1].id;
  }
  return pendentes;
}

export async function listarQuitacoesCemigPendentes(usinaId: string, empresaId: string) {
  if (!await usinaDoGerador(usinaId, empresaId)) return { faturas: [] };
  const faturas = await faturasAguardando(usinaId, empresaId);
  return {
    faturas: faturas.map(f => ({
      id: f.id, uc: ucDaFatura(f), referencia: f.referencia, vencimento: f.vencimento, valor: Number(f.valor_cemig),
    })),
  };
}

/**
 * A cliente quitou a conta na Cemig: o boleto/Pix da Andrade que sobrou da regra antiga
 * é cancelado para não cobrar duas vezes. Falha no Asaas não desfaz a baixa; fica no log.
 */
async function cancelarCobrancasDaAndrade(fatura: any, empresaId: string) {
  const { asaas, locais } = cobrancasParaCancelar(fatura);
  for (const cobranca of asaas) {
    try {
      const remoto = await asaasRequest<{ status?: string; deleted?: boolean }>(`/payments/${encodeURIComponent(cobranca.asaas_payment_id)}`);
      if (remoto.deleted !== true && !["PENDING", "OVERDUE"].includes(String(remoto.status ?? "").toUpperCase())) continue;
      if (remoto.deleted !== true) {
        const cancelado = await asaasRequest<{ deleted?: boolean }>(`/payments/${encodeURIComponent(cobranca.asaas_payment_id)}`, { method: "DELETE" });
        if (cancelado.deleted !== true) throw new Error("O Asaas não confirmou o cancelamento.");
      }
      await supabase.from("asaas_cobrancas").update({ status: "DELETED", atualizado_em: new Date().toISOString() })
        .eq("id", cobranca.id).eq("empresa_id", empresaId).throwOnError();
    } catch (erro) {
      console.error("Conta paga na Cemig: falha ao cancelar cobrança da Andrade", fatura.id, erro);
    }
  }
  if (locais.length) {
    const { error } = await supabase.from("cobrancas").update({ status: "CANCELADA", updated_at: new Date().toISOString() })
      .in("id", locais.map((c: any) => c.id)).eq("empresa_id", empresaId).is("pago_em", null);
    if (error) console.error("Conta paga na Cemig: falha ao cancelar cobrança local", fatura.id, error);
  }
}

export async function registrarQuitacoesCemig(usinaId: string, empresaId: string, corpo: any) {
  const contas: ContaCemig[] = Array.isArray(corpo?.contas) ? corpo.contas.slice(0, 1000) : [];
  if (!await usinaDoGerador(usinaId, empresaId)) return { quitadas: 0, conferidas: 0 };
  const faturas = await faturasAguardando(usinaId, empresaId);
  let quitadas = 0;
  for (const fatura of faturas) {
    if (!quitadaNaCemig(fatura, contas)) {
      if (!abertaNaCemig(fatura, contas) || corpo.ucsSemCadastro?.map(String).includes(ucDaFatura(fatura))) continue;
      const { data: atual, error } = await supabase.from("faturas").select("*,cobrancas(id,status,pago_em),asaas_cobrancas(id,asaas_payment_id,status)")
        .eq("id", fatura.id).eq("empresa_id", empresaId).eq("usina_id", usinaId).maybeSingle();
      if (error) throw error;
      const hoje = hojeSaoPaulo();
      if (atual && aguardaQuitacaoCemig(atual, hoje) && abertaNaCemig(atual, contas)) {
        await avisarFatura(atual, hoje);
      }
      continue;
    }
    // Só muda se ninguém deu outra baixa entre a leitura e a gravação.
    const atualizar = supabase.from("faturas").update({ status: STATUS_PAGA_CEMIG })
      .eq("id", fatura.id).eq("empresa_id", empresaId);
    const { data, error } = await (fatura.status == null ? atualizar.is("status", null) : atualizar.eq("status", fatura.status)).select("id");
    if (error) throw error;
    if (!data?.length) continue;
    quitadas += data.length;
    await cancelarCobrancasDaAndrade(fatura, empresaId);
  }
  return { quitadas, conferidas: faturas.length };
}

/** Tela Operação › Contas pagas na Cemig: contas integrais da Cemig dos últimos meses e a situação de cada uma. */
export async function resumoQuitacoesCemig(usinaId: string, empresaId: string) {
  const doGerador = await usinaDoGerador(usinaId, empresaId);
  const hoje = hojeSaoPaulo();
  const inicio = new Date(Date.now() - 180 * 86400000).toISOString().slice(0, 10);
  const { data, error } = await supabase.from("faturas")
    .select("id,referencia,vencimento,status,numero_instalacao,valor_cemig,valor_total,valor_total_unificado,valor_usina,valor_andrade,fatura_somente_andrade,clientes(nome),unidades_consumidoras(numero),cobrancas(id,status,pago_em),asaas_cobrancas(id,asaas_payment_id,status)")
    .eq("empresa_id", empresaId).eq("usina_id", usinaId).gte("vencimento", inicio)
    .order("vencimento", { ascending: false }).limit(300);
  if (error) throw error;
  const contas = (data ?? []).filter((f: any) => pagamentoDiretoCemig(f) && !encerradaForaDaCemig(f)).map((f: any) => ({
    id: f.id,
    cliente: f.clientes?.nome ?? null,
    uc: ucDaFatura(f),
    referencia: f.referencia,
    vencimento: f.vencimento,
    valor: Number(f.valor_cemig),
    situacao: String(f.status ?? "").toUpperCase() === STATUS_PAGA_CEMIG ? "PAGA_NA_CEMIG"
      : aguardaQuitacaoCemig(f, hoje) ? "AGUARDANDO_CONFERENCIA" : "A_VENCER",
  }));
  return { titularidadeGerador: doGerador, contas };
}
