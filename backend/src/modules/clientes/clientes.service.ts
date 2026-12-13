import { criarNotificacaoApp } from "../notificacoes/push.service";
import {
  atualizarCliente,
  atualizarApelidoDaMinhaUnidade,
  atualizarDadosFaturaAnexada,
  buscarCliente,
  buscarSolicitacaoCadastroCliente,
  buscarClientePorUC,
  buscarUnidadePorId,
  cadastrarUnidadeCliente,
  criarFaturaAnexadaCliente,
  criarCliente,
  excluirUnidadeCliente as excluirUnidadeClienteNoBanco,
  excluirFaturaAnexadaCliente as excluirFaturaAnexadaClienteNoBanco,
  excluirCliente as excluirClienteNoBanco,
  listarClientes,
  listarFaturasAnexadasCliente as listarFaturasAnexadasClienteNoBanco,
  listarTodasUnidades,
  listarUnidadesCliente,
  listarUnidadesPorCpf,
} from "./clientes.repository";
import { supabase } from "../../config/supabase";
import { recalcularAlocacaoUsina, sincronizarParticipacaoClienteUsina } from "../usinas/usinas.service";
import { extrairTextoDoBuffer, extrairTextoPDF } from "../../services/ocr/ocr.service";
import { interpretarFatura } from "../../services/ocr/parser.service";
import { prepararDemonstrativoDeArquivo } from "../faturas/documentosFatura.service";
import { referenciaDaContaCemig, VERSAO_DEMONSTRATIVO_CONCESSIONARIA } from "../faturas/demonstrativoConcessionaria";
import { pagamentoDiretoCemig } from "../faturas/pagamentoCemig.policy";
import { chaveFaturaAnexada, faturasAnexadasUnicas } from "./faturaAnexadaDuplicada";
import { gerarToken } from "../../utils/token";
import { readFile, unlink } from "node:fs/promises";

export {
  atualizarCliente, buscarCliente,
  buscarClientePorUC,
  buscarUnidadePorId,
  cadastrarUnidadeCliente,
  criarCliente, listarClientes, listarTodasUnidades, listarUnidadesCliente, listarUnidadesPorCpf
};

export async function nomearMinhaUnidade(unidadeId: string, cpf: string, apelido: string, empresaId: string) {
  return atualizarApelidoDaMinhaUnidade(unidadeId, cpf, apelido, empresaId);
}

function idsDeUsinas(...valores: Array<unknown>) {
  return [...new Set(
    valores
      .flatMap((valor) => Array.isArray(valor) ? valor : [valor])
      .map((valor: any) => valor?.usina_id ?? valor)
      .map((valor: any) => String(valor?.id ?? valor ?? "").trim())
      .filter((valor) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(valor)),
  )];
}

async function recalcularUsinasAfetadas(usinaIds: string[]) {
  await Promise.all(usinaIds.map((usinaId) => recalcularAlocacaoUsina(usinaId)));
}

async function listarUsinasDeParticipacaoDoCliente(clienteId: string, empresaId: string) {
  const { data, error } = await supabase
    .from("participacoes_usina")
    .select("usina_id")
    .eq("cliente_id", clienteId)
    .eq("empresa_id", empresaId);
  if (error && error.code !== "42P01") throw error;
  return data ?? [];
}

/**
 * A remoção da UC libera sua parcela de rateio imediatamente. O identificador
 * da usina é lido antes do delete porque não há mais como descobri-lo depois.
 */
export async function excluirUnidadeCliente(unidadeId: string, empresaId: string) {
  const unidade = await buscarUnidadePorId(unidadeId, empresaId);
  if (!unidade) throw new Error("Unidade consumidora não encontrada.");

  const usinaIds = idsDeUsinas(unidade);
  await excluirUnidadeClienteNoBanco(unidadeId, empresaId);
  if (unidade.cliente_id && unidade.usina_id) {
    await sincronizarParticipacaoClienteUsina(String(unidade.usina_id), String(unidade.cliente_id));
  }
  await recalcularUsinasAfetadas(usinaIds);
}

