import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import * as Updates from "expo-updates";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Image, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import PortalAnimatedLogo from "../brand/PortalAnimatedLogo";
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
  if (showRevision) return <SplashLoading showRevision animateBrand={animateBrand} label={label} onBrandReady={onBrandReady} />;
  return <SkeletonLoading label={label} />;
}

function SkeletonLoading({ label }: { label: string }) {
  useAssistantLoading();
  const { dark } = useMobileTheme();
  const { width } = useWindowDimensions();
  const [visivel, setVisivel] = useState(false);
  const [semMovimento, setSemMovimento] = useState(false);
  const entrada = useRef(new Animated.Value(0)).current;
  const brilho = useRef(new Animated.Value(0)).current;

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
    const animacao = Animated.loop(Animated.timing(brilho, { toValue: 1, duration: 1250, easing: Easing.inOut(Easing.ease), useNativeDriver: true }));
    animacao.start();
    return () => animacao.stop();
  }, [brilho, entrada, semMovimento, visivel]);

  const card = { backgroundColor: dark ? night.surface : Colors.surface };
  const base = { backgroundColor: dark ? night.field : SK_BASE };
  const luz = dark ? "rgba(255,255,255,0.10)" : "rgba(255,255,255,0.75)";
  const faixa = semMovimento ? null : <Animated.View pointerEvents="none" style={[styles.shimmer, { transform: [{ translateX: brilho.interpolate({ inputRange: [0, 1], outputRange: [-140, width] }) }] }]}>
    <LinearGradient colors={["rgba(255,255,255,0)", luz, "rgba(255,255,255,0)"]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
  </Animated.View>;

  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={styles.skeleton}>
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

function SplashLoading({ showRevision = false, animateBrand = true, label = "Carregando sua energia", onBrandReady }: LoadingProps) {
  useAssistantLoading();
  const version = Constants.expoConfig?.version ?? Updates.runtimeVersion ?? "1.0.0";
  const revision = Updates.updateId?.slice(-8) ?? "APK";
  const fluxo = useRef(new Animated.Value(0)).current;
  const entrada = useRef(new Animated.Value(0)).current;
  const pulso = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animacao = Animated.loop(Animated.parallel([
      Animated.timing(fluxo, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      Animated.sequence([
        Animated.timing(pulso, { toValue: 1, duration: 850, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(pulso, { toValue: 0, duration: 450, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ]),
    ]));
    animacao.start();
    Animated.timing(entrada, { toValue: 1, duration: 550, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    return () => animacao.stop();
  }, [entrada, fluxo, pulso]);

  return (
    <View accessibilityLabel="Carregando dados" style={styles.container}>
      {showRevision ? <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Image source={require("../../assets/images/portal-solar-radiante.png")} resizeMode="cover" style={StyleSheet.absoluteFill} />
        <LinearGradient colors={["rgba(2,25,17,0.68)", "rgba(3,48,29,0.48)", "rgba(3,73,39,0.22)"]} locations={[0, 0.48, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      </View> : <>
        <View pointerEvents="none" style={styles.glowTop} />
        <View pointerEvents="none" style={styles.glowBottom} />
      </>}
      {showRevision ? <Animated.View style={[styles.brandFrame, { opacity: entrada, transform: [{ scale: entrada.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }] }]}>
        <PortalAnimatedLogo opening animate={animateBrand} onReady={onBrandReady} />
      </Animated.View> : <>
        <View style={styles.animation}>
          <Animated.View style={[styles.pulse, { opacity: pulso.interpolate({ inputRange: [0, 1], outputRange: [0.42, 0] }), transform: [{ scale: pulso.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1.35] }) }] }]} />
          <View style={styles.energyCore}><Ionicons name="flash" size={30} color="#FFFFFF" /></View>
        </View>
        <Text style={styles.title}>Andrade Energy</Text>
      </>}
      {!showRevision && <Text style={styles.subtitle}>{label}</Text>}
      {!showRevision && <View style={styles.track}>
        <Animated.View style={[styles.flow, { transform: [{ translateX: fluxo.interpolate({ inputRange: [0, 1], outputRange: [-82, 82] }) }] }]} />
      </View>}
      {showRevision && <Text style={styles.revision}>{`v${version} · revisão ${revision}`}</Text>}
    </View>
  );
}

const SK_BASE = "#E3ECE7";

const styles = StyleSheet.create({
  skeleton: { flex: 1, alignSelf: "stretch", width: "100%", minHeight: 320 },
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
  revision: { position: "absolute", bottom: Spacing.xl, alignSelf: "center", color: "#FFFFFF", opacity: 0.65, fontSize: 12, letterSpacing: 0.2 },
});
