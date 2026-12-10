import { Router } from "express";
import { supabase } from "../../config/supabase";
import { exigirGestor } from "../../middlewares/auth.middleware";
import { empresaIdDaRequisicao, exigirUsinaDaSessaoOuGestor } from "../../utils/empresaScope";
import { podeUsarCofreNativo } from "../usinas/cemigNative.policy";

const router = Router();
const campos = "id,unidade_id,estado,protocolo,criado_em,confirmado_em,situacoes";
const situacoesPermitidas = new Set(["ARVORE_CAIDA", "TRANSFORMADOR_CHAVE_ABERTA", "NAO_SEI_INFORMAR"]);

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

export default router;
