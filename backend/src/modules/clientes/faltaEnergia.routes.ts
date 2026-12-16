import { notificarFaltaEnergia } from "./faltaEnergiaNotificacao";
import { Router } from "express";
import { supabase } from "../../config/supabase";
import { exigirGestor } from "../../middlewares/auth.middleware";
import { empresaIdDaRequisicao, exigirUsinaDaSessaoOuGestor } from "../../utils/empresaScope";
import { podeUsarCofreNativo } from "../usinas/cemigNative.policy";

const router = Router();
const campos = "id,unidade_id,estado,protocolo,criado_em,confirmado_em,situacoes";
const situacoesPermitidas = new Set(["ARVORE_CAIDA", "TRANSFORMADOR_CHAVE_ABERTA", "NAO_SEI_INFORMAR"]);

router.use(["/minhas-unidades/:unidadeId/falta-energia", "/falta-energia/usinas"], (_req, res, next) => {
  if (process.env.CEMIG_FALTA_ENERGIA_HABILITADA === "true") return next();
  res.setHeader("Cache-Control", "private, no-store");
  return res.status(503).json({ message: "Atendimento de falta de energia indisponível." });
});

router.use("/minhas-unidades/:unidadeId/falta-energia", async (req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  const clienteId = (req as any).usuario?.cliente_id;
  if (!clienteId) return res.status(403).json({ message: "Disponível para o cliente da unidade." });

  const { data, error } = await supabase.from("unidades_consumidoras")
    .select("id,cliente_id,empresa_id,usina_id,usinas!inner(titularidade_ucs_recebedoras)")
    .eq("id", req.params.unidadeId)
    .eq("empresa_id", empresaIdDaRequisicao(req))
    .eq("cliente_id", clienteId)
    .eq("status", "ATIVA")
    .neq("tipo", "GERADORA")
    .ilike("distribuidora", "%CEMIG%")
    .eq("usinas.titularidade_ucs_recebedoras", "GERADOR")
    .maybeSingle();
  if (error) return res.status(503).json({ message: "Não foi possível conferir a unidade." });
  if (!data) return res.status(404).json({ message: "Serviço indisponível para esta unidade." });
  res.locals.unidadeFaltaEnergia = data;
  next();
});

router.get("/minhas-unidades/:unidadeId/falta-energia", async (_req, res) => {
  const unidade = res.locals.unidadeFaltaEnergia;
  const { data, error } = await supabase.from("chamados_falta_energia").select(campos)
    .eq("empresa_id", unidade.empresa_id).eq("cliente_id", unidade.cliente_id)
    .eq("unidade_id", unidade.id).order("criado_em", { ascending: false }).limit(20);
  if (error) return res.status(503).json({ message: "Não foi possível consultar os chamados." });
  return res.json({ habilitado: process.env.CEMIG_FALTA_ENERGIA_HABILITADA === "true", chamados: data });
});

router.post("/minhas-unidades/:unidadeId/falta-energia", async (req, res) => {
  if (process.env.CEMIG_FALTA_ENERGIA_HABILITADA !== "true") {
    return res.status(503).json({ message: "Registro de falta de energia indisponível." });
  }
  const telefone = typeof req.body?.telefone === "string" ? req.body.telefone : "";
  const descricao = typeof req.body?.descricao === "string" ? req.body.descricao.trim() : "";
  const situacoes = req.body?.situacoes;
  if (!/^[1-9][0-9]9[0-9]{8}$/.test(telefone) || !descricao || descricao.length > 1000 ||
      !Array.isArray(situacoes) || !situacoes.length || situacoes.length > 2 ||
      new Set(situacoes).size !== situacoes.length ||
      situacoes.some(item => typeof item !== "string" || !situacoesPermitidas.has(item)) ||
      (situacoes.includes("NAO_SEI_INFORMAR") && situacoes.length !== 1)) {
    return res.status(400).json({ message: "Informe um celular com DDD, descreva o problema e selecione o que observou." });
  }
  const { id, cliente_id, empresa_id, usina_id } = res.locals.unidadeFaltaEnergia;
  const { data, error } = await supabase.from("chamados_falta_energia")
    .insert({ unidade_id: id, cliente_id, empresa_id, usina_id, telefone, descricao, situacoes })
    .select(campos).single();
  if (error?.code === "23505") return res.status(409).json({ message: "Já existe um chamado em aberto para esta UC." });
  if (error) return res.status(503).json({ message: "Não foi possível registrar o chamado." });
  await notificarFaltaEnergia(empresa_id, data.id, usina_id);
  return res.status(202).json(data);
});

