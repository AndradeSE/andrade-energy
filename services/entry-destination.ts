type Plant = { id?: string | null };
type Unit = { id?: string | null; liberado?: boolean };

/** Só há entrada direta quando a escolha é conhecida e continua disponível. */
export function generatorEntry<T extends Plant>(input: {
  comercial: boolean;
  podeEscolherArea: boolean;
  salva?: T | null;
  usinas?: T[];
}): { rota: string; usina?: T } {
  if (input.comercial) return { rota: "/admin/comercial" };
  const lista = input.usinas;
  if (input.salva?.id) {
    // Sem a lista, a própria área de abas confere a usina antes de mostrar dados.
    const atual = lista ? lista.find(item => String(item.id) === String(input.salva!.id)) : input.salva;
    if (atual) return { rota: "/", usina: atual };
  }
  if (input.podeEscolherArea) return { rota: "/admin/escolher-area" };
  if (lista?.length === 1 && lista[0].id) return { rota: "/", usina: lista[0] };
  return { rota: "/selecionar-unidade" };
}

/** UC com contrato pendente continua passando pela tela de escolha, que explica o motivo. */
export function consumerEntry<T extends Unit>(input: { salva?: Unit | null; unidades?: T[] }): { rota: string; unidade?: T } {
  const lista = input.unidades ?? [];
  const alvo = lista.find(item => item.id && String(item.id) === String(input.salva?.id ?? "")) ?? (lista.length === 1 ? lista[0] : undefined);
  return alvo?.id && alvo.liberado !== false ? { rota: "/", unidade: alvo } : { rota: "/selecionar-unidade" };
}
