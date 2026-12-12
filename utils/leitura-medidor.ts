type Leitura = { estado: string; data_programada: string; leitura_kwh: number };

/** Só dispensa a conferência quando o número segue o ritmo das leituras anteriores desta UC. */
export function leituraSegueHistorico(valor: number, leituras: Leitura[] | undefined): boolean {
  const anteriores = (leituras ?? []).filter(item => item.estado !== "RECUSADA" && Number.isFinite(Number(item.leitura_kwh)))
    .sort((a, b) => a.data_programada.localeCompare(b.data_programada)).map(item => Number(item.leitura_kwh));
  if (anteriores.length < 2) return false;
  const aumentos = anteriores.slice(1).map((item, indice) => item - anteriores[indice]);
  if (aumentos.some(item => item < 0)) return false;
  const maior = Math.max(...aumentos);
  const aumento = valor - anteriores[anteriores.length - 1];
  return maior > 0 && aumento >= 0 && aumento <= maior * 3;
}

/** A foto precisa caber no limite de 700 KB do servidor e ainda mostrar os números. */
export function tamanhoFotoMedidor(tamanhos: string[]): string | undefined {
  const lidos = tamanhos.map(texto => ({ texto, medidas: /^(\d+)x(\d+)$/.exec(texto) }))
    .filter(item => item.medidas).map(item => ({ texto: item.texto, lado: Math.max(Number(item.medidas![1]), Number(item.medidas![2])), area: Number(item.medidas![1]) * Number(item.medidas![2]) }));
  const adequados = lidos.filter(item => item.lado >= 1000 && item.lado <= 1920).sort((a, b) => b.area - a.area);
  return (adequados[0] ?? lidos.sort((a, b) => a.area - b.area)[0])?.texto;
}
