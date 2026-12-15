import { Ionicons } from "@expo/vector-icons";
import { router, useGlobalSearchParams, useSegments } from "expo-router";
import { Text, Pressable, View } from "react-native";

import { IS_GERADOR_APP } from "../../config/appVariant";
import AppTabIcon from "./AppTabIcon";
import { useAuth } from "../../contexts/AuthContext";
import CommercialTabs, { CommercialTab } from "../commercial/CommercialTabs";
import { HomeTabIcon, SlidingTabs, appTabBarStyles as styles } from "./AppTabBarFrame";
import { generatorTabAllowed } from "../../services/collaborator-navigation";
import { useNavigationEnvironment } from "../../hooks/useNavigationEnvironment";

type TabItem = {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  route: string;
};

const generatorTabs: TabItem[] = [
  { label: "Clientes", icon: "people-outline", route: "/(tabs)/clientes" },
  { label: "Colaboradores", icon: "people-circle-outline", route: "/(tabs)/equipe" },
  { label: "Operação", icon: "construct-outline", route: "/(tabs)/operacao" },
  { label: "Home", icon: "home-outline", route: "/(tabs)" },
  { label: "Faturamento", icon: "receipt-outline", route: "/(tabs)/faturamento" },
  { label: "Financeiro", icon: "cash-outline", route: "/(tabs)/financeiro" },
  { label: "Contrato", icon: "document-text-outline", route: "/(tabs)/contrato" },
];

const consumerTabs: TabItem[] = [
  { label: "Economia", icon: "flash-outline", route: "/(tabs)/economia" },
  { label: "Faturas", icon: "receipt-outline", route: "/(tabs)/faturas" },
  { label: "Home", icon: "home-outline", route: "/(tabs)" },
  { label: "Contrato", icon: "document-text-outline", route: "/(tabs)/contrato" },
  { label: "Perfil", icon: "person-outline", route: "/(tabs)/perfil" },
];

export default function PersistentAppTabs({ loggedIn }: { loggedIn: boolean }) {
  const { user } = useAuth();
  const navigationEnvironment = useNavigationEnvironment();
  const segments: readonly string[] = useSegments();
  const params = useGlobalSearchParams<{ ambiente?: string; aba?: string }>();
  const firstSegment = String(segments[0] ?? "");
  const secondSegment = String(segments[1] ?? "");
  const hidden =
    !loggedIn ||
    firstSegment === "(tabs)" ||
    firstSegment === "(auth)" ||
    (firstSegment === "admin" && secondSegment === "escolher-area") ||
    (firstSegment === "admin" && secondSegment === "empresas") ||
    firstSegment === "selecionar-unidade" ||
    firstSegment === "selecionar-gerador" ||
    firstSegment === "biometric-lock";

  if (hidden) return null;

  const commercialEnvironment = IS_GERADOR_APP && (
    (user?.papel_empresa === "COLABORADOR_COMERCIAL" && user?.permissoes?.ambientes_gerador !== true) ||
    navigationEnvironment === "comercial"
  );
  if (commercialEnvironment) {
    let active: CommercialTab | undefined;
    if (firstSegment === "admin" && secondSegment === "comercial") active = "HOME";
    if (firstSegment === "geradores" && secondSegment === "gestao") {
      active = params.aba === "ASSINATURAS"
        ? "ASSINATURAS"
        : params.aba === "PAGAMENTOS"
          ? "PAGAMENTOS"
          : params.aba === "PLANOS"
            ? "PLANOS"
            : "GERADORES";
    }
    if (firstSegment === "geradores" && secondSegment === "monitoramento") active = user?.papel_empresa === "COLABORADOR_COMERCIAL" ? "MONITORAMENTO" : "GERADORES";
    return <CommercialTabs active={active} />;
  }

  const baseTabs = IS_GERADOR_APP
      ? generatorTabs
      : consumerTabs;
  const routeNames: Record<string, string> = { Clientes: "clientes", Colaboradores: "equipe", Operação: "operacao", Home: "index", Faturamento: "faturamento", Financeiro: "financeiro", Contrato: "contrato" };
  const tabs = IS_GERADOR_APP ? baseTabs.filter(tab => generatorTabAllowed(routeNames[tab.label] ?? tab.label, user?.papel_empresa, user?.permissoes)) : baseTabs;

  return (
    <SlidingTabs hasHome={tabs.some(tab => tab.label === "Home")}>
      {[...tabs.filter(t => t.label === "Home"), ...tabs.filter(t => t.label !== "Home")].map((tab) => {
        const label = tab.label === "Home" ? "Início" : tab.label;
        return (
        <Pressable
          accessibilityRole="tab"
          accessibilityLabel={`Ir para ${label}`}
          key={tab.label}
          onPress={() => router.push(tab.route as never)}
          style={[styles.item, tab.label === "Home" && styles.homeTarget]}
        >
          <View style={styles.tabIcon}>
            {tab.label === "Home" ? <HomeTabIcon /> : <AppTabIcon name={tab.icon} color="#C4DED6" size={22} />}
          </View>
          <Text
            numberOfLines={1} adjustsFontSizeToFit
            style={[styles.label, tab.label === "Home" && styles.homeLabel]}
          >
            {label}
          </Text>
        </Pressable>
      )})}
    </SlidingTabs>
  );
}
