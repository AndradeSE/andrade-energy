import { buscarUsina, obterConfiguracaoRateio } from "../../services/usinas.service";
import { listarChamadosDaUsina } from "../../services/falta-energia.service";
import { pendenciasDaOperacao, situacaoContasCemig, situacaoFaltaEnergia, situacaoLeituras, situacaoRateio, type SituacaoTarefa } from "../../services/operacao-resumo";
import api from "../../config/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { initialTabKey } from "../../services/navigation-preload.service";
import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useRef, useState } from "react";

import { Alert, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Pressable } from "../../components/assistant/AssistantNativeControls";

import { AppHeader, Button, Card, ElasticScrollView, Screen, Section } from "../../components/ui";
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
  async function atualizarPagina() { setAtualizando(true); try { await Promise.all([carregar(competencia), rateio.refetch(), leituras.refetch(), ...(titular ? [contasCemig.refetch(), chamados.refetch()] : [])]); } finally { setAtualizando(false); } }
  const mesmoUsuario = [user?.id, user?.empresa_id, usinaId] as const;
  // O cofre e os chamados da Cemig são do titular ou ADM, como nas telas de destino.
  const titular = !papel.startsWith("COLABORADOR_");
  const consultar = !!usinaId && acessoConfirmado;
  const rateio = useQuery({ queryKey: ["rateio-configuracao-tela", ...mesmoUsuario, competencia], enabled: consultar && !!competencia, staleTime: 30000, queryFn: () => obterConfiguracaoRateio(usinaId!, competencia) });
  const leituras = useQuery({ queryKey: ["leituras-para-autorizar", ...mesmoUsuario], enabled: consultar, queryFn: async () => (await api.get<{ itens: any[] }>(`/clientes/autoleitura/fila/${encodeURIComponent(usinaId!)}`)).data.itens });
  const contasCemig = useQuery({ queryKey: ["cemig-quitacao", user?.empresa_id, usinaId], enabled: consultar && titular, queryFn: async () => (await api.get(`/usinas/${usinaId}/cemig-quitacao`, { timeout: 20000 })).data });
  const chamados = useQuery({ queryKey: ["falta-energia-usina", ...mesmoUsuario], enabled: consultar && titular, queryFn: () => listarChamadosDaUsina(usinaId!) });
  const pendencias = pendenciasDaOperacao(resumo?.alertas);
  const fechamento = lista[0];

  if (!acessoConfirmado) return <Screen><AppHeader title="Operação" subtitle="Fechamento mensal" contextTitle="Usina do aviso" contextSubtitle="Conferência de acesso" showPlantSwitch={false}/><Card><Text>{!permitido?'Seu acesso à operação não foi liberado.':usinaAviso.isError?'Não foi possível acessar a usina deste aviso.':'Conferindo a usina deste aviso…'}</Text>{usinaAviso.isError?<Button title="Tentar novamente" onPress={()=>void usinaAviso.refetch()}/>:null}</Card></Screen>;
  if (!usinaId) return <Screen><AppHeader showPlantSwitch={false} title="Operação" subtitle="Fechamento mensal" contextTitle="Selecione uma usina" contextSubtitle="Escolha uma usina para consultar a operação" /><Card><Text style={styles.title}>Selecione uma usina</Text><Button title="Selecionar usina" onPress={() => router.push("/selecionar-unidade")} /></Card></Screen>;
  return <Screen><AppHeader showPlantSwitch={false} title="Operação" subtitle="Fechamento mensal" contextTitle={competencia ? `Competência ${competenciaNome(competencia)}` : "Operação mensal"} contextSubtitle={nomeUsina ?? "Usina selecionada"} icon="analytics-outline" />
    {loading ? <TabDataPending /> : <ElasticScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={atualizando} onRefresh={atualizarPagina} tintColor={Colors.primary} colors={[Colors.primary]} />}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>{[...(resumo?.competencias ?? [])].filter((mes: string) => mes <= mesAtual).sort().reverse().map((item: string) => <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: competencia === item }} onPress={() => void selecionarCompetencia(item)} style={[styles.filter, competencia === item && styles.filterSelected]}><Text style={[styles.filterText, competencia === item && styles.filterTextSelected]}>{competenciaNome(item)}</Text></Pressable>)}</ScrollView>

      {!resumo ? <Card style={styles.warningCard}><View style={styles.warningTitle}><Ionicons name="cloud-offline-outline" size={21} color={Colors.warning} /><Text style={styles.warningHeading}>Resumo indisponível agora</Text></View><Text style={styles.warningText}>Os valores do mês não foram carregados.</Text><Button variant="secondary" title="Tentar novamente" onPress={() => void selecionarCompetencia(competencia ?? mesAtual)} /></Card>
        : pendencias.length ? <Card style={styles.warningCard}><View style={styles.warningTitle}><Ionicons name="warning-outline" size={21} color={Colors.warning} /><Text style={styles.warningHeading}>O que falta fazer</Text></View>
          {pendencias.map(item => <Pressable key={item.texto} disabled={!item.rota} accessibilityRole={item.rota ? "button" : undefined} accessibilityLabel={item.acao ? `${item.texto}. ${item.acao}` : item.texto} onPress={() => item.rota && router.push(item.rota === "/operacao/rateio" ? { pathname: item.rota as any, params: { competencia, usinaId } } : item.rota as any)} style={styles.pendencia}>
            <View style={styles.toolCopy}><Text style={styles.pendenciaTexto}>{item.texto}</Text>{item.acao ? <Text style={styles.pendenciaAcao}>{item.acao}</Text> : null}</View>{item.rota ? <Ionicons name="chevron-forward" size={18} color={Colors.warning} /> : null}
          </Pressable>)}</Card>
        : <Card style={styles.readyCard}><View style={styles.warningTitle}><Ionicons name="checkmark-circle-outline" size={21} color={Colors.primary} /><Text style={styles.readyHeading}>Nada pendente neste mês</Text></View></Card>}

      <Section title="Tarefas com a Cemig">
        <Tool icon="git-merge-outline" title="Rateio mensal" detail="Planilha e envio à Cemig" situacao={situacaoRateio(rateio.data, competencia)} onPress={() => router.push({ pathname: "/operacao/rateio" as any, params: { competencia, usinaId } })} />
        <Tool icon="speedometer-outline" title="Envio de leituras" detail="Leituras dos clientes" situacao={situacaoLeituras(leituras.data)} onPress={() => router.push("/operacao/leituras" as any)} />
        <Tool icon="receipt-outline" title="Contas pagas na Cemig" detail="Conferência do pagamento" situacao={situacaoContasCemig(contasCemig.data?.contas)} onPress={() => router.push("/operacao/contas-cemig" as any)} />
        <Tool icon="flash-off-outline" title="Falta de energia" detail="Chamados e protocolos" situacao={situacaoFaltaEnergia(chamados.data)} onPress={() => router.push("/operacao/falta-de-energia")} />
      </Section>

      {resumo ? <Section title="Energia do mês">
        {resumo.fechamentos ? <View style={styles.energia}>
          <Valor label="Gerada" value={energia(resumo.energiaGerada)} /><Valor label="Demanda estimada" value={energia(resumo.energiaAlocada)} />
          <Valor label="Saldo estimado" value={energia(resumo.energiaDisponivel)} /><Valor label="Uso estimado" value={`${Number(resumo.ocupacao ?? 0).toFixed(1).replace(".", ",")}%`} />
        </View> : <Text style={styles.toolDetail}>Aguardando a produção do mês. Os números aparecem depois que a conta da usina for importada.</Text>}
      </Section> : null}

      <Section title="Fechamento">
        {fechamento ? <Tool icon="analytics-outline" title="Fechamento operacional" detail="Geração, compensação e faturas" situacao={fechamento.status === "ABERTO" ? { texto: "Em aberto", tom: "warning" } : { texto: "Fechado", tom: "success" }} onPress={() => router.push(`/operacao/${fechamento.id}`)} />
          : <Tool icon="analytics-outline" title="Fechamento operacional" detail="Registrado quando a produção é importada" situacao={resumo ? { texto: "Sem registro", tom: "info" } : undefined} />}
        {resumo ? <Tool icon="cash-outline" title="Cobrado e recebido" detail={`${moeda(resumo.receitaPrevista)} cobrado dos clientes, com a parte da Cemig · ${moeda(resumo.receitaRecebida)} recebido`} onPress={() => router.push("/(tabs)/financeiro")} /> : null}
        <Tool icon="create-outline" title="Ajuste excepcional" detail="Registrar o fechamento manualmente" onPress={() => router.push("/operacao/novo")} />
      </Section>
    </ElasticScrollView>}
  </Screen>;
}

