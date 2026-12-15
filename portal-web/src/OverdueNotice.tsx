import { AlertCircle, ArrowRight } from "lucide-react";
import "./overdue-notice.css";

type Bill = Record<string, unknown>;

export function OverdueNotice({ bills, open }: { bills: Bill[]; open: () => void }) {
  if (!bills.length) return null;
  const single = bills.length === 1;
  const date = single && /^(\d{4})-(\d{2})-(\d{2})/.exec(String(bills[0].vencimento));
  const amounts = bills.map(b => b.valor_total_unificado ?? b.valor_total);
  const complete = amounts.every(v => v != null && String(v).trim() && Number.isFinite(Number(v)));
  const cents = amounts.reduce<number>((sum,v) => sum + Math.round(Number(v) * 100), 0);
  return (
    <button type="button" className="overdue-notice" onClick={open}>
      <AlertCircle size={18} aria-hidden="true" />
      <span className="overdue-summary">
        <span>{bills.length} {single ? "fatura vencida" : "faturas vencidas"}</span>
        {complete && <strong>{(cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</strong>}
        {date && <small>Venceu em {date[3]}/{date[2]}/{date[1]}</small>}
      </span>
      <span className="overdue-link">{single ? "Ver fatura" : "Ver vencidas"} <ArrowRight size={15} aria-hidden="true" /></span>
    </button>
  );
}
