import { Router } from "express";
import { upload } from "../../config/multer";

import {
  atualizarUsinaController,
  buscarUsinaController,
  criarUsinaController,
  dashboardUsinaController,
  excluirUsinaController,
  listarUsinasController,
  migrarUnidadesDaUsinaController,
  importarFaturaGeradoraController,
  importarProducaoPelaUcController,
  alocarUnidadeController,
  consultarAlocacaoController,
  cadastrarIntegracaoInversorController,
  excluirIntegracaoInversorController,
  listarIntegracoesInversoresController,
} from "./usinas.controller";
import { exigirAutenticacao, exigirGestor, exigirSuperAdministradorAndrade } from "../../middlewares/auth.middleware";
import { iniciarCemigSimulacao, consultarCemigSimulacao } from './cemigCloud.service';
import {lerAcessoCemigNativo,statusAcessoCemig} from './cemigCredential.service';
import {envelopeAcessoNativo} from './cemigNative.envelope';
import {iniciarCaptchaNativo,consultarCaptchaNativo} from './cemigNative.captcha';
import {configurarFilaNativa,listarFilaNativa,reivindicarEnvioNativo,atualizarEnvioNativo,prepararTesteFila} from './rateioEnvioNativo.service';
import { exigirUsinaDaSessaoOuGestor } from "../../utils/empresaScope";
import { exigirCapacidadeDoPlano } from "../../middlewares/limitesPlano.middleware";
import { empresaIdDaRequisicao } from "../../utils/empresaScope";
import { cadastrarUnidadeOperacional } from "./unidadeOperacional.service";
import { consultarClimaDoEndereco } from "./clima.service";
import { supabase } from "../../config/supabase";
import { obterSaldoAncora } from "./saldoAncora.service";
import { apiRateLimit } from "../../config/distributedRateLimit";
import { prepararPlanilhaRateio, enviarPlanilhaAoGerador } from "./rateioMensal.service";
import { permissaoComercial } from "../comercial/permissoesComerciais";
import {notificarRateioGerado,obterConfiguracaoRateio,salvarConfiguracaoRateio,buscarRateioAutomatico,prepararRateioAutorizado} from "./rateioAutomatico.service";

const router = Router();
import { consultarTributosCemig } from './tributosCemig.service';

function acessoOperacao(usuario:any) {
  const papel=String(usuario?.papel_empresa??"");
  return !((papel==="COLABORADOR_GERADOR"&&usuario?.permissoes?.operacao!==true)||(papel==="COLABORADOR_COMERCIAL"&&!permissaoComercial(usuario,"gerador_operacao")));
}

