import { Ionicons } from "@expo/vector-icons";
import { useIsFocused } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { Children, type ReactNode, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Alert, Animated, AppState, Easing, ImageBackground, type ImageSourcePropType, Linking, StyleSheet, Text, View } from "react-native";
import { Pressable } from "../assistant/AssistantNativeControls";
import { buscarClimaUsina, type ClimaUsina } from "../../services/usina-clima.service";
import { useAuth } from "../../contexts/AuthContext";
import api from "../../config/api";
import WeatherScene from "./WeatherScene";

const weatherBackgrounds = {
  sol: require("../../assets/images/weather/solar-sunny.png"),
  nublado: require("../../assets/images/weather/solar-cloudy.png"),
  chuva: require("../../assets/images/weather/solar-rainy.png"),
  noite: require("../../assets/images/weather/solar-night.png"),
};

export default function PlantWeatherCover({ usinaId, unidadeId, source, photoUri, compact, children }: { usinaId?: string; unidadeId?: string; source: ImageSourcePropType; compact?: boolean; photoUri?: string | null; children: ReactNode }) {
  const entityId = unidadeId || usinaId;
  const entityLabel = unidadeId ? "unidade" : "usina";
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const focused = useIsFocused();
  const { usuario } = useAuth();
  const [active, setActive] = useState(AppState.currentState === "active");
  const [reduced, setReduced] = useState(true);
  const phase = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const state = AppState.addEventListener("change", value => setActive(value === "active"));
    const motion = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReduced(value); }).catch(() => undefined);
    return () => { mounted = false; state.remove(); motion.remove(); };
  }, []);
  const query = useQuery<ClimaUsina>({
    queryKey: [unidadeId ? "clima-unidade" : "clima-usina", usuario?.empresa_id, usuario?.id, entityId],
    queryFn: async () => unidadeId ? (await api.get<ClimaUsina>(`/clientes/unidade/${encodeURIComponent(unidadeId)}/clima`, { timeout: 15_000 })).data : buscarClimaUsina(usinaId!),
    enabled: focused && active && Boolean(usuario?.id && entityId),
    staleTime: 10 * 60_000, refetchInterval: focused && active ? 15 * 60_000 : false,
    refetchIntervalInBackground: false, retry: false,
  });
  const climate = query.data;
  const fresh = climate?.disponivel === true && Number.isFinite(climate.temperatura) && ["sol", "nublado", "chuva", "noite"].includes(climate.tipo ?? "") && Boolean(climate.referencia) && Math.abs(now - Date.parse(climate.referencia!)) < 70 * 60_000;
  useEffect(() => {
    if (compact || !focused || !active || reduced || !fresh) { phase.stopAnimation(); phase.setValue(0); return; }
    const loop = Animated.loop(Animated.timing(phase, { toValue: 1, duration: 24_000, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => { loop.stop(); phase.setValue(0); };
  }, [compact, focused, active, reduced, fresh, phase]);
  const night = fresh && climate?.noite;
  const rain = fresh && climate?.tipo === "chuva";
  const cloudy = fresh && climate?.tipo === "nublado";
  const background = photoUri ? { uri: photoUri } : fresh ? weatherBackgrounds[night ? "noite" : rain ? "chuva" : cloudy && !/parcial/i.test(climate?.descricao ?? "") ? "nublado" : "sol"] : source;
  const icon = rain ? (/trovoada/i.test(climate?.descricao ?? "") ? "thunderstorm" : "rainy") : night ? (/nublad/i.test(climate?.descricao ?? "") ? "cloudy-night" : "moon") : cloudy ? (/parcial/i.test(climate?.descricao ?? "") ? "partly-sunny" : "cloud") : "sunny";
  const parts = Children.toArray(children);
  let time = "";
  if (fresh && climate?.consultadoEm) {
    try { time = new Date(climate.consultadoEm).toLocaleTimeString("pt-BR", { timeZone: climate.fuso || "UTC", hour: "2-digit", minute: "2-digit" }); } catch { time = ""; }
  }
  function details() {
    Alert.alert(`Clima na região da ${entityLabel}`, `${climate?.regiao ?? "Região não identificada"}\nEstimativa meteorológica regional pelo município/UF cadastrado, não medição no local.\n${climate?.referencia ? `Referência: ${new Date(climate.referencia).toLocaleString("pt-BR", { timeZone: climate.fuso || "UTC" })}` : climate?.motivo ?? `Confira o município e a UF no endereço da ${entityLabel}.`}\nFonte: MET Norway · CC BY 4.0. Base municipal: Municípios Brasileiros (kelvins, MIT).`, [
      { text: "Fechar", style: "cancel" },
      { text: "Fonte e licença", onPress: () => { void Linking.openURL("https://api.met.no/doc/License").catch(() => undefined); } },
    ]);
  }
  return <ImageBackground source={compact && !night && !rain ? source : background} imageStyle={styles.image} style={[styles.cover, compact && {minHeight: 162, borderRadius: 16}]}>
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient colors={night ? ["rgba(4,13,48,.08)", "rgba(3,18,40,.14)"] : ["transparent", "rgba(2,25,18,.08)"]} style={StyleSheet.absoluteFill} />
      {fresh && !compact ? <WeatherScene tipo={climate!.tipo!} noite={climate?.noite} descricao={climate?.descricao} animate={focused && active && !reduced} /> : null}
    </View>
    <LinearGradient colors={compact ? ["transparent","transparent","rgba(0,23,17,.80)"] : ["rgba(2,25,18,.08)", "rgba(2,25,18,.88)"]} style={[styles.shade,compact&&{padding:12}]}>
      <Pressable accessibilityRole="button" accessibilityLabel={fresh ? `${climate?.descricao}, ${climate?.temperatura} graus em ${climate?.regiao}. Ver detalhes do clima.` : "Clima indisponível. Ver detalhes."} onPress={event => { event.stopPropagation(); details(); }} style={[styles.weather,compact&&{alignSelf:"flex-end",backgroundColor:"rgba(0,30,55,.28)",paddingVertical:3}]}>
        <Animated.View style={{ transform: [{ rotate: fresh && !night && !cloudy && !rain ? phase.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) : "0deg" }, { translateX: cloudy ? phase.interpolate({ inputRange: [0, .5, 1], outputRange: [-4, 4, -4] }) : 0 }] }}><Ionicons name={fresh ? icon : "cloud-outline"} size={24} color={fresh && !night && !cloudy && !rain ? "#FFD34F" : "#EAF7FF"} /></Animated.View>
        {compact ? <Text style={{fontSize:fresh?19:12,color:"white",fontWeight:"800"}}>{fresh ? climate?.temperatura+"°C" : query.isPending ? "Consultando…" : "Clima indisponível"}</Text> : <View style={styles.copy}><Text style={styles.condition}>{fresh ? `${climate?.descricao} · ${climate?.temperatura}°C` : query.isPending && !query.error ? "Consultando clima…" : "Clima indisponível"}</Text><Text numberOfLines={1} style={styles.location}>{fresh ? `${climate?.regiao}${time ? ` · ${time}${climate?.fuso === "UTC" ? " UTC" : ""}` : ""}` : `Pelo endereço cadastrado da ${entityLabel}`}</Text></View>}
        <Ionicons name="information-circle-outline" size={15} color="#D8EBE5" />
      </Pressable>
      <View>{parts}{compact && fresh && <Text style={styles.location}>⌖  {climate?.regiao}</Text>}</View>
      {fresh && !compact ? <Text style={styles.source}>MET Norway · estimativa regional</Text> : null}
    </LinearGradient>
  </ImageBackground>;
}

const styles = StyleSheet.create({
  cover: { minHeight: 265, overflow: "hidden", borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  image: { borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  shade: { flex: 1, justifyContent: "space-between", padding: 16, gap: 10 },
  weather: { alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 9, borderRadius: 14, backgroundColor: "rgba(4,35,37,.65)", paddingVertical: 7, paddingHorizontal: 12, maxWidth: "100%" },
  copy: { flexShrink: 1 }, condition: { color: "#FFF", fontSize: 12, fontWeight: "800" }, location: { color: "#E2ECE8", fontSize: 12, marginTop: 2 },
  source: { color: "#D1E1DB", fontSize: 12, textAlign: "right" },
});
