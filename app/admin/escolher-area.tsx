import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { LinearGradient } from "expo-linear-gradient";
import { Image, ScrollView, StatusBar, StyleSheet, Text, View } from "react-native";
import { TouchableOpacity } from "../../components/assistant/AssistantNativeControls";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import PortalBrandLogo from "../../components/brand/PortalBrandLogo";
import { useAuth } from "../../contexts/AuthContext";
import { useEmpresa } from "../../contexts/EmpresaContext";
import { obterPainelComercial } from "../../services/comercial.service";
import { listarEmpresas } from "../../services/empresas.service";
import { listarUsinas } from "../../services/usinas.service";
import { Colors, Spacing } from "../../theme";

type AreaId = "comercial" | "usinas" | "empresas";
const CHAVE_ULTIMA_AREA = "admin-ultima-area";
const FUNDO = "#F7F9F7";
const TINTA = "#042F26";

const moeda = (valor: unknown) => Number(valor ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const energia = (valor: number) => `${valor.toLocaleString("pt-BR", { maximumFractionDigits: 0 })} kWh`;

export default function EscolherAreaAdmin() {
  const insets = useSafeAreaInsets();
  const { usuario, logout, exigirEscolhaUsina, usinaSelecionada, selecionarUsina } = useAuth();
  const { empresa } = useEmpresa();
  const principal = empresa.cor_primaria || "#00583D";
  const colaborador = String(usuario?.papel_empresa ?? "").startsWith("COLABORADOR_");
  const permitido = colaborador ? usuario?.permissoes?.ambientes_gerador === true : usuario?.perfil === "ADMIN";
  const veComercial = !colaborador || usuario?.papel_empresa === "COLABORADOR_COMERCIAL";
  const [ultima, setUltima] = useState<AreaId | null>(null);

  useEffect(() => {
    void AsyncStorage.getItem(CHAVE_ULTIMA_AREA).then(valor => {
      if (valor === "comercial" || valor === "usinas" || valor === "empresas") setUltima(valor);
    }).catch(() => undefined);
  }, []);

  // Um número de cada ambiente; se a consulta falhar, o card só fica sem o número.
  const comercial = useQuery({ queryKey: ["escolher-area", "comercial", usuario?.id], queryFn: obterPainelComercial, enabled: Boolean(permitido && veComercial), staleTime: 60_000, retry: false });
  const usinas = useQuery({ queryKey: ["escolher-area", "usinas", usuario?.id], queryFn: listarUsinas, enabled: Boolean(permitido), staleTime: 60_000, retry: false });
  const empresas = useQuery({ queryKey: ["escolher-area", "empresas", usuario?.id], queryFn: listarEmpresas, enabled: Boolean(permitido && !colaborador), staleTime: 60_000, retry: false });

  if (!permitido) { router.replace("/selecionar-unidade"); return null; }

  async function abrirUsinas() {
    // Volta para a última usina usada; as abas conferem se ela ainda existe.
    if (usinaSelecionada?.id) {
      try { await selecionarUsina(usinaSelecionada); router.replace("/(tabs)"); return; } catch { /* segue para a escolha */ }
    }
    exigirEscolhaUsina();
    router.replace("/selecionar-unidade");
  }
  const abrir = (area: AreaId) => {
    void AsyncStorage.setItem(CHAVE_ULTIMA_AREA, area).catch(() => undefined);
    if (area === "comercial") router.replace("/admin/comercial" as any);
    else if (area === "usinas") void abrirUsinas();
    else router.push("/admin/empresas" as any);
  };

  const listaUsinas: any[] = Array.isArray(usinas.data) ? usinas.data : [];
  const geracao = listaUsinas.reduce((soma, usina) => soma + Math.max(0, Number(usina?.fechamento_atual?.energia_gerada ?? 0)), 0);
  const quantidadeEmpresas = Array.isArray(empresas.data) ? empresas.data.length : Array.isArray((empresas.data as any)?.empresas) ? (empresas.data as any).empresas.length : null;
  const areas: { id: AreaId; icon: keyof typeof Ionicons.glyphMap; color: string; title: string; description: string; metric?: string }[] = [
    ...(veComercial ? [{ id: "comercial" as const, icon: "briefcase-outline" as const, color: "#075E45", title: "Gestão Comercial", description: "Planos, assinaturas, cobranças e contratos",
      metric: comercial.data ? `${moeda(comercial.data.resumo?.receitaMensalPrevista)} previstos no mês` : undefined }] : []),
    { id: "usinas", icon: "sunny-outline", color: "#A66A00", title: "Gestão de Usinas", description: "Usinas, clientes, produção, faturas e operação",
      metric: usinas.data ? `${listaUsinas.length} ${listaUsinas.length === 1 ? "usina" : "usinas"}${geracao > 0 ? ` · ${energia(geracao)} no mês` : ""}` : undefined },
    ...(!colaborador ? [{ id: "empresas" as const, icon: "layers-outline" as const, color: principal, title: "Empresas Parceiras", description: "Marcas, usuários e dados separados por empresa",
      metric: quantidadeEmpresas != null ? `${quantidadeEmpresas} ${quantidadeEmpresas === 1 ? "empresa cadastrada" : "empresas cadastradas"}` : undefined }] : []),
  ];
  const continuar = areas.find(area => area.id === ultima);
  const primeiroNome = String(usuario?.nome ?? "").trim().split(/\s+/)[0];

  return <SafeAreaView edges={["left", "right", "bottom"]} style={styles.screen}>
    <StatusBar backgroundColor="transparent" translucent barStyle="dark-content" />
    {/* Fundo com a paisagem solar da abertura, clareada para o texto escuro continuar legível. */}
    <View pointerEvents="none" style={[styles.backdrop, { height: 330 + insets.top }]}>
      <Image resizeMode="cover" source={require("../../assets/images/portal-solar-radiante.png")} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={["rgba(247,249,247,0.55)", "rgba(232,246,237,0.78)", FUNDO]} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
    </View>
    <View style={[styles.header, { paddingTop: insets.top + Spacing.sm }]}>
      <View style={styles.headerTop}>
        {empresa.identidade_personalizada && empresa.logo_url ? <Text numberOfLines={1} style={styles.companyName}>{empresa.nome}</Text> : <PortalBrandLogo height={44} light={false} width={158} />}
        <TouchableOpacity accessibilityLabel="Sair da conta" hitSlop={10} onPress={() => void logout()} style={styles.logoutIcon}><Ionicons name="log-out-outline" size={22} color={Colors.danger} /></TouchableOpacity>
      </View>
      <Text numberOfLines={1} style={styles.hello}>{primeiroNome ? `Olá, ${primeiroNome}` : "Olá"}</Text>
      <Text style={styles.helloSub}>Escolha o ambiente que deseja abrir</Text>
    </View>
    <ScrollView contentContainerStyle={styles.content}>
      {continuar ? <TouchableOpacity accessibilityRole="button" activeOpacity={0.86} onPress={() => abrir(continuar.id)} style={[styles.continue, { backgroundColor: principal }]}>
        <Ionicons name="play-forward" size={20} color="#FFFFFF" />
        <View style={{ flex: 1 }}><Text style={styles.continueLabel}>Continuar em</Text><Text style={styles.continueTitle}>{continuar.title}</Text></View>
        <Ionicons name="arrow-forward" size={20} color="#FFFFFF" />
      </TouchableOpacity> : null}
      {areas.map(area => <TouchableOpacity key={area.id} accessibilityRole="button" activeOpacity={0.84} onPress={() => abrir(area.id)} style={styles.card}>
        <View style={[styles.icon, { backgroundColor: area.color }]}><Ionicons name={area.icon} size={24} color="#FFF" /></View>
        <View style={styles.copy}>
          <Text style={styles.cardTitle}>{area.title}</Text>
          <Text numberOfLines={2} style={styles.cardText}>{area.description}</Text>
          {area.metric ? <Text numberOfLines={1} style={[styles.metric, { color: area.color }]}>{area.metric}</Text> : null}
        </View>
        <Ionicons name="chevron-forward" size={20} color={Colors.subtitle} />
      </TouchableOpacity>)}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: FUNDO },
  backdrop: { position: "absolute", left: 0, right: 0, top: 0, overflow: "hidden" },
  header: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
  headerTop: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  companyName: { flex: 1, color: TINTA, fontSize: 22, fontWeight: "900" },
  logoutIcon: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 22, backgroundColor: "#FDECEC" },
  hello: { marginTop: Spacing.sm, color: TINTA, fontSize: 26, fontWeight: "900" },
  helloSub: { marginTop: 2, color: Colors.subtitle, fontSize: 14 },
  content: { padding: Spacing.lg, paddingTop: Spacing.md, gap: 12 },
  continue: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 16 },
  continueLabel: { color: "#CDEBDE", fontSize: 12, fontWeight: "700" },
  continueTitle: { color: "#FFFFFF", fontSize: 17, fontWeight: "900" },
  card: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.96)", borderWidth: 1, borderColor: "#E1EAE5", elevation: 3 },
  icon: { width: 48, height: 48, alignItems: "center", justifyContent: "center", borderRadius: 14 },
  copy: { flex: 1, minWidth: 0 },
  cardTitle: { color: TINTA, fontSize: 17, fontWeight: "900" },
  cardText: { marginTop: 2, color: Colors.subtitle, fontSize: 13 },
  metric: { marginTop: 5, fontSize: 13, fontWeight: "800" },
});
