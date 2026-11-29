export function contratoAguardandoAssinatura(contrato: {
  status?: unknown;
  envio_concluido?: unknown;
  assinatura_externa_pendente?: unknown;
  aceite_cliente_em?: unknown;
  contrato_assinado_url?: unknown;
}) {
  return ["RASCUNHO", "ATIVO"].includes(String(contrato.status).toUpperCase()) &&
    contrato.envio_concluido === true &&
    contrato.assinatura_externa_pendente !== true &&
    !contrato.aceite_cliente_em &&
    !contrato.contrato_assinado_url;
}
