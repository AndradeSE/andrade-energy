// A reading can only be sent to Cemig until the day before its scheduled date
// (same rule as reservar_envio_autoleitura). After that, a reading still waiting
// will never be sent: show it as "not sent" instead of "waiting".
type LeituraPrazo = { estado: string; data_programada: string };

/** Today in Brasília (no daylight saving since 2019), as YYYY-MM-DD. */
export function hojeBrasilia(agora = Date.now()) {
  return new Date(agora - 3 * 3600 * 1000).toISOString().slice(0, 10);
}

/** Last day the reading could be sent: the day before the scheduled date. */
export function ultimoDiaEnvio(dataProgramada: string) {
  const data = new Date(dataProgramada + "T12:00:00Z");
  data.setUTCDate(data.getUTCDate() - 1);
  return data.toISOString().slice(0, 10);
}

export function naoEnviadaNoPrazo(leitura: LeituraPrazo, hoje = hojeBrasilia()) {
  if (leitura.estado === "NAO_ENVIADA") return true;
  return leitura.estado === "RECEBIDA" && /^\d{4}-\d{2}-\d{2}$/.test(leitura.data_programada) &&
    hoje > ultimoDiaEnvio(leitura.data_programada);
}

/** State to show: a RECEBIDA past its deadline is shown as NAO_ENVIADA. */
export function estadoExibido(leitura: LeituraPrazo, hoje = hojeBrasilia()) {
  return naoEnviadaNoPrazo(leitura, hoje) ? "NAO_ENVIADA" : leitura.estado;
}
