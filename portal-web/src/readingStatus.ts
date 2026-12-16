import { hojeBrasilia } from "./readingWindow.ts";

type Janela = { inicio?: string; fim?: string; programada?: string; permitida: boolean; texto: string };
type Leitura = { estado: string; protocolo_cemig?: string | null; data_programada: string };
export type AcessoAutoleitura = { permitido: boolean; texto: string };

export function acessoAutoleitura(janela: Janela, leituras: Leitura[], consultando: boolean, erroPrazo: string): AcessoAutoleitura {
  if (consultando) return { permitido: false, texto: "Consultando período de leitura…" };
  if (erroPrazo) return { permitido: true, texto: erroPrazo };
  if (!janela.permitida) return { permitido: false, texto: janela.texto };

  const registrada = leituras.find(leitura => leitura.data_programada === janela.programada &&
    ["RECEBIDA", "EM_ENVIO", "ENVIADA", "EM_REVISAO", "NAO_ENVIADA"].includes(leitura.estado));
  return registrada
    ? { permitido: false, texto: `Já existe uma leitura registrada para este período. ${rotuloLeitura(registrada)}.` }
    : { permitido: true, texto: janela.texto };
}

const labels: Record<string, string> = {
  RECEBIDA: "Aguardando envio à Cemig",
  EM_ENVIO: "Em envio à Cemig",
  ENVIADA: "Aguardando confirmação do protocolo",
  EM_REVISAO: "Aguardando conferência",
  RECUSADA: "Não aceita pela Cemig",
  NAO_ENVIADA: "Não enviada · prazo da Cemig encerrado",
};

export function rotuloLeitura(leitura: Leitura, hoje = hojeBrasilia()) {
  if (leitura.estado === "ENVIADA" && leitura.protocolo_cemig) return "Enviada à Cemig";
  const programada = String(leitura.data_programada ?? "").slice(0, 10);
  const prazoEncerrado = /^\d{4}-\d{2}-\d{2}$/.test(programada) && hoje >= programada;
  const estado = leitura.estado === "RECEBIDA" && prazoEncerrado ? "NAO_ENVIADA" : leitura.estado;
  return labels[estado] ?? "Status indisponível";
}

export function consumoConfirmado(leitura: Leitura & { consumo_kwh?: number | null }) {
  const consumo = leitura.consumo_kwh;
  if (leitura.estado !== "ENVIADA" || !leitura.protocolo_cemig || typeof consumo !== "number" || !Number.isFinite(consumo)) return null;
  return consumo.toLocaleString("pt-BR") + " kWh";
}

export function situacaoLeitura(janela: Janela, leituras?: Leitura[]) {
  const enviada = leituras?.filter(item => item.estado === "ENVIADA" && Boolean(item.protocolo_cemig) && /^\d{4}-\d{2}-\d{2}$/.test(item.data_programada)).sort((a,b)=>b.data_programada.localeCompare(a.data_programada))[0];
  if (!enviada) return { texto: janela.texto, enviadaNestaJanela: false };
  const mes = new Date(enviada.data_programada+"T12:00:00Z").toLocaleDateString("pt-BR",{month:"long",timeZone:"UTC"});
  const novaJanela = Boolean(janela.programada && janela.programada > enviada.data_programada);
  const formatar = (data: string) => data.split("-").reverse().join("/");
  const proxima = novaJanela && janela.inicio && janela.fim
    ? "Envie a próxima leitura entre "+formatar(janela.inicio)+" e "+formatar(janela.fim)+"."
    : "O próximo período será mostrado quando a data estiver disponível.";
  return { texto: "Sua leitura de "+mes+" já foi enviada. "+proxima, enviadaNestaJanela: enviada.data_programada === janela.programada };
}
