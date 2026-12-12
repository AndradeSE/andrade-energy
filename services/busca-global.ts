type Registro = Record<string, any>;
export type ResultadoBusca = { id: string; tipo: "cliente" | "uc" | "fatura"; titulo: string; detalhe: string; rota: string };

export const normalizarBusca = (valor: unknown) => String(valor ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
const digitos = (valor: unknown) => String(valor ?? "").replace(/\D/g, "");
const relacao = (valor: any) => Array.isArray(valor) ? valor[0] : valor;

/** Todas as palavras precisam aparecer; números ignoram pontos, traços e barras. */
export function textoCombina(busca: string, campos: unknown[]): boolean {
  const termos = normalizarBusca(busca).split(/\s+/).filter(Boolean);
  if (!termos.length) return false;
  const texto = normalizarBusca(campos.filter(Boolean).join(" "));
  const numeros = campos.map(digitos).filter(Boolean);
  return termos.every(termo => texto.includes(termo)
    || (digitos(termo).length >= 3 && /^[\d.\-/]+$/.test(termo) && numeros.some(numero => numero.includes(digitos(termo)))));
}

const moeda = (valor: unknown) => Number(valor ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const data = (valor: unknown) => String(valor ?? "").slice(0, 10).split("-").reverse().join("/");

export function buscarRegistros(busca: string, fontes: { clientes?: Registro[]; unidades?: Registro[]; faturas?: Registro[] }, gerador: boolean, limite = 8): ResultadoBusca[] {
  if (normalizarBusca(busca).length < 2) return [];
  const clientes = (fontes.clientes ?? []).filter(item => textoCombina(busca, [item.nome, item.cpf, item.email, item.telefone])).slice(0, limite)
    .map(item => ({ id: `cliente-${item.id}`, tipo: "cliente" as const, titulo: String(item.nome ?? "Cliente"), detalhe: String(item.email ?? item.telefone ?? "Cliente"), rota: `/clientes/${item.id}` }));
  const unidades = (fontes.unidades ?? []).filter(item => textoCombina(busca, [item.numero, item.titular, item.apelido, item.endereco, relacao(item.clientes)?.nome])).slice(0, limite)
    .map(item => ({ id: `uc-${item.id}`, tipo: "uc" as const, titulo: String(item.apelido || `UC ${item.numero}`), detalhe: [item.apelido ? `UC ${item.numero}` : "", relacao(item.clientes)?.nome ?? item.titular, item.endereco].filter(Boolean).join(" · ") || "Unidade consumidora", rota: gerador ? `/unidades/${item.id}` : "/selecionar-unidade" }));
  const faturas = (fontes.faturas ?? []).filter(item => textoCombina(busca, [item.referencia, item.numero_instalacao, relacao(item.unidades_consumidoras)?.numero, relacao(item.clientes)?.nome, data(item.vencimento), item.status])).slice(0, limite)
    .map(item => ({ id: `fatura-${item.id}`, tipo: "fatura" as const, titulo: `Fatura ${item.referencia ?? ""}`.trim(), detalhe: [gerador ? relacao(item.clientes)?.nome : "", moeda(item.valor_total_unificado ?? item.valor_total), item.vencimento ? `vence ${data(item.vencimento)}` : ""].filter(Boolean).join(" · "), rota: `/faturas/${item.id}` }));
  return [...clientes, ...unidades, ...faturas];
}
