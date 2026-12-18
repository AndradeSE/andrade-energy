export function permiteSessoesSimultaneas(
  tipo: unknown, perfil: unknown,
  vinculo?: { papel?: unknown; cliente_id?: unknown; empresa_id?: unknown } | null
): boolean {
  return tipo === "CONSUMIDOR" && perfil === "LEITURA" && vinculo?.papel === "LEITURA"
    && Boolean(vinculo.cliente_id && vinculo.empresa_id);
}