const corSituacao = { success: "#0B6B43", warning: "#8A5200", info: Colors.subtitle } as const;

function Tool({ icon, title, detail, situacao, onPress }: { icon: keyof typeof Ionicons.glyphMap; title: string; detail: string; situacao?: SituacaoTarefa; onPress?: () => void }) {
  return <Pressable disabled={!onPress} accessibilityRole={onPress ? "button" : undefined} accessibilityLabel={situacao ? `${title}, ${situacao.texto}` : title} onPress={onPress} style={styles.tool}><Ionicons name={icon} size={22} color={Colors.primary} /><View style={styles.toolCopy}><Text style={styles.toolTitle}>{title}</Text><Text style={styles.toolDetail}>{detail}</Text>{situacao ? <Text style={[styles.situacao, { color: corSituacao[situacao.tom] }]}>{situacao.texto}</Text> : null}</View>{onPress ? <Ionicons name="chevron-forward" size={18} color={Colors.subtitle} /> : null}</Pressable>;
}

function Valor({ label, value }: { label: string; value: string }) { return <View style={styles.valor}><Text style={styles.toolDetail}>{label}</Text><Text numberOfLines={1} adjustsFontSizeToFit style={styles.valorTexto}>{value}</Text></View>; }

const styles = StyleSheet.create({
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxl * 3 },
  title: { color: Colors.text, fontSize: Typography.section, fontWeight: "800" },
  filters: { gap: Spacing.sm, paddingBottom: Spacing.lg },
  filter: { paddingHorizontal: Spacing.md, paddingVertical: 10, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.round, backgroundColor: Colors.surface },
  filterSelected: { borderColor: Colors.primary, backgroundColor: Colors.primary },
  filterText: { color: Colors.subtitle, fontWeight: "700", textTransform: "capitalize" },
  filterTextSelected: { color: Colors.surface },
  warningCard: { marginBottom: Spacing.md, borderColor: "#F2C46D", backgroundColor: "#FFF7E6" },
  readyCard: { marginBottom: Spacing.md, borderColor: "#A9D5BA", backgroundColor: "#EDF8F1" },
  warningTitle: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  warningHeading: { flex: 1, color: "#7A4A00", fontWeight: "800" },
  warningText: { marginVertical: Spacing.sm, color: "#7A5A24", lineHeight: 19 },
  readyHeading: { flex: 1, color: Colors.primaryDark, fontWeight: "800" },
  pendencia: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: Spacing.sm, marginTop: Spacing.xs },
  pendenciaTexto: { color: "#5F3D05", fontSize: Typography.body, fontWeight: "700" },
  pendenciaAcao: { marginTop: 2, color: "#7A5A24", fontSize: Typography.small },
  situacao: { marginTop: 3, fontSize: Typography.small, fontWeight: "800" },
  tool: { minHeight: 60, flexDirection: "row", alignItems: "center", gap: Spacing.sm, paddingVertical: Spacing.xs },
  toolCopy: { flex: 1 },
  toolTitle: { color: Colors.text, fontSize: Typography.body, fontWeight: "700" },
  toolDetail: { marginTop: 2, color: Colors.subtitle, fontSize: Typography.small, lineHeight: 17 },
  energia: { flexDirection: "row", flexWrap: "wrap", rowGap: Spacing.md },
  valor: { width: "50%", paddingRight: Spacing.sm },
  valorTexto: { marginTop: 2, color: Colors.text, fontSize: Typography.card, fontWeight: "800" },
});
