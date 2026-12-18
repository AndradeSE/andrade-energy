import { permiteSessoesSimultaneas } from "./sessaoConsumidor.policy";
import { appScheme } from "../../utils/appScheme";
import {
  atualizarPerfilUsuario,
  buscarUsuario,
  buscarUsuarioConsumidorPorEmail,
  buscarUsuarioPorCredenciais,
  buscarSolicitacaoPorTokenVerificacao,
  buscarSolicitacaoPorUsuario,
  criarSolicitacaoCadastroCliente,
  criarConta,
  desativarUsuario,
  invalidarSessoesUsuario,
  listarUsuarios,
  login,
  atualizarSolicitacaoCadastroCliente,
  vincularUsuarioAoClientePendente,
  vincularClientePorCpf,
} from "./auth.repository";
import { enviarEmailTransacional } from "../email/emailTransacional.service";
import { supabase } from "../../config/supabase";
import { gerarToken, hashToken } from "../../utils/token";
import { aceitarConvite, aceitarConviteGerador, concluirConviteGerador } from "../convites/convites.service";
import { contratarPlano } from "../comercial/comercial.service";
import { extrairTextoPDF } from "../../services/ocr/ocr.service";
import { interpretarFatura } from "../../services/ocr/parser.service";
import { readFile, unlink } from "node:fs/promises";
import { EMPRESA_ANDRADE_ID } from "../../config/empresa";
import { conferirSenha, protegerSenha } from "../../utils/password";
import { criarNotificacaoApp } from "../notificacoes/push.service";
import { nomePessoaValido, validarEnderecoCadastro } from "../clientes/validacaoCadastro";

type DadosPerfil = {
  nome?: unknown;
  email?: unknown;
  telefone?: unknown;
  cpf?: unknown;
  endereco?: unknown;
  tipo?: unknown;
};

function cpfLimpo(valor: unknown) {
  return String(valor ?? "").replace(/\D/g, "");
}

function emailNormalizado(valor: unknown) {
  return String(valor ?? "").trim().toLowerCase();
}

function escaparHtml(valor: unknown) {
  return String(valor ?? "").replace(/[&<>"']/g, (caractere) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[caractere] ?? caractere
  ));
}

