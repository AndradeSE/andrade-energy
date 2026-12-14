import { LinearGradient } from "expo-linear-gradient";
import { useRef, useEffect, type ReactElement, type PropsWithChildren } from "react";
import { ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";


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
    lineHeight: 13,
    fontWeight: "700",
    marginBottom: 0,
    textAlign: "center",
  },
  labelActive: { color: "#B9FF96" },
});

const styles = StyleSheet.create({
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
  const homeWidth = hasHome ? Math.max(64, width / 5) : 0;
  const tabs = children.slice(hasHome ? 1 : 0);
  const viewport = width - homeWidth;
  const step = Math.max(82, viewport / Math.min(3.55, Math.max(1, tabs.length)));
  useEffect(() => {
    if (activeIndex < 0) return;
    const center = (activeIndex - Number(hasHome) + 0.5) * step;
    scroll.current?.scrollTo({ x: Math.max(0, center - viewport / 2), animated: true });
  }, [activeIndex, hasHome, step, viewport]);

  return (
    <AppTabBarFrame>
      {hasHome && <View style={{ width: homeWidth }}>{children[0]}</View>}
      <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false}
        style={{ flex: 1, height: APP_TAB_BAR_METRICS.itemMinHeight }} contentContainerStyle={{ alignItems: "flex-start" }}>
        {tabs.map(tab => <View key={tab.key} style={{ width: step, height: APP_TAB_BAR_METRICS.itemMinHeight }}>{tab}</View>)}
      </ScrollView>
    </AppTabBarFrame>
  );
}
