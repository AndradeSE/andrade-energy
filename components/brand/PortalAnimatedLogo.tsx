import { useMobileTheme } from "../../theme/MobileTheme";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, View } from "react-native";
import Svg, { G, Path, Text as SvgText } from "react-native-svg";
import LogoBulb, { LOGO_CORD, LOGO_SHIFT, LOGO_VIEWBOX } from "./LogoBulb";
import LogoLeaf from "./LogoLeaf";
import { LEAF_FRAMES, LEAF_PATH, LEAF_REST, leafPoseAt } from "./leafShape";

// A forma da folha muda quadro a quadro (curva e enrola) só durante a entrada.
function MovingLeaf({ progress }: { progress: Animated.Value }) {
  const [pose, setPose] = useState(LEAF_REST);
  useEffect(() => {
    const id = progress.addListener(({ value }) => setPose(value >= 1 ? LEAF_REST : leafPoseAt(value)));
    return () => progress.removeListener(id);
  }, [progress]);
  return <Svg viewBox="0 100 290 120" width={290} height={120}><LogoLeaf id="startupLeaf" pose={pose} /></Svg>;
}

const AnimatedGroup = Animated.createAnimatedComponent(G);

// Mesmo desenho, trajetória da folha e tempos do AnimatedLogo do portal.
export default function PortalAnimatedLogo({ animate = true, onReady, opening = false }: { opening?: boolean; animate?: boolean; onReady?: () => void }) {
  const { dark } = useMobileTheme();
  const wordColor = !opening && dark ? "#FFFDF7" : "#06255A";
  const entrance = useRef(new Animated.Value(animate ? 0 : 1)).current;
  const leaf = useRef(new Animated.Value(animate ? 0 : 1)).current;
  const shape = useRef(new Animated.Value(animate ? 0 : 1)).current;
  const bulb = useRef(new Animated.Value(animate ? 0 : 1)).current;
  const glow = useRef(new Animated.Value(0)).current;
  const ready = useRef(onReady);
  ready.current = onReady;

  useEffect(() => {
    let active = true;
    let animation: Animated.CompositeAnimation | undefined;
    let pulse: Animated.CompositeAnimation | undefined;
    void AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (!active) return;
      const startPulse = () => {
        ready.current?.();
        if (reduced || !animate) return;
        pulse = Animated.loop(Animated.sequence([
          Animated.delay(750),
          Animated.timing(glow, { toValue: 1, duration: 1000, easing: Easing.inOut(Easing.ease), useNativeDriver: false }),
          Animated.timing(glow, { toValue: 0, duration: 1450, easing: Easing.inOut(Easing.ease), useNativeDriver: false }),
        ]));
        pulse.start();
      };
      if (!animate || reduced) {
        entrance.setValue(1); leaf.setValue(1); shape.setValue(1); bulb.setValue(1);
        startPulse();
        return;
      }
      animation = Animated.parallel([
        Animated.timing(entrance, { toValue: 1, duration: 900, easing: Easing.bezier(.2,.8,.2,1), useNativeDriver: true }),
        Animated.sequence([Animated.delay(450), Animated.timing(leaf, { toValue: 1, duration: 3600, easing: Easing.linear, useNativeDriver: true })]),
        Animated.sequence([Animated.delay(450), Animated.timing(shape, { toValue: 1, duration: 3600, easing: Easing.linear, useNativeDriver: false })]),
        Animated.sequence([Animated.delay(3900), Animated.timing(bulb, { toValue: 1, duration: 600, easing: Easing.out(Easing.quad), useNativeDriver: true })]),
      ]);
      animation.start(({ finished }) => { if (finished && active) startPulse(); });
    }).catch(() => { entrance.setValue(1); leaf.setValue(1); shape.setValue(1); bulb.setValue(1); if (active) ready.current?.(); });
    return () => { active = false; animation?.stop(); pulse?.stop(); };
  }, [animate, bulb, entrance, glow, leaf, shape]);

  // Folha vem de longe, atrás das montanhas, crescendo enquanto plana, e entra pela esquerda do A.
  const frames = LEAF_FRAMES;
  const leafTransform = [{ translateX: leaf.interpolate({ inputRange: frames, outputRange: LEAF_PATH.x }) },
    { translateY: leaf.interpolate({ inputRange: frames, outputRange: LEAF_PATH.y }) },
    { rotate: leaf.interpolate({ inputRange: frames, outputRange: LEAF_PATH.rotate }) },
    { scale: leaf.interpolate({ inputRange: frames, outputRange: LEAF_PATH.scale }) },
    { scaleY: leaf.interpolate({ inputRange: frames, outputRange: LEAF_PATH.squash }) }];
  const lighting = glow.interpolate({ inputRange: [0,1], outputRange: [.64,1] });
  const canvas = { position: "absolute" as const, left: 0, top: 0, width: 790, height: 220 };
  return <View accessibilityLabel="Andrade Energy" style={{ width: 280, height: 78 }}>
    <Animated.View style={{ width: 790, height: 220, position: "absolute", left: (280-790)/2, top: (78-220)/2,
      opacity: entrance, transform: [{ scale: 280/790 }, { translateX: entrance.interpolate({ inputRange: [0,.65,1], outputRange: [-24,4,0] }) }] }}>
      <Svg viewBox={LOGO_VIEWBOX} width={790} height={220}>
        <Path d="M26 179 C35 72 96 31 153 34 C202 36 229 72 235 127" fill="none" stroke="#FFD43B" strokeLinecap="round" strokeWidth={17} />
        <Path d="M45 190 L142 18 L237 190 L194 190 L142 94 L89 190 Z" fill={wordColor} />
        <SvgText fill={wordColor} fontSize={88} fontWeight="800" letterSpacing={-4} x={255} y={132}>NDRADE</SvgText>
        <SvgText fill="#25D17F" fontSize={35} fontWeight="700" letterSpacing={15} x={338} y={191}>ENERGY</SvgText>
        <AnimatedGroup opacity={lighting}>
          <Path d={"M258 180 H318 " + LOGO_CORD} fill="none" stroke="#FFD43B" strokeLinecap="round" strokeLinejoin="round" strokeWidth={7} />
        </AnimatedGroup>
      </Svg>
      <Animated.View style={[{ position: "absolute", left: LOGO_SHIFT, top: 100, width: 290, height: 120 }, { opacity: leaf.interpolate({ inputRange: frames, outputRange: LEAF_PATH.opacity }), transform: leafTransform }]}>
        <MovingLeaf progress={shape} />
      </Animated.View>
      <Animated.View style={[canvas, { opacity: bulb, transform: [{ translateY: bulb.interpolate({ inputRange: [0,1], outputRange: [7,0] }) }] }]}>
        <Svg viewBox={LOGO_VIEWBOX} width={790} height={220}>
          <AnimatedGroup opacity={lighting}><LogoBulb id="startupBulb" /></AnimatedGroup>
        </Svg>
      </Animated.View>
    </Animated.View>
  </View>;
}