function normalizarNome(valor: unknown) {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function nomesCompativeis(nomeInformado: unknown, nomeDaFatura: unknown) {
  const palavrasIgnoradas = new Set(["DA", "DE", "DI", "DO", "DOS", "DAS", "E"]);
  const palavras = (valor: unknown) => new Set(
    normalizarNome(valor)
      .split(" ")
      .filter((palavra) => palavra.length >= 3 && !palavrasIgnoradas.has(palavra)),
  );
  const informadas = palavras(nomeInformado);
  const fatura = palavras(nomeDaFatura);
  if (!informadas.size || !fatura.size) return false;
  let comuns = 0;
  for (const palavra of informadas) if (fatura.has(palavra)) comuns += 1;
  return comuns >= Math.min(2, informadas.size, fatura.size);
}

function cpfDaFaturaConfere(cpf: string, dados: Record<string, any>) {
  const cpfCompleto = cpfLimpo(dados.cpf);
  if (cpfCompleto && cpfCompleto.length !== 11) return false;
  const primeirosQuatro = cpf.slice(0, 4);
  if (cpfCompleto && cpfCompleto.length === 11) {
    return cpfCompleto.slice(0, 4) === primeirosQuatro;
  }

  const cpfParcial = cpfLimpo(dados.cpfParcial);
  // O CPF usado para abrir PDFs CEMIG protegidos são os quatro primeiros
  // dígitos. Quando a fatura também os expõe, a conferência é explícita;
  // quando traz o CPF completo, usamos os mesmos quatro dígitos iniciais.
  return cpfParcial.length >= 4 && cpfParcial.slice(0, 4) === primeirosQuatro;
}

function dadosDeCadastroDaFatura(dados: Record<string, any>) {
  return {
    titular: String(dados.cliente ?? "").trim(),
    endereco: String(dados.endereco ?? "").trim(),
    uc: String(dados.uc ?? "").replace(/\D/g, ""),
    cpfParcial: cpfLimpo(dados.cpfParcial).slice(0, 4) || cpfLimpo(dados.cpf).slice(0, 4),
    classificacao: String(dados.classificacao ?? "").trim(),
    tensao: String(dados.tensao ?? "").trim(),
    distribuidora: "CEMIG",
  };
}

async function apagarArquivoTemporario(caminho?: string) {
  if (!caminho) return;
  await unlink(caminho).catch(() => undefined);
}

async function guardarFaturaDeCadastro(caminhoArquivo: string) {
  const conteudo = await readFile(caminhoArquivo);
  const caminhoPrivado = `cadastros-clientes/${gerarToken()}.pdf`;
  const { error } = await supabase.storage.from("faturas").upload(caminhoPrivado, conteudo, {
    contentType: "application/pdf",
    cacheControl: "0",
    upsert: false,
  });
  if (error) throw error;
  return caminhoPrivado;
}

async function enviarEmailDeVerificacaoCadastro(input: { nome: string; email: string; token: string; empresaId?: string }) {
  const link = `${appScheme("consumidor")}://verificar-email?token=${encodeURIComponent(input.token)}`;
  return enviarEmailTransacional({
    empresaId: input.empresaId,
    destinatario: input.email,
    assunto: "Confirme seu e-mail — Andrade Energy",
    html: `<div style="max-width:560px;margin:auto;padding:28px;font-family:Arial,sans-serif;color:#252925;line-height:1.6;background:#f7f8f7;border-radius:14px"><h2 style="margin-top:0;color:#39804a">Confirme seu e-mail</h2><p>Olá, <strong>${escaparHtml(input.nome)}</strong>.</p><p>Sua conta foi criada com os dados cadastrados pelo gerador. Confirme que este endereço de e-mail pertence a você para liberar o acesso.</p><p style="margin:26px 0"><a href="${link}" style="display:inline-block;padding:14px 22px;background:#39804a;color:#fff;font-weight:700;text-decoration:none;border-radius:8px">Confirmar meu e-mail</a></p><p style="font-size:13px;color:#6b706b">Após a confirmação, você poderá entrar no aplicativo normalmente.</p><p style="font-size:13px;color:#6b706b">Este link é válido por 24 horas. Se você não solicitou este cadastro, ignore esta mensagem.</p></div>`,
  });
}

function telefoneNormalizado(valor: unknown) {
  const telefone = String(valor ?? "").replace(/\D/g, "");
  if (!telefone) return null;
  if (telefone.length < 10 || telefone.length > 11) {
    throw new Error("Informe um telefone válido com DDD.");
  }
  return telefone;
}

function usuarioPublico(usuario: any) {
  return {
    id: usuario.id,
    nome: usuario.nome,
    cpf: usuario.cpf ?? null,
    email: usuario.email,
    telefone: usuario.telefone ?? null,
    perfil: usuario.perfil,
    cliente_id: usuario.cliente_id ?? null,
    usina_id: usuario.usina_id ?? null,
    empresa_id: usuario.empresa_id ?? null,
  };
}

export async function autenticar(
  email: string,
  senha: string,
  tipo?: "CONSUMIDOR" | "GERADOR"
) {
  const emailSeguro = emailNormalizado(email);
  const usuario = await login(emailSeguro, senha, tipo);

  if (!usuario) {
    // Contas em onboarding ficam inativas por segurança. Identificamos esse
    // caso somente depois de a senha também conferir, para orientar a pessoa
    // sem revelar a existência de contas a terceiros.
    const contaPendente = await buscarUsuarioPorCredenciais(emailSeguro, senha, tipo).catch(() => null);
    if (contaPendente?.perfil === "LEITURA" && contaPendente.ativo === false) {
      const solicitacao = await buscarSolicitacaoPorUsuario(contaPendente.id).catch(() => null);
      if (solicitacao?.status === "AGUARDANDO_VERIFICACAO_EMAIL") {
        throw new Error("Confirme o e-mail enviado para concluir esta etapa do cadastro.");
      }
      if (solicitacao?.status === "AGUARDANDO_CONFIRMACAO_GERADOR") {
        throw new Error("Seu e-mail já foi confirmado. O cadastro agora aguarda a aprovação do gerador.");
      }
    }
    throw new Error("E-mail ou senha inválidos.");
  }

  let consultaVinculos = supabase
    .from("empresa_usuarios")
    .select("papel,permissoes,empresa_id,cliente_id,principal")
    .eq("usuario_id", usuario.id)
    .eq("ativo", true);
  if (tipo === "CONSUMIDOR") consultaVinculos = consultaVinculos.eq("papel", "LEITURA");
  if (tipo === "GERADOR") consultaVinculos = consultaVinculos.neq("papel", "LEITURA");
  const { data: vinculosEmpresa, error: vinculosError } = await consultaVinculos
    .order("principal", { ascending: false })
    .limit(20);
  if (vinculosError) throw vinculosError;
  let vinculoEmpresa = vinculosEmpresa?.[0] ?? null;
  const colaborador = String(vinculoEmpresa?.papel ?? "").startsWith("COLABORADOR_");

  let clienteId = vinculoEmpresa?.cliente_id ?? usuario.cliente_id ?? null;
  const acessoConsumidor = tipo === "CONSUMIDOR" || usuario.perfil === "LEITURA";
  if (acessoConsumidor) {
    // O vínculo do consumidor é criado exclusivamente pelo convite. Não
    // religamos uma conta antiga a um cliente novo apenas porque o CPF é o
    // mesmo: isso permitiria reutilizar senha depois da exclusão.
    let clienteVinculado: { id: string } | null = null;
    for (const vinculo of vinculosEmpresa ?? []) {
      if (!vinculo.cliente_id) continue;
      const { data, error } = await supabase
        .from("clientes")
        .select("id")
        .eq("id", vinculo.cliente_id)
        .eq("empresa_id", vinculo.empresa_id)
        .eq("status", "ATIVO")
        .maybeSingle();
      if (error) throw error;
      if (data) {
        vinculoEmpresa = vinculo;
        clienteId = data.id;
        clienteVinculado = data;
        break;
      }
    }
    if (!clienteVinculado) {
      throw new Error("Esta conta não possui um cadastro de consumidor ativo. Solicite um novo convite ao gerador.");
    }
  } else if (!colaborador) {
    clienteId = await vincularClientePorCpf(usuario);
  }
  const token = gerarToken();
  const tokenHash = hashToken(token);
  const expiraEm = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  // Vínculo ativo e cliente conferidos acima. O tipo enviado pelo app sozinho não libera sessões.
  const simultanea = permiteSessoesSimultaneas(tipo, usuario.perfil, vinculoEmpresa);
  const { error: sessaoError } = simultanea
    ? await supabase.from("sessoes_usuarios").insert({
        usuario_id: usuario.id, token_hash: tokenHash, expira_em: expiraEm,
        empresa_ativa_id: vinculoEmpresa!.empresa_id,
      })
    : await supabase.rpc("criar_sessao_unica", {
        p_usuario_id: usuario.id, p_token_hash: tokenHash, p_expira_em: expiraEm,
      });
  if (sessaoError) throw sessaoError;

  // A mesma pessoa pode ser geradora em uma empresa e consumidora em outra.
  // A sessão deve nascer no vínculo escolhido pelo aplicativo; caso contrário,
  // o middleware volta para a empresa principal e aplica o papel global errado.
  if (!simultanea && vinculoEmpresa?.empresa_id) {
    const { error: empresaSessaoError } = await supabase
      .from("sessoes_usuarios")
      .update({ empresa_ativa_id: vinculoEmpresa.empresa_id })
      .eq("usuario_id", usuario.id)
      .eq("token_hash", hashToken(token))
      .is("revogada_em", null);
    if (empresaSessaoError) throw empresaSessaoError;
  }

  return {
    token,
    usuario: {
      ...usuarioPublico(usuario),
      cliente_id: clienteId ?? usuario.cliente_id,
      empresa_id: vinculoEmpresa?.empresa_id ?? usuario.empresa_id,
      papel_empresa: vinculoEmpresa?.papel ?? null,
      permissoes: vinculoEmpresa?.permissoes ?? {},
    },
  };
}

async function enderecoDoPerfil(usuario: any, tipo: "GERADOR" | "CONSUMIDOR") {
  if (tipo === "CONSUMIDOR" && usuario.cliente_id) {
    const { data, error } = await supabase.from("clientes").select("endereco").eq("id", usuario.cliente_id).eq("empresa_id", usuario.empresa_id).maybeSingle();
    if (error) throw error;
    return String(data?.endereco ?? "");
  }
  if (tipo === "GERADOR" && ["ADMIN", "GESTOR"].includes(usuario.perfil)) {
    const { data, error } = await supabase.from("empresas").select("endereco").eq("id", usuario.empresa_id).maybeSingle();
    if (error) throw error;
    return String(data?.endereco ?? "");
  }
  return "";
}

export async function obterMeuPerfil(usuarioId: string, tipo: "GERADOR" | "CONSUMIDOR" = "GERADOR") {
  const usuario = await buscarUsuario(usuarioId);
  if (!usuario?.ativo) throw new Error("Conta não está ativa.");
  return { ...usuarioPublico(usuario), endereco: await enderecoDoPerfil(usuario, tipo) };
}

export async function atualizarMeuPerfil(usuarioId: string, dados: DadosPerfil, contexto?: { empresa_id: string; papel_empresa?: unknown }) {
  const usuarioAtual = await buscarUsuario(usuarioId);
  if (!usuarioAtual?.ativo) throw new Error("Conta não está ativa.");

  const nome = String(dados.nome ?? "").trim();
  const email = emailNormalizado(dados.email);
  const telefone = telefoneNormalizado(dados.telefone);

  if (!nomePessoaValido(nome)) throw new Error("Informe nome e sobrenome válidos.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Informe um e-mail válido.");
  }

  // O CPF define a associação da conta com o cadastro do cliente e suas UCs.
  // Aceitamos somente o mesmo valor para impedir a troca de identidade pelo app.
  if (dados.cpf !== undefined && cpfLimpo(dados.cpf) !== cpfLimpo(usuarioAtual.cpf)) {
    throw new Error("O CPF não pode ser alterado pelo aplicativo. Entre em contato com a Andrade Energy.");
  }

  const tipo = dados.tipo === "CONSUMIDOR" ? "CONSUMIDOR" : "GERADOR";
  if (dados.endereco !== undefined) {
    if (tipo === "GERADOR" && (!contexto || !["ADMIN_EMPRESA", "GESTOR"].includes(String(contexto.papel_empresa)))) {
      throw new Error("Somente o titular pode alterar o endereço do gerador.");
    }
    const endereco = String(dados.endereco ?? "").trim();
    const erroEndereco = validarEnderecoCadastro(endereco);
    if (erroEndereco) throw new Error(erroEndereco);
    if (tipo === "CONSUMIDOR") {
      if (!usuarioAtual.cliente_id) throw new Error("Não há cadastro de cliente vinculado a esta conta.");
      const { data, error } = await supabase.from("clientes").update({ endereco })
        .eq("id", usuarioAtual.cliente_id).eq("empresa_id", usuarioAtual.empresa_id).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Cadastro de cliente não encontrado.");
    } else {
      if (!["ADMIN", "GESTOR"].includes(usuarioAtual.perfil)) throw new Error("Este perfil não pode alterar os dados do gerador.");
      const { data, error } = await supabase.from("empresas").update({ endereco })
        .eq("id", contexto!.empresa_id).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Cadastro do gerador não encontrado.");
    }
  }

  try {
    const usuario = await atualizarPerfilUsuario(usuarioId, { nome, email, telefone });
    return { ...usuarioPublico(usuario), endereco: await enderecoDoPerfil(tipo === "GERADOR" && contexto ? { ...usuario, empresa_id: contexto.empresa_id } : usuario, tipo) };
  } catch (erro: any) {
    if (erro?.code === "23505") {
      throw new Error("Já existe uma conta deste perfil com este e-mail.");
    }
    throw erro;
  }
}

