export type ConfiguracaoSimulacao = {
  consumo: number; compensacao: number; injecao: number; tarifa: number; desconto: number;
  modalidade: 'INJECAO' | 'COMPENSACAO'; tipoGd: 'GD1' | 'GD2';
  disponibilidade: number; fioB: number; iluminacao: number | null;
  repassarDisponibilidade: boolean; repassarFioB: boolean;
};
const moeda = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
export function calcularDisponibilidade(franquia: number, tipoGd: 'GD1' | 'GD2', tarifaSemImpostos: number, tarifaCheia: number) {
  if (![30,50,100].includes(franquia) || ![tarifaSemImpostos,tarifaCheia].every(v=>Number.isFinite(v)&&v>0) || tarifaCheia<tarifaSemImpostos) throw new Error('Confira a ligação e as tarifas para calcular a disponibilidade.');
  return franquia * (tipoGd==='GD1'?tarifaSemImpostos:tarifaCheia-tarifaSemImpostos);
}
export function simularFaturas(c: ConfiguracaoSimulacao) {
  for (const [nome, valor] of Object.entries(c)) {
    if (typeof valor === 'number' && (!Number.isFinite(valor) || valor < 0)) throw new Error(`Confira o campo ${nome}.`);
  }
  if (c.consumo <= 0 || c.tarifa <= 0 || c.desconto > 100 || c.compensacao > c.consumo) throw new Error('Confira consumo, tarifa, desconto e energia compensada (que não pode superar o consumo).');
  const iluminacao = c.iluminacao ?? 0;
  const energiaSemDesconto = c.consumo * c.tarifa;
  const energiaResidual = (c.consumo - c.compensacao) * c.tarifa;
  const fioB = c.tipoGd === 'GD2' ? c.fioB : 0;
  const baseAndrade = (c.modalidade === 'INJECAO' ? c.injecao : c.compensacao) * c.tarifa;
  // Mesma política do faturamento: custos absorvidos viram abatimento da
  // Andrade e nunca alteram o documento original da concessionária.
  const abatimento = Math.min(baseAndrade * (1-c.desconto/100),
    (c.repassarDisponibilidade ? 0 : c.disponibilidade) + (c.repassarFioB ? 0 : fioB));
  const andrade = moeda(Math.max(0, baseAndrade * (1-c.desconto/100) - abatimento));
  const cemigComAndrade = moeda(energiaResidual + c.disponibilidade + fioB + iluminacao);
  const cemigSemAndrade = moeda(energiaSemDesconto + iluminacao);
  const totalComAndrade = moeda(andrade + cemigComAndrade);
  const economia = moeda(cemigSemAndrade - totalComAndrade);
  return {cemigSemAndrade, cemigComAndrade, andrade, totalComAndrade, economia,
    economiaAnual: moeda(economia*12), percentual: cemigSemAndrade > 0 ? economia/cemigSemAndrade*100 : 0,
    abatimento: moeda(abatimento), iluminacao: moeda(iluminacao), iluminacaoInformada: c.iluminacao !== null};
}

export function simularFaturasComDescontoReal(
  c: Omit<ConfiguracaoSimulacao, 'desconto'>,
  descontoReal: number,
) {
  if (!Number.isFinite(descontoReal) || descontoReal < 0 || descontoReal > 100) {
    throw new Error('Informe um desconto real entre 0% e 100%.');
  }
  const calcular = (desconto: number) => simularFaturas({ ...c, desconto });
  const minimo = calcular(0);
  const maximo = calcular(100);
  const meta = moeda(minimo.cemigSemAndrade * descontoReal / 100);
  if (meta < minimo.economia || meta > maximo.economia) {
    throw new Error('O desconto real informado não é possível com as tarifas e os custos deste cenário.');
  }
  let inferior = 0;
  let superior = 1_000_000;
  while (inferior < superior) {
    const meio = Math.floor((inferior + superior) / 2);
    if (calcular(meio / 10_000).economia >= meta) superior = meio;
    else inferior = meio + 1;
  }
  const descontoAplicado = inferior / 10_000;
  return { ...calcular(descontoAplicado), descontoAplicado };
}

