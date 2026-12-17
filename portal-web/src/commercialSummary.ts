type Subscription = {
  status: string; arquivada_em?: string; fim_teste_em?: string; gerador?: { nome?: string };
};
type Charge = { status: string; competencia: string; valor: number | string; vencimento?: string; assinatura?: Pick<Subscription,"gerador"> };

export function commercialSummary(charges: Charge[], subscriptions: Subscription[], today: string, period: string) {
  const [year, month] = period.split("-").map(Number);
  const months = Array.from({length:6}, (_,i) => {
    const date = new Date(Date.UTC(year, month-6+i, 1));
    const key = date.toISOString().slice(0,7);
    const paid = charges.filter(item => item.competencia === key && item.status === "PAGA");
    const cents = paid.reduce((sum,item) => sum + Math.round(Number(item.valor)*100),0);
    return {key, label: date.toLocaleDateString("pt-BR",{month:"short",timeZone:"UTC"}).replace(".",""), value:cents/100};
  });
  const late = charges.filter(c => c.status === "VENCIDA")
    .sort((a,b) => (a.vencimento || "9999").localeCompare(b.vencimento || "9999"));
  const deadline = new Date(Date.parse(today + "T00:00:00Z") + 7*86400000).toISOString().slice(0,10);
  const current = subscriptions.filter(s => !s.arquivada_em);
  const trials = current.filter(s => {
    const end = s.fim_teste_em?.slice(0,10);
    return s.status === "TESTE" && end && end >= today && end <= deadline;
  }).sort((a,b) => String(a.fim_teste_em).localeCompare(String(b.fim_teste_em)));
  const delinquent = current.filter(s => s.status === "INADIMPLENTE");
  return {months,late,trials,delinquent};
}