export async function alterarMinhaSenha(usuarioId: string, senhaAtual: unknown, novaSenha: unknown) {
  const usuario = await buscarUsuario(usuarioId);
  if (!usuario?.ativo) throw new Error("Conta não está ativa.");
  if (!String(senhaAtual ?? "")) throw new Error("Informe sua senha atual.");
  if (!(await conferirSenha(String(senhaAtual), usuario.senha))) throw new Error("A senha atual está incorreta.");
  if (String(novaSenha ?? "").length < 6) {
    throw new Error("A nova senha deve ter pelo menos 6 caracteres.");
  }

  const { error } = await supabase
    .from("usuarios")
    .update({ senha: await protegerSenha(String(novaSenha)) })
    .eq("id", usuarioId);
  if (error) throw error;

  // Após trocar a senha, todos os aparelhos precisam se autenticar novamente.
  await invalidarSessoesUsuario(usuarioId);
  return { message: "Senha alterada com sucesso. Entre novamente no aplicativo." };
}

export async function excluirMinhaConta(usuarioId: string, senhaAtual: unknown) {
  const usuario = await buscarUsuario(usuarioId);
  if (!usuario?.ativo) throw new Error("Esta conta já foi desativada.");
  if (!String(senhaAtual ?? "")) throw new Error("Informe sua senha para excluir a conta.");
  if (!(await conferirSenha(String(senhaAtual), usuario.senha))) throw new Error("A senha informada está incorreta.");

  // Encerrar o acesso não elimina documentos fiscais/contratuais. Registrar
  // explicitamente a análise de eliminação antes de revogar a sessão.
  const { error: pedidoError } = await supabase.from("auditoria_seguranca").insert({
    empresa_id: usuario.empresa_id ?? EMPRESA_ANDRADE_ID,
    usuario_id: usuarioId,
    acao: "SOLICITACAO_PRIVACIDADE",
    recurso: "privacidade",
    detalhes: { tipo: "ELIMINACAO", status: "RECEBIDA", origem: "ENCERRAMENTO_CONTA" },
  });
  if (pedidoError) throw new Error("Não foi possível registrar o pedido de privacidade. Tente novamente.");

  // A conta deixa de poder entrar, mas os dados comerciais continuam íntegros
  // para não apagar clientes, unidades, faturas ou histórico da usina.
  await desativarUsuario(usuarioId);
  await invalidarSessoesUsuario(usuarioId);

  return { message: "Acesso encerrado. Seu pedido de análise de eliminação de dados foi registrado." };
}

type ArquivoDeCadastro = {
  path: string;
  originalname?: string;
  mimetype?: string;
};

/**
 * O convite continua sendo obrigatório porque determina qual gerador será
 * responsável pelo cadastro. O gerador já cadastrou o cliente e sua primeira
 * UC antes de enviar o convite; o consumidor cria somente o acesso.
 */
