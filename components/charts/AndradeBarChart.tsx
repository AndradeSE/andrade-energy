import MonthlyBars from "../ui/MonthlyBars";

export interface AndradeBarItem {
  label: string;
  value: number;
}

interface Props {
  title?: string;
  subtitle?: string;
  data: AndradeBarItem[];
  /** Mantido por compatibilidade; o padrão visual dos gráficos é único. */
  color?: string;
  height?: number;
  totalLabel?: string;
  formatTotal?: (value: number) => string;
  referenceValue?: number;
  referenceLabel?: string;
}

const moeda = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// Usa o mesmo desenho da Geração mensal da Início em todos os gráficos de barras.
export default function AndradeBarChart({
  title = "Histórico mensal",
  subtitle,
  data,
  totalLabel = "Total",
  formatTotal = moeda,
  referenceValue,
  referenceLabel = "Produção média",
}: Props) {
  const barras = data.slice(-12).map(item => ({ label: item.label, value: Number.isFinite(Number(item.value)) ? Number(item.value) : null }));
  const total = barras.reduce((soma, item) => soma + (item.value ?? 0), 0);
  return (
    <MonthlyBars
      title={title}
      subtitle={subtitle ? `${subtitle} · ${totalLabel}: ${formatTotal(total)}` : `${totalLabel}: ${formatTotal(total)}`}
      barras={barras}
      format={formatTotal}
      reference={referenceValue ? { value: referenceValue, label: referenceLabel } : undefined}
    />
  );
}
