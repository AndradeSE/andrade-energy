import { podeAnunciarFatura, AVISO_CONTA_CEMIG, pagamentoDiretoCemig, somenteOriginalParaConsumidor } from "./pagamentoCemig.policy";
import { referenciaDaContaCemig } from "./demonstrativoConcessionaria";
import { supabase } from "../../config/supabase";
import {
  enviarEmailMicrosoft,
  microsoftEmailConfigurado,
} from "../email/microsoftEmail.service";
import { prepararDemonstrativoConcessionaria, VERSAO_RELATORIO_CALCULO } from "./documentosFatura.service";
import { criarNotificacaoApp } from "../notificacoes/push.service";
import { emailDestinatarioPermitido } from "../email/destinatariosPermitidos";
import {avisarFaturamentoAutomatico} from './avisosAutomaticos.service';
import {conferirEntregasEmail} from './entregaEmail.service';

type Canal = "EMAIL" | "WHATSAPP";

const LIMITE_TENTATIVAS = 5;

function moeda(valor: unknown) {
  return Number(valor ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function normalizarWhatsapp(valor: string) {
  const numeros = valor.replace(/\D/g, "");
  if (!numeros) return "";
  return numeros.startsWith("55") ? `+${numeros}` : `+55${numeros}`;
}

export async function enfileirarNotificacoesDaFatura(fatura: any) {
  if (!fatura?.id) return [];
  // A emissão Asaas atualiza o banco, não necessariamente o objeto do chamador.
  const atual = await supabase.from("faturas").select("*").eq("id", fatura.id).single();
  if (atual.error) throw atual.error;
  fatura = atual.data;
  if (!podeAnunciarFatura(fatura)) return [];
  await notificarClienteDaFaturaDisponivel(fatura).catch((erro) => {
    console.error("Falha ao notificar fatura no app", { tipo: erro?.name ?? "Error" });
  });
  await notificarGeradorDoClienteFaturado(fatura).catch((erro) => {
    console.error("Falha ao notificar gerador", { tipo: erro?.name ?? "Error" });
  });
  // A exceção para o PDF direto libera apenas os pushes.
  if (pagamentoDiretoCemig(fatura) && (!fatura.codigo_pix || !fatura.linha_digitavel)) return [];
  const { data: cliente, error } = await supabase
    .from("clientes")
    .select("email, whatsapp")
    .eq("id", fatura.cliente_id)
    .single();

  if (error) throw error;

  const destinos: Array<{ canal: Canal; destinatario: string }> = [];
  if (cliente.email?.trim()) {
    destinos.push({ canal: "EMAIL", destinatario: cliente.email.trim().toLowerCase() });
  }
  if (cliente.whatsapp?.trim()) {
    const whatsapp = normalizarWhatsapp(cliente.whatsapp);
    if (whatsapp) destinos.push({ canal: "WHATSAPP", destinatario: whatsapp });
  }

  if (!destinos.length) return [];

  const registros = destinos.map(({ canal, destinatario }) => ({
    fatura_id: fatura.id,
    cliente_id: fatura.cliente_id,
    canal,
    destinatario,
    status: "PENDENTE",
    tentativas: 0,
    proxima_tentativa_em: new Date().toISOString(),
    erro: null,
  }));

  const { data, error: insertError } = await supabase
    .from("notificacoes_fatura")
    .upsert(registros, { onConflict: "fatura_id,canal", ignoreDuplicates: true })
    .select("id, canal, status");

  if (insertError) throw insertError;
  return data ?? [];
}

export async function notificarClienteDaFaturaDisponivel(fatura: any) {
  if (!fatura?.id || !fatura?.cliente_id || !fatura?.empresa_id || String(fatura.status).toUpperCase() !== "ABERTA") return;
  const { data: acessos, error } = await supabase.from("empresa_usuarios")
    .select("usuario_id")
    .eq("empresa_id", fatura.empresa_id)
    .eq("cliente_id", fatura.cliente_id)
    .eq("papel", "LEITURA")
    .eq("ativo", true);
  if (error) throw error;
  const usuarios = [...new Set((acessos ?? []).map((acesso: any) => String(acesso.usuario_id)).filter(Boolean))];
  await Promise.all(usuarios.map((usuario_id) => criarNotificacaoApp({
    usuario_id,
    empresa_id: fatura.empresa_id,
    cliente_id: fatura.cliente_id,
    usina_id: fatura.usina_id,
    tipo: "FATURA_DISPONIVEL",
    titulo: "Nova fatura disponível",
    detalhe: fatura.referencia ? `Fatura ${fatura.referencia} disponível para consulta.` : "Sua fatura está disponível para consulta.",
    rota: `/faturas/${fatura.id}`,
    chave_dedupe: `fatura-disponivel:${fatura.id}:${usuario_id}`,
  })));
}

export async function notificarGeradorDoClienteFaturado(fatura: any) {
  if (!fatura?.id || !fatura?.cliente_id || !fatura?.empresa_id || String(fatura.status).toUpperCase() !== "ABERTA") return;
  const [acessos, cliente, usina] = await Promise.all([
    supabase.from("empresa_usuarios").select("usuario_id,papel,permissoes")
      .eq("empresa_id", fatura.empresa_id).eq("ativo", true)
      .in("papel", ["ADMIN_EMPRESA", "GESTOR", "COLABORADOR_GERADOR"]),
    supabase.from("clientes").select("nome").eq("id", fatura.cliente_id).eq("empresa_id", fatura.empresa_id).maybeSingle(),
    fatura.usina_id
      ? supabase.from("usinas").select("nome").eq("id", fatura.usina_id).eq("empresa_id", fatura.empresa_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  for (const resultado of [acessos, cliente, usina]) if (resultado.error) throw resultado.error;
  const usuarios = [...new Set((acessos.data ?? []).filter((acesso: any) =>
    acesso.papel !== "COLABORADOR_GERADOR" || acesso.permissoes?.faturamento !== false,
  ).map((acesso: any) => String(acesso.usuario_id)).filter(Boolean))];
  await Promise.all(usuarios.map((usuario_id) => criarNotificacaoApp({
    usuario_id, empresa_id: fatura.empresa_id, cliente_id: fatura.cliente_id, usina_id: fatura.usina_id,
    tipo: "CLIENTE_FATURADO", titulo: "Cliente faturado",
    detalhe: `${cliente.data?.nome ?? "Cliente"}${usina.data?.nome ? ` · ${usina.data.nome}` : ""}${fatura.referencia ? ` · ${fatura.referencia}` : ""}. Fatura disponível para consulta.`,
    rota: `/faturas/${fatura.id}`, chave_dedupe: `cliente-faturado:${fatura.id}:${usuario_id}`,
  })));
}

async function baixarAnexo(caminho: string, filename: string) {
  const { data, error } = await supabase.storage.from("faturas").download(caminho);
  if (error) throw error;
  return {
    filename,
    content: Buffer.from(await data.arrayBuffer()).toString("base64"),
  };
}

/** Datas e percentuais no formato brasileiro (o banco guarda 2027-01-17 e 26.1228). */
function dataBrasileira(valor: unknown) {
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(valor ?? "").trim());
  return iso ? `${iso[3]}/${iso[2]}/${iso[1]}` : String(valor ?? "");
}

function percentualBr(valor: unknown) {
  return `${Number(valor ?? 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
}

function escaparHtml(valor: string) {
  return valor.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** E-mail da fatura com estilos inline (compatível com Gmail e Outlook). */
function htmlEmailFatura(dados: {
  titulo: string; referencia: string; rotuloValor: string; valor: string; vencimento: string;
  economia: string; desconto: string; aviso: string | null; anexos: string;
}) {
  const e = (valor: string) => escaparHtml(valor);
  return `<div style="background:#E9F1ED;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#17312A">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:12px;overflow:hidden">
<tr><td style="background:#063C25;padding:20px 24px;color:#FFFFFF">
<div style="font-size:20px;font-weight:bold;letter-spacing:1px">ANDRADE ENERGY</div>
<div style="font-size:13px;color:#D8F0E3;margin-top:4px">${e(dados.titulo)}${dados.referencia ? ` · ${e(dados.referencia)}` : ""}</div>
</td></tr>
<tr><td style="padding:24px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td style="background:#07533D;border-radius:10px;padding:16px;color:#FFFFFF;width:50%;vertical-align:top">
<div style="font-size:11px;font-weight:bold;color:#F6CC32">${e(dados.rotuloValor.toUpperCase())}</div>
<div style="font-size:24px;font-weight:bold;margin-top:4px">${e(dados.valor)}</div>
<div style="font-size:12px;color:#D8EEE6;margin-top:6px">Vencimento: <strong>${e(dados.vencimento)}</strong></div>
</td><td style="width:12px"></td>
<td style="background:#F2F7F3;border-radius:10px;padding:16px;width:50%;vertical-align:top">
<div style="font-size:11px;font-weight:bold;color:#07533D">VOCÊ ECONOMIZOU</div>
<div style="font-size:24px;font-weight:bold;color:#107C5C;margin-top:4px">${e(dados.economia)}</div>
<div style="font-size:12px;color:#5C6B65;margin-top:6px">Desconto real: ${e(dados.desconto)}</div>
</td></tr></table>
${dados.aviso ? `<div style="background:#FFF7E7;border:1px solid #F0C36C;border-radius:8px;padding:12px;margin-top:16px;font-size:13px;font-weight:bold;color:#A36500">${e(dados.aviso)}</div>` : ""}
<p style="font-size:13px;line-height:1.5;margin:16px 0 0">${e(dados.anexos)}</p>
<p style="font-size:13px;line-height:1.5;margin:8px 0 0">Na fatura em PDF você encontra o Pix copia e cola e o código de barras. Também é possível pagar pelo aplicativo Andrade Energy.</p>
</td></tr>
<tr><td style="background:#DCEBE3;padding:12px 24px;font-size:11px;color:#5C6B65;text-align:center">Você escolhe economia. O planeta agradece.</td></tr>
</table></div>`;
}

async function enviarEmail(item: any) {
  if (!emailDestinatarioPermitido(item.destinatario)) {
    throw new Error("Envio de e-mail bloqueado pela lista de destinatários permitidos.");
  }
  const apiKey = process.env.RESEND_API_KEY;
  const remetente = process.env.EMAIL_REMETENTE;
  const fatura = item.faturas;
  const somenteOriginal = somenteOriginalParaConsumidor(fatura);
  const somenteAndrade = Boolean(fatura.fatura_somente_andrade);
  const nomeDocumento = somenteAndrade ? "fatura-andrade.pdf" : "fatura-unificada.pdf";
  const tituloDocumento = somenteAndrade ? "Fatura Andrade Energy" : "Fatura Unificada Andrade Energy";
  const rotuloValor = somenteAndrade ? "Valor da cobrança Andrade" : "Total unificado";
  // O demonstrativo e a fatura unificada repetem a mesma cobrança para o
  // cliente. Enviamos somente o documento de pagamento, a conta original e a
  // memória de cálculo; o demonstrativo continua acessível no aplicativo.
  // Na fatura unificada o cliente paga só a Andrade: a conta CEMIG vai como
  // cópia demonstrativa, sem código de barras nem Pix, e com o mês de referência.
  const referencia = referenciaDaContaCemig(fatura);
  const sufixo = referencia ? `-${referencia.replace("/", "-").toLowerCase()}` : "";
  const unificada = !somenteAndrade && !pagamentoDiretoCemig(fatura);
  const caminhoCemig = unificada ? await prepararDemonstrativoConcessionaria(fatura) : fatura.pdf_cemig_url;
  const documentosDaCobranca = [
    ...(caminhoCemig ? [[caminhoCemig, unificada ? `conta-cemig-demonstrativa${sufixo}.pdf` : `conta-cemig${sufixo}.pdf`]] : []),
    ...(!somenteOriginal ? [[fatura.pdf_unificada_url, nomeDocumento]] : []),
  ];
  const anexosFatura = await Promise.all(
    documentosDaCobranca.map(([caminho, nome]) => baixarAnexo(caminho, nome)),
  );
  const caminhoRelatorio = `${fatura.cliente_id}/${fatura.id}/${VERSAO_RELATORIO_CALCULO}.pdf`;
  const relatorio = somenteOriginal ? null : await baixarAnexo(
    caminhoRelatorio,
    `memoria-de-calculo-${String(fatura.referencia ?? "fatura").replace(/[^a-zA-Z0-9_-]/g, "-")}.pdf`,
  ).catch(() => null);
  const anexos = relatorio ? [...anexosFatura, relatorio] : anexosFatura;
  const assunto = `Sua fatura Andrade Energy — ${fatura.referencia}`;
  const descricaoAnexos = unificada
    ? `A ${tituloDocumento} está anexada${caminhoCemig ? ", junto com a conta CEMIG demonstrativa" : ""}${relatorio ? " e a memória de cálculo" : ""}. A conta CEMIG já está incluída no total: pague somente a fatura Andrade Energy.`
    : `A conta da concessionária e a ${tituloDocumento} estão anexadas${relatorio ? ", junto com a memória de cálculo" : ""}.`;
  const html = htmlEmailFatura({
    titulo: `Sua ${tituloDocumento} está pronta`,
    referencia: String(fatura.referencia ?? ""),
    rotuloValor,
    valor: moeda(fatura.valor_total_unificado),
    vencimento: dataBrasileira(fatura.vencimento),
    economia: moeda(fatura.economia_real),
    desconto: percentualBr(fatura.desconto_real_percentual),
    aviso: somenteAndrade
      ? "Atenção: a conta da concessionária permanece separada e também deve ser paga."
      : unificada ? "Pague somente a fatura Andrade Energy. A conta CEMIG anexa é apenas demonstrativa e já está incluída no total." : null,
    anexos: descricaoAnexos,
  });

  if (await microsoftEmailConfigurado()) {
    return await enviarEmailMicrosoft({ destinatario: item.destinatario, assunto, html, anexos }) ? {provedor:'MICROSOFT',id:null} : false;
  }
  const brevoApiKey = process.env.BREVO_API_KEY;
  const brevoRemetente = process.env.BREVO_REMETENTE_EMAIL;
  if (brevoApiKey && brevoRemetente) {
    const respostaBrevo = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": brevoApiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        sender: {
          name: process.env.BREVO_REMETENTE_NOME ?? "Andrade Energy",
          email: brevoRemetente,
        },
        to: [{ email: item.destinatario }],
        replyTo: { email: brevoRemetente, name: "Andrade Energy" },
        subject: assunto,
        htmlContent: html,
        attachment: anexos.map((anexo) => ({ name: anexo.filename, content: anexo.content })),
        headers: { "Idempotency-Key": `fatura-${item.fatura_id}-email` },
        tags: ["fatura", "transacional"],
      }),
    });
    if (!respostaBrevo.ok) throw new Error(`Falha no envio pela Brevo (${respostaBrevo.status}).`);
    const body=await respostaBrevo.json().catch(()=>null);
    return {provedor:'BREVO',id:typeof body?.messageId==='string'?body.messageId:null};
  }
  if (!apiKey || !remetente) return false;
  const resposta = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `fatura-${item.fatura_id}-email`,
      "User-Agent": "Andrade-Energy/1.0",
    },
    body: JSON.stringify({
      from: remetente,
      to: [item.destinatario],
      subject: assunto,
      html: somenteOriginal ? AVISO_CONTA_CEMIG : html,
      attachments: anexos,
    }),
  });
  if (!resposta.ok) throw new Error(`Falha no provedor de e-mail (${resposta.status}).`);
  const body=await resposta.json().catch(()=>null);
  return {provedor:'RESEND',id:typeof body?.id==='string'?body.id:null};
}

async function enviarWhatsapp(item: any) {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const template = process.env.WHATSAPP_TEMPLATE_NAME;
  const graphVersion = process.env.WHATSAPP_GRAPH_VERSION;
  if (!token || !phoneId || !template || !graphVersion) return false;

  const fatura = item.faturas;
  const { data, error } = await supabase.storage
    .from("faturas")
    .createSignedUrl(
      somenteOriginalParaConsumidor(fatura)
        ? fatura.pdf_cemig_url
        : fatura.pdf_unificada_url,
      3600,
    );
  if (error) throw error;

  const resposta = await fetch(`https://graph.facebook.com/${graphVersion}/${phoneId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: item.destinatario.replace(/\D/g, ""),
      type: "template",
      template: {
        name: template,
        language: { code: "pt_BR" },
        components: [
          {
            type: "header",
            parameters: [{ type: "document", document: { link: data.signedUrl, filename: `fatura-${fatura.referencia}.pdf` } }],
          },
          {
            type: "body",
            parameters: [
              { type: "text", text: String(fatura.referencia) },
              { type: "text", text: moeda(fatura.valor_total_unificado) },
              { type: "text", text: dataBrasileira(fatura.vencimento) },
              { type: "text", text: percentualBr(fatura.desconto_real_percentual) },
            ],
          },
        ],
      },
    }),
  });
  if (!resposta.ok) throw new Error(`Falha no provedor de WhatsApp (${resposta.status}).`);
  return true;
}