export async function cadastrarConsumidorComFatura(
  input: { convite?: unknown; cpf?: unknown; senha?: unknown },
  arquivo?: ArquivoDeCadastro,
) {
  const conviteToken = String(input.convite ?? "").trim();
  const cpfInformado = cpfLimpo(input.cpf);
  const senha = String(input.senha ?? "");
  const possuiFatura = Boolean(arquivo?.path);
  if (!conviteToken) throw new Error("Informe o código do convite.");
  if (senha.length < 6) throw new Error("A senha deve ter pelo menos 6 caracteres.");
  if (arquivo?.mimetype && arquivo.mimetype !== "application/pdf") {
    throw new Error("Envie a fatura CEMIG no formato PDF.");
  }

  let usuarioCriadoId: string | null = null;
  let usuarioFoiCriado = false;
  let clienteCriadoId: string | null = null;
  let caminhoFatura: string | null = null;

  try {
    const convite = await aceitarConvite(conviteToken);
    const cpf = cpfLimpo(convite.cpf);
    if (cpf.length !== 11) {
      throw new Error("O convite não possui um CPF válido. Peça ao gerador para emitir um novo convite.");
    }
    // Mantém a conferência para versões antigas do app, mas a versão atual não
    // pede novamente nome nem CPF: os dados seguros vêm do próprio convite.
    if (cpfInformado && cpfInformado !== cpf) {
      throw new Error("O CPF informado precisa ser o mesmo CPF usado no convite.");
    }

    let dadosFatura = {
      titular: convite.nome,
      endereco: "",
      uc: "",
      cpfParcial: "",
      classificacao: "",
      tensao: "",
      distribuidora: "CEMIG",
    };
    if (possuiFatura) {
      // PDFs CEMIG protegidos usam os quatro primeiros dígitos do CPF. A mesma
      // leitura funciona normalmente quando o PDF não possui senha.
      const texto = await extrairTextoPDF(arquivo!.path, cpf.slice(0, 4));
      if (!/\bCEMIG\b/i.test(texto)) {
        throw new Error("Envie uma fatura emitida pela CEMIG.");
      }
      const dadosBrutos = interpretarFatura(texto) as Record<string, any>;
      dadosFatura = dadosDeCadastroDaFatura(dadosBrutos);
      if (!dadosFatura.uc) {
        throw new Error("Não foi possível identificar a unidade consumidora na fatura CEMIG.");
      }
      if (!dadosFatura.titular) {
        throw new Error("Não foi possível identificar o titular da fatura CEMIG.");
      }
      if (!nomesCompativeis(convite.nome, dadosFatura.titular)) {
        throw new Error("A fatura enviada precisa estar no nome do titular informado no convite.");
      }
      if (!cpfDaFaturaConfere(cpf, dadosBrutos)) {
        throw new Error("Os quatro primeiros dígitos do CPF na fatura não correspondem ao CPF do convite.");
      }
    }

    const empresaId = String(convite.empresa_id ?? "");
    if (!empresaId) throw new Error("Não foi possível identificar a empresa responsável pelo convite.");

    let clienteId = String(convite.cliente_id ?? "");
    let clienteExistente: any = null;
    if (clienteId) {
      const { data, error } = await supabase
        .from("clientes")
        .select("id,nome,cpf,email,telefone,whatsapp,status,endereco")
        .eq("id", clienteId)
        .eq("empresa_id", empresaId)
        .maybeSingle();
      if (error) throw error;
      clienteExistente = data;
      if (!clienteExistente) throw new Error("O cliente vinculado ao convite não foi encontrado.");
    } else {
      const { data, error } = await supabase
        .from("clientes")
        .select("id,nome,cpf,email,telefone,whatsapp,status,endereco")
        .eq("empresa_id", empresaId)
        .eq("cpf", cpf)
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      clienteExistente = data;
      clienteId = String(data?.id ?? "");
    }
    if (clienteExistente?.cpf && cpfLimpo(clienteExistente.cpf) !== cpf) {
      throw new Error("O CPF da fatura não corresponde ao cliente deste convite.");
    }
    if (!clienteId || !clienteExistente) {
      throw new Error("O cliente ainda não foi cadastrado pelo gerador. Solicite um novo convite após o cadastro.");
    }

    const unidadeDoConviteId = String(convite.unidade_consumidora_id ?? "");
    if (!unidadeDoConviteId) throw new Error("Este convite antigo não identifica a UC do contrato. Peça ao gerador para reenviar pela área Contrato.");
    const { data: unidadeDoConvite, error: erroUnidadeConvite } = await supabase
      .from("unidades_consumidoras").select("id,cliente_id,empresa_id")
      .eq("id", unidadeDoConviteId).eq("cliente_id", clienteId).eq("empresa_id", empresaId).maybeSingle();
    if (erroUnidadeConvite) throw erroUnidadeConvite;
    if (!unidadeDoConvite) throw new Error("A UC deste convite não está mais vinculada ao cliente.");
    const { data: contratoDoConvite, error: erroContratoConvite } = await supabase
      .from("contratos").select("id,contrato_gerado_url,contrato_assinado_url,status")
      .eq("unidade_consumidora_id", unidadeDoConviteId).eq("cliente_id", clienteId)
      .in("status", ["RASCUNHO", "ATIVO", "VIGENTE"]).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (erroContratoConvite) throw erroContratoConvite;
    // Contratos enviados já assinados não possuem minuta gerada pelo aplicativo.
    // O convite continua válido enquanto houver o documento assinado vigente.
    if (!contratoDoConvite?.contrato_gerado_url && !contratoDoConvite?.contrato_assinado_url) {
      throw new Error("O documento deste convite não está disponível. Peça ao gerador para revisar e reenviar.");
    }

    if (possuiFatura) {
      const { data: unidadeExistente, error: unidadeError } = await supabase
        .from("unidades_consumidoras")
        .select("id,cliente_id")
        .eq("numero", dadosFatura.uc)
        .eq("empresa_id", empresaId)
        .maybeSingle();
      if (unidadeError) throw unidadeError;
      if (unidadeExistente?.cliente_id && clienteId && unidadeExistente.cliente_id !== clienteId) {
        throw new Error("A unidade consumidora informada já está vinculada a outro cliente.");
      }
    }

    if (!clienteId) {
      const { data: cliente, error: clienteError } = await supabase
        .from("clientes")
        .insert({
          nome: convite.nome,
          cpf,
          email: emailNormalizado(convite.email),
          telefone: convite.telefone || null,
          whatsapp: convite.telefone || null,
          // O endereço é conferido na conta de energia enviada pelo próprio
          // consumidor; ele não é mais solicitado no convite.
          endereco: dadosFatura.endereco || null,
          usina_id: convite.usina_id ?? null,
          // O andamento do onboarding fica em solicitacoes_cadastro_clientes.
          // clientes aceita apenas os estados comerciais ATIVO/INATIVO.
          status: "ATIVO",
          empresa_id: empresaId,
        })
        .select("id")
        .single();
      if (clienteError) throw clienteError;
      clienteId = cliente.id;
      clienteCriadoId = cliente.id;
    }

    const emailDoCliente = emailNormalizado(clienteExistente.email);
    const cpfDoCliente = cpfLimpo(clienteExistente.cpf);
    if (!clienteExistente.nome || cpfDoCliente.length !== 11 || !emailDoCliente) {
      throw new Error("Complete nome, CPF e e-mail no cadastro do cliente antes de criar a conta.");
    }

    const { data: contaConsumidor, error: contaConsumidorError } = await supabase
      .from("usuarios")
      .select("*")
      .eq("email", emailDoCliente)
      .eq("perfil", "LEITURA")
      .maybeSingle();
    if (contaConsumidorError) throw contaConsumidorError;
    if (contaConsumidor && cpfLimpo(contaConsumidor.cpf) !== cpfDoCliente) {
      throw new Error("A conta existente deste e-mail pertence a outro CPF.");
    }
    if (contaConsumidor && !(await conferirSenha(senha, contaConsumidor.senha))) {
      throw new Error("Este e-mail já possui uma conta de consumidor. Informe a senha atual dessa conta ou redefina-a no app Consumidor.");
    }
    let usuario = contaConsumidor;
    if (!usuario) {
      usuario = await criarConta({
        nome: clienteExistente.nome,
        cpf: cpfDoCliente,
        email: emailDoCliente,
        senha,
        tipo: "CONSUMIDOR",
        convite: conviteToken,
        empresa_id: empresaId,
        // A conta só é ativada depois que vínculo, solicitação e aceite do
        // convite terminarem sem erro. Assim uma falha intermediária não cria
        // um login aparentemente válido, porém incompleto.
        ativo: false,
      });
      usuarioFoiCriado = true;
    }
    usuarioCriadoId = String(usuario.id);
    await vincularUsuarioAoClientePendente(usuarioCriadoId, clienteId, empresaId, false);

    caminhoFatura = possuiFatura ? await guardarFaturaDeCadastro(arquivo!.path) : null;
    if (caminhoFatura) {
      const { error: anexoError } = await supabase.from("faturas_anexadas_clientes").insert({
        cliente_id: clienteId,
        empresa_id: empresaId,
        usuario_id: usuarioCriadoId,
        caminho_pdf: caminhoFatura,
        arquivo_nome: arquivo?.originalname || "Fatura de cadastro.pdf",
        dados_fatura: dadosFatura,
      });
      if (anexoError) throw anexoError;
    }

    // Mantemos um identificador técnico único porque as colunas históricas
    // são obrigatórias no banco, mas a conta já nasce ativa e nenhum e-mail
    // de verificação é enviado ao consumidor.
    const tokenCadastro = gerarToken();
    await criarSolicitacaoCadastroCliente({
      conviteId: convite.id,
      usuarioId: usuarioCriadoId,
      clienteId,
      empresaId,
      gestorId: convite.gestor_id ?? null,
      cpf: cpfDoCliente,
      faturaCemigUrl: caminhoFatura,
      dadosFatura,
      emailVerificacaoTokenHash: hashToken(tokenCadastro),
      emailVerificacaoExpiraEm: new Date().toISOString(),
      status: "ATIVO",
      emailVerificadoEm: new Date().toISOString(),
    });

    const { data: conviteAtualizado, error: conviteError } = await supabase
      .from("convites_clientes")
      .update({ cliente_id: clienteId, status: "ACEITO", aceito_em: new Date().toISOString() })
      .eq("id", convite.id)
      .eq("status", "PENDENTE")
      .select("id")
      .maybeSingle();
    if (conviteError) throw conviteError;
    if (!conviteAtualizado) throw new Error("Este convite já foi utilizado.");

    // Nome, CPF, e-mail e telefone vêm do convite. A conta de luz é a fonte
    // do endereço e da comprovação da UC, mantendo o cadastro sem digitação
    // redundante para o consumidor.
    if (!clienteCriadoId) {
      const { error: atualizacaoClienteError } = await supabase
        .from("clientes")
        .update({
          nome: clienteExistente.nome,
          cpf: cpfDoCliente,
          email: emailDoCliente,
          telefone: clienteExistente.telefone || null,
          whatsapp: clienteExistente.whatsapp || clienteExistente.telefone || null,
          endereco: clienteExistente?.endereco || null,
          status: "ATIVO",
        })
        .eq("id", clienteId)
        .eq("empresa_id", empresaId);
      if (atualizacaoClienteError) throw atualizacaoClienteError;
    }

    await vincularUsuarioAoClientePendente(usuarioCriadoId, clienteId, empresaId, true);

    return {
      message: usuarioFoiCriado ? "Conta criada e liberada para acesso." : "Novo acesso adicionado à sua conta existente.",
      unidadeId: unidadeDoConviteId,
      status: "ATIVO",
      emailEnviado: false,
    };
  } catch (erro) {
    if (caminhoFatura) await supabase.storage.from("faturas").remove([caminhoFatura]).catch(() => undefined);
    if (usuarioCriadoId && usuarioFoiCriado) await supabase.from("usuarios").delete().eq("id", usuarioCriadoId);
    if (clienteCriadoId) await supabase.from("clientes").delete().eq("id", clienteCriadoId);
    throw erro;
  } finally {
    await apagarArquivoTemporario(arquivo?.path);
  }
}

