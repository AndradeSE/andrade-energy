import api from "../config/api";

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

export async function registrarChamadoDaUnidade(unidadeId: string, dados: { telefone: string; descricao: string }) {
  const { data } = await api.post<ChamadoFaltaEnergia>(urlUnidade(unidadeId), dados);
  return data;
}

export async function listarChamadosDaUsina(usinaId: string, signal?: AbortSignal) {
  const { data } = await api.get<ChamadoFaltaEnergia[]>(`/clientes/falta-energia/usinas/${encodeURIComponent(usinaId)}`, { signal });
  return data;
}
