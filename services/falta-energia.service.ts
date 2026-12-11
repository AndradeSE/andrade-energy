import api from "../config/api";

export const situacoesFaltaEnergia = [
  { id: "ARVORE_CAIDA", label: "Árvore caída sobre a rede" },
  { id: "TRANSFORMADOR_CHAVE_ABERTA", label: "Transformador com chave aberta" },
  { id: "NAO_SEI_INFORMAR", label: "Não sei informar" },
] as const;
export type SituacaoFaltaEnergia = typeof situacoesFaltaEnergia[number]["id"];
export type DadosChamadoFaltaEnergia = { telefone: string; descricao: string; situacoes: SituacaoFaltaEnergia[] };

export type ChamadoFaltaEnergia = {
  id: string;
  unidade_id: string;
  estado: "PENDENTE" | "EM_ENVIO" | "EM_REVISAO" | "CONFIRMADO";
  protocolo: string | null;
  criado_em: string;
  confirmado_em: string | null;
  unidades_consumidoras?: { numero: string } | null;
};

export const estadoChamado: Record<ChamadoFaltaEnergia["estado"], string> = {
  PENDENTE: "Aguardando envio à Cemig",
  EM_ENVIO: "Envio à Cemig em andamento",
  EM_REVISAO: "Aguardando conferência",
  CONFIRMADO: "Registrado na Cemig",
};

function urlUnidade(unidadeId: string) {
  return `/clientes/minhas-unidades/${encodeURIComponent(unidadeId)}/falta-energia`;
}

export async function listarChamadosDaUnidade(unidadeId: string, signal?: AbortSignal) {
  const { data } = await api.get<{ habilitado: boolean; chamados: ChamadoFaltaEnergia[] }>(urlUnidade(unidadeId), { signal });
  return data;
}

export async function registrarChamadoDaUnidade(unidadeId: string, dados: DadosChamadoFaltaEnergia) {
  const { data } = await api.post<ChamadoFaltaEnergia>(urlUnidade(unidadeId), dados);
  return data;
}

function urlUsina(usinaId: string) {
  return `/clientes/falta-energia/usinas/${encodeURIComponent(usinaId)}`;
}

export async function listarChamadosDaUsina(usinaId: string, signal?: AbortSignal) {
  const { data } = await api.get<ChamadoFaltaEnergia[]>(urlUsina(usinaId), { signal });
  return data;
}

export async function reservarChamadoDaUsina(usinaId: string, chamadoId: string) {
  const { data } = await api.post<ChamadoFaltaEnergia>(
    `${urlUsina(usinaId)}/chamados/${encodeURIComponent(chamadoId)}/reservar`,
  );
  return data;
}

export async function reservarProximoChamadoDaUsina(usinaId: string) {
  const { data, status } = await api.post<ChamadoFaltaEnergia>(`${urlUsina(usinaId)}/reservar-proximo`);
  return status === 204 ? null : data;
}

export async function gravarProtocoloDaUsina(usinaId: string, chamadoId: string, protocolo: string) {
  const { data } = await api.put<ChamadoFaltaEnergia>(
    `${urlUsina(usinaId)}/chamados/${encodeURIComponent(chamadoId)}/protocolo`, { protocolo },
  );
  return data;
}
