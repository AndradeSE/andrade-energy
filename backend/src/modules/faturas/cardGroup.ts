export function validateCardGroup(
  payments: any[],
  expected: { customer: string; reference: string; count: number; total: number; base: number },
) {
  if (!Array.isArray(payments) || !payments.length || payments.length !== expected.count ||
      expected.count < 1 || expected.count > 12 || !Number.isInteger(expected.count)) return false;
  const ids = new Set(), numbers = new Set();
  let gross = 0, net = 0;
  for (const p of payments) {
    if (!p?.id || ids.has(p.id) || p.deleted || p.billingType !== "CREDIT_CARD" ||
        p.customer !== expected.customer || p.externalReference !== expected.reference ||
        !["RECEIVED", "CONFIRMED"].includes(p.status) || !(p.value > 0) || !(p.netValue > 0)) return false;
    if (expected.count > 1) {
      if (!p.installment || p.installment !== payments[0].installment ||
          !Number.isInteger(p.installmentNumber) || p.installmentNumber < 1 ||
          p.installmentNumber > expected.count || numbers.has(p.installmentNumber)) return false;
      numbers.add(p.installmentNumber);
    } else if (p.installment) return false;
    ids.add(p.id);
    gross += Math.round(p.value * 100);
    net += Math.round(p.netValue * 100);
  }
  return gross === expected.total && net === expected.base;
}
