import AnnualReport from "../../components/AnnualReport";
import { IndicatorGradient } from "../../components/ui/IndicatorGradient";
import { mascaraMoeda, valorMoedaMascarada } from "../../utils/input-masks";
import PixKeyTypeSelector, { PixKeyType } from "../../components/financeiro/PixKeyTypeSelector";
import { Ionicons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import { Redirect, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, BackHandler, RefreshControl, StyleSheet, Text, View } from "react-native";
import { Switch, TextInput, TouchableOpacity } from "../../components/assistant/AssistantNativeControls";

import AndradeBarChart from "../../components/charts/AndradeBarChart";
import { AppHeader, Button, Card, Divider, ElasticScrollView as ScrollView, Metric, Screen, Section } from "../../components/ui";
import TabDataPending from "../../components/ui/TabDataPending";
import * as FinanceiroService from "../../services/financeiro.service";
import * as CarteiraService from "../../services/carteira.service";
import AutenticadorFinanceiro from "../../components/financeiro/AutenticadorFinanceiro";
import HistoricoTransacoes from "../../components/financeiro/HistoricoTransacoes";
import { useAuth } from "../../contexts/AuthContext";
import { initialTabKey } from "../../services/navigation-preload.service";
import { Colors, Radius, Spacing, Typography } from "../../theme";

const moeda = (valor: number) => Number(valor ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default function Financeiro() {
  const { user, usinaSelecionada } = useAuth();
  const queryClient = useQueryClient();
  const inicial = queryClient.getQueryData<[PromiseSettledResult<Awaited<ReturnType<typeof FinanceiroService.carregarFinanceiro>>>, PromiseSettledResult<CarteiraService.Carteira>]>(initialTabKey(String(user?.id ?? ""), usinaSelecionada?.id ?? user?.usina_id, "financeiro"));
  const [loading, setLoading] = useState(!inicial);
  const [atualizando, setAtualizando] = useState(false);
  const [configurando, setConfigurando] = useState(false);
  const [mostrarDetalhesSaldo, setMostrarDetalhesSaldo] = useState(false);
  const [dados, setDados] = useState(() => inicial?.[0]?.status === "fulfilled" ? inicial[0].value : { receitaPrevista: 0, receitaRecebida: 0, valorEmAberto: 0, inadimplentes: 0, ticketMedio: 0, percentualRecebido: 0, totalFaturas: 0, historicoMensal: [] as { competencia: string; valor: number }[] });
  const [carteira, setCarteira] = useState<CarteiraService.Carteira | null>(() => inicial?.[1]?.status === "fulfilled" ? inicial[1].value : null);
  const [pixChave, setPixChave] = useState(""); const [pixTipo, setPixTipo] = useState<PixKeyType>("EMAIL"); const [saque, setSaque] = useState(""); const [senhaFinanceira, setSenhaFinanceira] = useState("");
  const [codigoAutenticador, setCodigoAutenticador] = useState("");
  const [financeiroAutorizado, setFinanceiroAutorizado] = useState(false);
  const [autorizacaoPix, setAutorizacaoPix] = useState("");
  const carregar = useCallback(async () => {
    setFinanceiroAutorizado(false);
    if (!usinaSelecionada?.id && !user?.usina_id) {
      setLoading(false);
      return;
    }
    try {
      const [financeiroResultado, carteiraResultado] = await Promise.allSettled([
        FinanceiroService.carregarFinanceiro(usinaSelecionada?.id ?? user?.usina_id ?? undefined),
        CarteiraService.carregarCarteira(usinaSelecionada?.id ?? user?.usina_id ?? undefined),
      ]);
      if (financeiroResultado.status === "rejected") throw financeiroResultado.reason;
      setDados(financeiroResultado.value);
      setCarteira(carteiraResultado.status === "fulfilled" ? carteiraResultado.value : null);
    } catch (error: any) {
      setCarteira(null);
      Alert.alert(
        "Não foi possível carregar o financeiro",
        error?.response?.data?.message ?? "Verifique a conexão com o servidor e tente novamente.",
      );
    } finally {
      setLoading(false);
    }
  }, [usinaSelecionada?.id, user?.usina_id]);
  useFocusEffect(useCallback(() => { void carregar(); }, [carregar]));
  const sairDaConfiguracao = useCallback(() => {
    setConfigurando(false); setSenhaFinanceira(""); setCodigoAutenticador(""); setFinanceiroAutorizado(false); setAutorizacaoPix("");
  }, []);
  useFocusEffect(useCallback(() => {
    if (!configurando) return undefined;
    const voltar = BackHandler.addEventListener("hardwareBackPress", () => { sairDaConfiguracao(); return true; });
    return () => voltar.remove();
  }, [configurando, sairDaConfiguracao]));
  async function atualizarPagina() { setAtualizando(true); try { await carregar(); } finally { setAtualizando(false); } }

  async function salvarChavePixComConfirmacao(transferenciaAutomatica = carteira?.transferenciaAutomatica ?? false) {
    if (!financeiroAutorizado) return Alert.alert("Etapa pendente", "Confirme sua senha e o código de 6 dígitos antes de cadastrar a chave Pix.");
    try {
      if (!pixChave.trim()) return Alert.alert("Chave Pix", "Informe a chave que deseja cadastrar.");
      const titular = await CarteiraService.validarChavePix(pixTipo, pixChave);
      const detalhes = [titular.nome, titular.cpfCnpj, titular.banco].filter(Boolean).join("\n");
      Alert.alert("Confirme o titular da chave", `${detalhes}\n\nSó confirme se estes dados pertencem ao destinatário correto.`, [
        { text: "Cancelar", style: "cancel" },
        { text: "Confirmar e salvar", onPress: async () => {
          try {
            const updated = await CarteiraService.salvarCarteira({ usinaId: usinaSelecionada?.id ?? user?.usina_id ?? undefined, pixTipo, pixChave, pixTitularNome: titular.nome, transferenciaAutomatica, senhaAtual: senhaFinanceira, codigoAutenticador, autorizacaoPix });
            setCarteira(updated); setPixChave(""); setSenhaFinanceira(""); setCodigoAutenticador(""); setFinanceiroAutorizado(false); Alert.alert("Carteira", "Chave salva com segurança.");
          } catch (error: any) { Alert.alert("Carteira", error?.response?.data?.message ?? "Não foi possível salvar."); }
        } },
      ]);
    } catch (error: any) { Alert.alert("Chave Pix não validada", error?.response?.data?.message ?? "Não foi possível consultar o titular desta chave."); }
  }

  async function alternarTransferenciaAutomatica(value: boolean) {
    if (value && !carteira?.pixChaveMascarada) return Alert.alert("Chave Pix necessária", "Use 'Validar titular e salvar' antes de ligar a transferência automática.");
    try {
      const updated = await CarteiraService.alterarTransferenciaAutomatica(value, usinaSelecionada?.id ?? user?.usina_id ?? undefined);
      setCarteira(updated);
      Alert.alert("Transferência automática", value ? "Ativada com sucesso." : "Desativada com sucesso.");
    } catch (error: any) { Alert.alert("Carteira", error?.response?.data?.message ?? "Não foi possível alterar a automação."); }
  }

  if (!usinaSelecionada?.id && !user?.usina_id) {
    return <Redirect href="/selecionar-unidade" />;
  }

  if (configurando && carteira) {
    return <Screen><AppHeader variant="subpage" title="Configurar recebimento" subtitle="Chave Pix, segurança e transferências" contextTitle="Configurar recebimento" contextSubtitle="Financeiro" icon="settings-outline" onBack={sairDaConfiguracao} />
      <ScrollView key="configuracao" refreshControl={<RefreshControl refreshing={atualizando} onRefresh={atualizarPagina} tintColor={Colors.primary} colors={[Colors.primary]} />} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Text style={styles.sectionLead}>Disponível para transferência: {moeda(carteira.saldoDisponivel)}</Text>
        <AutenticadorFinanceiro base="/carteira" ativo={carteira.autenticadorAtivo} senhaAtual={senhaFinanceira} onSenhaAtual={setSenhaFinanceira} codigo={codigoAutenticador} onCodigo={setCodigoAutenticador} onAutorizado={setFinanceiroAutorizado} onAutorizacaoPix={setAutorizacaoPix} onAtivo={() => void carregar()} /><Card><Text style={styles.inputLabel}>Chave Pix deste gerador</Text><Text style={styles.cardSubtitle}>Digite a chave antes de confirmar o código. Só “Validar titular e salvar” consulta o titular e grava a chave.</Text><PixKeyTypeSelector pixKey={pixChave} value={pixTipo} onChange={setPixTipo} /><TextInput style={styles.input} autoCapitalize="none" value={pixChave} onChangeText={setPixChave} placeholderTextColor={Colors.subtitle} placeholder={carteira.pixChaveMascarada ?? "CPF/CNPJ, e-mail, telefone ou chave aleatória"} /><Button title="Validar titular e salvar" style={!financeiroAutorizado ? { opacity: 0.45 } : undefined} onPress={() => void salvarChavePixComConfirmacao()} />{carteira.pixChaveMascarada ? <View style={styles.savedPix}><View style={styles.savedPixIcon}><Ionicons name="checkmark-circle" size={22} color={Colors.primary} /></View><View style={styles.savedPixCopy}><Text style={styles.savedPixLabel}>CHAVE PIX SALVA</Text><Text style={styles.savedPixKey}>{carteira.pixChaveMascarada}</Text><Text style={styles.savedPixHolder}>Titular: {carteira.pixTitularNome || "Titular não informado"}</Text></View></View> : null}<Divider /><View style={styles.autoRow}><View style={styles.autoCopy}><Text style={styles.cardTitle}>Transferência automática</Text><Text style={styles.cardSubtitle}>Liga ou desliga usando a chave Pix já salva; não altera a chave digitada acima.</Text></View><Switch value={carteira.transferenciaAutomatica} trackColor={{ false: Colors.border, true: Colors.primary }} onValueChange={(value) => void alternarTransferenciaAutomatica(value)} /></View><Divider /><Text style={styles.inputLabel}>Transferência manual</Text><TextInput style={styles.input} keyboardType="decimal-pad" value={saque} onChangeText={v => setSaque(mascaraMoeda(v))} accessibilityLabel="Valor da transferência manual" placeholder="R$ 0,00" placeholderTextColor={Colors.subtitle} /><Button title="Transferir valor" disabled={!carteira.pixChaveMascarada || carteira.saldoDisponivel <= 0} onPress={() => { if (!financeiroAutorizado) return Alert.alert("Etapa pendente", "Confirme sua senha e o código de 6 dígitos antes de transferir."); const valor = valorMoedaMascarada(saque); if (!(valor > 0)) return Alert.alert("Valor inválido", "Informe o valor a transferir."); Alert.alert("Confirmar Pix", `Transferir ${moeda(valor)} para ${carteira.pixChaveMascarada}?`, [{ text: "Cancelar", style: "cancel" }, { text: "Transferir", onPress: async () => { try { await CarteiraService.transferir(valor, senhaFinanceira, codigoAutenticador, usinaSelecionada?.id ?? user?.usina_id ?? undefined); setSaque(""); setSenhaFinanceira(""); setCodigoAutenticador(""); setFinanceiroAutorizado(false); await carregar(); Alert.alert("Transferência solicitada", "A operação foi enviada para processamento."); } catch (error: any) { Alert.alert("Carteira", error?.response?.data?.message ?? "Transferência não concluída."); } } }]); }} /></Card>
      </ScrollView>
    </Screen>;
  }

  return <Screen><AppHeader collapsePlantContextOnMount title="Financeiro" subtitle="Receita da carteira" contextTitle={loading ? "Carregando…" : moeda(dados.receitaRecebida)} contextSubtitle={loading ? "Receita da carteira" : `${dados.percentualRecebido.toFixed(1).replace(".", ",")}% da receita recebida`} icon="wallet-outline" />
    {loading ? <TabDataPending /> : <ScrollView bounces alwaysBounceVertical overScrollMode="always" refreshControl={<RefreshControl refreshing={atualizando} onRefresh={atualizarPagina} tintColor={Colors.primary} colors={[Colors.primary]} />} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <Section title="Resumo financeiro"><View style={styles.grid}>
        <View style={styles.metric}><Metric compact title="Receita prevista" value={moeda(dados.receitaPrevista)} icon={<Ionicons name="trending-up-outline" size={20} color={Colors.primary} />} /></View>
        <View style={styles.metric}><Metric compact title="Recebido" value={moeda(dados.receitaRecebida)} icon={<Ionicons name="checkmark-circle-outline" size={20} color={Colors.primary} />} /></View>
        <View style={styles.metric}><Metric compact title="Em aberto" value={moeda(dados.valorEmAberto)} icon={<Ionicons name="time-outline" size={20} color={Colors.warning} />} /></View>
        <View style={styles.metric}><Metric compact title="Faturas" value={dados.totalFaturas} icon={<Ionicons name="receipt-outline" size={20} color={Colors.primary} />} /></View>
      </View></Section>
      <AnnualReport key={usinaSelecionada?.id??user?.usina_id} owner={String(user?.papel_empresa??"").startsWith("COLABORADOR")?"":String(user?.id??"")} plant={String(usinaSelecionada?.id??user?.usina_id??"")}/>{carteira ? <Section title="Carteira"><Card style={styles.walletCard}><IndicatorGradient radius={Radius.xl} /><View style={styles.walletHeading}><Text style={[styles.walletLabel, { flex: 1 }]}>VALOR DISPONÍVEL PARA TRANSFERÊNCIA</Text><TouchableOpacity accessibilityRole="button" accessibilityLabel={mostrarDetalhesSaldo ? "Recolher explicação do saldo" : "Mostrar explicação do saldo"} accessibilityState={{ expanded: mostrarDetalhesSaldo }} onPress={() => setMostrarDetalhesSaldo(value => !value)} style={styles.walletInfo}><Ionicons name="information-circle-outline" size={25} color="#CDEBDD" /></TouchableOpacity></View><Text style={styles.walletValue}>{moeda(carteira.saldoDisponivel)}</Text><Text style={styles.walletPending}>{moeda(carteira.saldoPendente)} em recebíveis pendentes</Text>{mostrarDetalhesSaldo && carteira.recebimentoBruto != null ? <View accessibilityLiveRegion="polite" style={styles.walletDetails}><Text style={styles.walletPending}>Recebimentos brutos: {moeda(carteira.recebimentoBruto)}</Text><Text style={styles.walletPending}>Tarifas de recebimento (boleto/Pix): {carteira.tarifasRecebimento != null ? moeda(carteira.tarifasRecebimento) : "aguardando confirmação do Asaas"}</Text><Text style={styles.walletPending}>Líquido dos recebimentos: {carteira.recebimentoLiquido != null ? moeda(carteira.recebimentoLiquido) : "aguardando confirmação do Asaas"}</Text><Text style={styles.walletPending}>O disponível nesta usina considera tarifas, repasses e a liberação do saldo pelo Asaas.</Text><Text style={styles.walletPending}>Saldo da conta Asaas: {carteira.saldoAsaas != null ? moeda(carteira.saldoAsaas) : "consulta indisponível"}. O saldo da conta pode incluir outros recebimentos do titular.</Text></View> : null}</Card><Button title="Configurar recebimento e transferir" variant="secondary" icon={<Ionicons name="settings-outline" size={20} color={Colors.primary} />} onPress={() => setConfigurando(true)} style={styles.billingButton} /><HistoricoTransacoes cobrancas={carteira.cobrancas} transferencias={carteira.transferencias}/></Section> : null}

      <Card><View style={styles.progressHeader}><View><Text style={styles.cardTitle}>Recebimento</Text><Text style={styles.cardSubtitle}>Percentual realizado da carteira</Text></View><Text style={styles.percent}>{dados.percentualRecebido.toFixed(1).replace(".", ",")}%</Text></View><View style={styles.track}><View style={[styles.progress, { width: `${Math.min(Math.max(dados.percentualRecebido, 0), 100)}%` }]} /></View></Card>

      <Section title="Evolução do faturamento"><AndradeBarChart title="Receita por competência" subtitle="Valores faturados por mês" data={dados.historicoMensal.map((item) => ({ label: ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"][Number(item.competencia.split("/")[0]) - 1] ?? item.competencia.split("/")[0], value: item.valor }))} /></Section>

      <Section title="Indicadores"><Card><Info label="Ticket médio" value={moeda(dados.ticketMedio)} /><Divider /><Info label="Inadimplentes" value={String(dados.inadimplentes)} warning={dados.inadimplentes > 0} /><Divider /><Info label="Valor em aberto" value={moeda(dados.valorEmAberto)} /></Card></Section>
    </ScrollView>}
  </Screen>;
}

function Info({ label, value, warning = false }: { label: string; value: string; warning?: boolean }) { return <View style={styles.info}><Text style={styles.infoLabel}>{label}</Text><Text style={[styles.infoValue, warning && styles.warning]}>{value}</Text></View>; }

const styles = StyleSheet.create({
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxl * 3 }, billingButton: { marginBottom: Spacing.lg }, grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" }, metric: { width: "48%", marginBottom: Spacing.sm },
  billingActionsCard: { padding: Spacing.md, borderColor: "#C9DED1", backgroundColor: Colors.surface }, billingTitle: { color: Colors.primaryDark, fontSize: Typography.card, fontWeight: "900" }, billingSubtitle: { marginTop: 4, marginBottom: Spacing.sm, color: Colors.subtitle, fontSize: Typography.small, lineHeight: 18 }, fixedActions: { gap: Spacing.xs }, quickAction: { minHeight: 68, flexDirection: "row", alignItems: "center", paddingVertical: Spacing.sm, paddingHorizontal: Spacing.sm, borderWidth: 1, borderColor: "#D6E4DC", borderRadius: Radius.md, backgroundColor: "#F8FBF9" }, quickActionActive: { borderColor: Colors.primary, backgroundColor: Colors.primaryLight, opacity: 0.82 }, quickIcon: { width: 42, height: 42, alignItems: "center", justifyContent: "center", borderRadius: Radius.md, backgroundColor: Colors.primaryLight }, quickCopy: { flex: 1, minWidth: 0, marginHorizontal: Spacing.sm }, quickLabel: { color: Colors.text, fontSize: Typography.small, fontWeight: "900" }, quickDescription: { marginTop: 3, color: Colors.subtitle, fontSize: 12 }, sectionLead: { marginBottom: Spacing.sm, color: Colors.subtitle, fontSize: Typography.small, lineHeight: 19 },
  pdfPasswordNotice: { marginBottom: Spacing.sm, padding: Spacing.sm, borderWidth: 1, borderColor: "#E8C879", borderRadius: Radius.md, backgroundColor: "#FFF9E8" }, noticeTitleRow: { flexDirection: "row", alignItems: "center", gap: 7, marginBottom: 4 }, noticeTitle: { color: Colors.text, fontWeight: "900" }, noticeText: { marginBottom: Spacing.sm, color: Colors.subtitle, fontSize: 12, lineHeight: 17 }, passwordHint: { marginTop: -6, color: Colors.subtitle, fontSize: 12, lineHeight: 16 },
  progressHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, cardTitle: { color: Colors.text, fontSize: Typography.card, fontWeight: "700" }, cardSubtitle: { marginTop: 4, color: Colors.subtitle, fontSize: Typography.small }, percent: { color: Colors.primary, fontSize: Typography.section, fontWeight: "800" },
  track: { height: 10, overflow: "hidden", marginTop: Spacing.lg, borderRadius: Radius.round, backgroundColor: Colors.border }, progress: { height: "100%", borderRadius: Radius.round, backgroundColor: Colors.primary },
  info: { minHeight: 54, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, infoLabel: { color: Colors.subtitle }, infoValue: { color: Colors.text, fontWeight: "700" }, warning: { color: Colors.danger },
  walletHeading: { flexDirection: "row", alignItems: "center", gap: 8 }, walletInfo: { minWidth: 44, minHeight: 44, justifyContent: "center", alignItems: "center" }, walletDetails: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: "#39715F" },
  walletCard: { backgroundColor: "#083f31" }, walletLabel: { color: "#9FE0BF", fontSize: 12, fontWeight: "800", letterSpacing: 1.2 }, walletValue: { marginTop: 8, color: "#FFFFFF", fontSize: 36, fontWeight: "900" }, walletPending: { marginTop: 5, color: "#CDEBDD" }, autoRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 16 }, autoCopy: { flex: 1 }, inputLabel: { marginBottom: 6, color: Colors.text, fontWeight: "700" }, input: { minHeight: 48, marginBottom: 12, paddingHorizontal: 14, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, color: Colors.text, backgroundColor: Colors.background },
  passwordInputWrap: { minHeight: 48, flexDirection: "row", alignItems: "center", marginBottom: 12, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, backgroundColor: Colors.background }, passwordInput: { flex: 1, minHeight: 46, paddingLeft: 14, paddingRight: 8, color: Colors.text }, passwordToggle: { alignItems: "center", justifyContent: "center", alignSelf: "stretch", paddingHorizontal: 14 }, savedPix: { flexDirection: "row", alignItems: "center", marginTop: Spacing.sm, padding: Spacing.sm, borderWidth: 1, borderColor: "#C9DED1", borderRadius: Radius.md, backgroundColor: Colors.primaryLight }, savedPixIcon: { marginRight: Spacing.sm }, savedPixCopy: { flex: 1 }, savedPixLabel: { color: Colors.primary, fontSize: 12, fontWeight: "900", letterSpacing: .8 }, savedPixKey: { marginTop: 3, color: Colors.text, fontSize: Typography.small, fontWeight: "900" }, savedPixHolder: { marginTop: 3, color: Colors.subtitle, fontSize: 12 },
  emailListTitle: { marginTop: Spacing.lg, marginBottom: Spacing.sm, color: Colors.subtitle, fontSize: 12, fontWeight: "900", letterSpacing: .8 }, emailUnit: { minHeight: 66, flexDirection: "row", alignItems: "center", marginBottom: Spacing.sm, padding: Spacing.sm, borderWidth: 1, borderColor: "#C9DED1", borderRadius: Radius.lg, backgroundColor: Colors.surface }, emailUnitIcon: { width: 42, height: 42, alignItems: "center", justifyContent: "center", borderRadius: Radius.md, backgroundColor: Colors.primaryLight }, emailUnitCopy: { flex: 1, marginLeft: Spacing.sm }, emailUnitNumber: { color: Colors.text, fontSize: Typography.small, fontWeight: "900" }, emailUnitClient: { marginTop: 3, color: Colors.subtitle, fontSize: 12 }, emailUnitAction: { flexDirection: "row", alignItems: "center", gap: 2 }, emailUnitActionText: { color: Colors.primary, fontSize: 12, fontWeight: "900" },
});