/**
 * Um cliente pode ter UCs em mais de uma usina. Ao removê-lo, recalculamos
 * todas elas para que ocupação, energia alocada e disponível não conservem
 * a alocação das UCs excluídas em cascata.
 */
export async function excluirCliente(clienteId: string, empresaId: string) {
  const { data: contratosAtivos, error: erroContratos } = await supabase.from("contratos")
    .select("id,numero,status")
    .eq("cliente_id", clienteId)
    .eq("empresa_id", empresaId)
    .not("status", "in", "(CANCELADO,ENCERRADO)");
  if (erroContratos) throw erroContratos;
  if (contratosAtivos?.length) {
    const bloqueio: any = new Error("Cancele ou encerre todos os contratos deste cliente antes de excluí-lo.");
    bloqueio.code = "CLIENTE_COM_CONTRATO_ATIVO";
    bloqueio.contratos = contratosAtivos;
    throw bloqueio;
  }
  const [{ data: cliente, error: erroCliente }, unidades, participacoes] = await Promise.all([
    supabase
      .from("clientes")
      .select("id,usina_id")
      .eq("id", clienteId)
      .eq("empresa_id", empresaId)
      .maybeSingle(),
    listarUnidadesCliente(clienteId, empresaId),
    listarUsinasDeParticipacaoDoCliente(clienteId, empresaId),
  ]);
  if (erroCliente) throw erroCliente;

  // DELETE deve ser idempotente. Uma resposta anterior pode se perder depois
  // de o banco concluir a remoção; repetir a ação não pode transformar esse
  // sucesso em PGRST116 (zero linhas para um retorno exigido como único).
  if (!cliente && unidades.length === 0 && participacoes.length === 0) return;

  // Alguns cadastros antigos possuíam a participação registrada numa usina
  // diferente do campo legado do cliente/UC. Guardamos também esse vínculo
  // antes da exclusão para recalcular toda usina que possa ter sido afetada.
  const usinaIds = idsDeUsinas(cliente, unidades, participacoes);

  await excluirClienteNoBanco(clienteId, empresaId);
  await recalcularUsinasAfetadas(usinaIds);
}

function cpfLimpo(valor: unknown) {
  return String(valor ?? "").replace(/\D/g, "");
}

async function apagarArquivoTemporario(caminho?: string) {
  if (caminho) await unlink(caminho).catch(() => undefined);
}

async function guardarFaturaAnexada(clienteId: string, caminhoArquivo: string) {
  const conteudo = await readFile(caminhoArquivo);
  const caminhoPdf = `anexos-clientes/${clienteId}/${gerarToken()}.pdf`;
  const { error } = await supabase.storage.from("faturas").upload(caminhoPdf, conteudo, {
    contentType: "application/pdf",
    cacheControl: "0",
    upsert: false,
  });
  if (error) throw error;
  return caminhoPdf;
}

function dadosDaFaturaAnexada(dados: Record<string, any>) {
  return {
    ...dados,
    versaoExtracao: 3,
    titular: String(dados.cliente ?? dados.titular ?? "").trim(),
    endereco: String(dados.endereco ?? "").trim(),
    uc: String(dados.uc ?? dados.numero_instalacao ?? "").replace(/\D/g, ""),
    cpfParcial: cpfLimpo(dados.cpfParcial ?? dados.cpf).slice(0, 4),
    distribuidora: String(dados.distribuidora ?? "CEMIG").trim() || "CEMIG",
  };
}

function numeroDaFatura(valor: unknown) {
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : 0;
  const texto = String(valor ?? "").trim();
  const normalizado = texto.includes(",") ? texto.replace(/\./g, "").replace(",", ".") : texto;
  const numero = Number(normalizado.replace(/[^\d.-]/g, ""));
  return Number.isFinite(numero) ? numero : 0;
}