export async function verificarEmailDeCadastro(tokenInformado: unknown) {
  const token = String(tokenInformado ?? "").trim();
  if (!token) throw new Error("Link de confirmação inválido.");

  const solicitacao = await buscarSolicitacaoPorTokenVerificacao(hashToken(token));
  if (!solicitacao) throw new Error("Link de confirmação inválido ou expirado.");
  if (solicitacao.status === "ATIVO") {
    return { status: "ATIVO", message: "Este cadastro já foi aprovado pelo gerador." };
  }
  if (solicitacao.status === "AGUARDANDO_CONFIRMACAO_GERADOR") {
    return { status: solicitacao.status, message: "E-mail já confirmado. O cadastro aguarda a aprovação do gerador." };
  }
  if (solicitacao.status !== "AGUARDANDO_VERIFICACAO_EMAIL") {
    throw new Error("Este link de confirmação não pode mais ser utilizado.");
  }
  if (new Date(solicitacao.email_verificacao_expira_em).getTime() <= Date.now()) {
    throw new Error("Este link expirou. Solicite um novo e-mail de confirmação.");
  }

  const agora = new Date().toISOString();
  const atualizada = await atualizarSolicitacaoCadastroCliente(solicitacao.id, {
    status: "ATIVO",
    email_verificado_em: agora,
  });

  const { error: ativacaoError } = await supabase
    .from("usuarios")
    .update({ ativo: true })
    .eq("id", solicitacao.usuario_id)
    .eq("cliente_id", solicitacao.cliente_id);
  if (ativacaoError) throw ativacaoError;

  const { data: cliente, error: clienteError } = await supabase
    .from("clientes")
    .select("id,nome,status")
    .eq("id", solicitacao.cliente_id)
    .maybeSingle();
  if (clienteError) throw clienteError;
  const { error: clienteAtivacaoError } = await supabase
    .from("clientes")
    .update({ status: "ATIVO" })
    .eq("id", solicitacao.cliente_id);
  if (clienteAtivacaoError) throw clienteAtivacaoError;

  let geradorNotificado = false;
  if (atualizada.gestor_id) {
    const { data: gestor, error: gestorError } = await supabase
      .from("usuarios")
      .select("nome,email")
      .eq("id", atualizada.gestor_id)
      .maybeSingle();
    if (gestorError) throw gestorError;
    if (gestor?.email) {
      geradorNotificado = await enviarEmailTransacional({
        destinatario: gestor.email,
        assunto: "E-mail do consumidor confirmado — Andrade Energy",
        html: `<div style="font-family:Arial,sans-serif;color:#252925;line-height:1.6"><h2 style="color:#39804a">E-mail confirmado</h2><p>Olá, <strong>${escaparHtml(gestor.nome)}</strong>.</p><p><strong>${escaparHtml(cliente?.nome ?? "Um consumidor")}</strong> confirmou o endereço de e-mail e a conta já está liberada com os dados cadastrados por você.</p></div>`,
      }).catch(() => false);
    }
    await criarNotificacaoApp({
      usuario_id: atualizada.gestor_id,
      empresa_id: atualizada.empresa_id,
      tipo: "CONTA_CLIENTE_ATIVADA",
      titulo: "Cliente ativou a conta",
      detalhe: `${cliente?.nome ?? "O cliente"} confirmou o e-mail e já pode acessar o aplicativo. Consulte o status do contrato e da UC na carteira.`,
      rota: `/clientes/${solicitacao.cliente_id}?area=unidades`,
    });
  }

  return {
    status: "ATIVO",
    message: "E-mail confirmado. Sua conta já está liberada para acesso.",
    geradorNotificado,
  };
}