async function atualizarFalha(item: any, erro: unknown) {
  const tentativas = Number(item.tentativas) + 1;
  const minutos = Math.min(60, 2 ** tentativas);
  await supabase.from("notificacoes_fatura").update({
    status: tentativas >= LIMITE_TENTATIVAS ? "ERRO" : "PENDENTE",
    tentativas,
    erro: erro instanceof Error ? erro.message.slice(0, 500) : "Falha desconhecida.",
    proxima_tentativa_em: new Date(Date.now() + minutos * 60_000).toISOString(),
    updated_at: new Date().toISOString(),
  }).eq("id", item.id);
  if(item.canal==='EMAIL'&&tentativas>=LIMITE_TENTATIVAS)await avisarFaturamentoAutomatico({empresaId:item.faturas.empresa_id,usinaId:item.faturas.usina_id,clienteId:item.cliente_id,faturaId:item.fatura_id,evento:'ERRO_ENVIO',chave:String(item.id),detalhe:`Não foi possível enviar a fatura ${item.faturas.referencia??''} por ${item.canal}. As tentativas automáticas foram encerradas. Confira o cadastro e o canal de envio.`}).catch(()=>console.error('Aviso de falha de envio pendente.'));
}

export async function processarFilaDeNotificacoes() {
  await conferirEntregasEmail().catch(()=>console.error('Consulta de entrega de faturas indisponível.'));
  const configurados: Canal[] = [];
  if (
    (await microsoftEmailConfigurado()) ||
    (process.env.BREVO_API_KEY && process.env.BREVO_REMETENTE_EMAIL) ||
    (process.env.RESEND_API_KEY && process.env.EMAIL_REMETENTE)
  ) configurados.push("EMAIL");
  if (process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_TEMPLATE_NAME && process.env.WHATSAPP_GRAPH_VERSION) configurados.push("WHATSAPP");
  const pendentes=await supabase.from('notificacoes_fatura').select('*,faturas(*)').eq('status','PENDENTE').order('created_at').limit(50);
  if(pendentes.error)throw pendentes.error;
  for(const item of pendentes.data??[])if(item.canal==='EMAIL'&&!configurados.includes(item.canal)&&item.faturas?.empresa_id)await avisarFaturamentoAutomatico({empresaId:item.faturas.empresa_id,usinaId:item.faturas.usina_id,clienteId:item.cliente_id,faturaId:item.fatura_id,evento:'ENVIO_PENDENTE',chave:String(item.id),detalhe:`O envio por ${item.canal} está pendente porque o canal não está configurado. Confira as configurações; isso não confirma entrega ao cliente.`}).catch(()=>console.error('Aviso de canal pendente.'));
  if (!configurados.length) return;

  const { data: itens, error } = await supabase
    .from("notificacoes_fatura")
    .select("*, faturas(*, unidades_consumidoras(usinas(titularidade_ucs_recebedoras)))")
    .eq("status", "PENDENTE")
    .in("canal", configurados)
    .lte("proxima_tentativa_em", new Date().toISOString())
    .order("created_at")
    .limit(10);
  if (error) throw error;

  for (const item of itens ?? []) {
    const claim = await supabase.from("notificacoes_fatura").update({ status: "PROCESSANDO", updated_at: new Date().toISOString() })
      .eq("id", item.id).eq("status", "PENDENTE").select("id").maybeSingle();
    if (claim.error) throw claim.error;
    if (!claim.data) continue;
    let aceita=false;
    try {
      const enviada = item.canal === "EMAIL" ? await enviarEmail(item) : await enviarWhatsapp(item);
      if (enviada) {
        aceita=true;
        const envio=item.canal==='EMAIL'&&typeof enviada==='object'?{provedor_envio:enviada.provedor,provedor_mensagem_id:enviada.id}:{};
        const salvo=await supabase.from("notificacoes_fatura").update({ status: "ENVIADA", ...envio, enviada_em: new Date().toISOString(), erro: null, updated_at: new Date().toISOString() }).eq("id", item.id);
        if(salvo.error)throw salvo.error;
        if(item.canal==='EMAIL')await avisarFaturamentoAutomatico({empresaId:item.faturas.empresa_id,usinaId:item.faturas.usina_id,clienteId:item.cliente_id,faturaId:item.fatura_id,evento:'FATURA_ENVIADA',chave:String(item.id),detalhe:`Fatura ${item.faturas.referencia??''} enviada por ${item.canal}. O provedor aceitou o envio; isso ainda não confirma entrega nem leitura pelo cliente.`}).catch(()=>console.error('Aviso de envio pendente.'));
      } else {
        throw new Error('O canal de envio não confirmou a aceitação da fatura.');
      }
    } catch (erro) {
      if(!aceita)await atualizarFalha(item, erro);
      else await supabase.from('notificacoes_fatura').update({status:'ERRO',erro:'O provedor aceitou o envio, mas a confirmação não pôde ser registrada. Confira antes de reenviar.',updated_at:new Date().toISOString()}).eq('id',item.id);
    }
  }
}