function mediaConsumoDaFatura(dados: Record<string, any>) {
  const historico = dados?.historico ?? dados?.historicoConsumo ?? dados?.historico_consumo;
  const consumos = (Array.isArray(historico) ? historico.slice(0, 12) : [])
    .map((item: any) => numeroDaFatura(item?.consumo ?? item?.consumo_kwh ?? item?.consumoKwh ?? item?.kwh ?? item?.valor))
    .filter((valor: number) => valor > 0);
  const media = consumos.length
    ? consumos.reduce((total: number, valor: number) => total + valor, 0) / consumos.length
    : numeroDaFatura(dados?.consumo ?? dados?.consumo_kwh ?? dados?.consumoKwh ?? dados?.consumoFaturado);
  return media > 0 ? Math.round(media) : 0;
}

function faturaPossuiDadosDeConsumo(dados: Record<string, any>) {
  const possuiConsumo = Number(dados?.consumo ?? dados?.consumo_kwh ?? 0) > 0 ||
    (Array.isArray(dados?.historico) && dados.historico.some((item: any) => Number(item?.consumo ?? 0) > 0));
  return possuiConsumo && numeroDaFatura(dados?.tarifaCheia ?? dados?.tarifa_cheia) > 0 && Number(dados?.versaoExtracao ?? 0) >= 3;
}

async function completarDadosDaFaturaAnexada(anexo: any, cpf?: string | null) {
  const atuais = (anexo?.dados_fatura ?? {}) as Record<string, any>;
  if ((faturaPossuiDadosDeConsumo(atuais) && String(atuais.titular ?? atuais.cliente ?? "").trim()) || !anexo?.caminho_pdf) return atuais;

  try {
    const { data, error } = await supabase.storage.from("faturas").download(String(anexo.caminho_pdf));
    if (error) throw error;
    const buffer = Buffer.from(await data.arrayBuffer());
    const texto = await extrairTextoDoBuffer(buffer, cpfLimpo(cpf).slice(0, 4) || undefined);
    const completos = dadosDaFaturaAnexada(interpretarFatura(texto) as Record<string, any>);
    if (!faturaPossuiDadosDeConsumo(completos) && !completos.titular) return atuais;
    const atualizados = { ...atuais, ...completos };
    await atualizarDadosFaturaAnexada(String(anexo.id), String(anexo.empresa_id), atualizados);
    return atualizados;
  } catch (erro: any) {
    console.warn("[clientes:fatura-anexada] não foi possível completar dados antigos", {
      anexoId: anexo?.id,
      mensagem: String(erro?.message ?? erro),
    });
    return atuais;
  }
}

export async function listarFaturasAnexadasDoCliente(clienteId: string, usuario: any, empresaId: string) {
  if (usuario?.perfil === "LEITURA" && String(usuario?.cliente_id ?? "") !== String(clienteId)) {
    throw new Error("Você não possui acesso às faturas deste cliente.");
  }
  const [anexos, cliente] = await Promise.all([
    listarFaturasAnexadasClienteNoBanco(clienteId, empresaId),
    buscarCliente(clienteId, empresaId),
  ]);
  const consumidor = usuario?.perfil === "LEITURA";
  const unificadas = consumidor ? await ucsComFaturaUnificada(clienteId, empresaId) : null;
  return Promise.all(faturasAnexadasUnicas(anexos).map(async (anexo: any) => {
    const dadosFatura: Record<string, any> = await completarDadosDaFaturaAnexada(anexo, cliente?.cpf);
    const uc = String(dadosFatura?.uc ?? dadosFatura?.numero_instalacao ?? "").replace(/\D/g, "");
    const dados = { numero_instalacao: uc, referencia: dadosFatura?.referencia ?? dadosFatura?.mesReferencia, vencimento: dadosFatura?.vencimento, data_leitura_atual: dadosFatura?.data_leitura_atual ?? dadosFatura?.leituraAtualData };
    const referencia = referenciaDaContaCemig(dados);
    // Quem paga a fatura unificada não deve ver o código de barras/Pix da CEMIG.
    const demonstrativo = Boolean(unificadas?.has(uc)) && !unificadas?.get(uc)?.has(String(referencia ?? ""));
    const caminho = demonstrativo
      ? await prepararDemonstrativoDeArquivo(String(anexo.caminho_pdf), `${empresaId}/anexos/${anexo.id}/cemig-sem-pagamento-${VERSAO_DEMONSTRATIVO_CONCESSIONARIA}.pdf`, dados, [cpfLimpo(cliente?.cpf).slice(0, 4), cpfLimpo(dadosFatura?.cpfParcial).slice(0, 4)].filter(senha => senha.length === 4))
      : String(anexo.caminho_pdf);
    if (!caminho) return { id: anexo.id, nome: anexo.arquivo_nome, dadosFatura, criadoEm: anexo.criado_em, referencia, demonstrativo, url: null };
    const { data, error } = await supabase.storage.from("faturas").createSignedUrl(caminho, 5 * 60);
    if (error) throw error;
    return { id: anexo.id, nome: anexo.arquivo_nome, dadosFatura, criadoEm: anexo.criado_em, referencia, demonstrativo, url: data.signedUrl };
  }));
}

