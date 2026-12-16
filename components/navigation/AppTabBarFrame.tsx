import { useMobileTheme } from "../../theme/MobileTheme";
import { LinearGradient } from "expo-linear-gradient";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRef, useEffect, useState, type ReactElement, type PropsWithChildren } from "react";
import { ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";


import Svg, { Circle, Path } from "react-native-svg";

export const HOME_GOLD = "#FFD43B";
export const SELECTED_TAB = "#82F2C2";

export function HomeTabIcon() {
  const { dark } = useMobileTheme();
  return (
    <View pointerEvents="none" style={{ width: 30, height: 30, alignItems: "center" }}>
      <Svg width={84} height={62} style={{ position: "absolute", top: -38 }}>
        <Path d="M0 27 H84 V28 C69 28 76 60 42 60 C8 60 15 28 0 28 Z" fill={dark ? "#0B141B" : "#F7F9F7"} />
        <Circle cx={42} cy={29} r={27} fill="#004B3B" />
        <Path transform="translate(27 14) scale(0.9375)" d="M2 15L16 3L30 15 M5 13V28H12V20H20V28H27V13"
          stroke={HOME_GOLD} strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </Svg>
    </View>
  );
}

export const APP_TAB_BAR_METRICS = {
  height: 66,
  paddingTop: 7,
  paddingBottom: 3,
  radius: 29,
  itemMinHeight: 52,
} as const;

export default function AppTabBarFrame({ children }: PropsWithChildren) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.cornerFill, { paddingBottom: insets.bottom }]}>
      <View style={styles.bar}>
        <LinearGradient
          colors={["#004B3B", "#00382F"]}
          locations={[0, 1]}
          pointerEvents="none"
          style={styles.background}
        />
        {children}
      </View>
    </View>
  );
}

// Include the raised icon in the actual touch bounds, including its parent.
const HOME_RISE = 40;
const HOME_OVERLAP = HOME_RISE - APP_TAB_BAR_METRICS.paddingTop - 1;

export const appTabBarStyles = StyleSheet.create({
  item: {
    flex: 1,
    minWidth: 0,
    minHeight: APP_TAB_BAR_METRICS.itemMinHeight,
    marginHorizontal: 4,
    paddingVertical: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    color: "#E0F3EB",
    fontSize: 10,
    lineHeight: 16,
    fontWeight: "700",
    marginBottom: 0,
    textAlign: "center",
  },
  tabIcon: { height: 30, justifyContent: "center", alignItems: "center" },
  labelActive: { color: SELECTED_TAB, fontWeight: "800" },
  homeTarget: { paddingTop: HOME_RISE + 1 },
  homeLabel: { color: HOME_GOLD, fontSize: 12, fontWeight: "800" },
});

const styles = StyleSheet.create({
  raisedFrame: { marginTop: -HOME_OVERLAP, paddingTop: HOME_OVERLAP, zIndex: 1 },
  homeSlot: {
    position: "absolute", top: 0, left: 0, zIndex: 2, elevation: 16,
    height: APP_TAB_BAR_METRICS.itemMinHeight + HOME_RISE,
  },
  cornerFill: {
    backgroundColor: "#F7F9F7",
    overflow: "visible",
  },
  bar: {
    height: APP_TAB_BAR_METRICS.height,
    paddingTop: APP_TAB_BAR_METRICS.paddingTop,
    paddingBottom: APP_TAB_BAR_METRICS.paddingBottom,
    flexDirection: "row",
    alignItems: "flex-start",
    borderTopLeftRadius: APP_TAB_BAR_METRICS.radius,
    borderTopRightRadius: APP_TAB_BAR_METRICS.radius,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    backgroundColor: "#004B3B",
    overflow: "visible",
    elevation: 15,
    shadowColor: "#000000",
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: -3 },
  },
  fade: { position: "absolute", right: 0, top: 0, bottom: 0, width: 26, borderTopRightRadius: APP_TAB_BAR_METRICS.radius },
  background: {
    ...StyleSheet.absoluteFillObject,
    borderTopLeftRadius: APP_TAB_BAR_METRICS.radius,
    borderTopRightRadius: APP_TAB_BAR_METRICS.radius,
  },
});

export function SlidingTabs({ children, hasHome, activeIndex = -1 }: {
  children: ReactElement[];
  hasHome: boolean;
  activeIndex?: number;
}) {
  const scroll = useRef<ScrollView>(null);
  const { width } = useWindowDimensions();
  const homeWidth = hasHome ? Math.min(104, width / Math.max(3, Math.floor(width / 90))) : 0;
  const tabs = children.slice(hasHome ? 1 : 0);
  const viewport = width - homeWidth;
  const visible = Math.min(Math.max(1, tabs.length), Math.max(1, Math.floor(viewport / 90)));
  const sobra = tabs.length > visible;
  // Com mais abas do que cabem, a próxima aparece cortada na borda para mostrar que a barra rola.
  const step = sobra ? viewport / (visible + 0.45) : viewport / visible;
  const offset = useRef(0);
  const [noFim, setNoFim] = useState(!sobra);
  useEffect(() => { setNoFim(!sobra); }, [sobra]);
  // Na primeira vez, a barra desliza um pouco sozinha e volta, só para ensinar que rola.
  useEffect(() => {
    if (!sobra) return;
    let ativo = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    AsyncStorage.getItem("tabbar-dica-rolagem-v1").then(visto => {
      if (!ativo || visto || offset.current > 1) return;
      timers.push(setTimeout(() => scroll.current?.scrollTo({ x: step * 0.9, animated: true }), 1400));
      timers.push(setTimeout(() => { if (offset.current < step) scroll.current?.scrollTo({ x: 0, animated: true }); }, 2300));
      void AsyncStorage.setItem("tabbar-dica-rolagem-v1", "1");
    }).catch(() => undefined);
    return () => { ativo = false; timers.forEach(clearTimeout); };
  }, [sobra, step]);
  useEffect(() => {
    const index = activeIndex - Number(hasHome);
    if (index < 0) return;
    const first = Math.round(offset.current / step);
    const next = Math.min(first, index);
    const target = Math.max(next, index - visible + 1) * step;
    if (Math.abs(target - offset.current) > 1) {
      scroll.current?.scrollTo({ x: target, animated: true });
    }
  }, [activeIndex, hasHome, step, tabs.length, visible]);

  return (
    <View pointerEvents="box-none" style={hasHome && styles.raisedFrame}>
      <AppTabBarFrame>
        {hasHome && <View pointerEvents="none" style={{ width: homeWidth }} />}
        <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false}
          snapToInterval={step} decelerationRate="fast" bounces={false} overScrollMode="never"
          onScroll={event => {
            const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
            offset.current = contentOffset.x;
            const fim = contentOffset.x + layoutMeasurement.width >= contentSize.width - 4;
            if (fim !== noFim) setNoFim(fim);
          }}
          scrollEventThrottle={32}
          style={{ flex: 1, height: APP_TAB_BAR_METRICS.itemMinHeight }} contentContainerStyle={{ alignItems: "flex-start" }}>
          {tabs.map(tab => <View key={tab.key} style={{ width: step, height: APP_TAB_BAR_METRICS.itemMinHeight }}>{tab}</View>)}
        </ScrollView>
        {!noFim ? <LinearGradient pointerEvents="none" colors={["rgba(0,56,47,0)", "rgba(0,56,47,0.7)"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.fade} /> : null}
      </AppTabBarFrame>
      {hasHome && (
        <View pointerEvents="box-none" style={[styles.homeSlot, { width: homeWidth }]}>
          {children[0]}
        </View>
      )}
    </View>
  );
}