export async function reenviarVerificacaoDeCadastro(emailInformado: unknown) {
  const email = emailNormalizado(emailInformado);
  const respostaPadrao = { message: "Se houver um cadastro pendente para este e-mail, enviaremos uma nova confirmação.", emailEnviado: false };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return respostaPadrao;

  const usuario = await buscarUsuarioConsumidorPorEmail(email);
  if (!usuario || usuario.ativo) return respostaPadrao;
  const solicitacao = await buscarSolicitacaoPorUsuario(usuario.id);
  if (!solicitacao || solicitacao.status !== "AGUARDANDO_VERIFICACAO_EMAIL") return respostaPadrao;

  const token = gerarToken();
  await atualizarSolicitacaoCadastroCliente(solicitacao.id, {
    email_verificacao_token_hash: hashToken(token),
    email_verificacao_expira_em: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  });
  const emailEnviado = await enviarEmailDeVerificacaoCadastro({ nome: usuario.nome, email, token, empresaId: usuario.empresa_id }).catch(() => false);
  return { ...respostaPadrao, emailEnviado };
}

export async function solicitarRecuperacaoSenha(emailInformado: unknown, tipoInformado?: unknown, origemInformada?: unknown) {
  const email = emailNormalizado(emailInformado);
  const tipo = String(tipoInformado ?? "").toUpperCase();
  const resposta = { message: "Se existir uma conta com esse e-mail, enviaremos as orientações para redefinir a senha.", emailEnviado: false };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return resposta;

  let consulta = supabase.from("usuarios")
    .select("id,nome,email,empresa_id")
    .eq("email", email);
  if (tipo === "CONSUMIDOR") consulta = consulta.eq("perfil", "LEITURA");
  if (tipo === "GERADOR") consulta = consulta.in("perfil", ["GESTOR", "ADMIN"]);
  const { data: usuarios, error } = await consulta.limit(1);
  if (error) throw error;
  const usuario = usuarios?.[0];
  if (!usuario) return resposta;

  await supabase.from("recuperacoes_senha").delete().eq("usuario_id", usuario.id).is("usado_em", null);
  const token = gerarToken();
  const { error: tokenError } = await supabase.from("recuperacoes_senha").insert({
    usuario_id: usuario.id,
    token_hash: hashToken(token),
    expira_em: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  });
  if (tokenError) throw tokenError;

  const scheme = appScheme(String(tipoInformado).toUpperCase() === "GERADOR" ? "gerador" : "consumidor");
  // Pedido feito no portal: o link abre a página do site, que funciona em
  // qualquer navegador. Pedido feito no app: o link abre o próprio app.
  const portalUrl = String(process.env.PORTAL_WEB_URL ?? "https://www.andradeenergy.com.br").replace(/\/$/, "");
  const link = String(origemInformada ?? "").toUpperCase() === "WEB"
    ? `${portalUrl}/redefinir-senha?token=${encodeURIComponent(token)}`
    : `${scheme}://redefinir-senha?token=${encodeURIComponent(token)}`;
  const emailEnviado = await enviarEmailTransacional({
    empresaId: usuario.empresa_id,
    destinatario: usuario.email,
    assunto: "Redefina sua senha — Andrade Energy",
    html: `<div style="max-width:560px;margin:auto;padding:28px;font-family:Arial,sans-serif;color:#252925;line-height:1.6;background:#f7f8f7;border-radius:14px"><h2 style="margin-top:0;color:#39804a">Redefinição de senha</h2><p>Olá, <strong>${escaparHtml(usuario.nome)}</strong>.</p><p>Recebemos uma solicitação para redefinir a senha da sua conta.</p><p style="margin:26px 0"><a href="${link}" style="display:inline-block;padding:14px 22px;background:#39804a;color:#fff;font-weight:700;text-decoration:none;border-radius:8px">Criar nova senha</a></p><p style="font-size:13px;color:#6b706b">Este link é válido por uma hora e só pode ser usado uma vez. Se você não fez esta solicitação, ignore este e-mail.</p></div>`,
  }).catch(() => false);
  return { ...resposta, emailEnviado };
}

