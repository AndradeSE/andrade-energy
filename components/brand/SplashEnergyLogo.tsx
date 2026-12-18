import { useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, Easing, View } from "react-native";
import Svg, { Circle, Defs, G, Path, RadialGradient, Stop, Text as SvgText } from "react-native-svg";
import LogoBulb, { LOGO_CORD, LOGO_VIEWBOX } from "./LogoBulb";
import LogoLeaf from "./LogoLeaf";
import { LEAF_REST } from "./leafShape";

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedGroup = Animated.createAnimatedComponent(G);

const SUN = "M26 179 C35 72 96 31 153 34 C202 36 229 72 235 127";
const SUN_LEN = 420;
const CORD = "M258 180 H318 " + LOGO_CORD;
const CORD_LEN = 300;
// Cor do nome na abertura: o azul original da marca, nos dois temas.
const WORD = "#06255A";

const W = 790, H = 220, BOX_W = 280, BOX_H = 78;
const layer = { position: "absolute" as const, left: 0, top: 0, width: W, height: H };

/**
 * Abertura "Fluxo de energia": o arco do sol se desenha, o A sobe, o nome desliza,
 * a folha chega planando, a energia corre pelo fio e acende a lâmpada. Toca uma vez
 * (cerca de 2,4 s) e depois só a lâmpada pulsa devagar. Com "reduzir animações"
 * o logo aparece pronto.
 */
