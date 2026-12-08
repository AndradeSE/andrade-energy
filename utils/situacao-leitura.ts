type Janela = { inicio?: string; fim?: string; permitida: boolean; texto: string };
type Leitura = { estado: string; protocolo_cemig?: string | null; data_programada: string };
export function situacaoLeitura(janela: Janela, leituras?: Leitura[]) {
  const enviada = leituras?.filter(item => item.estado === "ENVIADA" && Boolean(item.protocolo_cemig) && /^\d{4}-\d{2}-\d{2}$/.test(item.data_programada)).sort((a,b)=>b.data_programada.localeCompare(a.data_programada))[0];
  if (!enviada) return { texto: janela.texto, enviadaNestaJanela: false };
  const mes = new Date(enviada.data_programada+"T12:00:00Z").toLocaleDateString("pt-BR",{month:"long",timeZone:"UTC"});
  const novaJanela = Boolean(janela.fim && janela.fim.slice(0,7) > enviada.data_programada.slice(0,7));
  const formatar = (data: string) => data.split("-").reverse().join("/");
  const proxima = novaJanela && janela.inicio && janela.fim
    ? "Envie a próxima leitura entre "+formatar(janela.inicio)+" e "+formatar(janela.fim)+"."
    : "O próximo período será mostrado quando a data estiver disponível.";
  return { texto: "Sua leitura de "+mes+" já foi enviada. "+proxima, enviadaNestaJanela: Boolean(janela.fim && enviada.data_programada >= janela.inicio! && enviada.data_programada <= janela.fim) };
}
