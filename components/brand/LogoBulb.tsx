import { Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";

// Lâmpada da marca em vetor (coordenadas do logo 790x220). O soquete termina em
// (630, 158), onde chega o fio amarelo que sai do ENERGY, à mesma distância do texto
// que a linha da esquerda (20 unidades).
export const LOGO_CORD = "M560 180 H612 C624 180 630 172 630 164 L630 158";
// Desloca o desenho para a direita para a marca ficar centralizada na caixa 790x220.
export const LOGO_VIEWBOX = "-40 0 790 220";
export const LOGO_SHIFT = 40;
// Larguras fixas dos textos: o espaçamento fica igual em qualquer celular.
export const WORD_LENGTH = 310;
export const ENERGY_LENGTH = 202;

export default function LogoBulb({ id }: { id: string }) {
  const glass = `${id}-glass`;
  const metal = `${id}-metal`;
  return (
    <G transform="translate(630 158) scale(1.1) translate(-672 -158)">
      <Defs>
        <RadialGradient id={glass} cx="0.4" cy="0.35" r="0.75">
          <Stop offset="0" stopColor="#FFF8C4" />
          <Stop offset="0.45" stopColor="#FFD84A" />
          <Stop offset="1" stopColor="#F0A800" />
        </RadialGradient>
        <LinearGradient id={metal} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#8C97A6" />
          <Stop offset="0.45" stopColor="#DCE2EA" />
          <Stop offset="1" stopColor="#7D8898" />
        </LinearGradient>
      </Defs>
      <Path d="M672 35 V21 M638.8 48.8 L629 39 M705.2 48.8 L715 39 M719 82 H733" fill="none" stroke="#FFD43B" strokeLinecap="round" strokeWidth={6} />
      <Path d="M650 121 C650 108 636 101 636 82 C636 62 652 46 672 46 C692 46 708 62 708 82 C708 101 694 108 694 121 Z" fill={`url(#${glass})`} />
      <Path d="M664 121 V106 C664 98 680 98 680 106 V121" fill="none" stroke="#C88A00" strokeLinecap="round" strokeWidth={2.4} />
      <Path d="M651 78 C652 65 659 57 668 55" fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeOpacity={0.9} strokeWidth={5} />
      <Rect x={650} y={122} width={44} height={8} rx={4} fill={`url(#${metal})`} />
      <Rect x={651} y={132} width={42} height={8} rx={4} fill={`url(#${metal})`} />
      <Rect x={653} y={142} width={38} height={7} rx={3.5} fill={`url(#${metal})`} />
      <Path d="M660 150 Q672 159 684 150 Z" fill="#6B7685" />
    </G>
  );
}
