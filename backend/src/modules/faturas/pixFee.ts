export function cents(n: unknown) {
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0 ||
      !Number.isSafeInteger(Math.round(n*100)) || Math.abs(n*100-Math.round(n*100)) > 1e-6)
    throw Error("invalid money");
  return Math.round(n*100);
}

// A franquia mensal é compartilhada. Não garante gratuidade no dia do repasse.
export function quotedPixFee(fees: any, now = Date.now()): number | null {
  const transfer = fees?.transfer;
  const pix = transfer?.pix;
  if (pix?.feeValue == null) return null;
  const standard = cents(pix.feeValue);
  if (standard === 0) return 0;
  if (pix.discountValue != null) {
    const expires = Date.parse(pix.expirationDate);
    if (!Number.isFinite(expires) || !Number.isFinite(now) || expires >= now)
      return null;
  }
  if (pix.consideredInMonthlyTransfersWithoutFee === false ||
      (pix.consideredInMonthlyTransfersWithoutFee === true && transfer.monthlyTransfersWithoutFee === 0))
    return standard;
  return null;
}

// Só uma transferência concluída e vinculada confirma a tarifa final, inclusive zero.
export function settledPixFee(row:{id:string;asaas_transfer_id:string;valor:number}, transfer:any) {
  if (!row.id || !row.asaas_transfer_id || transfer?.id !== row.asaas_transfer_id ||
      transfer.externalReference !== row.id || transfer.operationType !== "PIX" ||
      transfer.status !== "DONE" || transfer.transferFee == null ||
      cents(row.valor) <= 0 || cents(transfer.value) !== cents(row.valor)) return null;
  return cents(transfer.transferFee);
}