router.use(exigirAutenticacao);
router.get('/tributos-cemig',async(req,res)=>{
 const referencia=String(req.query.referencia??new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'}).slice(0,7));
 if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(referencia))return res.status(400).json({message:'Competência inválida.'});
 try{return res.json(await consultarTributosCemig(referencia));}
 catch{return res.status(502).json({message:'Não foi possível obter os impostos da Cemig. Nenhuma alíquota foi presumida.'});}
});
router.get('/tarifas-cemig',async(_req,res)=>{
 try{
  const resposta=await fetch('https://www.cemig.com.br/valores-e-tarifas/tarifas-vigentes/',{signal:AbortSignal.timeout(15000)});
  if(!resposta.ok)throw new Error('Fonte indisponível');
  const html=await resposta.text();
  res.setHeader('Cache-Control','private, max-age=300');
  return res.json({html,fonte:'https://www.cemig.com.br/valores-e-tarifas/tarifas-vigentes/',consultadoEm:new Date().toISOString()});
 }catch{return res.status(502).json({message:'A Cemig não respondeu à consulta de tarifas. Tente novamente ou informe manualmente.'});}
});
router.post('/:id/cemig-fila/diagnostico',exigirGestor,exigirSuperAdministradorAndrade,async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 try{return res.json(await prepararTesteFila(req.params.id,empresaIdDaRequisicao(req),(req as any).usuario.id,req.body));}
 catch{return res.status(400).json({message:'A cópia técnica não corresponde aos dados autorizados.'});}
});
router.put('/:id/cemig-fila',exigirGestor,exigirSuperAdministradorAndrade,async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 try{return res.json(await configurarFilaNativa(req.params.id,empresaIdDaRequisicao(req),(req as any).usuario.id,req.body));}
 catch{return res.status(400).json({message:'Não foi possível alterar a fila de teste.'});}
});
router.get('/:id/cemig-fila',exigirGestor,exigirSuperAdministradorAndrade,async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 try{return res.json(await listarFilaNativa(req.params.id,empresaIdDaRequisicao(req),(req as any).usuario.id));}
 catch{return res.status(503).json({message:'Fila de teste indisponível.'});}
});
router.post('/:id/cemig-fila/:job/iniciar',exigirGestor,exigirSuperAdministradorAndrade,apiRateLimit('cemig-native-queue',{windowMs:60000,limit:3}),async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 try{return res.json(await reivindicarEnvioNativo(req.params.id,empresaIdDaRequisicao(req),(req as any).usuario.id,req.params.job));}
 catch{return res.status(409).json({message:'Envio reservado ou indisponível. Não repetir.'});}
});
router.post('/:id/cemig-fila/:job/estado',exigirGestor,exigirSuperAdministradorAndrade,async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 try{return res.json(await atualizarEnvioNativo(req.params.id,empresaIdDaRequisicao(req),(req as any).usuario.id,req.params.job,req.body));}
 catch{return res.status(409).json({message:'Estado não confirmado. Não repetir envio.'});}
});
router.get('/:id/cemig-acesso',exigirGestor,exigirSuperAdministradorAndrade,async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 try{return res.json(await statusAcessoCemig(req.params.id,empresaIdDaRequisicao(req),(req as any).usuario.id));}
 catch{return res.status(503).json({message:'Não foi possível consultar o acesso da Cemig em homologação.'});}
});
router.post('/:id/cemig-acesso/nativo/captcha',exigirGestor,exigirSuperAdministradorAndrade,apiRateLimit('cemig-native-captcha',{windowMs:60000,limit:2}),async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 try{return res.json(await iniciarCaptchaNativo(req.params.id,empresaIdDaRequisicao(req),(req as any).usuario.id,req.body));}
 catch(error){const message=error instanceof Error?error.message:'';const known=['Piloto nativo indisponível neste ambiente.','Acesso indisponível.','Autorize a verificação desta sessão.','Desafio fora do login oficial.','Desafio inválido.','Controle da verificação indisponível.','CapMonster não configurado.','Falha no provedor de verificação.'];const code=/^CAPMONSTER_[A-Z0-9_]{1,80}$/.test(message)?message:'ETAPA_'+known.indexOf(message);console.warn('CEMIG_NATIVE_CAPTCHA',code);return res.status(400).json({message:'A verificação automática não pôde continuar. Nenhuma tarefa será repetida automaticamente.'});}
});
router.get('/:id/cemig-acesso/nativo/captcha/:captcha',exigirGestor,exigirSuperAdministradorAndrade,async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 try{return res.json(await consultarCaptchaNativo(req.params.id,empresaIdDaRequisicao(req),(req as any).usuario.id,req.params.captcha));}
 catch{return res.status(400).json({message:'Verificação indisponível ou encerrada. Continue na mesma sessão.'});}
});
router.post('/:id/cemig-acesso/nativo',exigirGestor,exigirSuperAdministradorAndrade,apiRateLimit('cemig-native-vault',{windowMs:60000,limit:3}),async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 try{
  if(req.body?.autorizaLoginNativo!==true)throw new Error();
  const empresa=empresaIdDaRequisicao(req),usuario=(req as any).usuario.id;
  return res.json(envelopeAcessoNativo(await lerAcessoCemigNativo(req.params.id,empresa,usuario),{publicKey:req.body.publicKey,nonce:req.body.nonce,usina:req.params.id}));
 }catch{return res.status(400).json({message:'Não foi possível usar o acesso salvo nesta sessão nativa. Confira o cadastro no aplicativo.'});}
});
router.post('/:id/cemig-simulacoes',exigirGestor,exigirSuperAdministradorAndrade,apiRateLimit('cemig-cloud-start',{windowMs:60_000,limit:2}),async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 try{return res.status(202).json(await iniciarCemigSimulacao(req.params.id,empresaIdDaRequisicao(req),(req as any).usuario.id,req.body));}
 catch(e:any){return res.status(400).json({message:e.message});}
});
router.get('/:id/cemig-simulacoes/:simulacao',exigirGestor,exigirSuperAdministradorAndrade,async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 try{return res.json(await consultarCemigSimulacao(req.params.simulacao,req.params.id,empresaIdDaRequisicao(req),(req as any).usuario.id));}
 catch{return res.status(404).json({message:'Simulação indisponível para este acesso.'});}
});
router.post('/:id/cemig-simulacoes/:simulacao/:acao',exigirGestor,exigirSuperAdministradorAndrade,async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 if(!['continuar','cancelar','captcha'].includes(req.params.acao))return res.sendStatus(404);
 try{return res.json(await consultarCemigSimulacao(req.params.simulacao,req.params.id,empresaIdDaRequisicao(req),(req as any).usuario.id,req.params.acao as 'continuar'|'cancelar'|'captcha',req.body?.autorizaCapmonster===true));}
 catch{return res.status(400).json({message:'Não foi possível atualizar esta simulação.'});}
});
router.post("/:id/unidades", exigirGestor, async (req, res) => {
  if (String((req as any).usuario?.papel_empresa ?? "").startsWith("COLABORADOR_") && (req as any).usuario?.permissoes?.unidades === false) {
    return res.status(403).json({ message: "Seu acesso às unidades não foi liberado pelo titular." });
  }
  try { return res.status(201).json(await cadastrarUnidadeOperacional(req.params.id, req.body, empresaIdDaRequisicao(req))); }
  catch (error: any) { return res.status(400).json({ message: error.message }); }
});

