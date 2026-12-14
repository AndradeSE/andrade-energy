import { useMemo } from "react";
import { Defs, G, LinearGradient, Path, Stop } from "react-native-svg";
import { LEAF_REST, leafPaths, type LeafPose } from "./leafShape";

// Folha da marca: duas metades em tons diferentes, nervura central e laterais que
// acompanham a curvatura. A pose muda a forma (curvar, ondular, enrolar).
export default function LogoLeaf({ id, pose = LEAF_REST }: { id: string; pose?: LeafPose }) {
  const p = useMemo(() => leafPaths(pose), [pose]);
  const top = `${id}-top`;
  const bottom = `${id}-bottom`;
  const sheen = `${id}-sheen`;
  return (
    <G>
      <Defs>
        <LinearGradient id={top} x1="0.1" y1="0" x2="0.9" y2="1">
          <Stop offset="0" stopColor="#9AF5BC" />
          <Stop offset="0.5" stopColor="#3BD27B" />
          <Stop offset="1" stopColor="#1E9E57" />
        </LinearGradient>
        <LinearGradient id={bottom} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#1A9A52" />
          <Stop offset="1" stopColor="#0B6A37" />
        </LinearGradient>
        <LinearGradient id={sheen} x1="0" y1="1" x2="0" y2="0">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.38} />
          <Stop offset="0.6" stopColor="#FFFFFF" stopOpacity={0.06} />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Path d={p.outline} fill="#03301A" opacity={0.2} transform="translate(2 4)" />
      <Path d={p.stem} fill="none" stroke="#2C7A3A" strokeLinecap="round" strokeWidth={3.4} />
      <Path d={p.bottom} fill={`url(#${bottom})`} />
      <Path d={p.top} fill={`url(#${top})`} />
      <Path d={p.top} fill={`url(#${sheen})`} />
      <Path d={p.veins} fill="none" stroke="#E9FFF0" strokeLinecap="round" strokeOpacity={0.38} strokeWidth={1.1} />
      <Path d={p.rib} fill="none" stroke="#F0FFF4" strokeLinecap="round" strokeOpacity={0.8} strokeWidth={2.2} />
      <Path d={p.outline} fill="none" stroke="#0A5E31" strokeOpacity={0.5} strokeWidth={1} />
    </G>
  );
}
