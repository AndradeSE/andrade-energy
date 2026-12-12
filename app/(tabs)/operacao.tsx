import { IndicatorGradient } from "../../components/ui/IndicatorGradient";
import { buscarUsina } from "../../services/usinas.service";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { initialTabKey } from "../../services/navigation-preload.service";
import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";

import { Alert, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Pressable } from "../../components/assistant/AssistantNativeControls";

import { AppHeader, Badge, Button, Card, ElasticFlatList as FlatList, EmptyState, Metric, Screen, Section } from "../../components/ui";
import TabDataPending from "../../components/ui/TabDataPending";
import { listarFechamentos, obterResumoOperacao } from "../../services/fechamentos.service";
import { useAuth } from "../../contexts/AuthContext";

import { Colors, Radius, Spacing, Typography } from "../../theme";

const energia = (valor: unknown) => `${Number(valor ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} kWh`;
const moeda = (valor: unknown) => Number(valor ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const competenciaNome = (valor: string) => {
  const [ano, mes] = valor.split("-");
  if (!ano || !mes) return valor;
  return new Date(Number(ano), Number(mes) - 1, 1).toLocaleDateString("pt-BR", { month: "short", year: "numeric" }).replace(" de ", "/");
};

export default function Operacao() {
  const { solarCompetencia, usinaId: usinaAvisoId } = useLocalSearchParams<{ solarCompetencia?: string; usinaId?: string }>();
  const mesAtual = new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit"}).format(new Date());
  const competenciaSolicitada = typeof solarCompetencia === "string" && /^20\d{2}-(0[1-9]|1[0-2])$/.test(solarCompetencia) && solarCompetencia <= mesAtual ? solarCompetencia : undefined;
  const { user, usinaSelecionada } = useAuth();
  const queryClient = useQueryClient();
  const alvo = typeof usinaAvisoId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(usinaAvisoId) ? usinaAvisoId : undefined;
  const usinaId = alvo ?? usinaSelecionada?.id;
  const papel = String(user?.papel_empresa ?? '');
  const permitido = papel === 'COLABORADOR_COMERCIAL' ? user?.permissoes?.gerador_operacao === true : papel === 'COLABORADOR_GERADOR' ? user?.permissoes?.operacao === true : true;
  const usinaAviso = useQuery({queryKey:['operacao-usina-aviso',user?.id,user?.empresa_id,alvo],enabled:!!alvo&&permitido,queryFn:()=>buscarUsina(alvo!)});
  const acessoConfirmado = permitido && (!alvo || usinaAviso.data?.id === alvo);
  const nomeUsina = alvo ? usinaAviso.data?.nome : usinaSelecionada?.nome;
  const inicial = queryClient.getQueryData<[any, any[]]>(initialTabKey(String(user?.id ?? ""), usinaId, "operacao"));
  const sequencia = useRef(0);
  const [resumo, setResumo] = useState<any>(inicial?.[0]);
  const [lista, setLista] = useState<any[]>((inicial?.[1] ?? []).filter(item => String(item.competencia ?? "").slice(0, 7) === inicial?.[0]?.competencia));
  const [competencia, setCompetencia] = useState<string>(inicial?.[0]?.competencia);
  const competenciaRef = useRef<string | undefined>(inicial?.[0]?.competencia);
  const [loading, setLoading] = useState(!inicial);
  const [atualizando, setAtualizando] = useState(false);

  const carregar = useCallback(async (alvo?: string) => {
    const pedido = ++sequencia.current;
    if (!usinaId || !acessoConfirmado) { setResumo(undefined); setLista([]); setLoading(false); return; }
    try {
      const solicitado=alvo && alvo<=mesAtual ? alvo : undefined;
      let [r, l] = await Promise.all([obterResumoOperacao(solicitado, usinaId), listarFechamentos(usinaId)]);
      if(r.competencia>mesAtual){
        const ultima=[...(r.competencias??[]),...(l??[]).map((item:any)=>String(item.competencia??'').slice(0,7))].filter((mes:string)=>/^20\d{2}-(0[1-9]|1[0-2])$/.test(mes)&&mes<=mesAtual).sort().pop()??mesAtual;
        r=await obterResumoOperacao(ultima,usinaId);
      }
      if (pedido !== sequencia.current) return;
      setResumo(r);
      setCompetencia(r.competencia);
      competenciaRef.current = r.competencia;
      setLista((l ?? []).filter((item: any) => String(item.competencia ?? "").slice(0, 7) === r.competencia));
    } catch (error: any) {
      if (pedido !== sequencia.current) return;
      // Nunca deixa números de outro mês sob a competência escolhida.
      setResumo((anterior: any) => anterior && (!alvo || anterior.competencia === alvo) ? anterior : undefined);
      Alert.alert("Não foi possível carregar a operação", error?.response?.data?.message ?? "Verifique a conexão com o servidor e tente novamente.");
    } finally { if (pedido === sequencia.current) setLoading(false); }
  }, [usinaId, acessoConfirmado]);
  useFocusEffect(useCallback(() => { void carregar(competenciaSolicitada ?? competenciaRef.current); return () => { sequencia.current++; }; }, [carregar, competenciaSolicitada]));

  async function selecionarCompetencia(valor: string) { setCompetencia(valor); setLoading(true); await carregar(valor); }
  async function atualizarPagina() { setAtualizando(true); try { await carregar(competencia); } finally { setAtualizando(false); } }
  const percentualRecebido = resumo?.receitaPrevista > 0 ? Math.min(100, (resumo.receitaRecebida / resumo.receitaPrevista) * 100) : 0;
  const historico = useMemo(() => lista, [lista]);

  if (!acessoConfirmado) return <Screen><AppHeader title="Operação" subtitle="Fechamento mensal" contextTitle="Usina do aviso" contextSubtitle="Conferência de acesso" showPlantSwitch={false}/><Card><Text>{!permitido?'Seu acesso à operação não foi liberado.':usinaAviso.isError?'Não foi possível acessar a usina deste aviso.':'Conferindo a usina deste aviso…'}</Text>{usinaAviso.isError?<Button title="Tentar novamente" onPress={()=>void usinaAviso.refetch()}/>:null}</Card></Screen>;
  if (!usinaId) return <Screen><AppHeader showPlantSwitch={false} title="Operação" subtitle="Fechamento mensal" contextTitle="Selecione uma usina" contextSubtitle="Escolha uma usina para consultar a operação" /><Card><Text style={styles.title}>Selecione uma usina</Text><Button title="Selecionar usina" onPress={() => router.push("/selecionar-unidade")} /></Card></Screen>;
  return <Screen><AppHeader showPlantSwitch={false} title="Operação" subtitle="Fechamento mensal" contextTitle={competencia ? `Competência ${competenciaNome(competencia)}` : "Operação mensal"} contextSubtitle="Geração, compensação e recebimentos" icon="analytics-outline" />
    {loading ? <TabDataPending /> : <FlatList bounces alwaysBounceVertical overScrollMode="always" refreshControl={<RefreshControl refreshing={atualizando} onRefresh={atualizarPagina} tintColor={Colors.primary} colors={[Colors.primary]} />} contentContainerStyle={styles.content} data={historico} keyExtractor={(item) => item.id}
      ListHeaderComponent={<View>
        <Text style={styles.plantName}>{nomeUsina}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>{[...(resumo?.competencias ?? [])].filter((mes:string)=>mes<=mesAtual).sort().reverse().map((item: string) => <Pressable key={item} onPress={() => void selecionarCompetencia(item)} style={[styles.filter, competencia === item && styles.filterSelected]}><Text style={[styles.filterText, competencia === item && styles.filterTextSelected]}>{competenciaNome(item)}</Text></Pressable>)}</ScrollView>
        {!resumo ? <Card style={styles.warningCard}><View style={styles.warningTitle}><Ionicons name="cloud-offline-outline" size={21} color={Colors.warning} /><Text style={styles.warningHeading}>Resumo indisponível agora</Text></View><Text style={styles.warningText}>Os valores abaixo não foram carregados.</Text><Button variant="secondary" title="Tentar novamente" onPress={() => void selecionarCompetencia(competencia ?? mesAtual)} /></Card> : (resumo.alertas ?? []).length ? <Card style={styles.warningCard}><View style={styles.warningTitle}><Ionicons name="warning-outline" size={21} color={Colors.warning} /><Text style={styles.warningHeading}>Pendências antes do fechamento</Text></View>{resumo.alertas.map((alerta: string) => <Text key={alerta} style={styles.warningText}>• {alerta}</Text>)}</Card> : <Card style={styles.readyCard}><View style={styles.warningTitle}><Ionicons name="checkmark-circle" size={22} color={Colors.success} /><Text style={styles.readyHeading}>Competência conferida</Text></View><Text style={styles.readyText}>Produção e faturamento estão disponíveis para o fechamento.</Text></Card>}
        <Section title="Resultado financeiro"><Card style={styles.financialCard}><IndicatorGradient radius={Radius.xl} />
          <View style={styles.financialTop}><Text style={styles.cardLabel}>TOTAL COBRADO DOS CLIENTES</Text>{resumo ? <Badge label={`${Number(percentualRecebido).toFixed(0)}% recebido`} variant={percentualRecebido >= 99 ? "success" : "warning"} /> : null}</View>
          <Text style={styles.revenue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>{resumo ? moeda(resumo.receitaPrevista) : "—"}</Text>
          <Text style={{ marginTop: 4, color: "#D8F0E3", fontSize: 12 }}>Inclui a parte da Cemig nas faturas.</Text>
          <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${percentualRecebido}%` }]} /></View>
          <View style={styles.financialRow}><SmallValue label="RECEBIDO" value={resumo ? moeda(resumo.receitaRecebida) : "—"} /><SmallValue label="PENDENTE" value={resumo ? moeda(resumo.receitaPendente) : "—"} /><SmallValue label="VENCIDAS" value={resumo ? String(resumo.faturasVencidas ?? 0) : "—"} /></View>
        </Card></Section>
        <Section title="Ferramentas"><Card style={styles.toolsCard}>
          <Tool icon="git-merge-outline" title="Rateio mensal" detail="Planilha, saldo da âncora e envio à Cemig" onPress={()=>router.push({pathname:'/operacao/rateio' as any,params:{competencia,usinaId}})} />
          <Tool icon="speedometer-outline" title="Envio de leituras" detail="Leituras recebidas e envio à Cemig" onPress={() => router.push("/operacao/leituras" as any)} />
          <Tool icon="receipt-outline" title="Contas pagas na Cemig" detail="Conferência das contas pagas direto à Cemig" onPress={() => router.push("/operacao/contas-cemig" as any)} />
          <Tool icon="flash-off-outline" title="Falta de energia" detail="Chamados e protocolos da Cemig" onPress={() => router.push("/operacao/falta-de-energia")} />
        </Card></Section>
        <Card style={styles.summaryCard}>
        <View style={styles.heading}><Text style={styles.title}>Fechamento da competência</Text><Text style={styles.subtitle}>Geração registrada e demanda média cadastrada nesta competência.</Text></View>
        <View style={styles.grid}>
          <View style={styles.metric}><Metric compact title="Energia gerada" value={energia(resumo?.energiaGerada)} icon={<Ionicons name="sunny-outline" size={20} color={Colors.primary} />} /></View>
          <View style={styles.metric}><Metric compact title="Demanda estimada" value={energia(resumo?.energiaAlocada)} icon={<Ionicons name="git-merge-outline" size={20} color={Colors.primary} />} /></View>
          <View style={styles.metric}><Metric compact title="Saldo estimado" value={energia(resumo?.energiaDisponivel)} icon={<Ionicons name="battery-half-outline" size={20} color={Colors.primary} />} /></View>
          <View style={styles.metric}><Metric compact title="Uso estimado" value={`${Number(resumo?.ocupacao ?? 0).toFixed(1).replace(".", ",")}%`} icon={<Ionicons name="pie-chart-outline" size={20} color={Colors.primary} />} /></View>
        </View></Card>
        <Card style={styles.conferenceCard}><View style={styles.sectionHeading}><Ionicons name="checkmark-done-outline" size={20} color={Colors.primary} /><View><Text style={styles.title}>Conferência</Text><Text style={styles.subtitle}>Acompanhe o processamento desta competência.</Text></View></View><View style={styles.grid}>
          <View style={styles.metric}><Metric compact title="Usinas processadas" value={`${resumo?.fechamentos ?? 0}/${resumo?.totalUsinas ?? 0}`} icon={<Ionicons name="business-outline" size={20} color={Colors.primary} />} /></View>
          <View style={styles.metric}><Metric compact title="Faturas emitidas" value={resumo?.totalFaturas ?? 0} icon={<Ionicons name="document-text-outline" size={20} color={Colors.primary} />} /></View>
          <View style={styles.metric}><Metric compact title="Faturas pagas" value={resumo?.faturasPagas ?? 0} icon={<Ionicons name="checkmark-circle-outline" size={20} color={Colors.primary} />} /></View>
          <View style={styles.metric}><Metric compact title="Pendentes" value={resumo?.faturasPendentes ?? 0} icon={<Ionicons name="time-outline" size={20} color={Colors.primary} />} /></View>
        </View></Card>
        <View style={styles.adjustmentButton}><Button variant="secondary" title="Registrar ajuste excepcional" icon={<Ionicons name="create-outline" size={20} color={Colors.primary} />} onPress={() => router.push("/operacao/novo")} /></View>
        <Card><Text style={styles.title}>Fechamento desta usina</Text><Text style={styles.subtitle}>Consulte a geração, a alocação projetada e a compensação nas faturas desta competência. O fechamento operacional é independente do vencimento e do pagamento das faturas.</Text></Card>
      </View>}
      renderItem={({ item }) => <Pressable onPress={() => router.push(`/operacao/${item.id}`)}><Card><View style={styles.row}><View style={styles.rowText}><Text numberOfLines={1} style={styles.name}>{item.usinas?.nome ?? "Usina"}</Text><Text style={styles.detail}>{energia(item.energia_gerada)} gerados · {energia(item.energia_alocada)} alocados</Text></View><Badge label={item.status ?? "FECHADO"} variant={item.status === "FECHADO" ? "success" : "warning"} /></View><View style={styles.cardBottom}><Text style={styles.cardMetric}>Faturado: {moeda(item.receita_prevista_faturas ?? item.receita_prevista)}</Text><Text style={styles.occupation}>{Number(item.ocupacao ?? 0).toFixed(1).replace(".", ",")}% ocupado</Text><Ionicons name="chevron-forward" size={18} color={Colors.subtitle} /></View></Card></Pressable>}
      ListEmptyComponent={<EmptyState icon="analytics-outline" title={competencia ? `Sem fechamento registrado para ${competenciaNome(competencia)}` : "Sem fechamento registrado"} subtitle="A usina já está selecionada. Confira a importação da conta geradora desta competência. As faturas dos clientes continuam no resultado financeiro; estar em aberto não impede o registro do fechamento operacional." />}
    />}
  </Screen>;
}

function Tool({ icon, title, detail, onPress }: { icon: keyof typeof Ionicons.glyphMap; title: string; detail: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={styles.tool}><Ionicons name={icon} size={22} color={Colors.primary} /><View style={styles.toolCopy}><Text style={styles.toolTitle}>{title}</Text><Text style={styles.toolDetail}>{detail}</Text></View><Ionicons name="chevron-forward" size={18} color={Colors.subtitle} /></Pressable>;
}

function SmallValue({ label, value }: { label: string; value: string }) { return <View style={styles.smallValue}><Text style={styles.smallLabel}>{label}</Text><Text numberOfLines={1} style={styles.smallText}>{value}</Text></View>; }

const styles = StyleSheet.create({
  plantName: { marginBottom: Spacing.sm, color: Colors.text, fontSize: Typography.card, fontWeight: "800" }, toolsCard: { paddingVertical: Spacing.xs }, tool: { minHeight: 60, flexDirection: "row", alignItems: "center", gap: Spacing.sm, paddingVertical: Spacing.xs }, toolCopy: { flex: 1 }, toolTitle: { color: Colors.text, fontSize: Typography.body, fontWeight: "700" }, toolDetail: { marginTop: 2, color: Colors.subtitle, fontSize: Typography.small, lineHeight: 17 },
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxl * 3 }, filters: { gap: Spacing.sm, paddingBottom: Spacing.lg }, filter: { paddingHorizontal: Spacing.md, paddingVertical: 10, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.round, backgroundColor: Colors.surface }, filterSelected: { borderColor: Colors.primary, backgroundColor: Colors.primary }, filterText: { color: Colors.subtitle, fontWeight: "700", textTransform: "capitalize" }, filterTextSelected: { color: Colors.surface }, heading: { marginBottom: Spacing.lg }, title: { color: Colors.text, fontSize: Typography.section, fontWeight: "800" }, subtitle: { marginTop: Spacing.xs, color: Colors.subtitle, lineHeight: 20 }, summaryCard: { marginBottom: Spacing.xl, paddingBottom: Spacing.sm }, conferenceCard: { marginBottom: Spacing.xl }, sectionHeading: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, marginBottom: Spacing.lg },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", marginBottom: Spacing.sm }, metric: { width: "48%", marginBottom: Spacing.sm }, financialCard: { backgroundColor: Colors.primaryDark }, financialTop: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: Spacing.sm }, cardLabel: { color: "#B7D3C5", fontSize: 12, fontWeight: "800", letterSpacing: 1 }, revenue: { marginTop: 6, color: Colors.surface, fontSize: 28, fontWeight: "900" }, progressTrack: { height: 7, marginVertical: Spacing.md, overflow: "hidden", borderRadius: Radius.round, backgroundColor: "rgba(255,255,255,0.18)" }, progressFill: { height: 7, borderRadius: Radius.round, backgroundColor: "#F6CC32" }, financialRow: { flexDirection: "row", gap: Spacing.sm }, smallValue: { flex: 1 }, smallLabel: { color: "#B7D3C5", fontSize: 12, fontWeight: "800" }, smallText: { marginTop: 4, color: Colors.surface, fontSize: Typography.small, fontWeight: "800" },
  warningCard: { marginBottom: Spacing.md, borderColor: "#F2C46D", backgroundColor: "#FFF7E6" }, readyCard: { marginBottom: Spacing.md, borderColor: "#A9D5BA", backgroundColor: "#EDF8F1" }, warningTitle: { flexDirection: "row", alignItems: "center", gap: Spacing.sm }, warningHeading: { flex: 1, color: "#7A4A00", fontWeight: "800" }, warningText: { marginTop: Spacing.sm, color: "#7A5A24", lineHeight: 19 }, readyHeading: { color: Colors.primaryDark, fontWeight: "800" }, readyText: { marginTop: Spacing.sm, color: Colors.subtitle },
  adjustmentButton: { marginBottom: Spacing.lg }, historyTitle: { marginTop: Spacing.xl, marginBottom: Spacing.md, color: Colors.text, fontSize: Typography.section, fontWeight: "800" }, row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, rowText: { flex: 1, marginRight: Spacing.sm }, name: { color: Colors.text, fontSize: Typography.body, fontWeight: "700" }, detail: { marginTop: 4, color: Colors.subtitle, fontSize: Typography.small }, cardBottom: { flexDirection: "row", alignItems: "center", marginTop: Spacing.md, paddingTop: Spacing.sm, borderTopWidth: 1, borderTopColor: Colors.border }, cardMetric: { flex: 1, color: Colors.text, fontWeight: "700" }, occupation: { marginRight: Spacing.sm, color: Colors.primary, fontSize: Typography.small, fontWeight: "700" },
});
