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
