import Constants from "expo-constants";
import * as Updates from "expo-updates";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Image, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from "react-native-svg";
import { usePathname } from "expo-router";
import EnergyFlowLoading from "./EnergyFlowLoading";
import SplashEnergyLogo from "../brand/SplashEnergyLogo";
import { IS_GERADOR_APP } from "../../config/appVariant";
import { useAssistantLoading } from "../../hooks/useAssistantLoading";

import { Colors, Radius, Spacing } from "../../theme";
import { useMobileTheme } from "../../theme/MobileTheme";
import { night } from "../../theme/nightPalette";

/** Tempo sem dados antes de mostrar o esqueleto: cargas rápidas abrem direto, sem piscar. */
const ATRASO_ESQUELETO_MS = 300;

type LoadingProps = { showRevision?: boolean; animateBrand?: boolean; label?: string; onBrandReady?: () => void };

export default function Loading({ showRevision = false, animateBrand = true, label = "Carregando sua energia", onBrandReady }: LoadingProps) {
  // O logo animado fica só na abertura do app; dentro das páginas o carregamento
  // mostra o formato da tela (esqueleto) no lugar dos dados.
  const pathname = usePathname();
  const [introducao] = useState(() => {
    // Na primeira carga do Início em cada sessão a energia vai da usina até a casa.
    if (showRevision || introducaoInicioExibida || pathname !== "/") return false;
    introducaoInicioExibida = true;
    return true;
  });
  if (showRevision) return <SplashLoading showRevision animateBrand={animateBrand} label={label} onBrandReady={onBrandReady} />;
  if (introducao) return <EnergyFlowLoading />;
  return <SkeletonLoading label={label} />;
}

let introducaoInicioExibida = false;

