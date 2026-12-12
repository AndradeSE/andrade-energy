export function contarClientesAtivos(clientes: any[] | null | undefined) {
  return (clientes ?? []).filter((cliente) =>
    !["INATIVO", "REJEITADO"].includes(String(cliente?.cadastro_status ?? cliente?.status ?? "ATIVO").toUpperCase())).length;
}
