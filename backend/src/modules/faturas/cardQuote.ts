export async function quote(
  base: number,
  count: number,
  simulate: (total: number, count: number) => Promise<number>,
) {
  if (
    !Number.isSafeInteger(base) ||
    base < 1 ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > 12
  )
    throw Error("invalid");
  let total = base;
  for (let step = 0; step < 7; step++) {
    const net = await simulate(total, count);
    if (!Number.isSafeInteger(net) || net < 1 || net > total)
      throw Error("net");
    if (net === base) return { base, count, total, fee: total - base };
    total += base - net;
    if (total < base || total > base * 1.5) break;
  }
  throw Error("quote");
}

/** Valores em centavos. O líquido do cartão já desconta a adquirência.
 * A simulação deve informar apenas os custos adicionais, sem duplicá-los. */
export async function quoteForSettlement(
  base: number,
  count: number,
  simulate: (total: number, count: number) => Promise<{
    cardNet: number;
    advanceFee: number;
    transferFee: number;
  }>,
) {
  let cardFee = 0, advanceFee = 0, transferFee = 0;
  const offer = await quote(base, count, async (total, n) => {
    const fees = await simulate(total, n);
    if (![fees.cardNet, fees.advanceFee, fees.transferFee].every(
      v => Number.isSafeInteger(v) && v >= 0 && v <= total
    )) throw Error("incomplete settlement quote");
    cardFee = total - fees.cardNet;
    advanceFee = fees.advanceFee;
    transferFee = fees.transferFee;
    return fees.cardNet - advanceFee - transferFee;
  });
  return { ...offer, cardFee, advanceFee, transferFee };
}

/** Uma recusa de antecipação não estorna uma compra confirmada.
 * O repasse exige conciliação do saldo efetivamente disponível. */
export function settlementPlan(
  purchase: "pending" | "confirmed" | "reversed",
  advance: "pending" | "approved" | "denied",
) {
  if (purchase !== "confirmed" || advance === "pending")
    return { mode: "hold", notifyGenerator: false };
  if (advance === "denied")
    return { mode: "reconcile-installments", notifyGenerator: true };
  if (advance === "approved")
    return { mode: "reconcile-full", notifyGenerator: false };
  return { mode: "hold", notifyGenerator: false };
}
