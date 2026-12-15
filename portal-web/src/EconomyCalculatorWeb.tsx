import { useEffect, useRef, useState } from "react";
import { portalRequest } from "./FinancialUpdatesWeb";
import { calcularDisponibilidade, simularFaturasComDescontoReal } from "./calculadoraFatura";
import { aplicarImpostosNaTarifa } from "./impostosTarifa";
import { decimalMask, decimalText, decimalValue, tarifaDaTabela } from "./economyTariffs";
import WebDialog from "./WebDialog";

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const currentMonth = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }).slice(0, 7);
export default function EconomyCalculatorWeb({ token, onClose }: { token: string; onClose: () => void }) {
  const [consumo, setConsumo] = useState(""), [desconto, setDesconto] = useState("");
  const [classe, setClasse] = useState("B1"), [bandeira, setBandeira] = useState("0");
  const [ligacao, setLigacao] = useState("30"), [gd, setGd] = useState<"GD1" | "GD2">("GD1");
  const [modalidade, setModalidade] = useState<"COMPENSACAO" | "INJECAO">("COMPENSACAO");
  const [repasse, setRepasse] = useState(true), [repasseFio, setRepasseFio] = useState(true), [fioB, setFioB] = useState("");
  const [tarifa, setTarifa] = useState(""), [cheia, setCheia] = useState("");
  const [icms, setIcms] = useState(""), [pis, setPis] = useState(""), [cofins, setCofins] = useState("");
  const [busy, setBusy] = useState(false), [revision, setRevision] = useState(0), [advanced, setAdvanced] = useState(false);
  const [info, setInfo] = useState(""), [error, setError] = useState("");
  const [result, setResult] = useState<ReturnType<typeof simularFaturasComDescontoReal> | null>(null);
  const sequence = useRef(0);
  const reference = currentMonth();
  useEffect(() => {
    const id = ++sequence.current;
    setBusy(true); setError(""); setTarifa(""); setCheia(""); setIcms(""); setPis(""); setCofins(""); setInfo("");
    void Promise.allSettled([
      portalRequest(token, "/usinas/tarifas-cemig").then(data => tarifaDaTabela(String(data.html ?? ""), classe, Number(bandeira))),
      portalRequest(token, `/usinas/tributos-cemig?referencia=${reference}`),
    ]).then(([price, taxes]) => {
      if (id !== sequence.current) return;
      if (price.status === "fulfilled") setTarifa(decimalText(price.value));
      const t = taxes.status === "fulfilled" ? taxes.value.tributos : null;
      const taxValid = t && /^20\d{2}-(0[1-9]|1[0-2])$/.test(t.referencia) && [t.pis, t.cofins, t.icmsPadrao].every(value => typeof value === "number" && Number.isFinite(value) && value >= 0 && value < 100);
      if (taxValid) {
        setIcms(decimalText(t.icmsPadrao)); setPis(decimalText(t.pis)); setCofins(decimalText(t.cofins));
        setInfo(`${taxes.status === "fulfilled" && taxes.value.vigente ? "Impostos da referência" : "Últimos impostos publicados, usados como estimativa:"} ${t.referencia}. ICMS padrão, sem benefício fiscal.`);
        if (price.status === "fulfilled") setCheia(decimalText(aplicarImpostosNaTarifa(decimalText(price.value), decimalText(t.icmsPadrao), decimalText(t.pis), decimalText(t.cofins))));
      }
      if (price.status === "rejected" || !taxValid) setError("A consulta automática não retornou todos os valores. Preencha os dados da fatura nas opções avançadas; impostos ausentes não serão tratados como zero.");
    }).catch(() => { if (id === sequence.current) setError("Confira tarifa e impostos nas opções avançadas."); })
      .finally(() => { if (id === sequence.current) setBusy(false); });
    return () => { sequence.current++; };
  }, [token, classe, bandeira, reference, revision]);
  const valuesKey = [consumo, desconto, tarifa, cheia, icms, pis, cofins, fioB].map(value => value.trim() ? decimalValue(value) : null).join("|");
  useEffect(() => { setResult(null); }, [valuesKey, ligacao, gd, modalidade, repasse, repasseFio]);
  useEffect(() => { if (result) document.getElementById("economy-comparison")?.scrollIntoView({ block: "start" }); }, [result]);
  function applyTaxes() {
    try { setCheia(decimalText(aplicarImpostosNaTarifa(tarifa, icms, pis, cofins))); setError(""); }
    catch (reason) { setCheia(""); setError((reason as Error).message); }
  }
  function calculate() {
    try {
      if (!consumo.trim() || !desconto.trim() || !cheia.trim() || !tarifa.trim()) throw Error("Informe consumo e desconto; confira a tarifa automática ou preencha as opções avançadas.");
      const amount = decimalValue(consumo), full = decimalValue(cheia);
      setResult(simularFaturasComDescontoReal({ consumo: amount, compensacao: amount, injecao: amount, tarifa: full, modalidade, tipoGd: gd,
        disponibilidade: calcularDisponibilidade(Number(ligacao), gd, decimalValue(tarifa), full), fioB: fioB.trim() ? decimalValue(fioB) : gd === "GD2" ? amount * full * .13 : 0,
        iluminacao: null, repassarDisponibilidade: repasse, repassarFioB: repasseFio }, decimalValue(desconto)));
      setError("");
    } catch (reason) { setResult(null); setError((reason as Error).message); }
  }
  const field = (label: string, value: string, set: (value: string) => void, unit: string, places = 8, tax = false) => <label>{label}<span className="calculator-value"><input inputMode="decimal" value={value} disabled={tax && busy} aria-label={label} placeholder="Informe o valor"
    onChange={event => { set(decimalMask(event.target.value, places)); if (tax) setCheia(""); }}
    onBlur={() => { if (value.trim()) set(decimalText(decimalValue(value))); }} /><small>{unit}</small></span></label>;
  return <WebDialog title="Calculadora de economia" onClose={onClose}>
    <p>Estime as faturas da Cemig e da Andrade com 100% do consumo compensado. Esta simulação não considera a taxa de iluminação pública.</p>
    <div className="calculator-grid">
      {field("Consumo mensal", consumo, setConsumo, "kWh", 3)}{field("Desconto real", desconto, setDesconto, "%", 4)}
      <label>Classe<select value={classe} onChange={event => setClasse(event.target.value)}><option value="B1">Residencial</option><option value="B2">Rural</option><option value="B3">Comércio e demais classes</option></select></label>
      <label>Ligação<select value={ligacao} onChange={event => setLigacao(event.target.value)}><option value="30">Monofásica</option><option value="50">Bifásica</option><option value="100">Trifásica</option></select></label>
      <label>Usina<select value={gd} onChange={event => setGd(event.target.value as "GD1" | "GD2")}><option value="GD1">GD I</option><option value="GD2">GD II</option></select></label>
    </div>
    <p role="status">{busy ? "Consultando tarifa e impostos da Cemig…" : cheia ? `Tarifa cheia: R$ ${cheia}/kWh. ${info}` : "Tarifa cheia ainda não disponível."}</p>
    <p className="form-hint">Disponibilidade calculada pela ligação (30, 50 ou 100 kWh). Bandeira considerada: {["verde", "amarela", "vermelha 1", "vermelha 2"][Number(bandeira)]}. Ajustes disponíveis abaixo.</p>
    {gd === "GD2" && !fioB ? <p className="form-hint">Fio B estimado provisoriamente em 13% da energia, como no cadastro. Pode ser ajustado conforme a fatura.</p> : null}
    <button className="primary-action" type="button" disabled={busy} onClick={calculate}>Calcular economia</button>
    {error ? <p role="alert" className="error-message">{error}</p> : null}
    <button type="button" aria-expanded={advanced} onClick={() => setAdvanced(value => !value)}>{advanced ? "Ocultar opções avançadas" : "Opções avançadas (opcionais)"}</button>
    {advanced ? <div className="calculator-advanced"><h3>Tarifa e impostos</h3><div className="calculator-grid">
      <label>Bandeira<select value={bandeira} onChange={event => setBandeira(event.target.value)}><option value="0">Verde</option><option value="1">Amarela</option><option value="2">Vermelha 1</option><option value="3">Vermelha 2</option></select></label>
      {field("Tarifa sem impostos", tarifa, setTarifa, "R$/kWh", 8, true)}{field("ICMS", icms, setIcms, "%", 6, true)}{field("PIS/Pasep", pis, setPis, "%", 6, true)}{field("Cofins", cofins, setCofins, "%", 6, true)}
    </div><div className="row-actions"><button type="button" disabled={busy} onClick={() => setRevision(value => value + 1)}>Consultar tarifa e impostos novamente</button><button type="button" disabled={busy} onClick={applyTaxes}>Aplicar impostos à tarifa</button></div>
      {field("Tarifa cheia com impostos e bandeira", cheia, setCheia, "R$/kWh")}
      <p className="form-hint">Tarifa convencional. Benefícios sociais e isenções dependem da UC; confira os valores da fatura. Campos vazios não significam isenção.</p>
      <h3>Repasses</h3><label>Modalidade<select value={modalidade} onChange={event => setModalidade(event.target.value as "COMPENSACAO" | "INJECAO")}><option value="COMPENSACAO">Compensação</option><option value="INJECAO">Injeção</option></select></label>
      <label className="inline-check"><input type="checkbox" checked={repasse} onChange={event => setRepasse(event.target.checked)} />Repassar disponibilidade ao cliente</label>
      {gd === "GD2" ? <><label className="inline-check"><input type="checkbox" checked={repasseFio} onChange={event => setRepasseFio(event.target.checked)} />Repassar Fio B ao cliente</label>{field("Fio B do mês (opcional)", fioB, setFioB, "R$", 2)}</> : null}
    </div> : null}
    {result ? <section id="economy-comparison" className="calculator-result" aria-live="polite"><h3>Comparação mensal estimada</h3><div className="operation-metrics">
      {[["Cemig sem Andrade", result.cemigSemAndrade], ["Cemig após compensação", result.cemigComAndrade], ["Fatura Andrade", result.andrade], ["Total com Andrade", result.totalComAndrade], [result.economia >= 0 ? "Economia no mês" : "Diferença a mais", Math.abs(result.economia)], ["Economia em 12 meses iguais", result.economiaAnual]].map(([label, value]) => <article key={String(label)}><small>{label}</small><strong>{money(Number(value))}</strong></article>)}
    </div><p>Desconto real estimado: {result.percentual.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%. Desconto aplicado na tarifa: {result.descontoAplicado.toLocaleString("pt-BR", { maximumFractionDigits: 4 })}%.</p><p>Estimativa sem iluminação pública. Não emite fatura nem altera contrato.</p></section> : null}
  </WebDialog>;
}
