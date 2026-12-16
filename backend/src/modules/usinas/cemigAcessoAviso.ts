import { supabase } from "../../config/supabase";
import { criarNotificacaoApp } from "../notificacoes/push.service";
import { avisoAcessoCemig, pendentes, type OperacaoCemig } from "./cemigAcessoAviso.policy";

export async function avisarAcessoAusente(empresa: string, usina: string, usuarios: string[], operacao: OperacaoCemig) {
  if (!empresa || !usina || !usuarios.length) return;
  try {
    // Conferir somente os vínculos. Nunca carregar login, senha ou conteúdo do cofre.
    const consulta = await supabase.from("cemig_credenciais_nativas").select("usuario_id")
      .eq("empresa_id", empresa).eq("usina_id", usina).in("usuario_id", usuarios);
    if (consulta.error) throw consulta.error;
    await Promise.all(pendentes(usuarios, consulta).map(usuario =>
      criarNotificacaoApp(avisoAcessoCemig(empresa, usina, usuario, operacao))));
  } catch {
    console.warn("Não foi possível verificar o aviso de acesso da Cemig.", { operacao });
  }
}