router.get("/", exigirGestor, listarUsinasController);
router.post("/importar-producao-pdf", exigirGestor, upload.single("arquivo"), importarProducaoPelaUcController);

router.get("/:id", exigirUsinaDaSessaoOuGestor(), buscarUsinaController);
router.get("/:id/clima", exigirUsinaDaSessaoOuGestor(), apiRateLimit("usinas-routes-10", { windowMs: 60_000, limit: 60, standardHeaders: "draft-8", legacyHeaders: false }), async (req, res) => {
  try {
    const { data, error } = await supabase.from("usinas").select("endereco")
      .eq("id", req.params.id).eq("empresa_id", empresaIdDaRequisicao(req)).maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ message: "Usina não encontrada." });
    res.setHeader("Cache-Control", "private, no-store");
    return res.json(await consultarClimaDoEndereco(data.endereco));
  } catch { return res.status(503).json({ disponivel: false, motivo: "Clima temporariamente indisponível." }); }
});

router.get("/:id/dashboard", exigirUsinaDaSessaoOuGestor(), dashboardUsinaController);
router.get("/:id/alocacao", exigirGestor, consultarAlocacaoController);
router.get("/:id/rateio-configuracao",exigirGestor,async(req,res)=>{
  if(!acessoOperacao((req as any).usuario))return res.status(403).json({message:"Acesso à operação não autorizado."});
  try{return res.json(await obterConfiguracaoRateio(req.params.id,empresaIdDaRequisicao(req),typeof req.query.competencia==="string"?req.query.competencia:undefined));}catch{return res.status(503).json({message:"Configuração do rateio automático indisponível. Tente novamente."});}
});
router.get("/:id/saldo-ancora",exigirGestor,async(req,res)=>{
  if(!acessoOperacao((req as any).usuario))return res.status(403).json({message:"Acesso à operação não autorizado."});
  res.setHeader("Cache-Control","private, no-store");
  try{return res.json(await obterSaldoAncora(req.params.id,empresaIdDaRequisicao(req),String(req.query.uc??""),String(req.query.competencia??"")));}
  catch{return res.status(503).json({message:"Não foi possível consultar o saldo da âncora."});}
});
router.put("/:id/rateio-configuracao",exigirGestor,async(req,res)=>{
  if(!acessoOperacao((req as any).usuario))return res.status(403).json({message:"Acesso à operação não autorizado."});
  try{return res.json(await salvarConfiguracaoRateio(req.params.id,empresaIdDaRequisicao(req),req.body));}catch(error:any){return res.status(400).json({message:error.message});}
});
router.get("/:id/rateios-mensais/:competencia",exigirGestor,async(req,res)=>{
  if(!acessoOperacao((req as any).usuario))return res.status(403).json({message:"Acesso à operação não autorizado."});
  try{return res.json(await buscarRateioAutomatico(req.params.id,empresaIdDaRequisicao(req),req.params.competencia));}catch(error:any){return res.status(400).json({message:error.message});}
});
router.post("/:id/rateios-mensais/:competencia/preparar-envio", exigirGestor, exigirSuperAdministradorAndrade, apiRateLimit("rateio-preparar-envio", {windowMs:60_000, limit:5}), async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  try { return res.json(await prepararRateioAutorizado(req.params.id, empresaIdDaRequisicao(req), req.params.competencia)); }
  catch (error: any) { return res.status(400).json({message:error.message ?? "Não foi possível preparar a planilha."}); }
});
router.post("/:id/rateio-simulacao", exigirGestor, apiRateLimit("rateio-simulacao", { windowMs: 60_000, limit: 5 }), async (req, res) => {
  if (!acessoOperacao((req as any).usuario)) return res.status(403).json({ message: "Acesso à operação não autorizado." });
  res.setHeader("Cache-Control", "private, no-store");
  try {
    // Preview preparation does not create a monthly job, send email or notify users.
    const plano = await prepararPlanilhaRateio(req.params.id, empresaIdDaRequisicao(req), String(req.body?.competencia ?? ""), String(req.body?.ucAncora ?? ""), "", req.body?.numerosAtuaisConfirmados === true, req.body?.formatoCemig === true);
    return res.json({ ...plano, simulacao: true, emailEnviado: false, protocolado: false });
  } catch (error: any) { return res.status(400).json({ message: error.message }); }
});

