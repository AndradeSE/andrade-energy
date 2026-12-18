type Acesso = { papel: string; cliente_id?: string | null; permissoes?: { faturas?: boolean } | null };

export function destinosPagamento(ativos: Acesso[], cliente: string | null | undefined, sessao: boolean) {
  const destinos: string[] = [];
  if (ativos.some(a => ["SUPERADMIN", "ADMIN_EMPRESA", "GESTOR"].includes(a.papel) ||
    (a.papel === "COLABORADOR_GERADOR" && a.permissoes?.faturas !== false))) destinos.push("gerador");
  if (cliente && sessao && ativos.some(a => a.papel === "LEITURA" && a.cliente_id === cliente)) {
    destinos.push("consumidor");
  }
  return destinos;
}
