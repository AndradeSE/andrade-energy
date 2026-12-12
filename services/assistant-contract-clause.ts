// Recebe o pedido já normalizado (minúsculas, sem acentos).
const CLAUSE = /\b(qual|quais|quanto|quanta|quantos|quantas|quando|clausulas?|texto|escrito|diz|dizem|consta|constam|juros|multas?|mora|taxas?|rescisao|reajuste|especificad[ao]s?|previst[ao]s?)\b/;
const FILLER = new Set(["qual", "quais", "quanto", "quanta", "quantos", "quantas", "quando", "clausula", "clausulas", "texto", "escrito", "dizem", "consta", "constam", "taxa", "taxas", "especificada", "especificadas", "especificado", "especificados", "prevista", "previstas", "previsto", "previstos", "consulte", "consultar", "verifique", "informe", "mostre", "diga", "sobre", "contrato", "cliente", "vigente", "atual", "para", "pelo", "pela", "esta", "estao", "valor"]);

export function asksContractClause(request: string) { return CLAUSE.test(request); }

export function contractClientTarget(request: string) {
  return request.match(/\bcontrato\s+(?:(?:vigente|atual|ativo|assinado)\s+)?(?:do|da|de|com)\s+(?:o\s+|a\s+)?(?:cliente\s+)?(.+?)(?:\s+(?:sobre|quanto a|a respeito d[aeo]|referente)\b.*)?[.!?]*$/)?.[1]?.trim() || undefined;
}

/** Só o assunto vai para a busca: o nome do cliente aparece em muitas linhas do PDF e encobre a cláusula. */
export function contractClauseSearch(request: string, client?: string) {
  const subject = client ? request.replace(client, " ") : request;
  const terms = (subject.match(/[a-z]{4,}/g) ?? []).filter(term => !FILLER.has(term));
  if (terms.some(term => /^(juros|multas?)$/.test(term)) && !terms.some(term => term.startsWith("rescis"))) terms.push("atraso", "mora");
  return (terms.length ? [...new Set(terms)].join(" ") : request).slice(0, 500);
}