router.get("/falta-energia/usinas/:id", exigirGestor, exigirUsinaDaSessaoOuGestor(), async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  if (!podeUsarCofreNativo((req as any).usuario)) {
    return res.status(403).json({ message: "Disponível ao titular ou administrador." });
  }
  const { data, error } = await supabase.from("chamados_falta_energia")
    .select(`${campos},unidades_consumidoras(numero)`)
    .eq("empresa_id", empresaIdDaRequisicao(req)).eq("usina_id", req.params.id)
    .order("criado_em", { ascending: false }).limit(50);
  if (error) return res.status(503).json({ message: "Não foi possível consultar os chamados." });
  return res.json(data);
});

router.post("/falta-energia/usinas/:id/reservar-proximo",
  exigirGestor, exigirUsinaDaSessaoOuGestor(), async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    if (!podeUsarCofreNativo((req as any).usuario)) {
      return res.status(403).json({ message: "Disponível ao titular ou administrador." });
    }
    if (process.env.CEMIG_FALTA_ENERGIA_HABILITADA !== "true") {
      return res.status(503).json({ message: "Envio de falta de energia indisponível." });
    }
    const { data, error } = await supabase.rpc("reservar_proximo_chamado_falta_energia", {
      p_empresa: empresaIdDaRequisicao(req),
      p_usina: req.params.id,
    }).select(`${campos},telefone,descricao,unidades_consumidoras(numero)`).maybeSingle();
    if (error) return res.status(503).json({ message: "Não foi possível reservar o próximo chamado." });
    if (!data) return res.status(204).send();
    return res.json(data);
  });

const rotaChamadoDaUsina = "/falta-energia/usinas/:id/chamados/:chamadoId";
router.use(rotaChamadoDaUsina, exigirGestor, exigirUsinaDaSessaoOuGestor(), (req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  if (!podeUsarCofreNativo((req as any).usuario)) {
    return res.status(403).json({ message: "Disponível ao titular ou administrador." });
  }
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(req.params.chamadoId)) {
    return res.status(400).json({ message: "Identificador de chamado inválido." });
  }
  next();
});

router.post(`${rotaChamadoDaUsina}/reservar`, async (req, res) => {
  if (process.env.CEMIG_FALTA_ENERGIA_HABILITADA !== "true") {
    return res.status(503).json({ message: "Envio de falta de energia indisponível." });
  }
  const { data, error } = await supabase.rpc("reservar_chamado_falta_energia", {
    p_empresa: empresaIdDaRequisicao(req),
    p_usina: req.params.id,
    p_chamado: req.params.chamadoId,
  }).select(`${campos},telefone,descricao,unidades_consumidoras(numero)`).maybeSingle();
  if (error) return res.status(503).json({ message: "Não foi possível reservar o chamado." });
  if (!data) return res.status(409).json({ message: "Chamado indisponível para envio." });
  return res.json(data);
});

router.put(`${rotaChamadoDaUsina}/protocolo`, async (req, res) => {
  const protocolo = typeof req.body?.protocolo === "string" ? req.body.protocolo.trim() : "";
  if (!/^[0-9][0-9./-]{0,119}$/.test(protocolo)) {
    return res.status(400).json({ message: "Informe o protocolo recebido da Cemig." });
  }
  const empresa = empresaIdDaRequisicao(req);
  const { data, error } = await supabase.from("chamados_falta_energia")
    .update({ estado: "CONFIRMADO", protocolo, confirmado_em: new Date().toISOString() })
    .eq("empresa_id", empresa).eq("usina_id", req.params.id).eq("id", req.params.chamadoId)
    .eq("estado", "EM_ENVIO").select(`${campos},cliente_id`).maybeSingle();
  if (error) return res.status(503).json({ message: "Não foi possível gravar o protocolo." });
  if (data) {
    const { cliente_id, ...registro } = data;
    if (cliente_id) await notificarFaltaEnergia(empresa, registro.id, req.params.id, cliente_id);
    return res.json(registro);
  }
  const repeticao = await supabase.from("chamados_falta_energia").select(campos)
    .eq("empresa_id", empresa).eq("usina_id", req.params.id).eq("id", req.params.chamadoId)
    .eq("estado", "CONFIRMADO").eq("protocolo", protocolo).maybeSingle();
  if (repeticao.error) return res.status(503).json({ message: "Não foi possível conferir o protocolo." });
  if (!repeticao.data) return res.status(409).json({ message: "Chamado indisponível para confirmar." });
  return res.json(repeticao.data);
});

export default router;
