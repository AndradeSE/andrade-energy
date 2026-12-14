import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { Text, Alert, DeviceEventEmitter } from "react-native";
import { Pressable } from "../assistant/AssistantNativeControls";

import { IS_GERADOR_APP } from "../../config/appVariant";
import { useAuth } from "../../contexts/AuthContext";
import AppTabBarFrame, { appTabBarStyles as styles } from "./AppTabBarFrame";
import { generatorTabAllowed } from "../../services/collaborator-navigation";
import { Ionicons } from "@expo/vector-icons";

export default function UnifiedExpoTabBar({
  state,
  descriptors,
  navigation,
}: BottomTabBarProps) {
  const { user } = useAuth();
  const colaborador = String(user?.papel_empresa ?? "").startsWith("COLABORADOR_");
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
  const icons:Record<string, keyof typeof Ionicons.glyphMap>={index:"home-outline",clientes:"people-outline",operacao:"settings-outline",faturamento:"document-text-outline",faturas:"document-text-outline",economia:"trending-up-outline",contrato:"reader-outline"};
  return (
    <AppTabBarFrame>
        {primary.map((route) => {
          const routeIndex = state.routes.findIndex((item) => item.key === route.key);
          const focused = state.index === routeIndex;
          const options = descriptors[route.key].options;
          const label = route.name==="index"?"Início":route.name==="faturamento"?"Faturas":String(options.tabBarLabel ?? options.title ?? route.name);
          const color = focused ? "#032D22" : "#E0F3EB";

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
          style={[styles.item, focused && {backgroundColor:"#C1FFCE", borderRadius:18}]}
            >
              <Ionicons name={icons[route.name]} color={color} size={22}/>
              <Text
                numberOfLines={1}
                style={[styles.label, focused && {color:"#032D22"}]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      {(IS_GERADOR_APP || other.length>0) && <Pressable accessibilityRole="button" style={styles.item} onPress={()=>IS_GERADOR_APP && state.routes[state.index].name==="index" ? DeviceEventEmitter.emit("home:mais",other.map(r=>({text:String(descriptors[r.key].options.title??r.name),go:()=>navigation.navigate(r.name)}))) : Alert.alert("Mais",undefined,other.map(r=>({text:String(descriptors[r.key].options.title??r.name),onPress:()=>navigation.navigate(r.name)})),{cancelable:true})}>
          <Ionicons name="ellipsis-horizontal" size={23} color="#FFF"/><Text style={styles.label}>Mais</Text>
        </Pressable>}
    </AppTabBarFrame>
  );
}
