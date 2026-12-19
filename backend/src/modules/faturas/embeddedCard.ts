import {checkSettlement, simulateAdvance} from "./cardSettlement";
import { supabase } from "../../config/supabase";
import { asaasRequest } from "../asaas/asaas.client";
import { reconcileTestCard, testCardInvoice } from "./cardSandbox";

// Only public Asaas fixtures. Never take a PAN, CVV or holder details from the client.
const fixtures = { visa: "4539656048392220", mastercard: "5263837253278275" };

type Offer = { count: number; total: number; base: number };
export function pendingFirst(
  rows: any[],
  offer: Offer,
  customer: string,
  ref: string,
) {
  if (!Array.isArray(rows) || rows.length !== offer.count || !rows.length)
    return;
  const sorted = [...rows].sort(
    (a, b) => a.installmentNumber - b.installmentNumber,
  );
  const first = sorted[0];
  if (new Set(rows.map((p) => p.id)).size !== rows.length) return;
  if (
    sorted.some(
      (p, i) =>
        !/^pay_[a-z0-9_]+$/i.test(p.id) ||
        p.deleted ||
        p.status !== "PENDING" ||
        p.billingType !== "CREDIT_CARD" ||
        p.customer !== customer ||
        p.externalReference !== ref ||
        !(p.value > 0) ||
        (offer.count === 1
          ? !!p.installment
          : !first.installment ||
            p.installment !== first.installment ||
            p.installmentNumber !== i + 1),
    )
  )
    return;
  if (rows.reduce((s, p) => s + Math.round(p.value * 100), 0) !== offer.total)
    return;
  return first.id as string;
}

export async function payTestCard(id: string, offer: Offer, brand: string) {
  if (!testCardInvoice(id) || (brand !== "visa" && brand !== "mastercard"))
    throw Error("sandbox");
  const customer = process.env.ASAAS_TEST_CUSTOMER!;
  const reference = "sandbox-card-" + id + ":" + offer.count;
  const group = await asaasRequest<any>(
    "/payments?limit=100&externalReference=" + encodeURIComponent(reference),
  );
  const first =
    !group.hasMore &&
    group.totalCount === offer.count &&
    pendingFirst(group.data, offer, customer, reference);
  if (!first) return await reconcileTestCard(id);
  const advance = await simulateAdvance(first,offer.count===1 ? undefined : group.data[0].installment);
  if (checkSettlement(group.data,advance,offer.base)!=="matched")
    throw Error("settlement mismatch");
  // Compare-and-set across replicas. Never retry a charge on an ambiguous response.
  const { data: lock } = await supabase
    .from("asaas_cobrancas")
    .update({ status: "PROCESSING" })
    .eq("fatura_id", id)
    .eq("asaas_customer_id", customer)
    .eq("asaas_payment_id", reference)
    .eq("status", "PENDING")
    .eq("valor", offer.total / 100)
    .eq("valor_liquido", offer.base / 100)
    .select("id")
    .maybeSingle()
    .throwOnError();
  if (!lock) return await reconcileTestCard(id);
  // Preserve o valor antes da antecipação para conciliar o grupo confirmado.
  const advanceFee=Math.round(advance.fee*100);
  if (advanceFee>0) {
    await supabase.from("asaas_eventos").insert({
      evento_id:"quote:"+lock.id, tipo:"SANDBOX_CARD_QUOTE",
      payload:{reference,base:offer.base,total:offer.total,advanceFee,
        installment:group.data[0].installment??null,first}
    }).throwOnError();
  }
  try {
    const name = "Cliente Teste";
    await asaasRequest("/payments/" + first + "/payWithCreditCard", {
      method: "POST",
      signal: AbortSignal.timeout(35000),
      body: JSON.stringify({
        creditCard: {
          holderName: name,
          number: fixtures[brand],
          expiryMonth: "12",
          expiryYear: "2031",
          ccv: "123",
        },
        creditCardHolderInfo: {
          name,
          email: "teste@example.com",
          cpfCnpj: "12345678909",
          postalCode: "01310100",
          addressNumber: "100",
          phone: "11999999999",
        },
      }),
    });
  } catch {
    // Reconcile directly with the provider, never expose a payment error payload.
  }
  return await reconcileTestCard(id);
}
