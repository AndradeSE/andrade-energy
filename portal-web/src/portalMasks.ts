export function documentMask(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 14);
  return digits.length > 11
    ? digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{1,2})$/, "$1.$2.$3/$4-$5")
    : digits.replace(/^(\d{3})(?=\d)/, "$1.").replace(/(\.\d{3})(?=\d)/, "$1.").replace(/(\.\d{3})(\d{1,2})$/, "$1-$2");
}

export function phoneMask(value: string) {
  const digits = value.replace(/\D/g, "");
  if (digits.length > 11 || value.trim().startsWith("+")) return value;
  if (digits.length < 3) return digits ? `(${digits}` : "";
  const local = digits.slice(2);
  const split = digits.length === 11 ? 5 : 4;
  return `(${digits.slice(0, 2)}) ${local.slice(0, split)}${local.length > split ? "-" + local.slice(split) : ""}`;
}

export function formatPortalMask(field: string, text: string): string {
  if (/^(cpf|cnpj|cpf_cnpj|cpf_titular)$/.test(field) && /^[\d.\/-]+$/.test(text)) return documentMask(text);
  if (/^(telefone|celular|whatsapp)$/.test(field)) return phoneMask(text);
  if (/^(desconto|desconto_percentual|desconto_real_percentual|rateio|percentual|percentual_rateio)$/.test(field)) {
    const number = Number(text.replace(",", "."));
    if (Number.isFinite(number)) return `${number.toLocaleString("pt-BR", { maximumFractionDigits: 4 })}%`;
  }
  return text;
}
