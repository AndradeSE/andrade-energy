import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";
import { IS_GERADOR_APP } from "../../config/appVariant";
import { useMobileTheme } from "../../theme/MobileTheme";
import { night } from "../../theme/nightPalette";

const AnimatedRect = Animated.createAnimatedComponent(Rect);
const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const CELULAS = [[5, 5], [33, 5], [61, 5], [5, 30], [33, 30], [61, 30]] as const;
const SUBTITULO = IS_GERADOR_APP ? "Lendo geração, faturas e créditos" : "Lendo sua conta, economia e créditos";

/**
 * Primeira carga do Início na sessão: as placas acendem uma a uma, a energia corre
 * até a casa e as janelas se acendem. Nas outras cargas fica o esqueleto.
 */
export default function EnergyFlowLoading() {
  const { dark } = useMobileTheme();
  const [semMovimento, setSemMovimento] = useState(false);
  const ciclo = useRef(new Animated.Value(0)).current;
  const fluxo = useRef(new Animated.Value(0)).current;
  const celulas = useRef(CELULAS.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    let ativo = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((valor) => { if (ativo) setSemMovimento(valor); }).catch(() => undefined);
    return () => { ativo = false; };
  }, []);

  useEffect(() => {
    if (semMovimento) { ciclo.setValue(0.5); return; }
    const loops = [
      Animated.loop(Animated.timing(ciclo, { toValue: 1, duration: 1600, easing: Easing.linear, useNativeDriver: false })),
      Animated.loop(Animated.timing(fluxo, { toValue: 1, duration: 700, easing: Easing.linear, useNativeDriver: false })),
    ];
    // Cada placa acende 0,15 s depois da anterior.
    const placas = celulas.map((valor, i) => Animated.loop(Animated.sequence([
      Animated.delay(i * 150),
      Animated.timing(valor, { toValue: 1, duration: 640, easing: Easing.inOut(Easing.ease), useNativeDriver: false }),
      Animated.timing(valor, { toValue: 0, duration: 960, easing: Easing.inOut(Easing.ease), useNativeDriver: false }),
      Animated.delay((CELULAS.length - 1 - i) * 150),
    ])));
    [...loops, ...placas].forEach((loop) => loop.start());
    return () => [...loops, ...placas].forEach((loop) => loop.stop());
  }, [celulas, ciclo, fluxo, semMovimento]);

  const janela = ciclo.interpolate({ inputRange: [0, 0.55, 0.7, 1], outputRange: [0, 0, 1, 1] });
  const sol = ciclo.interpolate({ inputRange: [0, 0.5, 1], outputRange: [26, 22, 26] });

  const titulo = dark ? night.text : "#032F25";
  const apoio = dark ? night.muted : "#4A6158";
  const trilho = dark ? "#17483D" : "#CDF5D8";
  const casa = dark ? "#00694D" : "#005C40";

  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel="Trazendo a sua energia" style={styles.container}>
      <Svg width={300} height={150} viewBox="0 0 300 150">
        <AnimatedCircle cx={40} cy={sol} r={13} fill="#FFD43B" />
        <G transform="translate(14 62) skewX(-12)">
          <Rect x={0} y={0} width={92} height={56} rx={5} fill="#06255A" />
          {CELULAS.map(([x, y], i) => <G key={i}>
            <Rect x={x} y={y} width={25} height={21} rx={2} fill="#0B5E8C" />
            <AnimatedRect x={x} y={y} width={25} height={21} rx={2} fill="#3FB6F0" opacity={semMovimento ? 0 : celulas[i]} />
          </G>)}
        </G>
        <Rect x={56} y={118} width={6} height={22} fill="#4A6158" />
        <AnimatedPath d="M112 100 C 160 100, 170 104, 214 104" fill="none" stroke="#25D17F" strokeWidth={4} strokeLinecap="round"
          strokeDasharray={[10, 4]} strokeDashoffset={fluxo.interpolate({ inputRange: [0, 1], outputRange: [0, -28] })} />
        <Path d="M222 92 L254 66 L286 92 V140 H222 Z" fill={casa} />
        <Rect x={236} y={102} width={16} height={16} rx={2} fill="#FFFFFF" />
        <Rect x={258} y={102} width={16} height={16} rx={2} fill="#FFFFFF" />
        <AnimatedRect x={236} y={102} width={16} height={16} rx={2} fill="#FFD43B" opacity={semMovimento ? 1 : janela} />
        <AnimatedRect x={258} y={102} width={16} height={16} rx={2} fill="#FFD43B" opacity={semMovimento ? 1 : janela} />
      </Svg>
      <View style={styles.textos}>
        <Text style={[styles.titulo, { color: titulo }]}>Trazendo a sua energia</Text>
        <Text style={[styles.apoio, { color: apoio }]}>{SUBTITULO}</Text>
      </View>
      <View style={[styles.trilho, { backgroundColor: trilho }]}>
        <Animated.View style={[styles.faixas, { transform: [{ translateX: fluxo.interpolate({ inputRange: [0, 1], outputRange: [-28, 0] }) }] }]}>
          {Array.from({ length: 8 }, (_, i) => <View key={i} style={styles.faixa} />)}
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, minHeight: 360, alignSelf: "stretch", alignItems: "center", justifyContent: "center", gap: 26, padding: 24 },
  textos: { alignItems: "center", gap: 6 },
  titulo: { fontSize: 16, fontWeight: "800" },
  apoio: { fontSize: 13 },
  trilho: { width: 180, height: 5, borderRadius: 999, overflow: "hidden" },
  faixas: { flexDirection: "row", width: 224, height: 5 },
  faixa: { width: 14, height: 5, marginRight: 14, backgroundColor: "#25D17F" },
});