export async function redefinirSenha(tokenInformado: unknown, novaSenhaInformada: unknown) {
  const token = String(tokenInformado ?? "").trim();
  const novaSenha = String(novaSenhaInformada ?? "");
  if (!token) throw new Error("Link de recuperação inválido.");
  if (novaSenha.length < 6) throw new Error("A nova senha deve ter pelo menos 6 caracteres.");
  const { data: recuperacao, error } = await supabase.from("recuperacoes_senha")
    .select("id,usuario_id,expira_em,usado_em")
    .eq("token_hash", hashToken(token))
    .maybeSingle();
  if (error) throw error;
  if (!recuperacao || recuperacao.usado_em || new Date(recuperacao.expira_em).getTime() <= Date.now()) {
    throw new Error("Este link é inválido, já foi usado ou expirou.");
  }
  const agora = new Date().toISOString();
  const senhaProtegida = await protegerSenha(novaSenha);
  // Consuma o link antes de alterar a senha: apenas uma requisição vence,
  // mesmo quando dois pedidos chegam juntos ou o link expira durante o hash.
  const { data: consumida, error: usoError } = await supabase.from("recuperacoes_senha")
    .update({ usado_em: agora }).eq("id", recuperacao.id).is("usado_em", null)
    .gt("expira_em", new Date().toISOString()).select("id").maybeSingle();
  if (usoError) throw usoError;
  if (!consumida) throw new Error("Este link é inválido, já foi usado ou expirou.");
  const { error: senhaError } = await supabase.from("usuarios")
    .update({ senha: senhaProtegida })
    .eq("id", recuperacao.usuario_id);
  if (senhaError) throw senhaError;
  await invalidarSessoesUsuario(recuperacao.usuario_id);
  return { message: "Senha redefinida. Entre novamente com a nova senha." };
}

