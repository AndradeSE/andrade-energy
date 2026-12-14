import { floatingHidden, loadFloatingPreference, setFloatingHidden, subscribeFloatingHidden } from "../../services/assistant-floating-preference";
import { Ionicons } from "@expo/vector-icons";
import { Redirect, router } from "expo-router";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, Modal, RefreshControl, StyleSheet, Text, View } from "react-native";
import { Switch } from "../../components/assistant/AssistantNativeControls";
import { Pressable, TouchableOpacity } from "../../components/assistant/AssistantNativeControls";
import QuickAccessCarousel from "../../components/QuickAccessCarousel";
import HomeBalance from "../../components/ui/HomeBalance";
import { isAssistantEnabled } from "../../config/environment";
import {
  AppHeader,
  Button,
  ElasticScrollView as ScrollView,
  Loading,
  Screen,
  Section,
} from "../../components/ui";
import { useAuth } from "../../contexts/AuthContext";
import {
  AppDownload,
  baixarAplicativo,
} from "../../services/app-download.service";
import {
  obterPainelComercial,
  PainelComercial,
} from "../../services/comercial.service";
import { Colors, Radius, Shadows, Spacing, Typography } from "../../theme";
import { avisosPassoAPassoAtivos, definirAvisosPassoAPasso } from "../../services/preferencias.service";
import { initialTabKey } from "../../services/navigation-preload.service";

