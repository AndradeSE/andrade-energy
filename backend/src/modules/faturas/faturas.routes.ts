import {supabase} from "../../config/supabase";
import {chooseOnce} from "./paymentChoice";
import {exigirContratoAssinadoDaUc} from "../contratos/contratoUc.service";
import {testCardInvoice} from './cardSandbox';
import { consultarEncargosBoleto } from "./encargosBoleto.service";
import { empresaIdDaRequisicao } from "../../utils/empresaScope";
import { visualizarPaginaFatura } from "./visualizacaoFatura";
import { Router } from "express";
import { upload } from "../../config/multer";

import {
  importarFaturaController,
  analisarFaturaController,
  detalharFaturaController,
  listarFaturasController,
  excluirFaturaController,
  registrarBaixaFaturaController,
  confirmarFaturaRascunhoController,
  regenerarDocumentosFaturaController,
  criarFaturaManualController,
  obterRelatorioCalculoFaturaController,
} from "./faturas.controller";
import { exigirAutenticacao, exigirGestor } from "../../middlewares/auth.middleware";
import { exigirContratoDaUc } from "../../middlewares/contratoAcesso.middleware";

const router = Router();

router.use(exigirAutenticacao);
router.post("/:id/escolher-pix-boleto", exigirContratoDaUc, async(req,res)=>{
  res.set("Cache-Control","no-store");
  const user=(req as any).usuario;
  if(user?.perfil!=="LEITURA" || !user.cliente_id) return res.sendStatus(403);
  try {
    const empresa=empresaIdDaRequisicao(req);
    const {data:f}=await supabase.from("faturas").select("*,cobrancas(status,pago_em)")
      .eq("empresa_id",empresa).eq("cliente_id",user.cliente_id).eq("id",req.params.id)
      .maybeSingle().throwOnError();
    if(!f) return res.sendStatus(404);
    if(testCardInvoice(f.id)) return res.sendStatus(409);
    await exigirContratoAssinadoDaUc(f.unidade_consumidora_id,empresa);
    if(!await chooseOnce(f,"PIX_BOLETO")) return res.sendStatus(409);
    // A consulta seguinte emite pelos caminhos já usados no PDF e na tela.
    return res.json({method:"PIX_BOLETO"});
  } catch {return res.sendStatus(503);}
});
if (testCardInvoice(process.env.ASAAS_TEST_INVOICE ?? "")) {
  router.post('/:id/cartao-teste', exigirContratoDaUc, async (req,res,next) => {
    try {
      const {cardPreview} = await import("./cardPreview.js");
      await cardPreview(req,res);
    } catch (error) { next(error); }
  });
}

router.get(
  "/",
  exigirContratoDaUc,
  listarFaturasController
);

router.post(
  "/analisar",
  exigirGestor,
  upload.single("arquivo"),
  analisarFaturaController
);

router.get("/:id/visualizacao", exigirContratoDaUc, (req, res) => {
  void visualizarPaginaFatura(req, res).catch(() => { res.status(503).json({ message: "Não foi possível consultar a fatura." }); });
});
router.get("/:id/relatorio-calculo", exigirContratoDaUc, obterRelatorioCalculoFaturaController);
router.get("/:id/encargos-boleto", exigirContratoDaUc, async (req, res) => {
  try {
    return res.json(await consultarEncargosBoleto(req.params.id, empresaIdDaRequisicao(req)));
  } catch {
    return res.status(503).json({ message: "Não foi possível confirmar os encargos desse boleto." });
  }
});
router.get("/:id", exigirContratoDaUc, detalharFaturaController);
router.delete("/:id", exigirGestor, excluirFaturaController);
router.post("/:id/baixa", exigirGestor, registrarBaixaFaturaController);
router.post("/:id/confirmar", exigirGestor, confirmarFaturaRascunhoController);
router.post("/:id/regenerar-documentos", exigirGestor, regenerarDocumentosFaturaController);
router.post("/manual/criar", exigirGestor, criarFaturaManualController);

router.post(
  "/importar",
  exigirGestor,
  upload.single("arquivo"),
  importarFaturaController
);

export default router;