router.post("/:id/rateio-mensal", exigirGestor, apiRateLimit("usinas-routes-11", { windowMs: 60_000, limit: 5 }), async (req, res) => {
  const usuario = (req as any).usuario;
  const papel = String(usuario?.papel_empresa ?? "");
  if ((papel === "COLABORADOR_GERADOR" && usuario?.permissoes?.operacao !== true)
    || (papel === "COLABORADOR_COMERCIAL" && !permissaoComercial(usuario,"gerador_operacao"))) {
    return res.status(403).json({message:"Seu acesso à operação não foi liberado pelo titular."});
  }
  try {
    const empresaId = empresaIdDaRequisicao(req);
    const plano = await prepararPlanilhaRateio(req.params.id,empresaId,String(req.body?.competencia ?? ""),String(req.body?.ucAncora ?? ""),String(req.body?.documentoAncora ?? ""),req.body?.numerosAtuaisConfirmados === true,req.body?.formatoCemig === true);
    await notificarRateioGerado(req.params.id,empresaId,plano).catch(()=>console.error("Não foi possível notificar o rateio manual."));
    res.setHeader("Cache-Control","private, no-store");
    const email = req.body?.enviarEmail === true ? await enviarPlanilhaAoGerador(req.params.id,empresaId,plano,usuario) : {enviado:false};
    return res.json({...plano,emailEnviado:email.enviado});
  } catch (error: any) { return res.status(400).json({message:error.message}); }
});

router.get("/:id/inversores", exigirAutenticacao, exigirGestor, listarIntegracoesInversoresController);
router.post("/:id/inversores", exigirAutenticacao, exigirGestor, cadastrarIntegracaoInversorController);
router.delete("/:id/inversores/:integracaoId", exigirAutenticacao, exigirGestor, excluirIntegracaoInversorController);

router.post("/:id/importar-fatura", exigirGestor, upload.single("arquivo"), importarFaturaGeradoraController);
router.post("/:id/alocar-unidade", exigirGestor, alocarUnidadeController);
router.post("/:id/migrar-unidades", exigirGestor, migrarUnidadesDaUsinaController);

router.post("/", exigirGestor, exigirCapacidadeDoPlano("usinas"), criarUsinaController);

router.put("/:id", exigirGestor, atualizarUsinaController);

router.delete("/:id", exigirGestor, excluirUsinaController);

export default router;
