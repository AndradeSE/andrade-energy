import { avisarAcessoAusente } from "../usinas/cemigAcessoAviso";
import { supabase } from "../../config/supabase";
import { criarNotificacaoApp } from "../notificacoes/push.service";
import { avisoFaltaEnergia, papeisGerador } from "./faltaEnergiaAviso";

export async function notificarFaltaEnergia(empresa: string, chamado: string, usina: string, cliente?: string) {
  try {
    const consulta = supabase.from("empresa_usuarios").select("usuario_id")
      .eq("empresa_id", empresa).eq("ativo", true);
    const { data, error } = await (cliente
      ? consulta.eq("papel", "LEITURA").eq("cliente_id", cliente)
      : consulta.in("papel", papeisGerador));
    if (error) throw error;
    const usuarios = new Set((data ?? []).map(row => String(row.usuario_id)));
    if (!cliente) await avisarAcessoAusente(empresa,usina,[...usuarios],"chamado");
    const resultados = await Promise.allSettled([...usuarios].map(usuario =>
      criarNotificacaoApp(avisoFaltaEnergia(empresa, chamado, usuario, cliente ? "CONFIRMADO" : "PENDENTE"))));
    if (resultados.some(r => r.status === "rejected")) throw new Error("Entrega parcial");
  } catch {
    console.warn("Não foi possível registrar todos os avisos de falta de energia.");
  }
}
