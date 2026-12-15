import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { Text, Pressable, View } from "react-native";

import { IS_GERADOR_APP } from "../../config/appVariant";
import { useAuth } from "../../contexts/AuthContext";
import { HomeTabIcon, SELECTED_TAB, SlidingTabs, appTabBarStyles as styles } from "./AppTabBarFrame";
import { generatorTabAllowed } from "../../services/collaborator-navigation";
import { Ionicons } from "@expo/vector-icons";

export default function UnifiedExpoTabBar({
  state,
  descriptors,
  navigation,
}: BottomTabBarProps) {
  const { user } = useAuth();
  const abasVisiveis = IS_GERADOR_APP
    ? new Set(["clientes", "equipe", "operacao", "index", "faturamento", "financeiro", "contrato"])
    : new Set(["economia", "faturas", "index", "contrato", "perfil"]);
  const routes = state.routes.filter((route) => {
    const options = descriptors[route.key]?.options as any;
    return abasVisiveis.has(route.name) && options?.href !== null && options?.tabBarItemStyle?.display !== "none" && (!IS_GERADOR_APP || generatorTabAllowed(route.name, user?.papel_empresa, user?.permissoes));
  });

  const names = IS_GERADOR_APP ? ["index","clientes","operacao","faturamento"] : ["index","economia","faturas","contrato"];
  const primary = names.flatMap(n=>routes.filter(r=>r.name===n));
  const other=routes.filter(r=>!names.includes(r.name));
  const icons:Record<string, keyof typeof Ionicons.glyphMap>={equipe:"people-circle-outline",financeiro:"cash-outline",perfil:"person-outline",index:"home-outline",clientes:"people-outline",operacao:"settings-outline",faturamento:"document-text-outline",faturas:"document-text-outline",economia:"trending-up-outline",contrato:"reader-outline"};
  const ordered = [...primary, ...other];
  return (
    <SlidingTabs hasHome={ordered[0]?.name === "index"} activeIndex={ordered.findIndex(r => r.key === state.routes[state.index].key)}>
        {ordered.map((route) => {
          const routeIndex = state.routes.findIndex((item) => item.key === route.key);
          const focused = state.index === routeIndex;
          const options = descriptors[route.key].options;
          const label = route.name==="index"?"Início":route.name==="faturamento"?"Faturas":String(options.tabBarLabel ?? options.title ?? route.name);
          const home = route.name === "index";
          const color = focused ? SELECTED_TAB : "#C4DED6";

          return (
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={options.tabBarAccessibilityLabel ?? `Ir para ${label}`}
              key={route.key}
              onPress={() => {
                const event = navigation.emit({
                  type: "tabPress",
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
              }}
              onLongPress={() => navigation.emit({ type: "tabLongPress", target: route.key })}
              style={[styles.item, home && styles.homeTarget]}
            >
              <View style={styles.tabIcon}>
                {home ? <HomeTabIcon /> : <Ionicons name={icons[route.name]} color={color} size={22} />}
              </View>
              <Text
                numberOfLines={1} adjustsFontSizeToFit
                style={[styles.label, focused && styles.labelActive, home && styles.homeLabel]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}

    </SlidingTabs>
  );
}
