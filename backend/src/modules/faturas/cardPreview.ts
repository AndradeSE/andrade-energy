import { Request, Response } from "express";
import { supabase } from "../../config/supabase";
import { empresaIdDaRequisicao } from "../../utils/empresaScope";
import { asaasRequest } from "../asaas/asaas.client";
import { pagamentoDiretoCemig } from "./pagamentoCemig.policy";
import { quote } from "./cardQuote";

import { testCardInvoice } from "./cardSandbox";
import { exigirContratoAssinadoDaUc } from "../contratos/contratoUc.service";
const locks = new Set<string>();
export async function cardPreview(req: Request, res: Response) {
  const user = (req as any).usuario;
  const customer = process.env.ASAAS_TEST_CUSTOMER;
  if (!process.env.ASAAS_API_KEY?.startsWith("$aact_hmlg_") || !customer)
    return res.status(503).json({ message: "Cartão de teste indisponível" });
  if (user?.perfil !== "LEITURA" || !user.cliente_id)
    return res.sendStatus(403);
  const id = String(req.params.id),
    count = req.body?.count;
  if (!Number.isInteger(count) || count < 1 || count > 12)
    return res.sendStatus(400);
  if (locks.has(id)) return res.sendStatus(409);
  locks.add(id);
  try {
    const { data: r, error } = await supabase
      .from("faturas")
      .select("*,cobrancas(status,pago_em)")
      .eq("empresa_id", empresaIdDaRequisicao(req))
      .eq("cliente_id", user.cliente_id)
      .eq("id", id)
      .maybeSingle();
    const today = new Date().toLocaleDateString("sv-SE", {
      timeZone: "America/Sao_Paulo",
    });
    if (
      error ||
      !r ||
      !r.vencimento ||
      r.vencimento < today ||
      r.pago_em ||
      r.data_pagamento ||
      r.somente_conta_cemig ||
      pagamentoDiretoCemig(r) ||
      !/^(ABERTA|ABERTO|EM_ABERTO|PENDENTE|EMITIDA|PENDING|ENVIADA)$/i.test(
        r.status,
      ) ||
      [r.cobrancas]
        .flat()
        .some(
          (x) =>
            x &&
            (x.pago_em ||
              /PAG[AO]|RECEBID|CONFIRMED|RECEIVED|PAID/.test(x.status)),
        )
    )
      return res.sendStatus(409);
    const price = await quote(
      Math.round(Number(r.valor_total_unificado ?? r.valor_total) * 100),
      count,
      async (total, n) => {
        const simulation = await asaasRequest<any>("/payments/simulate", {
          method: "POST",
          body: JSON.stringify({
            value: total / 100,
            installmentCount: n,
            billingTypes: ["CREDIT_CARD"],
          }),
        });
        return Math.round(Number(simulation.creditCard?.netValue) * 100);
      },
    );
    if (req.body.confirmTotal === undefined) return res.json(price);
    if (req.body.confirmTotal !== price.total) return res.sendStatus(409);
    if (!testCardInvoice(id) || r.codigo_pix || r.linha_digitavel || r.pdf_boleto_url ||
        !["ABERTA","PENDENTE"].includes(r.status)) return res.sendStatus(409);
    await exigirContratoAssinadoDaUc(r.unidade_consumidora_id, r.empresa_id);
    const ref = "sandbox-card-" + id + ":" + count;
    const {data: prior} = await supabase.from("asaas_cobrancas").select("*")
      .eq("fatura_id", id).maybeSingle().throwOnError();
    if (prior) {
      if (prior.asaas_payment_id !== ref || prior.asaas_customer_id !== customer ||
          Math.round(prior.valor*100) !== price.total || prior.status !== "PENDING" ||
          !prior.invoice_url || new URL(prior.invoice_url).origin !== "https://sandbox.asaas.com")
        return res.sendStatus(409);
      return res.json({url:prior.invoice_url});
    }
    for (const oldRef of [id, "sandbox-card-" + id]) {
      const old = await asaasRequest<any>("/payments?externalReference=" + encodeURIComponent(oldRef));
      if (old.totalCount !== 0) return res.sendStatus(409);
    }
    const existing = await asaasRequest<any>(
      "/payments?externalReference=" + encodeURIComponent(ref),
    );
    if (existing.totalCount !== 0)
      return res
        .status(409)
        .json({ message: "Já existe uma simulação para esta fatura." });
    // A restrição UNIQUE(fatura_id) vale entre instâncias. Em timeout,
    // mantenha a reserva até conferir o resultado no provedor.
    const {error: reserved} = await supabase.from("asaas_cobrancas").insert({
      fatura_id:id, empresa_id:r.empresa_id, asaas_customer_id:customer, asaas_payment_id:ref,
      status:"PENDING", valor:price.total/100, valor_liquido:price.base/100
    });
    if (reserved) return res.sendStatus(reserved.code === "23505" ? 409 : 503);
    const result = await asaasRequest<any>("/payments", {
      method: "POST",
      body: JSON.stringify({
        customer,
        billingType: "CREDIT_CARD",
        externalReference: ref,
        dueDate: r.vencimento,
        description: "TESTE sem valor financeiro",
        ...(count === 1
          ? { value: price.total / 100 }
          : { totalValue: price.total / 100, installmentCount: count }),
      }),
    });
    const link = new URL(result.invoiceUrl);
    if (link.origin !== "https://sandbox.asaas.com") throw Error("url");
    await supabase.from("asaas_cobrancas").update({invoice_url:link.href})
      .eq("fatura_id",id).eq("asaas_payment_id",ref).throwOnError();
    return res.json({ url: link.href });
  } catch {
    return res
      .status(502)
      .json({ message: "Não foi possível validar a simulação no Asaas." });
  } finally {
    locks.delete(id);
  }
}