/** UCs do cliente faturadas no formato unificado, com as competências em que
 * a conta foi paga direto na CEMIG (sem parcela solar), que mantêm o original. */
async function ucsComFaturaUnificada(clienteId: string, empresaId: string) {
  const [{ data: unidades, error }, { data: faturas, error: erroFaturas }] = await Promise.all([
    supabase.from("unidades_consumidoras").select("numero, fatura_somente_andrade").eq("cliente_id", clienteId).eq("empresa_id", empresaId),
    supabase.from("faturas").select("numero_instalacao, referencia, fatura_somente_andrade, valor_cemig, valor_total_unificado, valor_total, valor_usina").eq("cliente_id", clienteId).eq("empresa_id", empresaId),
  ]);
  if (error) throw error;
  if (erroFaturas) throw erroFaturas;
  const mapa = new Map<string, Set<string>>();
  for (const unidade of unidades ?? []) {
    if (unidade.fatura_somente_andrade === true) continue;
    mapa.set(String(unidade.numero ?? "").replace(/\D/g, ""), new Set());
  }
  for (const fatura of faturas ?? []) {
    const uc = String(fatura.numero_instalacao ?? "").replace(/\D/g, "");
    const referencia = referenciaDaContaCemig(fatura);
    if (mapa.has(uc) && referencia && pagamentoDiretoCemig(fatura)) mapa.get(uc)!.add(referencia);
  }
  return mapa;
}

