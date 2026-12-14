import Svg, { Path, Text as SvgText } from "react-native-svg";
import LogoBulb, { ENERGY_LENGTH, LOGO_CORD, LOGO_VIEWBOX, WORD_LENGTH } from "./LogoBulb";
import LogoLeaf from "./LogoLeaf";

type Props = {
  width?: number;
  height?: number;
  light?: boolean;
};

export default function PortalBrandLogo({ width = 158, height = 44, light = true }: Props) {
  const wordColor = light ? "#FFFDF7" : "#06255A";

  return (
    <Svg accessibilityLabel="Andrade Energy" height={height} role="img" viewBox={LOGO_VIEWBOX} width={width}>
      <Path d="M26 179 C35 72 96 31 153 34 C202 36 229 72 235 127" fill="none" stroke="#FFD43B" strokeLinecap="round" strokeWidth="17" />
      <Path d="M45 190 L142 18 L237 190 L194 190 L142 94 L89 190 Z" fill={wordColor} />
      <SvgText fill={wordColor} fontSize="88" fontWeight="900" lengthAdjust="spacing" textLength={WORD_LENGTH} x="255" y="132">NDRADE</SvgText>
      <Path d="M258 180 H318" fill="none" stroke="#FFD43B" strokeLinecap="round" strokeWidth="7" />
      <SvgText fill="#25D17F" fontSize="35" fontWeight="800" lengthAdjust="spacing" textLength={ENERGY_LENGTH} x="338" y="191">ENERGY</SvgText>
      <Path d={LOGO_CORD} fill="none" stroke="#FFD43B" strokeLinecap="round" strokeLinejoin="round" strokeWidth="7" />
      <LogoBulb id="brandBulb" />
      <LogoLeaf id="brandLeaf" />
    </Svg>
  );
}