export async function cadastrarConta(input: { nome: string; cpf: string; email: string; senha: string; tipo: "CONSUMIDOR" | "GERADOR"; convite?: string; empresa_id?: string }) {
  if (input.tipo === "CONSUMIDOR") {
    throw new Error("Para criar uma conta de consumidor, use o convite enviado pelo gerador.");
  }
  const tokenConvite = String(input.convite ?? "");
  if (tokenConvite.startsWith("colaborador_")) {
    const { consultarConviteColaborador, concluirConviteColaborador } = await import("../colaboradores/colaboradores.service.js");
    const conviteColaborador = await consultarConviteColaborador(tokenConvite);
    if ((input.senha?.length ?? 0) < 6) throw new Error("A senha deve ter pelo menos 6 caracteres.");
    const usuarioExistente = await buscarUsuarioPorCredenciais(conviteColaborador.email, input.senha, "GERADOR");
    if (usuarioExistente) {
      if (cpfLimpo(usuarioExistente.cpf) !== cpfLimpo(conviteColaborador.cpf)) throw new Error("Os dados do convite não correspondem à conta existente.");
      await concluirConviteColaborador(conviteColaborador, usuarioExistente.id);
      return { message: "Acesso de colaborador adicionado à sua conta existente.", emailEnviado: false, papel_empresa: conviteColaborador.papel, contaExistente: true };
    }
    const { data: contasComMesmoEmail, error: contasError } = await supabase.from("usuarios").select("id").eq("email", String(conviteColaborador.email).trim().toLowerCase()).in("perfil", ["GESTOR", "ADMIN"]).limit(1);
    if (contasError) throw contasError;
    if (contasComMesmoEmail?.length) throw new Error("Este e-mail já possui uma conta. Informe a senha atual para aceitar o novo acesso.");
    const usuario = await criarConta({
      ...input,
      nome: conviteColaborador.nome,
      cpf: conviteColaborador.cpf,
      email: conviteColaborador.email,
      empresa_id: conviteColaborador.empresa_id,
    });
    try {
      await concluirConviteColaborador(conviteColaborador, usuario.id);
    } catch (error) {
      await supabase.from("usuarios").delete().eq("id", usuario.id);
      throw error;
    }
    return { message: "Conta de colaborador criada com sucesso.", emailEnviado: false, papel_empresa: conviteColaborador.papel };
  }
  const convite = await aceitarConviteGerador(String(input.convite ?? ""));
  const nomeEmpresa = String(convite.nome ?? "").trim();
  const slugBase = nomeEmpresa.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "gerador";
  const { data: empresaGerador, error: empresaError } = await supabase.from("empresas").insert({
    slug: `${slugBase}-${gerarToken().slice(0, 8).toLowerCase()}`,
    nome: nomeEmpresa,
    documento: String(convite.cpf ?? "").replace(/\D/g, ""),
    endereco: String(convite.endereco ?? "").trim(),
    email_suporte: String(convite.email ?? "").trim().toLowerCase(),
    empresa_proprietaria: false,
    identidade_personalizada: false,
    ativo: true,
  }).select("id").single();
  if (empresaError || !empresaGerador) throw empresaError ?? new Error("Não foi possível criar a operação do gerador.");
  input = { ...input, nome: convite.nome, cpf: convite.cpf, email: convite.email, empresa_id: empresaGerador.id };
  if (!nomePessoaValido(input.nome)) throw new Error("Informe nome e sobrenome válidos.");
  if (String(input.cpf ?? "").replace(/\D/g, "").length !== 11) throw new Error("Informe um CPF válido.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email?.trim() ?? "")) throw new Error("Informe um e-mail válido.");
  if ((input.senha?.length ?? 0) < 6) throw new Error("A senha deve ter pelo menos 6 caracteres.");
  let usuario: any;
  try {
    usuario = await criarConta(input);
  } catch (error) {
    await supabase.from("empresas").delete().eq("id", empresaGerador.id);
    throw error;
  }
  let assinatura: any = null;
  const { concluirAdesaoNoCadastro } = await import("../comercial/adesaoAssinatura.service.js");
  let adesaoAssinaturaId: string | null;
  try {
    adesaoAssinaturaId = await concluirAdesaoNoCadastro(convite.id, usuario.id);
  } catch (error) {
    await supabase.from("usuarios").delete().eq("id", usuario.id);
    await supabase.from("empresas").delete().eq("id", empresaGerador.id);
    throw error;
  }
  if (adesaoAssinaturaId) {
    const resultado = await supabase.from("assinaturas_geradores").select("*").eq("id", adesaoAssinaturaId).single();
    if (resultado.error) throw resultado.error;
    assinatura = resultado.data;
  } else if (convite.plano_id) {
    assinatura = await contratarPlano({
      geradorId: usuario.id,
      planoId: convite.plano_id,
      ciclo: convite.ciclo_assinatura ?? "MENSAL",
      diasTeste: Number(convite.dias_teste ?? 45),
      formaPagamento: "UNDEFINED",
      observacoes: "Plano atribuído automaticamente pelo convite administrativo.",
    }, String(convite.gestor_id));
  }
    if (!adesaoAssinaturaId) await concluirConviteGerador(convite, usuario.id);
  let emailEnviado = false;
  try {
    emailEnviado = await enviarEmailTransacional({
      empresaId: input.empresa_id,
      destinatario: input.email.trim().toLowerCase(),
      assunto: "Confirmação de cadastro — Andrade Energy",
      html: `<div style="font-family:Arial,sans-serif;color:#252925;line-height:1.6"><h2 style="color:#39804a">Sua conta foi criada</h2><p>Olá, <strong>${input.nome.trim()}</strong>.</p><p>Seu cadastro na Andrade Energy foi concluído e o acesso já está disponível.</p><p>Use seu e-mail e a senha cadastrada para entrar no aplicativo.</p><p style="color:#6b706b;font-size:13px">Se você não realizou este cadastro, entre em contato com a Andrade Energy.</p></div>`,
    });
  } catch {
    emailEnviado = false;
  }
  return { message: "Conta criada com sucesso.", emailEnviado, assinatura };
}

export async function iniciarTesteGerador(input: { nome: string; cpf: string; email: string; senha: string; telefone?: string }) {
  const cpf = cpfLimpo(input?.cpf);
  if (cpf.length !== 11) throw new Error("Informe um CPF válido para iniciar o teste.");

  const { data: usuarios, error: usuariosError } = await supabase
    .from("usuarios")
    .select("id,cpf,perfil,ativo");
  if (usuariosError) throw usuariosError;
  const idsMesmoCpf = (usuarios ?? [])
    .filter((item: any) => ["GESTOR", "ADMIN"].includes(item.perfil) && cpfLimpo(item.cpf) === cpf)
    .map((item: any) => item.id);
  if (idsMesmoCpf.length) {
    const { data: testes, error: testesError } = await supabase
      .from("assinaturas_geradores")
      .select("id")
      .in("gerador_id", idsMesmoCpf)
      .not("fim_teste_em", "is", null)
      .limit(1);
    if (testesError) throw testesError;
    if (testes?.length) throw new Error("Este CPF já utilizou o teste gratuito. Entre na conta existente para escolher um plano.");
    throw new Error("Este CPF já possui uma conta de Gerador. Entre com seu e-mail e senha para continuar.");
  }

  const { data: plano, error: planoError } = await supabase
    .from("planos_geradores")
    .select("*")
    .eq("ativo", true)
    .order("valor_mensal", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (planoError) throw planoError;
  if (!plano) throw new Error("Nenhum plano está disponível para o teste neste momento.");

  // O cadastro público de teste não vem de um convite administrativo.
  // cadastrarConta exige convite; usá-lo aqui inviabilizava todo o fluxo.
  const nome = String(input.nome ?? "").trim();
  const email = emailNormalizado(input.email);
  if (!nomePessoaValido(nome)) throw new Error("Informe nome e sobrenome válidos.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Informe um e-mail válido.");
  if (String(input.senha ?? "").length < 6) throw new Error("A senha deve ter pelo menos 6 caracteres.");
  const slugBase = nome.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "gerador";
  const { data: empresa, error: empresaError } = await supabase.from("empresas").insert({
    slug: `${slugBase}-${gerarToken().slice(0, 8).toLowerCase()}`,
    nome,
    documento: cpf,
    email_suporte: email,
    empresa_proprietaria: false,
    identidade_personalizada: false,
    ativo: true,
  }).select("id").single();
  if (empresaError || !empresa) throw empresaError ?? new Error("Não foi possível criar a operação do gerador.");
  let usuario: any;
  try {
    usuario = await criarConta({ nome, cpf, email, senha: input.senha, tipo: "GERADOR", empresa_id: empresa.id });
  } catch (error) {
    await supabase.from("empresas").delete().eq("id", empresa.id);
    throw error;
  }

  if (input.telefone) {
    const telefone = telefoneNormalizado(input.telefone);
    const { error } = await supabase.from("usuarios").update({ telefone }).eq("id", usuario.id);
    if (error) throw error;
    usuario.telefone = telefone;
  }

  const assinatura = await contratarPlano({
    geradorId: usuario.id,
    planoId: plano.id,
    ciclo: "MENSAL",
    formaPagamento: "UNDEFINED",
    diasTeste: 45,
    inicioEm: new Date().toISOString().slice(0, 10),
    observacoes: "Teste gratuito iniciado pelo cadastro público do portal.",
  }, usuario.id);
  const sessao = await autenticar(emailNormalizado(input.email), String(input.senha), "GERADOR");
  const emailEnviado = await enviarEmailTransacional({
    empresaId: empresa.id,
    destinatario: email,
    assunto: "Teste gratuito iniciado — Andrade Energy",
    html: `<p>Olá, <strong>${escaparHtml(nome)}</strong>.</p><p>Seu acesso ao teste do aplicativo Gerador foi criado. Entre com seu e-mail e a senha cadastrada.</p>`,
  }).catch(() => false);

  return {
    ...sessao,
    message: "Conta de teste criada com sucesso.",
    emailEnviado,
    assinatura,
    downloadUrl: String(process.env.APP_GERADOR_DOWNLOAD_URL ?? "https://www.andradeenergy.com.br/downloads/andrade-energy-gerador.apk"),
  };
}

export {
  buscarUsuario,
  listarUsuarios
};