export async function anexarFaturaAoCliente(
  clienteId: string,
  usuario: any,
  empresaId: string,
  arquivo?: { path: string; originalname?: string; mimetype?: string },
  senhaPdf?: string,
  usinaId?: string,
  zonaSolicitada?: unknown,
) {
  if (!arquivo?.path) throw new Error("Selecione uma fatura em PDF.");
  if (arquivo.mimetype && arquivo.mimetype !== "application/pdf") throw new Error("Envie a conta de energia no formato PDF.");
  if (usuario?.perfil === "LEITURA" && String(usuario?.cliente_id ?? "") !== String(clienteId)) {
    throw new Error("Você não possui acesso a este cliente.");
  }

  let caminhoPdf: string | null = null;
  let anexoId: string | null = null;
  try {
    if (zonaSolicitada !== undefined && zonaSolicitada !== "RURAL" && zonaSolicitada !== "URBANA") {
      throw new Error("Informe se a nova UC fica em zona rural ou urbana.");
    }
    if (zonaSolicitada && String(usuario?.cliente_id ?? "") !== clienteId) {
      throw new Error("A solicitação deve ser enviada pela conta do cliente.");
    }
    const cliente = await buscarCliente(clienteId, empresaId);
    const senhaInformada = String(senhaPdf ?? "").trim();
    const texto = await extrairTextoPDF(arquivo.path, senhaInformada || cpfLimpo(cliente?.cpf).slice(0, 4) || undefined);
    if (!/\bCEMIG\b/i.test(texto)) throw new Error("Envie uma fatura emitida pela CEMIG.");
    const dadosFatura = dadosDaFaturaAnexada(interpretarFatura(texto) as Record<string, any>);
    if (!dadosFatura.uc) throw new Error("Não foi possível identificar a unidade consumidora na fatura.");
    const chave = chaveFaturaAnexada(dadosFatura);
    const anteriores = await listarFaturasAnexadasClienteNoBanco(clienteId, empresaId);
    const existente = chave ? anteriores.find((item:any) => chaveFaturaAnexada(item.dados_fatura) === chave
      && (!zonaSolicitada || (item.dados_fatura?.solicitacao_nova_uc === true && item.dados_fatura?.zona_localizacao === zonaSolicitada))) : undefined;
    if (existente) {
      const { data, error } = await supabase.storage.from('faturas').createSignedUrl(String(existente.caminho_pdf), 300);
      if(error) throw error;
      return { id: existente.id, nome: existente.arquivo_nome, dadosFatura: existente.dados_fatura, criadoEm: existente.criado_em, url: data.signedUrl, jaExistente: true };
    }
    caminhoPdf = await guardarFaturaAnexada(clienteId, arquivo.path);
    if (zonaSolicitada) {
      const { data: pdf, error } = await supabase.storage.from("faturas").createSignedUrl(caminhoPdf, 5 * 60);
      if (error) throw error;
      const pedido = await criarFaturaAnexadaCliente({
        clienteId, empresaId, usuarioId: usuario?.id ?? null, caminhoPdf,
        arquivoNome: arquivo.originalname || "fatura-cemig.pdf",
        dadosFatura: { ...dadosFatura, zona_localizacao: zonaSolicitada, solicitacao_nova_uc: true },
      });
      try {
        const { data: gestores, error: erroGestores } = await supabase.from("empresa_usuarios")
          .select("usuario_id").eq("empresa_id", empresaId).eq("ativo", true)
          .in("papel", ["SUPERADMIN", "ADMIN_EMPRESA", "GESTOR"]);
        if (erroGestores) throw erroGestores;
        await Promise.all((gestores ?? []).map(({ usuario_id }) => criarNotificacaoApp({
          usuario_id,
          empresa_id: empresaId,
          tipo: "SOLICITACAO_NOVA_UC",
          titulo: "Solicitação de cadastro de nova UC",
          detalhe: "Uma conta da Cemig foi anexada para análise.",
          rota: "/clientes/faturas-anexadas?clienteId=" + encodeURIComponent(clienteId) + "&selecionarUc=1",
          chave_dedupe: "solicitacao-nova-uc:" + pedido.id + ":" + usuario_id,
        })));
      } catch {
        console.warn("Falha ao notificar gestores sobre solicitação de nova UC.");
      }
      return { id: pedido.id, nome: pedido.arquivo_nome, dadosFatura: pedido.dados_fatura, criadoEm: pedido.criado_em, url: pdf.signedUrl };
    }
    const anexo = await criarFaturaAnexadaCliente({ clienteId, empresaId, usuarioId: usuario?.id ?? null, caminhoPdf, arquivoNome: arquivo.originalname || "fatura-cemig.pdf", dadosFatura });
    anexoId = String(anexo.id);
    const unidade = await cadastrarUnidadeCliente(clienteId, dadosFatura.uc, dadosFatura.cpfParcial, empresaId, usinaId);
    const consumoMedio = mediaConsumoDaFatura(dadosFatura);
    const { error: unidadeError } = await supabase
      .from("unidades_consumidoras")
      .update({
        titular: dadosFatura.titular || cliente?.nome || null,
        endereco: dadosFatura.endereco || cliente?.endereco || null,
        distribuidora: dadosFatura.distribuidora || "CEMIG",
        ...(consumoMedio > 0 ? { consumo_medio_kwh: consumoMedio } : {}),
      })
      .eq("id", unidade.id)
      .eq("empresa_id", empresaId);
    if (unidadeError) throw unidadeError;
    const { data, error } = await supabase.storage.from("faturas").createSignedUrl(caminhoPdf, 5 * 60);
    if (error) throw error;
    return { id: anexo.id, nome: anexo.arquivo_nome, dadosFatura: anexo.dados_fatura, criadoEm: anexo.criado_em, url: data.signedUrl, unidade };
  } catch (erro) {
    if (anexoId) await excluirFaturaAnexadaClienteNoBanco(anexoId, clienteId, empresaId).catch(() => undefined);
    if (caminhoPdf) await supabase.storage.from("faturas").remove([caminhoPdf]).catch(() => undefined);
    throw erro;
  } finally {
    await apagarArquivoTemporario(arquivo.path);
  }
}