const moeda = (value: unknown) =>
  Number(value ?? 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
export default function HomeComercial() {
  const { usuario, logout } = useAuth();
  const podeTrocarAmbiente = String(usuario?.papel_empresa ?? "").startsWith("COLABORADOR_") ? usuario?.permissoes?.ambientes_gerador === true : usuario?.perfil === "ADMIN";
  const assistantHidden = useSyncExternalStore(subscribeFloatingHidden, floatingHidden);
  useEffect(() => { void loadFloatingPreference(String(usuario?.id ?? "")); }, [usuario?.id]);
  const queryClient = useQueryClient();
  const inicial = queryClient.getQueryData<PainelComercial>(initialTabKey(String(usuario?.id ?? ""), undefined, "comercial"));
  const [data, setData] = useState<PainelComercial | null>(inicial ?? null);
  const [loading, setLoading] = useState(!inicial);
  const [menuAberto, setMenuAberto] = useState(false);
  const [avisosPassoAPasso, setAvisosPassoAPasso] = useState(true);
  useEffect(() => { void avisosPassoAPassoAtivos().then(setAvisosPassoAPasso); }, []);
  const [baixandoApp, setBaixandoApp] = useState<AppDownload | null>(null);
  const [progressoApp, setProgressoApp] = useState(0);
  const baixarApp = async (tipo: AppDownload) => {
    if (baixandoApp) return;
    setBaixandoApp(tipo);
    setProgressoApp(0);
    try {
      await baixarAplicativo(tipo, setProgressoApp);
    } catch (error: any) {
      Alert.alert(
        "Download não concluído",
        error?.message ?? "Não foi possível baixar o aplicativo.",
      );
    } finally {
      setBaixandoApp(null);
      setProgressoApp(0);
    }
  };
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const painel = await obterPainelComercial();
      setData(painel);
      queryClient.setQueryData(initialTabKey(String(usuario?.id ?? ""), undefined, "comercial"), painel);
    } catch (error: any) {
      if (error?.response?.status === 401) {
        await logout();
        Alert.alert(
          "Sessão encerrada",
          "Esta conta entrou em outro aparelho ou a sessão expirou. Entre novamente para ativar este dispositivo.",
        );
        router.replace("/(auth)/login" as any);
        return;
      }
      Alert.alert(
        "Não foi possível carregar a gestão comercial",
        error?.response?.data?.message ??
          "Verifique se o backend e a migração comercial estão atualizados.",
      );
    } finally {
      setLoading(false);
    }
  }, [logout, queryClient, usuario?.id]);
  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) {
    return <Screen edges={["top", "left", "right"]}><Loading /></Screen>;
  }
  const colaboradorComercial = usuario?.papel_empresa === "COLABORADOR_COMERCIAL";
  if (usuario?.perfil !== "ADMIN" && !colaboradorComercial) {
    return <Redirect href="/selecionar-unidade" />;
  }
  const resumo = data?.resumo;
  const financeiro = data?.financeiro;
  return (
    <Screen edges={["top", "left", "right"]}>
      <AppHeader
        collapsePlantContextOnMount
        environmentName="Gestão comercial"
        icon="briefcase-outline"
        onSearch={() => router.push({ pathname: "/pesquisa", params: { perfil: "comercial" } } as any)}
        showPlantContext={false}
        title="Gestão comercial"
        subtitle="Painel administrativo"
        contextTitle={usuario?.nome?.trim() ? "Olá, " + usuario.nome.trim().split(/\s+/)[0] : "Gestão comercial"}
        homeGreeting
        contextSubtitle="Gestão comercial · geradores, assinaturas e empresas"
      />
      <Modal
        animationType="fade"
        transparent
        visible={menuAberto}
        onRequestClose={() => setMenuAberto(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setMenuAberto(false)}>
          <Pressable
            style={styles.drawer}
            onPress={(event) => event.stopPropagation()}
          >
            <View style={styles.drawerHeader}>
              <Text style={styles.drawerTitle}>Gestão comercial</Text>
              <TouchableOpacity onPress={() => setMenuAberto(false)}>
                <Ionicons name="close" size={26} color={Colors.text} />
              </TouchableOpacity>
            </View>
            <DrawerLink
              icon="home-outline"
              label="Painel comercial"
              onPress={() => setMenuAberto(false)}
            />
            <DrawerLink
              icon="pulse-outline"
              label="Clientes ativos"
              onPress={() => {
                setMenuAberto(false);
                router.push("/geradores/monitoramento" as any);
              }}
            />
            <DrawerLink
              icon="business-outline"
              label="Geradores e assinaturas"
              onPress={() => {
                setMenuAberto(false);
                router.push("/geradores/gestao" as any);
              }}
            />
            {!colaboradorComercial ? <DrawerLink
              icon="cash-outline"
              label="Pagamentos e faturamento"
              onPress={() => {
                setMenuAberto(false);
                router.push({
                  pathname: "/geradores/gestao",
                  params: { aba: "PAGAMENTOS" },
                } as any);
              }}
            /> : null}
            {!colaboradorComercial ? <DrawerLink
              icon="layers-outline"
              label="Empresas parceiras"
              onPress={() => {
                setMenuAberto(false);
                router.push("/admin/empresas" as any);
              }}
            /> : null}
            {!colaboradorComercial ? <DrawerLink
              icon="person-add-outline"
              label="Convidar gerador"
              onPress={() => {
                setMenuAberto(false);
                router.push("/geradores/convidar");
              }}
            /> : null}
            <DrawerLink
              icon="download-outline"
              label="Compartilhar app Gerador · Android"
              onPress={() => {
                setMenuAberto(false);
                void baixarApp("gerador");
              }}
            />
            <DrawerLink
              icon="phone-portrait-outline"
              label="Compartilhar app Consumidor · Android"
              onPress={() => {
                setMenuAberto(false);
                void baixarApp("consumidor");
              }}
            />
            <DrawerLink
              icon="person-circle-outline"
              label="Perfil administrativo"
              onPress={() => {
                setMenuAberto(false);
                router.push({
                  pathname: "/admin/perfil",
                  params: { origem: "comercial" },
                } as any);
              }}
            />
            <View style={styles.drawerPreference}><Ionicons name="navigate-circle-outline" size={22} color={Colors.primary} /><Text style={styles.drawerPreferenceText}>Avisos passo a passo</Text><Switch value={avisosPassoAPasso} onValueChange={(valor) => { setAvisosPassoAPasso(valor); void definirAvisosPassoAPasso(valor); }} trackColor={{ false: Colors.border, true: Colors.primary }} /></View>
            <View style={styles.drawerDivider} />
            <DrawerLink
              danger
              icon="log-out-outline"
              label="Sair da conta"
              onPress={() => {
                setMenuAberto(false);
                void logout();
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={loading && Boolean(data)}
            onRefresh={load}
            colors={[Colors.primary]}
          />
        }
      >
        {!colaboradorComercial && !loading && data ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Abrir pagamentos e faturamento"
            activeOpacity={0.9}
            onPress={() => router.push({ pathname: "/geradores/gestao", params: { aba: "PAGAMENTOS" } } as any)}
          >
            <HomeBalance
              title="Receita mensal prevista"
              value={moeda(resumo?.receitaMensalPrevista)}
              progress={(() => {
                const recebido = Number(financeiro?.recebidoNoMes ?? 0);
                const total = recebido + Number(financeiro?.pendenteNoMes ?? 0);
                return total > 0 ? recebido / total : 0;
              })()}
              details={[
                { label: "Recebido no mês", value: moeda(financeiro?.recebidoNoMes) },
                { label: "Pendente", value: moeda(financeiro?.pendenteNoMes) },
              ]}
            />
          </TouchableOpacity>
        ) : null}
          <QuickAccessCarousel
            shortcuts={colaboradorComercial ? undefined : [
              { icon: "pulse-outline", label: "Clientes ativos", onPress: () => router.push("/geradores/monitoramento" as any) },
              { icon: "business-outline", label: "Geradores", onPress: () => router.push("/geradores/gestao" as any) },
              { icon: "person-add-outline", label: "Convidar", onPress: () => router.push("/geradores/convidar") },
              { icon: "layers-outline", label: "Empresas", onPress: () => router.push("/admin/empresas" as any) },
            ]}
            addedItemIds={podeTrocarAmbiente ? ["trocar-ambiente"] : []}
            storageKey={`comercial-home-${usuario?.id ?? "anonimo"}`}
            items={([
              ...(podeTrocarAmbiente ? [{ id: "trocar-ambiente", icon: "swap-horizontal-outline", label: "Trocar ambiente", onPress: () => router.replace("/admin/escolher-area" as any) }] : []),
              { icon: "pulse-outline", label: "Clientes ativos", value: `${data?.resumo.ativas ?? 0} monitorados`, onPress: () => router.push("/geradores/monitoramento" as any) },
              { icon: "layers-outline", label: "Empresas parceiras", value: "Identidade e operação", onPress: () => router.push("/admin/empresas" as any) },
              { icon: "person-add-outline", label: "Convidar gerador", onPress: () => router.push("/geradores/convidar") },
              { icon: "people-circle-outline", label: "Colaboradores", value: "Convites e permissões", onPress: () => router.push("/colaboradores?ambiente=comercial" as any) },
              { id: "Compartilhar app Gerador", icon: "download-outline", label: "Compartilhar app Gerador", value: baixandoApp === "gerador" ? `Baixando ${progressoApp}%` : "Para Android", onPress: () => void baixarApp("gerador") },
              { id: "Compartilhar app Consumidor", icon: "phone-portrait-outline", label: "Compartilhar app Consumidor", value: baixandoApp === "consumidor" ? `Baixando ${progressoApp}%` : "Para Android", onPress: () => void baixarApp("consumidor") },
              { icon: "information-circle-outline", label: "Sobre e atualizações", onPress: () => router.push("/sobre") },
              { icon: "person-outline", label: "Meu perfil", onPress: () => router.push("/admin/perfil") },
              ...(isAssistantEnabled && assistantHidden ? [{ icon: "chatbubble-ellipses-outline", label: "Mostrar Solar", onPress: () => void setFloatingHidden(String(usuario?.id ?? ""), false) }] : []),
            ].filter((item) => !colaboradorComercial || ["Clientes ativos", "Tutoriais", "Sobre e atualizações", "Meu perfil", "Mostrar Solar", "Trocar ambiente"].includes(item.label))) as any}
          />
        {!colaboradorComercial && !loading && data ? (
          <View style={styles.financeGrid}>
            <TouchableOpacity
              activeOpacity={0.86}
              onPress={() =>
                router.push({
                  pathname: "/geradores/gestao",
                  params: { aba: "PAGAMENTOS" },
                } as any)
              }
              style={styles.walletCard}
            >
              <View style={styles.walletTop}>
                <View style={styles.walletIcon}>
                  <Ionicons
                    name="wallet-outline"
                    size={21}
                    color={Colors.primary}
                  />
                </View>
                <View style={styles.walletCopy}>
                  <Text style={styles.walletEyebrow}>CARTEIRA COMERCIAL</Text>
                  <Text style={styles.walletValue}>
                    {moeda(financeiro?.totalRecebido)}
                  </Text>
                  <Text style={styles.walletCaption}>
                    Total confirmado pelo Asaas
                  </Text>
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={19}
                  color={Colors.subtitle}
                />
              </View>
              <View style={styles.walletStatus}>
                <Text style={styles.pendingText}>
                  {financeiro?.cobrancasPendentes ?? 0} pendentes
                </Text>
                <Text style={styles.overdueText}>
                  {financeiro?.cobrancasVencidas ?? 0} vencidas
                </Text>
              </View>
            </TouchableOpacity>
          </View>
        ) : null}
        {!colaboradorComercial ? (
          <TouchableOpacity activeOpacity={0.84} onPress={() => router.push("/colaboradores?ambiente=comercial" as any)} style={styles.teamCard}>
            <View style={styles.teamIcon}>
              <Ionicons name="people-circle-outline" size={24} color={Colors.primary} />
            </View>
            <View style={styles.teamCopy}>
              <Text style={styles.teamTitle}>Equipe comercial</Text>
              <Text style={styles.teamText}>Crie logins próprios para colaboradores que administram geradores. Carteira, pagamentos, planos e ferramentas exclusivas do ADM continuam bloqueados.</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={Colors.primary} />
          </TouchableOpacity>
        ) : null}
        {!loading && !data ? (
          <View style={{ gap: Spacing.sm, marginBottom: Spacing.lg }}>
            <Text style={styles.subtitle}>Os números não puderam ser carregados agora.</Text>
            <Button variant="secondary" title="Tentar novamente" onPress={() => void load()} />
          </View>
        ) : null}
        {!colaboradorComercial && data ? (
          <View style={styles.metrics}>
            <Metric
              icon="people-outline"
              label="Assinaturas"
              value={String(resumo?.total ?? 0)}
              onPress={() =>
                router.push({
                  pathname: "/geradores/gestao",
                  params: { aba: "ASSINATURAS" },
                } as any)
              }
            />
            <Metric
              icon="checkmark-circle-outline"
              label="Ativas"
              value={String(resumo?.ativas ?? 0)}
              green
              onPress={() => router.push("/geradores/monitoramento" as any)}
            />
            <Metric
              icon="alert-circle-outline"
              label="Inadimplentes"
              value={String(resumo?.inadimplentes ?? 0)}
              danger
              onPress={() =>
                router.push({
                  pathname: "/geradores/gestao",
                  params: { aba: "PAGAMENTOS" },
                } as any)
              }
            />
          </View>
        ) : null}
        {data ? <><Text style={styles.section}>RESUMO DA OPERAÇÃO COMERCIAL</Text>
        <View style={styles.summary}>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>
              {data?.geradores.length ?? 0}
            </Text>
            <Text style={styles.summaryLabel}>contas geradoras</Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>
              {data?.planos.filter((p) => p.ativo).length ?? 0}
            </Text>
            <Text style={styles.summaryLabel}>planos ativos</Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>
              {data?.documentos.filter((d) => d.ativo).length ?? 0}
            </Text>
            <Text style={styles.summaryLabel}>documentos publicados</Text>
          </View>
        </View></> : null}
      </ScrollView>
    </Screen>
  );
}
function Metric({ icon, label, value, green, danger, onPress }: any) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      activeOpacity={0.8}
      onPress={onPress}
      style={styles.metric}
    >
      <Ionicons
        name={icon}
        size={21}
        color={danger ? Colors.danger : green ? Colors.success : Colors.primary}
      />
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
      <Ionicons
        name="chevron-forward"
        size={14}
        color={Colors.subtitle}
        style={styles.metricChevron}
      />
    </TouchableOpacity>
  );
}
function DrawerLink({ icon, label, onPress, danger = false }: any) {
  return (
    <TouchableOpacity onPress={onPress} style={styles.drawerLink}>
      <Ionicons
        name={icon}
        size={21}
        color={danger ? Colors.danger : Colors.primary}
      />
      <Text style={[styles.drawerLabel, danger && styles.drawerDanger]}>
        {label}
      </Text>
      <Ionicons name="chevron-forward" size={17} color={Colors.subtitle} />
    </TouchableOpacity>
  );
}
const styles = StyleSheet.create({
  header: {
    minHeight: 84,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: Spacing.md,
    paddingBottom: 10,
    backgroundColor: "#083D31",
  },
  headerAction: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  headerCopy: { flex: 1, minWidth: 0, marginLeft: 2 },
  headerLabel: {
    color: "#86EFAC",
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.8,
  },
  headerUser: { marginTop: 3, color: "#FFF", fontSize: 13, fontWeight: "800" },
  profile: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: Radius.round,
    backgroundColor: "rgba(255,255,255,.12)",
  },
  environmentSwitch: {
    minHeight: 38,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    backgroundColor: "#0A503F",
  },
  environmentCurrent: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  environmentLabel: { color: "#D8F0E3", fontSize: 12, fontWeight: "700" },
  environmentAction: {
    marginRight: 4,
    color: "#D1FF83",
    fontSize: 12,
    fontWeight: "900",
  },
  backdrop: {
    flex: 1,
    alignItems: "flex-start",
    backgroundColor: "rgba(15,23,42,.45)",
  },
  drawer: {
    width: "84%",
    height: "100%",
    paddingHorizontal: Spacing.lg,
    paddingTop: 58,
    backgroundColor: Colors.surface,
  },
  drawerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.lg,
  },
  drawerTitle: {
    color: Colors.text,
    fontSize: Typography.title,
    fontWeight: "900",
  },
  drawerLink: {
    minHeight: 55,
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  drawerLabel: {
    flex: 1,
    marginLeft: Spacing.md,
    color: Colors.text,
    fontSize: 14,
    fontWeight: "700",
  },
  drawerDanger: { color: Colors.danger },
  drawerPreference: { minHeight: 54, flexDirection: "row", alignItems: "center", gap: Spacing.md, borderBottomWidth: 1, borderBottomColor: Colors.border },
  drawerPreferenceText: { flex: 1, color: Colors.text, fontSize: Typography.body, fontWeight: "600" },
  drawerDivider: { height: Spacing.md },
  content: { paddingHorizontal: 11, paddingTop: 4, paddingBottom: Spacing.xxl * 2 },
  heading: { marginBottom: Spacing.sm },
  teamCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginTop: Spacing.lg,
    marginBottom: Spacing.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: "#C9DED1",
    borderRadius: Radius.xl,
    backgroundColor: "#F4FAF6",
    ...Shadows.card,
  },
  teamIcon: { width: 46, height: 46, alignItems: "center", justifyContent: "center", borderRadius: Radius.round, backgroundColor: Colors.primaryLight },
  teamCopy: { flex: 1, minWidth: 0 },
  teamTitle: { color: Colors.text, fontSize: Typography.caption, fontWeight: "900" },
  teamText: { marginTop: 3, color: Colors.subtitle, fontSize: 12, lineHeight: 16 },
  eyebrow: {
    color: Colors.primary,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1.1,
  },
  title: {
    marginTop: 4,
    color: Colors.text,
    fontSize: Typography.title,
    fontWeight: "900",
  },
  subtitle: { marginTop: 4, color: Colors.subtitle, lineHeight: 19 },
  metrics: { flexDirection: "row", gap: Spacing.sm, marginTop: Spacing.sm },
  metric: {
    flex: 1,
    minWidth: 0,
    padding: Spacing.sm,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surface,
    ...Shadows.card,
  },
  metricChevron: { position: "absolute", top: 10, right: 9 },
  metricLabel: {
    marginTop: 6,
    color: Colors.subtitle,
    fontSize: 12,
    fontWeight: "800",
  },
  metricValue: {
    marginTop: 3,
    color: Colors.text,
    fontSize: 18,
    fontWeight: "900",
  },
  financeGrid: { gap: Spacing.sm },
  revenueCard: {
    padding: Spacing.lg,
    borderRadius: Radius.xl,
    backgroundColor: "#0A513E",
    ...Shadows.card,
  },
  financeTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  financeEyebrow: {
    color: "#A7F3D0",
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1,
  },
  financeValue: {
    marginTop: 5,
    color: "#FFF",
    fontSize: 28,
    fontWeight: "900",
  },
  financeIcon: {
    width: 46,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: Radius.round,
    backgroundColor: "rgba(255,255,255,.12)",
  },
  financeFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,.16)",
  },
  financeFooterText: { color: "#C8F3D4", fontSize: 12, fontWeight: "700" },
  walletCard: {
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: "#E1EAE5",
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    elevation: 2,
  },
  walletTop: { flexDirection: "row", alignItems: "center" },
  walletIcon: {
    width: 43,
    height: 43,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: Radius.lg,
    backgroundColor: "#D3E6DC",
  },
  walletCopy: { flex: 1, marginLeft: Spacing.sm },
  walletEyebrow: {
    color: Colors.primary,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.8,
  },
  walletValue: {
    marginTop: 2,
    color: Colors.text,
    fontSize: 21,
    fontWeight: "900",
  },
  walletCaption: { marginTop: 1, color: Colors.subtitle, fontSize: 12 },
  walletStatus: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  pendingText: { color: "#9A6700", fontSize: 12, fontWeight: "800" },
  overdueText: { color: Colors.danger, fontSize: 12, fontWeight: "800" },
  section: {
    marginTop: Spacing.xl,
    marginBottom: Spacing.sm,
    color: Colors.subtitle,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1,
  },
  summary: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 6,
    padding: Spacing.sm,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: "#176B55",
    backgroundColor: "#073F32",
    shadowColor: "#042D24",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 5,
  },
  summaryItem: {
    minHeight: 88,
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 5,
    borderRadius: Radius.lg,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  summaryValue: {
    color: "#D1FF83",
    fontSize: 25,
    fontWeight: "900",
    textAlign: "center",
  },
  summaryLabel: {
    maxWidth: 90,
    marginTop: 3,
    color: "#F2F8F5",
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 16,
    textAlign: "center",
  },
});
