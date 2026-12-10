import { Ionicons } from "@expo/vector-icons";
import { TouchableOpacity } from "../components/assistant/AssistantNativeControls";
import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { ActivityIndicator, Linking, StyleSheet, Text, View } from "react-native";
import { AppHeader, Button, Card, ElasticScrollView, Screen } from "../components/ui";
import { useAuth } from "../contexts/AuthContext";
import { IS_GERADOR_APP } from "../config/appVariant";
import { canViewServiceQuotas } from "../utils/service-quota-access";
import { listServiceQuotas, refreshServiceQuotas, type ServiceQuotas } from "../services/cotas-servicos.service";
import { Colors, Spacing } from "../theme";
import ContingencyControl from '../components/ContingencyControl';
import {contingencyRoutingEnabled} from '../config/api';

const number = (value: number) => Number(value).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const date = (value: string) => new Date(value).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
const renderHomologacaoBilling = "https://dashboard.render.com/w/tea-dcd72icipgvc73ahi0p0/billing";
const panels: Record<string, string> = { NEON: "https://console.neon.tech/", AZURE: "https://portal.azure.com/", GEMINI: "https://aistudio.google.com/rate-limit?project=andrade-s-eletricas", RENDER: "https://dashboard.render.com/", RESEND: "https://resend.com/overview", BREVO: "https://app.brevo.com/", NETLIFY: "https://app.netlify.com/teams/andradeenergyltda/billing", SUPABASE: "https://supabase.com/dashboard" };
const categories = [
  { id: "bancos", label: "Bancos de dados", icon: "server-outline" },
  { id: "servidores", label: "Servidores", icon: "cloud-outline" },
  { id: "voz", label: "Voz", icon: "volume-high-outline" },
  { id: "email", label: "E-mail", icon: "mail-outline" },
  { id: "automacao", label: "Automação", icon: "shield-checkmark-outline" },
  { id: "outros", label: "Outros serviços", icon: "grid-outline" },
] as const;
type Category = typeof categories[number]["id"];
const serviceCategory: Record<string, Category> = {
  SUPABASE: "bancos", NEON: "bancos", RENDER: "servidores", NETLIFY: "servidores",
  AZURE: "voz", GEMINI: "voz", RESEND: "email", BREVO: "email", CAPMONSTER: "automacao",
};
const categoryOf = (service: string): Category => serviceCategory[service] ?? "outros";
const confirmedQuotaUsage: Record<string, { used: number; limit: number; label: string }> = {
  "NEON:compute_reserva": { used: 32.43, limit: 100, label: "CU-horas no ciclo" },
  "NETLIFY:creditos": { used: 1662.9, limit: 300, label: "créditos no ciclo" },
  "GEMINI:gemini_35_flash_lite": { used: 3, limit: 500, label: "solicitações no dia de pico do mês" },
  "GEMINI:gemini_38_live": { used: 15530, limit: 65000, label: "tokens no minuto de pico do mês" },
  "GEMINI:gemini_38_flash_lite_tts": { used: 0, limit: 10, label: "solicitações no dia de pico do mês" },
};

function QuotaUsageBar({ percent, label = "utilizado", exhausted = false }: { percent: number; label?: string; exhausted?: boolean }) {
  const caption = exhausted ? "Cota esgotada" : number(percent) + "% " + label;
  return <>
    <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ text: caption }}>
      <View style={[styles.fill, { width: `${Math.min(Math.max(percent, 0), 100)}%`, backgroundColor: percent >= 90 ? "#B54228" : Colors.primary }]}/>
    </View>
    <Text style={styles.text}>{caption}</Text>
  </>;
}

