import {proximaLeituraDaUnidade} from './readingWindow.ts';

type Unit = {id?: unknown; numero?: unknown; cliente_id?: unknown; proxima_leitura?: unknown};
export async function loadReadingDate(unit: Unit, request: (path: string) => Promise<unknown>, hoje?: string) {
  const id = String(unit.id ?? '');
  const numero = String(unit.numero ?? '');
  const rows = (value: unknown): any[] => Array.isArray(value) ? value : [];
  let failure: unknown;
  if (numero) {
    try {
      const date = proximaLeituraDaUnidade(rows(await request('/faturas?uc=' + encodeURIComponent(numero))), id, numero);
      if (date) return date;
    } catch (error) { failure = error; }
  }
  if (unit.cliente_id && numero) {
    try {
      const date = proximaLeituraDaUnidade(undefined, id, numero,
        rows(await request('/clientes/' + encodeURIComponent(String(unit.cliente_id)) + '/faturas-anexadas')), hoje);
      if (date) return date;
    } catch (error) { failure = error; }
  }
  if (unit.proxima_leitura) return unit.proxima_leitura;
  if (failure) throw failure;
  return undefined;
}
