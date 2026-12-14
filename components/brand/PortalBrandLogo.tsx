import { View } from "react-native";
import Svg, { Path, Text as SvgText } from "react-native-svg";
import LogoBulb, { LOGO_CORD, LOGO_VIEWBOX } from "./LogoBulb";
import LogoLeaf from "./LogoLeaf";

type Props = {
  width?: number;
  height?: number;
  light?: boolean;
};

// O desenho é feito sempre em 790x220 e reduzido por transformação. No Android o
// espaçamento entre letras do SVG não acompanha o viewBox; assim o ENERGY e o fio
// ficam iguais à animação de abertura em qualquer tamanho.
export default function PortalBrandLogo({ width = 158, height = 44, light = true }: Props) {
  const wordColor = light ? "#FFFDF7" : "#06255A";
  const scale = Math.min(width / 790, height / 220);

  return (
    <View accessibilityLabel="Andrade Energy" accessibilityRole="image" style={{ width, height, overflow: "hidden" }}>
      <View style={{ position: "absolute", width: 790, height: 220, left: (width - 790) / 2, top: (height - 220) / 2, transform: [{ scale }] }}>
        <Svg height={220} viewBox={LOGO_VIEWBOX} width={790}>
          <Path d="M26 179 C35 72 96 31 153 34 C202 36 229 72 235 127" fill="none" stroke="#FFD43B" strokeLinecap="round" strokeWidth="17" />
          <Path d="M45 190 L142 18 L237 190 L194 190 L142 94 L89 190 Z" fill={wordColor} />
          <SvgText fill={wordColor} fontSize={88} fontWeight="800" letterSpacing={-4} x={255} y={132}>NDRADE</SvgText>
          <Path d="M258 180 H318" fill="none" stroke="#FFD43B" strokeLinecap="round" strokeWidth="7" />
          <SvgText fill="#25D17F" fontSize={35} fontWeight="700" letterSpacing={15} x={338} y={191}>ENERGY</SvgText>
          <Path d={LOGO_CORD} fill="none" stroke="#FFD43B" strokeLinecap="round" strokeLinejoin="round" strokeWidth="7" />
          <LogoBulb id="brandBulb" />
          <LogoLeaf id="brandLeaf" />
        </Svg>
      </View>
    </View>
  );
}