function SkeletonLoading({ label }: { label: string }) {
  useAssistantLoading();
  const { dark } = useMobileTheme();
  const { width } = useWindowDimensions();
  const [visivel, setVisivel] = useState(false);
  const [semMovimento, setSemMovimento] = useState(false);
  const entrada = useRef(new Animated.Value(0)).current;
  const brilho = useRef(new Animated.Value(0)).current;
  const topo = useRef(new Animated.Value(0)).current;
  const giro = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let ativo = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((valor) => { if (ativo) setSemMovimento(valor); }).catch(() => undefined);
    const timer = setTimeout(() => setVisivel(true), ATRASO_ESQUELETO_MS);
    return () => { ativo = false; clearTimeout(timer); };
  }, []);

  useEffect(() => {
    if (!visivel) return;
    Animated.timing(entrada, { toValue: 1, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    if (semMovimento) return;
    const animacoes = [
      Animated.loop(Animated.timing(brilho, { toValue: 1, duration: 1250, easing: Easing.inOut(Easing.ease), useNativeDriver: true })),
      Animated.loop(Animated.timing(topo, { toValue: 1, duration: 1400, easing: Easing.bezier(0.5, 0, 0.3, 1), useNativeDriver: true })),
      Animated.loop(Animated.timing(giro, { toValue: 1, duration: 2400, easing: Easing.linear, useNativeDriver: true })),
    ];
    animacoes.forEach((animacao) => animacao.start());
    return () => animacoes.forEach((animacao) => animacao.stop());
  }, [brilho, entrada, giro, semMovimento, topo, visivel]);

  const card = { backgroundColor: dark ? night.surface : Colors.surface };
  const base = { backgroundColor: dark ? night.field : SK_BASE };
  const luz = dark ? "rgba(255,255,255,0.10)" : "rgba(255,255,255,0.75)";
  const faixa = semMovimento ? null : <Animated.View pointerEvents="none" style={[styles.shimmer, { transform: [{ translateX: brilho.interpolate({ inputRange: [0, 1], outputRange: [-140, width] }) }] }]}>
    <LinearGradient colors={["rgba(255,255,255,0)", luz, "rgba(255,255,255,0)"]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
  </Animated.View>;

  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={styles.skeleton}>
      {visivel ? <Animated.View style={[styles.skTopTrack, { opacity: entrada, backgroundColor: dark ? "rgba(84,226,179,0.18)" : "rgba(0,92,64,0.12)" }]}>
        <Animated.View style={[styles.skTopFlow, { transform: [{ translateX: semMovimento ? 0 : topo.interpolate({ inputRange: [0, 1], outputRange: [-0.4 * width, width] }) }] }]}>
          <LinearGradient colors={["#25D17F", "#FFD43B"]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
      </Animated.View> : null}
      {visivel ? <Animated.View style={[styles.skPill, { opacity: entrada, backgroundColor: dark ? night.surface : "#FFFFFF" }]}>
        <Animated.View style={{ transform: [{ rotate: giro.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }] }}>
          <Svg width={20} height={20} viewBox="0 0 20 20">
            <Circle cx={10} cy={10} r={4} fill="#FFD43B" />
            <Path d="M10 1.5 V3.5 M10 16.5 V18.5 M1.5 10 H3.5 M16.5 10 H18.5 M4 4 L5.4 5.4 M14.6 14.6 L16 16 M4 16 L5.4 14.6 M14.6 5.4 L16 4" stroke="#FFD43B" strokeWidth={2} strokeLinecap="round" />
          </Svg>
        </Animated.View>
        <Text style={[styles.skPillText, { color: dark ? night.green : "#005C40" }]}>Atualizando dados</Text>
      </Animated.View> : null}
      {visivel ? <Animated.View style={[styles.skeletonInner, { opacity: entrada }]}>
        <View style={[styles.skCard, card]}>
          <View style={[styles.skBar, base, { width: "42%", height: 12 }]} />
          <View style={[styles.skBar, base, { width: "68%", height: 22, marginTop: 12 }]} />
          <View style={[styles.skBlock, base, { marginTop: 16 }]} />
          {faixa}
        </View>
        <View style={styles.skRow}>
          {[0, 1].map((i) => <View key={i} style={[styles.skCard, card, styles.skHalf]}>
            <View style={[styles.skIcon, base]} />
            <View style={[styles.skBar, base, { width: "80%", marginTop: 12 }]} />
            <View style={[styles.skBar, base, { width: "55%", height: 18, marginTop: 8 }]} />
            {faixa}
          </View>)}
        </View>
        {[0, 1, 2].map((i) => <View key={i} style={[styles.skCard, card, styles.skItem]}>
          <View style={[styles.skAvatar, base]} />
          <View style={{ flex: 1 }}>
            <View style={[styles.skBar, base, { width: "62%" }]} />
            <View style={[styles.skBar, base, { width: "38%", height: 10, marginTop: 8 }]} />
          </View>
          {faixa}
        </View>)}
      </Animated.View> : null}
    </View>
  );
}

const FRASES_ABERTURA = IS_GERADOR_APP
  ? ["Conectando à sua usina", "Atualizando sua geração", "Carregando suas usinas…"]
  : ["Buscando sua conta", "Calculando sua economia", "Quase pronto"];
const FAISCAS = [
  { left: "18%", bottom: 150, size: 4, color: "#25D17F", delay: 0 },
  { left: "36%", bottom: 110, size: 3, color: "#FFD43B", delay: 1100 },
  { left: "59%", bottom: 140, size: 4, color: "#25D17F", delay: 2300 },
  { left: "79%", bottom: 100, size: 3, color: "#FFD43B", delay: 600 },
  { left: "47%", bottom: 80, size: 3, color: "#5CF2A7", delay: 3000 },
] as const;

function SplashLoading({ animateBrand = true, onBrandReady }: LoadingProps) {
  useAssistantLoading();
  const version = Constants.expoConfig?.version ?? Updates.runtimeVersion ?? "1.0.0";
  const revision = Updates.updateId?.slice(-8) ?? "APK";
  const [semMovimento, setSemMovimento] = useState(false);
  const [frase, setFrase] = useState(0);
  const halo = useRef(new Animated.Value(0)).current;
  const brilho = useRef(new Animated.Value(0)).current;
  const troca = useRef(new Animated.Value(1)).current;
  const faiscas = useRef(FAISCAS.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    let ativo = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((valor) => { if (ativo) setSemMovimento(valor); }).catch(() => undefined);
    return () => { ativo = false; };
  }, []);

  useEffect(() => {
    if (semMovimento) { halo.setValue(1); return; }
    const loops = [
      Animated.loop(Animated.sequence([
        Animated.timing(halo, { toValue: 1, duration: 1500, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(halo, { toValue: 0, duration: 1500, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])),
      Animated.loop(Animated.timing(brilho, { toValue: 1, duration: 1600, easing: Easing.bezier(0.5, 0, 0.5, 1), useNativeDriver: true })),
      ...faiscas.map((valor, i) => Animated.loop(Animated.sequence([
        Animated.delay(FAISCAS[i].delay),
        Animated.timing(valor, { toValue: 1, duration: 4000, easing: Easing.linear, useNativeDriver: true }),
        Animated.timing(valor, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]))),
    ];
    loops.forEach((loop) => loop.start());
    const timer = setInterval(() => {
      Animated.timing(troca, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => {
        setFrase((atual) => (atual + 1) % FRASES_ABERTURA.length);
        Animated.timing(troca, { toValue: 1, duration: 260, useNativeDriver: true }).start();
      });
    }, 2000);
    return () => { loops.forEach((loop) => loop.stop()); clearInterval(timer); };
  }, [brilho, faiscas, halo, semMovimento, troca]);

  return (
    <View accessibilityLabel="Carregando dados" style={styles.container}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Image source={require("../../assets/images/portal-solar-radiante.png")} resizeMode="cover" style={StyleSheet.absoluteFill} />
        <LinearGradient colors={["rgba(2,25,17,0.68)", "rgba(3,48,29,0.48)", "rgba(3,73,39,0.22)"]} locations={[0, 0.48, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      </View>
      {!semMovimento && <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {FAISCAS.map((f, i) => <Animated.View key={i} style={{ position: "absolute", left: f.left, bottom: f.bottom, width: f.size, height: f.size, borderRadius: f.size / 2, backgroundColor: f.color,
          opacity: faiscas[i].interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.85, 0] }),
          transform: [{ translateY: faiscas[i].interpolate({ inputRange: [0, 1], outputRange: [0, -220] }) }] }} />)}
      </View>}
      <View style={styles.splashCenter}>
        <Animated.View pointerEvents="none" style={[styles.splashHalo, { opacity: halo.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0.95] }), transform: [{ scale: halo.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) }] }]}>
          <Svg width={300} height={300}>
            <Defs>
              <RadialGradient id="splashHalo" cx="0.5" cy="0.5" r="0.5">
                <Stop offset="0" stopColor="#FFFDF7" stopOpacity={0.9} />
                <Stop offset="0.55" stopColor="#FFFDF7" stopOpacity={0.55} />
                <Stop offset="1" stopColor="#FFFDF7" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle cx={150} cy={150} r={150} fill="url(#splashHalo)" />
          </Svg>
        </Animated.View>
        <View style={styles.brandFrame}><SplashEnergyLogo animate={animateBrand} onReady={onBrandReady} /></View>
      </View>
      <View style={styles.splashStatus}>
        <View style={styles.splashTrack}>
          <Animated.View style={[styles.splashGleam, { transform: [{ translateX: brilho.interpolate({ inputRange: [0, 1], outputRange: [-60, 124] }) }] }]}>
            <LinearGradient colors={["rgba(37,209,127,0)", "#25D17F", "#FFD43B", "rgba(255,212,59,0)"]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
          </Animated.View>
        </View>
        <Animated.Text accessibilityLiveRegion="polite" style={[styles.splashPhrase, { opacity: troca }]}>{FRASES_ABERTURA[semMovimento ? 0 : frase]}</Animated.Text>
      </View>
      <Text style={styles.revision}>{`v${version} · revisão ${revision}`}</Text>
    </View>
  );
}


const SK_BASE = "#E3ECE7";

const styles = StyleSheet.create({
  skeleton: { flex: 1, alignSelf: "stretch", width: "100%", minHeight: 320 },
  skTopTrack: { height: 3, width: "100%", overflow: "hidden" },
  skTopFlow: { position: "absolute", top: 0, left: 0, height: 3, width: "40%" },
  skPill: { alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12, paddingVertical: 7, paddingHorizontal: 14, borderRadius: 999, shadowColor: "#032F25", shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  skPillText: { fontSize: 12, fontWeight: "700" },
  skeletonInner: { padding: Spacing.md, gap: Spacing.sm },
  skCard: { overflow: "hidden", padding: Spacing.md, borderRadius: Radius.md },
  skRow: { flexDirection: "row", gap: Spacing.sm },
  skHalf: { flex: 1 },
  skItem: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  skBar: { height: 14, borderRadius: Radius.round },
  skBlock: { height: 96, borderRadius: Radius.sm },
  skIcon: { width: 30, height: 30, borderRadius: 15 },
  skAvatar: { width: 40, height: 40, borderRadius: 20 },
  shimmer: { position: "absolute", top: 0, bottom: 0, left: 0, width: 140 },
  container: { flex: 1, alignSelf: "stretch", minHeight: 320, width: "100%", alignItems: "center", justifyContent: "center", padding: Spacing.xl, backgroundColor: "transparent" },
  glowTop: { position: "absolute", top: 16, right: 16, width: 140, height: 140, borderRadius: 70, backgroundColor: "rgba(16,185,129,0.15)" },
  glowBottom: { position: "absolute", bottom: 16, left: 16, width: 140, height: 140, borderRadius: 70, backgroundColor: "rgba(250,204,21,0.12)" },
  brandFrame: { paddingVertical: 8 },
  brandLogo: { width: 250, height: 70 },
  animation: { width: 94, height: 94, alignItems: "center", justifyContent: "center" },
  pulse: { position: "absolute", width: 86, height: 86, borderRadius: 43, backgroundColor: Colors.primary },
  energyCore: { width: 58, height: 58, alignItems: "center", justifyContent: "center", borderRadius: 29, backgroundColor: Colors.primary },
  title: { marginTop: Spacing.sm, color: Colors.primaryDark, fontSize: 18, fontWeight: "900", letterSpacing: 0.2 },
  subtitle: { marginTop: Spacing.sm, color: Colors.subtitle, fontSize: 12, fontWeight: "600" },
  track: { width: 116, height: 4, overflow: "hidden", marginTop: Spacing.md, borderRadius: Radius.round, backgroundColor: Colors.primaryLight },
  flow: { width: 42, height: 4, borderRadius: Radius.round, backgroundColor: Colors.primary },
  revision: { position: "absolute", bottom: Spacing.lg, alignSelf: "center", color: "#FFFFFF", opacity: 0.4, fontSize: 10, letterSpacing: 0.2 },
  splashCenter: { alignItems: "center", justifyContent: "center", width: 300, height: 300 },
  splashHalo: { position: "absolute", width: 300, height: 300 },
  splashStatus: { position: "absolute", left: 0, right: 0, bottom: "24%", alignItems: "center", gap: 14 },
  splashTrack: { width: 120, height: 3, borderRadius: 3, overflow: "hidden", backgroundColor: "rgba(255,255,255,0.18)" },
  splashGleam: { position: "absolute", top: 0, left: 0, width: 56, height: 3 },
  splashPhrase: { color: "rgba(255,253,247,0.9)", fontSize: 14, fontWeight: "600", textAlign: "center" },
});