export default function SplashEnergyLogo({ animate = true, onReady }: { animate?: boolean; onReady?: () => void }) {
  const start = animate ? 0 : 1;
  const sun = useRef(new Animated.Value(start)).current;
  const letter = useRef(new Animated.Value(start)).current;
  const word = useRef(new Animated.Value(start)).current;
  const energy = useRef(new Animated.Value(start)).current;
  const leaf = useRef(new Animated.Value(start)).current;
  const cord = useRef(new Animated.Value(start)).current;
  const bulb = useRef(new Animated.Value(start)).current;
  const glow = useRef(new Animated.Value(animate ? 0 : 1)).current;
  const ready = useRef(onReady);
  ready.current = onReady;

  useEffect(() => {
    let active = true;
    let sequence: Animated.CompositeAnimation | undefined;
    let pulse: Animated.CompositeAnimation | undefined;
    const all = [sun, letter, word, energy, leaf, cord, bulb];
    const finish = (reduced: boolean) => {
      if (!active) return;
      ready.current?.();
      if (reduced || !animate) { glow.setValue(1); return; }
      pulse = Animated.loop(Animated.sequence([
        Animated.timing(glow, { toValue: 0.55, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: false }),
        Animated.timing(glow, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: false }),
      ]));
      pulse.start();
    };
    void AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (!active) return;
      if (reduced || !animate) {
        all.forEach(v => v.setValue(1));
        finish(true);
        return;
      }
      const ease = Easing.bezier(0.2, 0.8, 0.2, 1);
      const step = (value: Animated.Value, delay: number, duration: number, native: boolean, easing = ease) =>
        Animated.sequence([Animated.delay(delay), Animated.timing(value, { toValue: 1, duration, easing, useNativeDriver: native })]);
      sequence = Animated.parallel([
        step(sun, 0, 650, false, Easing.bezier(0.4, 0, 0.2, 1)),
        step(letter, 100, 650, true),
        step(word, 480, 520, true),
        step(energy, 820, 480, true),
        step(leaf, 300, 1100, true, Easing.bezier(0.3, 0.7, 0.2, 1)),
        step(cord, 1250, 520, false, Easing.inOut(Easing.ease)),
        step(bulb, 1720, 380, true, Easing.out(Easing.back(1.6))),
        step(glow, 1850, 450, false, Easing.out(Easing.quad)),
      ]);
      sequence.start(({ finished }) => { if (finished) finish(false); });
    }).catch(() => { all.forEach(v => v.setValue(1)); glow.setValue(1); finish(true); });
    return () => { active = false; sequence?.stop(); pulse?.stop(); };
  }, [animate, bulb, cord, energy, glow, leaf, letter, sun, word]);

  const fromLeft = (value: Animated.Value, distance: number) => ({ opacity: value, transform: [{ translateX: value.interpolate({ inputRange: [0, 1], outputRange: [-distance, 0] }) }] });

  return <View accessible accessibilityRole="image" accessibilityLabel="Andrade Energy" style={{ width: BOX_W, height: BOX_H }}>
    <View style={{ width: W, height: H, position: "absolute", left: (BOX_W - W) / 2, top: (BOX_H - H) / 2, transform: [{ scale: BOX_W / W }] }}>
      {/* Brilho atrás da lâmpada */}
      <Animated.View style={[layer, { opacity: glow }]}>
        <Svg viewBox={LOGO_VIEWBOX} width={W} height={H}>
          <Defs>
            <RadialGradient id="splashShine" cx="0.5" cy="0.5" r="0.5">
              <Stop offset="0" stopColor="#FFE680" stopOpacity={0.8} />
              <Stop offset="1" stopColor="#FFE680" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={672} cy={86} r={78} fill="url(#splashShine)" />
        </Svg>
      </Animated.View>
      {/* Arco do sol e fio: desenhados como traço */}
      <Svg viewBox={LOGO_VIEWBOX} width={W} height={H} style={layer}>
        <AnimatedPath d={SUN} fill="none" stroke="#FFD43B" strokeLinecap="round" strokeWidth={17}
          strokeDasharray={[SUN_LEN, SUN_LEN]} strokeDashoffset={sun.interpolate({ inputRange: [0, 1], outputRange: [SUN_LEN, 0] })} />
        <AnimatedPath d={CORD} fill="none" stroke="#FFD43B" strokeLinecap="round" strokeLinejoin="round" strokeWidth={7}
          strokeDasharray={[CORD_LEN, CORD_LEN]} strokeDashoffset={cord.interpolate({ inputRange: [0, 1], outputRange: [CORD_LEN, 0] })} />
      </Svg>
      <Animated.View style={[layer, { opacity: letter, transform: [{ translateY: letter.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) }] }]}>
        <Svg viewBox={LOGO_VIEWBOX} width={W} height={H}>
          <Path d="M45 190 L142 18 L237 190 L194 190 L142 94 L89 190 Z" fill={WORD} />
        </Svg>
      </Animated.View>
      <Animated.View style={[layer, fromLeft(word, 22)]}>
        <Svg viewBox={LOGO_VIEWBOX} width={W} height={H}>
          <SvgText fill={WORD} fontSize={88} fontWeight="800" letterSpacing={-4} x={255} y={132}>NDRADE</SvgText>
        </Svg>
      </Animated.View>
      <Animated.View style={[layer, fromLeft(energy, 14)]}>
        <Svg viewBox={LOGO_VIEWBOX} width={W} height={H}>
          <SvgText fill="#25D17F" fontSize={35} fontWeight="700" letterSpacing={15} x={338} y={191}>ENERGY</SvgText>
        </Svg>
      </Animated.View>
      {/* Folha chega planando do alto à esquerda e pousa sob o A */}
      <Animated.View style={[layer, { opacity: leaf.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 1, 1] }), transform: [
        { translateX: leaf.interpolate({ inputRange: [0, 1], outputRange: [-120, 0] }) },
        { translateY: leaf.interpolate({ inputRange: [0, 0.6, 1], outputRange: [-90, 6, 0] }) },
        { rotate: leaf.interpolate({ inputRange: [0, 0.6, 1], outputRange: ["-24deg", "3deg", "0deg"] }) },
      ] }]}>
        <Svg viewBox={LOGO_VIEWBOX} width={W} height={H}><LogoLeaf id="splashLeaf" pose={LEAF_REST} /></Svg>
      </Animated.View>
      <Animated.View style={[layer, { opacity: bulb, transform: [{ translateY: bulb.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}>
        <Svg viewBox={LOGO_VIEWBOX} width={W} height={H}>
          <AnimatedGroup opacity={glow.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] })}><LogoBulb id="splashBulb" /></AnimatedGroup>
        </Svg>
      </Animated.View>
    </View>
  </View>;
}
