import { supabase } from "../../config/supabase";
import { hojeNoBrasil } from "../contratos/desligamentoContrato.policy";
import { criarNotificacaoApp } from "../notificacoes/push.service";
import {
  DIAS_AVISO_PAGAR_CEMIG, TIPO_AVISO_PAGAR_CEMIG, diasParaAvisoPagarCemig, geradorPagaContaCemig,
  montarAvisoPagarCemig, titularidadeDoGerador, type ContaParaAviso,
} from "./lembretePagamentoCemig.policy";
import { ucDaFatura } from "./quitacaoCemig.policy";

const somarDias = (hoje: string, dias: number) => {
  const data = new Date(`${hoje}T12:00:00Z`);
  data.setUTCDate(data.getUTCDate() + dias);
  return data.toISOString().slice(0, 10);
};

let executando = false;

// O job roda de hora em hora: o aviso sai a partir das 8h de Brasília, não de madrugada.
function horarioDeAviso(agora = new Date()) {
  const hora = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23" }).format(agora));
  return hora >= 8 && hora < 21;
}

/** Lembra o titular/gestor de pagar na Cemig as contas das UCs que estão no nome do Gerador. */
export async function avisarGeradorPagarContasCemig() {
  if (executando || !horarioDeAviso()) return { avisos: 0 };
  executando = true;
  try {
    const hoje = hojeNoBrasil();
    const datas = DIAS_AVISO_PAGAR_CEMIG.map(dias => somarDias(hoje, dias));
    const { data, error } = await supabase.from("faturas")
      .select("id,empresa_id,usina_id,status,vencimento,numero_instalacao,valor_cemig,valor_total,valor_total_unificado,valor_usina,valor_andrade,fatura_somente_andrade,clientes(nome),unidades_consumidoras(numero),usinas(id,nome,titularidade_ucs_recebedoras)")
      .in("vencimento", datas).gt("valor_cemig", 0).not("usina_id", "is", null)
      .order("id").limit(2000);
    if (error) throw error;

    // Um único aviso por empresa e dia, reunindo as contas de todas as usinas (pedido do usuário em 14/12).
    const grupos = new Map<string, { empresaId: string; vencimento: string; dias: number; usinas: Set<string>; contas: ContaParaAviso[] }>();
    for (const fatura of (data ?? []) as any[]) {
      const usina = Array.isArray(fatura.usinas) ? fatura.usinas[0] : fatura.usinas;
      if (!usina || !titularidadeDoGerador(usina) || !geradorPagaContaCemig(fatura)) continue;
      const dias = diasParaAvisoPagarCemig(fatura, hoje);
      if (dias === null) continue;
      const vencimento = String(fatura.vencimento).slice(0, 10);
      const chave = `${fatura.empresa_id}:${vencimento}`;
      const grupo = grupos.get(chave) ?? { empresaId: fatura.empresa_id, vencimento, dias, usinas: new Set<string>(), contas: [] as ContaParaAviso[] };
      const cliente = Array.isArray(fatura.clientes) ? fatura.clientes[0] : fatura.clientes;
      grupo.usinas.add(String(fatura.usina_id));
      grupo.contas.push({ id: fatura.id, uc: ucDaFatura(fatura), valor: Number(fatura.valor_cemig), cliente: cliente?.nome ?? null, usina: usina.nome ?? null });
      grupos.set(chave, grupo);
    }

    let avisos = 0;
    for (const grupo of grupos.values()) {
      // Titular (ADMIN_EMPRESA) e gestores; colaboradores não pagam as contas da Cemig.
      const { data: acessos, error: erroAcessos } = await supabase.from("empresa_usuarios").select("usuario_id")
        .eq("empresa_id", grupo.empresaId).eq("ativo", true).in("papel", ["ADMIN_EMPRESA", "GESTOR"]);
      if (erroAcessos) throw erroAcessos;
      const aviso = montarAvisoPagarCemig(grupo);
      const usinaId = grupo.usinas.size === 1 ? [...grupo.usinas][0] : null;
      for (const usuarioId of new Set((acessos ?? []).map(acesso => String(acesso.usuario_id)).filter(Boolean))) {
        const criado = await criarNotificacaoApp({
          usuario_id: usuarioId, empresa_id: grupo.empresaId, usina_id: usinaId, tipo: TIPO_AVISO_PAGAR_CEMIG,
          titulo: aviso.titulo, detalhe: aviso.detalhe, rota: aviso.rota,
          chave_dedupe: `pagar-cemig:${grupo.empresaId}:${grupo.vencimento}:${usuarioId}`,
        });
        if (criado) avisos++;
      }
    }
    return { avisos };
  } finally { executando = false; }
}
