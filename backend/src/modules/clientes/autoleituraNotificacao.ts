import { avisarAcessoAusente } from "../usinas/cemigAcessoAviso";
import { supabase } from "../../config/supabase";
import { criarNotificacaoApp } from "../notificacoes/push.service";

const avisos = {
  RECEBIDA: { titulo: "Leitura recebida", detalhe: "A leitura foi registrada na Andrade Energy e aguarda envio à Cemig." },
  ENVIADA: { titulo: "Leitura confirmada pela Cemig", detalhe: "O protocolo está disponível no histórico da unidade." },
  RECUSADA: { titulo: "Leitura recusada pela Cemig", detalhe: "Consulte o histórico da unidade para conferir o retorno." },
  EM_REVISAO: { titulo: "Envio da leitura precisa de revisão", detalhe: "O recebimento pela Cemig ainda não foi confirmado. Confira o histórico antes de tentar novamente." },
  NAO_ENVIADA: { titulo: "Leitura não enviada no prazo", detalhe: "O prazo da Cemig terminou antes do envio. A fatura virá pela leitura da Cemig ou por estimativa." },
} as const;

export async function notificarAutoleitura(
  empresaId: string,
  unidadeId: string,
  leituraId: string,
  estado: keyof typeof avisos,
  comprovante?: { protocolo: string; estimativa: number | null },
) {
  try {
    const [unidades, acessos] = await Promise.all([
      supabase.from("unidades_consumidoras").select("numero,usina_id,cliente_id").eq("empresa_id", empresaId).eq("id", unidadeId).maybeSingle(),
      supabase.from("empresa_usuarios").select("usuario_id,papel,permissoes").eq("empresa_id", empresaId).eq("ativo", true)
        .in("papel", ["SUPERADMIN", "ADMIN_EMPRESA", "GESTOR", "COLABORADOR_GERADOR"]),
    ]);
    if (unidades.error) throw unidades.error;
    if (acessos.error) throw acessos.error;
    if (!unidades.data) return;
    const { numero, usina_id, cliente_id } = unidades.data;
    // A confirmação é entregue ao consumidor. O gerador já recebeu o aviso de envio.
    if (estado === "RECEBIDA" && usina_id) {
      const responsaveis = (acessos.data ?? []).filter(a => ["SUPERADMIN","ADMIN_EMPRESA","GESTOR"].includes(a.papel));
      await avisarAcessoAusente(empresaId, usina_id, responsaveis.map(a => a.usuario_id), "leitura");
    }
    const usuarios = new Set((estado === "ENVIADA" ? [] : acessos.data ?? [])
      .filter(acesso => acesso.papel !== "COLABORADOR_GERADOR" || acesso.permissoes?.unidades !== false)
      .map(acesso => acesso.usuario_id));
    const aviso = avisos[estado];
    const rota = `/unidades/leituras?id=${encodeURIComponent(unidadeId)}&numero=${encodeURIComponent(String(numero ?? ""))}`;
    const entregas = await Promise.allSettled([...usuarios].map(usuario_id => criarNotificacaoApp({
      usuario_id, empresa_id: empresaId, usina_id, cliente_id,
      tipo: "AUTOLEITURA", titulo: aviso.titulo,
      detalhe: `UC ${numero ?? "selecionada"} · ${aviso.detalhe}`,
      rota, chave_dedupe: `autoleitura:${leituraId}:${estado}:${usuario_id}`,
    })));
    if (estado === "ENVIADA" && unidades.data.cliente_id) {
      const detalheCliente = [`UC ${numero ?? "selecionada"}`];
      if (comprovante) {
        detalheCliente.push(`Protocolo Cemig ${comprovante.protocolo}`);
        if (comprovante.estimativa !== null) {
          const valor = comprovante.estimativa.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
          detalheCliente.push(`Valor estimado da fatura Cemig ${valor}`);
        }
      } else {
        detalheCliente.push(aviso.detalhe);
      }
      const consumidores = await supabase.from("empresa_usuarios").select("usuario_id")
        .eq("empresa_id", empresaId).eq("cliente_id", unidades.data.cliente_id)
        .eq("ativo", true).eq("papel", "LEITURA");
      if (consumidores.error) throw consumidores.error;
      const destinatarios = new Set((consumidores.data ?? []).map(acesso => acesso.usuario_id));
      entregas.push(...await Promise.allSettled([...destinatarios].map(usuario_id => criarNotificacaoApp({
        usuario_id, empresa_id: empresaId, usina_id,
        tipo: "AUTOLEITURA", titulo: "Leitura entregue à Cemig",
        detalhe: detalheCliente.join(" · "),
        rota: rota.replace("/unidades/leituras?", "/historico-autoleituras?"), chave_dedupe: `autoleitura:${leituraId}:${estado}:${usuario_id}`,
      }))));
    }
    if (entregas.some(entrega => entrega.status === "rejected")) {
      console.warn("Não foi possível registrar todos os avisos de autoleitura.", { estado });
    }
  } catch {
    console.warn("Não foi possível registrar os avisos de autoleitura.", { estado });
  }
}
