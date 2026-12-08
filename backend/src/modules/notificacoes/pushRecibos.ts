import { supabase } from "../../config/supabase";
import { classificarRecibos, type Pendente } from "./pushRecibosRegra";

const ESPERA_MINUTOS = 15;
const LOTE = 300;

export async function registrarTicketsPush(notificacaoId: string | undefined, tickets: any[], tokens: string[]) {
  const linhas = tickets.flatMap((ticket, indice) => ticket?.status === "ok" && typeof ticket.id === "string"
    ? [{ ticket_id: ticket.id, notificacao_id: notificacaoId ?? null, token: tokens[indice] }] : []);
  if (!linhas.length) return;
  const { error } = await supabase.from("push_recibos").upsert(linhas, { onConflict: "ticket_id", ignoreDuplicates: true });
  if (error) console.warn("Não foi possível guardar os tickets do push.", { tipo: error.code ?? "Error" });
}

export async function verificarRecibosPush() {
  const limite = new Date(Date.now() - ESPERA_MINUTOS * 60_000).toISOString();
  const { data, error } = await supabase.from("push_recibos").select("ticket_id,token,enviado_em")
    .is("verificado_em", null).lt("enviado_em", limite).order("enviado_em").limit(LOTE);
  if (error) throw error;
  const pendentes = (data ?? []) as Pendente[];
  if (!pendentes.length) return { verificados: 0, falhas: 0 };

  const resposta = await fetch("https://exp.host/--/api/v2/push/getReceipts", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ ids: pendentes.map(item => item.ticket_id) }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!resposta.ok) throw new Error(`Expo Receipts respondeu HTTP ${resposta.status}`);
  const corpo: any = await resposta.json();
  const resultados = classificarRecibos(pendentes, corpo?.data ?? {});

  const agora = new Date().toISOString();
  for (const item of resultados) {
    const { error: erroAtualizacao } = await supabase.from("push_recibos")
      .update({ verificado_em: agora, status: item.status, erro: item.erro }).eq("ticket_id", item.ticket_id);
    if (erroAtualizacao) throw erroAtualizacao;
  }
  const falhas = resultados.filter(item => item.status === "error");
  for (const motivo of new Set(falhas.map(item => item.erro))) {
    console.error("Expo não entregou push", { motivo, quantidade: falhas.filter(item => item.erro === motivo).length });
  }
  const invalidos = falhas.filter(item => item.erro === "DeviceNotRegistered").map(item => item.token);
  if (invalidos.length) {
    await supabase.from("dispositivos_push").update({ ativo: false, atualizado_em: agora }).in("token", invalidos);
  }
  return { verificados: resultados.length, falhas: falhas.length };
}