export default function ServiceQuotasScreen() {
  const { usuario } = useAuth();
  const allowed = IS_GERADOR_APP && canViewServiceQuotas(usuario);
  const [data, setData] = useState<ServiceQuotas | null>(null);
  const [busy, setBusy] = useState(false);
  const [selectedCategory, setCategory] = useState<Category>("bancos");
  const [expandedRenderAccount, setExpandedRenderAccount] = useState<string | null>(null);
  const [error, setError] = useState("");
  useFocusEffect(useCallback(() => {
    let active = true;
    if (!allowed) { setData(null); return; }
    setBusy(true); setError("");
    void listServiceQuotas().then(result => { if (active) setData(result); })
      .catch(() => { if (active) setError("Não foi possível carregar as cotas. Tente atualizar."); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [allowed, usuario?.id]));
  async function refresh() {
    if (busy || !allowed) return;
    setBusy(true); setError("");
    try { setData(await (data?.reservaDados?.modo === 'SOMENTE_LEITURA' ? listServiceQuotas() : refreshServiceQuotas())); }
    catch { setError("Não foi possível atualizar agora. Aguarde um minuto e tente novamente."); }
    finally { setBusy(false); }
  }
  const quotaGroups: ServiceQuotas["servicos"][] = [];
  for (const item of data?.servicos ?? []) {
    if (item.servico === "BROWSERBASE") continue;
    const providerGroup = quotaGroups.find(group => group[0].servico === item.servico);
    if (providerGroup) providerGroup.push(item);
    else quotaGroups.push([item]);
  }
  const visibleCategories = categories.filter(item =>
    item.id === "bancos" || item.id === "servidores" ||
    quotaGroups.some(group => categoryOf(group[0].servico) === item.id),
  );
  const category = visibleCategories.some(item => item.id === selectedCategory) ? selectedCategory : "bancos";
  const visibleGroups = quotaGroups.filter(group => categoryOf(group[0].servico) === category);
  const renderQuotas = visibleGroups.find(group => group[0].servico === "RENDER") ?? [];
  const renderAccounts = [
    { id: "principal", label: "Principal" },
    { id: "reserva", label: "Reserva" },
    { id: "homologacao", label: "Homologação" },
  ] as const;
  function renderMetric(item: ServiceQuotas["servicos"][number], index: number, showLabel: boolean) {
    const reading = item.leitura;
    const pct = reading?.percentual;
    const confirmed = !reading && item.consulta?.status === "CONSULTA_MANUAL" &&
      item.consulta.consultado_em.startsWith("2026-11-23")
      ? confirmedQuotaUsage[`${item.servico}:${item.metrica}`] : undefined;
    const partialReadingFresh = item.consulta?.status === "SEM_DADOS_COMPLETOS" && reading && Date.parse(reading.verificado_em) >= Date.parse(item.consulta.consultado_em) - 60_000;
    const stale = reading?.desatualizada || (item.automatico && item.consulta?.status !== "OK" && !partialReadingFresh);
    return <View key={item.metrica} style={index > 0 ? styles.quotaDivider : undefined}>
      {item.servico === "RESEND" ? <Text style={styles.period}>{item.metrica === "emails_dia" ? "Cota diária" : "Cota mensal"}</Text> : showLabel ? <Text style={styles.period}>{item.rotulo}</Text> : null}
                  {item.servico === "SUPABASE" && item.metrica === "banco_bytes" && reading?.limite == null
        ? <Text style={styles.note}>Plano Free · 500 MB por projeto. O tamanho do banco é medido pelo PostgreSQL.</Text>
        : item.observacao && !(confirmed && item.servico === "NETLIFY") ? <Text style={styles.note}>{item.observacao}</Text> : null}
      {item.servico==='CAPMONSTER' && item.saldoDisponivel!=null ? <Text style={styles.balance}>US$ {item.saldoDisponivel.toLocaleString('pt-BR',{minimumFractionDigits:4,maximumFractionDigits:4})} disponíveis</Text> : null}
      {confirmed && item.servico === "NETLIFY" ? <>
        <Text style={styles.period}>Leitura histórica · 23/11/2026</Text>
        <Text style={styles.balance}>0 créditos disponíveis na consulta</Text>
        <Text style={styles.text}>{number(confirmed.used)} créditos reportados · franquia de {number(confirmed.limit)} créditos</Text>
        <QuotaUsageBar percent={Math.min(confirmed.used / confirmed.limit * 100, 100)} label="da franquia atingida na consulta" />
      </> : null}
      {confirmed && item.servico !== "NETLIFY" ? <>
        <Text style={styles.text}>{number(confirmed.used)} de {number(confirmed.limit)} {confirmed.label}</Text>
        <QuotaUsageBar percent={confirmed.used / confirmed.limit * 100} label={item.servico === "GEMINI" ? "do limite no pico" : "utilizado na leitura"} />
      </> : null}
      {item.servico === "NETLIFY" && !reading ? <Text style={styles.note}>Saldo atual indisponível no app. Consulte o painel do Netlify. A leitura histórica de créditos não indica a disponibilidade da API.</Text> : null}
      {reading ? <>
        <Text style={styles.balance}>{reading.limite === null ? (item.servico === "SUPABASE" ? "Uso do banco" : "Consumo disponível · limite do plano não confirmado") : `${item.servico === "AZURE" ? "Estimativa: " : ""}${number(item.unidade === "bytes" ? (reading.restante ?? 0) / 1048576 : reading.restante ?? 0)} ${item.unidade === "bytes" ? "MB" : item.unidade} restantes`}</Text>
        <Text style={styles.text}>Utilizado: {number(item.unidade === "bytes" ? reading.usado / 1048576 : reading.usado)}{reading.limite === null ? "" : ` de ${number(item.unidade === "bytes" ? reading.limite / 1048576 : reading.limite)}`} {item.unidade === "bytes" ? "MB" : item.unidade}</Text>
        {pct != null ? <QuotaUsageBar percent={pct} /> : null}
        <Text style={styles.text}>{item.servico === "BREVO" ? "Plano gratuito · limite diário de envios" : reading.renova_em ? `${item.servico === "SUPABASE" ? "Leitura válida até" : reading.origem === "API_OFICIAL" ? item.servico === "AZURE" ? "Renovação mensal prevista" : "Renovação informada" : "Leitura válida até"}: ${date(reading.renova_em)}` : "Renovação: consulte o período no painel do provedor."}</Text>
        <Text style={styles.note}>{reading.origem === "API_OFICIAL" ? "API oficial" : "Leitura confirmada do painel"} · {date(reading.verificado_em)}</Text>
        {stale ? <Text style={styles.warning}>Consulta desatualizada ou indisponível. Este saldo pode ter mudado.</Text> : null}
      </> : item.servico==='CAPMONSTER' && item.saldoDisponivel!=null ? <Text style={styles.note}>API oficial · {date(item.consulta!.consultado_em)}</Text> : item.consulta?.status === "CONSULTA_MANUAL" && item.observacao ? null : <Text style={styles.text}>{item.automatico ? item.consulta?.status === "SEM_PERMISSAO" ? "A chave configurada não permite consultar o uso." : item.consulta?.status === "PLANO_NAO_SUPORTADO" ? "O plano retornado não permite confirmar a cota gratuita. Confira o saldo no painel." : item.consulta?.status === "SEM_DADOS_COMPLETOS" ? "O Azure ainda não retornou medições para este item no mês. A ausência de dados não significa consumo zero." : "Sem leitura disponível. A consulta automática precisa estar conectada." : "Leitura manual: confira o painel do provedor e informe abaixo os valores para acompanhar o saldo aqui."}</Text>}
    </View>;
  }
  return <Screen><AppHeader title="Cotas de serviços" subtitle="Infraestrutura da plataforma" contextTitle="Administração" contextSubtitle="Uso e limites dos serviços" icon="speedometer-outline" showPlantContext={false} showPlantSwitch={false}/>
    <ElasticScrollView contentContainerStyle={styles.content}>
      {!allowed ? <Card><Text style={styles.title}>Acesso exclusivo de ADM</Text><Text style={styles.text}>Estas informações pertencem à administração da plataforma.</Text></Card> : <>
        <Text style={styles.text}>Avisos no sino e por push em 80%, 90% e 100%, sem repetir a mesma faixa no período. Somente ADM recebe estes avisos no Gerador.</Text>
        {data?.ambiente === "preview" ? <Text style={styles.note}>Homologação · dados e avisos deste ambiente</Text> : null}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {busy ? <ActivityIndicator color={Colors.primary} accessibilityLabel="Consultando cotas"/> : null}
        <Button title={busy ? "Consultando…" : "Atualizar consultas automáticas"} disabled={busy} onPress={() => void refresh()}/>
        <View accessibilityRole="tablist" style={styles.categories}>
          {visibleCategories.map(item => <TouchableOpacity
            key={item.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: category === item.id }}
            onPress={() => {
              setCategory(item.id);
              if (item.id !== "servidores") setExpandedRenderAccount(null);
            }}
            style={[styles.categoryButton, category === item.id && styles.categorySelected]}
          >
            <Ionicons name={item.icon} size={20} color={category === item.id ? Colors.surface : Colors.primary} />
            <Text style={[styles.categoryLabel, category === item.id && styles.categoryLabelSelected]}>{item.label}</Text>
          </TouchableOpacity>)}
        </View>

        {category === "bancos" && data?.reservaDados ? <View style={styles.recoveryStatus}>
          <Text style={styles.text}>
            Banco ativo · {data.reservaDados.banco === "NEON" ? "Neon (somente consulta)" : "Supabase"}
          </Text>
          {data.reservaDados.reservaConfigurada ? <Text style={styles.note}>
            {data.reservaDados.consultaIndisponivel ? "Estado da cópia indisponível"
              : data.reservaDados.prontaParaConsulta ? "Cópia Neon pronta para consulta"
              : "Cópia Neon precisa ser atualizada"}
            {data.reservaDados.ultimaCopia ? ` · ${date(data.reservaDados.ultimaCopia)}` : ""}
          </Text> : null}
        </View> : null}
        {category === "bancos" && data?.reservaDados?.reservaConfigurada && !visibleGroups.some(group => group[0].servico === "NEON") ? <Card>
          <Text style={styles.title}>Neon · banco reserva</Text>
          <Text style={styles.balance}>{data.reservaDados.bancoBytes == null ? "Uso indisponível" : `${number(data.reservaDados.bancoBytes / 1048576)} MiB no PostgreSQL`}</Text>
          <Text style={styles.note}>O tamanho do banco não inclui armazenamento de arquivos. Consulte o painel do Neon para os limites e o consumo do plano.</Text>
          <Text style={styles.link} accessibilityRole="link" onPress={() => void Linking.openURL(panels.NEON).catch(() => setError("Não foi possível abrir o painel."))}>Abrir painel do Neon</Text>
        </Card> : null}
        {category === "servidores" ? <Card>
          <Text accessibilityRole="header" style={styles.title}>Render</Text>
          <View style={styles.renderAccounts}>
            {renderAccounts.map(account => {
              const expanded = expandedRenderAccount === account.id;
              const metrics = renderQuotas.filter(item => item.metrica.endsWith("_" + account.id));
              return <View key={account.id} style={styles.renderAccount}>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                  onPress={() => setExpandedRenderAccount(current => current === account.id ? null : account.id)}
                  style={styles.renderAccountToggle}
                >
                  <Text style={styles.title}>{account.label}</Text>
                  <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={20} color={Colors.primary} />
                </TouchableOpacity>
                {expanded && (
                  account.id === "homologacao" ? <>
                    <Text style={styles.note}>Consulte as cotas da conta de homologação no Render.</Text>
                    <Text style={styles.link} accessibilityRole="link" onPress={() => void Linking.openURL(renderHomologacaoBilling).catch(() => setError("Não foi possível abrir o painel."))}>Abrir painel de Homologação</Text>
                  </> : metrics.length ? metrics.map((item, index) => renderMetric(item, index, true)) :
                    <Text style={styles.note}>Nenhuma cota disponível para esta conta.</Text>
                )}
              </View>;
            })}
          </View>
        </Card> : null}
        {visibleGroups.filter(group => group[0].servico !== "RENDER").map(group => <Card key={group[0].servico}>
          <Text style={styles.title}>{group[0].servico === "NETLIFY" ? "Netlify" : group[0].servico === "RESEND" ? "Resend · e-mails" : group.length > 1 ? group[0].servico : group[0].rotulo}</Text>
          {group.map((item, index) => renderMetric(item, index, group.length > 1))}
          {(panels[group[0].servico] || group[0].servico === "CAPMONSTER") ? <Text style={styles.link} accessibilityRole="link" onPress={() => void Linking.openURL(group[0].servico==='CAPMONSTER'?'https://dash.capmonster.cloud/':panels[group[0].servico]).catch(() => setError("Não foi possível abrir o painel."))}>Abrir painel do provedor</Text> : null}
        </Card>)}
        {category === "servidores" && contingencyRoutingEnabled ? <>
          <Text style={styles.note}>Confira a política de troca e o estado dos servidores no controle abaixo.</Text>
          <ContingencyControl/>
        </> : null}
        {!busy && data && !visibleGroups.length && !(category === "bancos" && data.reservaDados) && category !== "servidores" ? <Text style={styles.note}>Nenhum serviço desta categoria disponível neste ambiente.</Text> : null}
      </>}
    </ElasticScrollView></Screen>;
}
const styles = StyleSheet.create({
  recoveryStatus: { borderLeftWidth: 2, borderLeftColor: Colors.border, paddingLeft: Spacing.sm },
  categories: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  categoryButton: { width: "100%", minHeight: 54, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: Colors.border, borderRadius: 14, backgroundColor: Colors.surface },
  categorySelected: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  categoryLabel: { color: Colors.primary, fontSize: 14, fontWeight: "700", flexShrink: 1 },
  categoryLabelSelected: { color: Colors.surface },
  content: { padding: Spacing.lg, paddingBottom: 40, gap: Spacing.md },
  title: { fontSize: 18, fontWeight: "700", color: Colors.text, marginBottom: 8, flexShrink: 1 },
  text: { color: Colors.text, fontSize: 14, lineHeight: 21, marginBottom: 5 },
  period: { color: Colors.text, fontSize: 15, fontWeight: "700", marginBottom: 8 },
  renderAccounts: { gap: Spacing.md, marginTop: Spacing.sm },
  renderAccount: { backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderRadius: 12, padding: Spacing.md, gap: Spacing.xs },
  renderAccountToggle: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  quotaDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border, marginTop: Spacing.md, paddingTop: Spacing.md },
  balance: { color: Colors.primary, fontSize: 22, fontWeight: "700", marginBottom: 8, flexShrink: 1 },
  note: { color: "#64716A", fontSize: 12, lineHeight: 18 },
  error: { color: "#A52B21", fontSize: 14 }, warning: { color: "#985418", fontSize: 13, lineHeight: 19 },
  track: { height: 8, width: "100%", backgroundColor: "#E4EBE7", borderRadius: 4, overflow: "hidden", marginVertical: 8 },
  fill: { height: 8, borderRadius: 4 }, link: { color: Colors.primary, fontWeight: "700", paddingVertical: 14, minHeight: 44 },
});