export async function excluirFaturaAnexadaDoCliente(clienteId: string, anexoId: string, empresaId: string) {
  const anteriores = await listarFaturasAnexadasClienteNoBanco(clienteId, empresaId);
  const alvo = anteriores.find((item:any) => String(item.id) === anexoId);
  const chave = alvo ? chaveFaturaAnexada(alvo.dados_fatura) : null;
  // Deletion is still explicit. Remove identical hidden copies in this same
  // client/company so an old duplicate cannot reappear after confirmation.
  for (const copia of anteriores.filter((item:any) => String(item.id) !== anexoId && chave && chaveFaturaAnexada(item.dados_fatura) === chave)) {
    const removida = await excluirFaturaAnexadaClienteNoBanco(copia.id, clienteId, empresaId);
    if(removida?.caminho_pdf && removida.caminho_pdf !== alvo?.caminho_pdf)
      await supabase.storage.from('faturas').remove([String(removida.caminho_pdf)]);
  }
  const anexo = await excluirFaturaAnexadaClienteNoBanco(anexoId, clienteId, empresaId);
  if (anexo?.caminho_pdf) {
    const { error } = await supabase.storage.from("faturas").remove([String(anexo.caminho_pdf)]);
    // O registro já foi removido. Uma eventual falha no storage não deve
    // ressuscitar a fatura na lista; o arquivo órfão pode ser limpo depois.
    if (error) console.warn("[clientes:fatura-anexada] arquivo não removido do storage", error.message);
  }
  return { sucesso: true };
}

export async function cadastrarClienteAutomaticamente(dados: {
  nome: string;
  uc: string;
  distribuidora: string;
}) {
  return criarCliente({
    nome: dados.nome,
    uc: dados.uc,
    numero_instalacao: dados.uc,
    distribuidora: dados.distribuidora,
    status: "ATIVO",
  });
}

export async function obterSolicitacaoCadastroCliente(clienteId: string, empresaId: string) {
  const solicitacao = await buscarSolicitacaoCadastroCliente(clienteId, empresaId);
  if (!solicitacao) return null;

  let faturaUrl: string | null = null;
  if (solicitacao.fatura_cemig_url) {
    const { data, error } = await supabase.storage
      .from("faturas")
      .createSignedUrl(String(solicitacao.fatura_cemig_url), 5 * 60);
    if (error) throw error;
    faturaUrl = data.signedUrl;
  }

  return {
    id: solicitacao.id,
    status: solicitacao.status,
    dadosFatura: solicitacao.dados_fatura ?? {},
    emailVerificadoEm: solicitacao.email_verificado_em ?? null,
    confirmadoEm: solicitacao.confirmado_em ?? null,
    criadoEm: solicitacao.created_at,
    faturaUrl,
  };
}

