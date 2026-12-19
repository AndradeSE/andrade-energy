import { useRef, useState } from "react";
export const br = (v: number) =>
  (v / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
type Price = {
  count: number;
  total: number;
  base: number;
  fee: number;
  locked?: boolean;
};
export function useCardCheckout(
  send: (body: object) => Promise<any>,
  refresh: () => void,
) {
  const [brand, choose] = useState("visa"),
    [count, setCount] = useState(1),
    [price, setPrice] = useState<Price>();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [state, setState] = useState("quote");
  const lock = useRef(false);
  function change(n: number) {
    if (lock.current || price?.locked || state === "status") return;
    setCount(n);
    setPrice(undefined);
    setError("");
    setState("quote");
  }
  async function run() {
    if (lock.current || state === "paid") return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const data = await send({
        action: state,
        count,
        ...(state === "pay" ? { brand, confirmTotal: price?.total } : {}),
      });
      if (data?.status === "paid") {
        setState("paid");
        refresh();
        return;
      }
      if (data?.status === "processing") {
        setState("status");
        return;
      }
      if (
        state !== "quote" ||
        !Number.isSafeInteger(data?.total) ||
        data.total !== data.base + data.fee ||
        data.fee < 0 ||
        data.base <= 0 ||
        !Number.isInteger(data.count) ||
        data.count < 1 ||
        data.count > 12
      )
        throw Error();
      setPrice(data);
      setCount(data.count);
      setState("pay");
    } catch {
      if (state !== "quote") {
        setState("status");
        setError(
          "Confirmação indisponível. Atualize a fatura antes de tentar novamente.",
        );
      } else
        setError(
          "Não foi possível calcular. Confira se esta é a fatura de teste disponível.",
        );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const items = price
    ? [
        ["Fatura", br(price.base)],
        ["Taxa do cartão", br(price.fee)],
        ["Total", br(price.total)],
      ]
    : [];
  const each = price ? Math.floor(price.total / count) : 0;
  const split =
    price && count > 1
      ? price.total % count
        ? count -
          1 +
          "× de " +
          br(each) +
          " e última de " +
          br(each + (price.total % count))
        : count + "× de " + br(each)
      : "À vista";
  return {
    brand,
    choose,
    count,
    change,
    price,
    busy,
    error,
    run,
    items,
    split,
    state,
    disabled: busy || !!price?.locked || state === "status",
    title: busy
      ? "Aguarde…"
      : state === "quote"
        ? "Calcular taxas"
        : state === "status"
          ? "Consultar pagamento"
          : "Simular pagamento de " + br(price!.total),
    note:
      state === "status"
        ? "Aguardando confirmação do Asaas. Consultar não gera outra cobrança."
        : price?.locked
          ? "Parcelamento definido na cobrança já criada."
          : "Use apenas o cartão fictício exibido. Nenhum valor será debitado.",
  };
}