export async function confirmarCadastroCliente(
  clienteId: string,
  confirmadorId: string,
  empresaId: string,
) {
  const solicitacao = await buscarSolicitacaoCadastroCliente(clienteId, empresaId);
  if (!solicitacao) throw new Error("Nenhum cadastro pendente foi encontrado para este cliente.");
  // Quem anexou uma fatura validada já foi liberado automaticamente. No
  // cadastro sem fatura não há validação de e-mail pendente: a confirmação do
  // gerador é justamente a autorização para liberar o acesso.
  if (solicitacao.fatura_cemig_url && !solicitacao.email_verificado_em) {
    throw new Error("O cliente ainda precisa confirmar o e-mail antes da aprovação.");
  }
  if (!["AGUARDANDO_CONFIRMACAO_GERADOR", "ATIVO"].includes(String(solicitacao.status))) {
    throw new Error("Este cadastro não está disponível para confirmação.");
  }

  const cliente = await buscarCliente(clienteId, empresaId);
  const { data: usuario, error: usuarioError } = await supabase
    .from("usuarios")
    .select("id,cliente_id")
    .eq("id", solicitacao.usuario_id)
    .eq("perfil", "LEITURA")
    .maybeSingle();
  if (usuarioError) throw usuarioError;
  if (!usuario || usuario.cliente_id !== clienteId) {
    throw new Error("A conta do consumidor não está vinculada corretamente a este cliente.");
  }

  const dadosFatura = (solicitacao.dados_fatura ?? {}) as Record<string, any>;
  const numeroUc = String(dadosFatura.uc ?? cliente.uc ?? "").replace(/\D/g, "");
  if (numeroUc) {
    const { data: unidadeExistente, error: unidadeBuscaError } = await supabase
      .from("unidades_consumidoras")
      .select("id,cliente_id,empresa_id")
      .eq("numero", numeroUc)
      .maybeSingle();
    if (unidadeBuscaError) throw unidadeBuscaError;
    if (unidadeExistente && (
      unidadeExistente.cliente_id !== clienteId ||
      unidadeExistente.empresa_id !== empresaId
    )) {
      throw new Error("Esta UC já está vinculada a outro cliente ou empresa.");
    }

    const dadosUnidade = {
      cliente_id: clienteId,
      usina_id: cliente.usina_id ?? null,
      numero: numeroUc,
      tipo: "BENEFICIARIA",
      titular: dadosFatura.titular || cliente.nome,
      distribuidora: "CEMIG",
      endereco: dadosFatura.endereco || cliente.endereco || null,
      modalidade_faturamento: cliente.modalidade_faturamento ?? "COMPENSACAO",
      desconto_percentual: Number(cliente.desconto_percentual ?? 40),
      cpf_titular: cliente.cpf ?? null,
      ...(mediaConsumoDaFatura(dadosFatura) > 0
        ? { consumo_medio_kwh: mediaConsumoDaFatura(dadosFatura) }
        : {}),
      status: "PENDENTE_CONTRATO",
      empresa_id: empresaId,
    };
    const resultadoUnidade = unidadeExistente
      ? await supabase.from("unidades_consumidoras").update(dadosUnidade).eq("id", unidadeExistente.id)
      : await supabase.from("unidades_consumidoras").insert(dadosUnidade);
    if (resultadoUnidade.error) throw resultadoUnidade.error;
  }

  const { data: clientePendente, error: clienteError } = await supabase
    .from("clientes")
    .update({ status: "INATIVO" })
    .eq("id", clienteId)
    .eq("empresa_id", empresaId)
    .select("*")
    .single();
  if (clienteError) throw clienteError;

  const agora = new Date().toISOString();
  const { error: empresaUsuarioError } = await supabase
    .from("empresa_usuarios")
    .update({ ativo: true, atualizado_em: agora })
    .eq("empresa_id", empresaId)
    .eq("usuario_id", usuario.id);
  if (empresaUsuarioError) throw empresaUsuarioError;

  const { error: solicitacaoError } = await supabase
    .from("solicitacoes_cadastro_clientes")
    .update({ status: "ATIVO", confirmado_por: confirmadorId, confirmado_em: agora, updated_at: agora })
    .eq("id", solicitacao.id)
    .eq("empresa_id", empresaId);
  if (solicitacaoError) throw solicitacaoError;

  // Esta é a última alteração: até aqui a conta permanece incapaz de entrar,
  // inclusive se houver falha ao ativar a UC ou registrar a confirmação.
  const { error: usuarioAtivoError } = await supabase
    .from("usuarios")
    .update({ ativo: true })
    .eq("id", usuario.id)
    .eq("empresa_id", empresaId);
  if (usuarioAtivoError) throw usuarioAtivoError;

  return { ...clientePendente, cadastro_status: "INATIVO" };
}
