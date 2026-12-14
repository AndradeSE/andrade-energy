import { Defs, G, Ellipse, LinearGradient, Path, Stop } from "react-native-svg";

// Folha da marca desenhada no mesmo contorno de sempre (coordenadas do logo 790x220),
// com duas metades de tons diferentes, nervura central, nervuras laterais e pecíolo,
// para parecer uma folha de verdade sem usar imagem.
export default function LogoLeaf({ id }: { id: string }) {
  const top = `${id}-top`;
  const bottom = `${id}-bottom`;
  return (
    <G>
      <Defs>
        <LinearGradient id={top} x1="0.1" y1="0" x2="0.9" y2="1">
          <Stop offset="0" stopColor="#8BF2B0" />
          <Stop offset="0.55" stopColor="#38CF77" />
          <Stop offset="1" stopColor="#1FA95C" />
        </LinearGradient>
        <LinearGradient id={bottom} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#1C9E55" />
          <Stop offset="1" stopColor="#0A6E38" />
        </LinearGradient>
      </Defs>
      <Path d="M14 194 C19 190 24 187 31 184" fill="none" stroke="#2F7A35" strokeLinecap="round" strokeWidth={3.2} />
      <Path d="M25 184 C74 176 102 147 141 134 C183 120 226 128 276 151 C214 148 160 155 108 170 C74 180 48 186 25 184 Z" fill={`url(#${top})`} />
      <Path d="M25 184 C48 186 74 180 108 170 C160 155 214 148 276 151 C224 144 190 150 151 172 C109 196 65 204 25 184 Z" fill={`url(#${bottom})`} />
      <Ellipse cx={150} cy={146} rx={52} ry={8} fill="#FFFFFF" opacity={0.16} transform="rotate(-12 150 146)" />
      <Path d="M28 184 C66 181 104 171 150 157 C190 147 232 147 272 151" fill="none" stroke="#EAFFEF" strokeLinecap="round" strokeOpacity={0.75} strokeWidth={2.2} />
      <Path d="M72 177 C80 168 90 160 104 155 M112 166 C122 153 136 144 152 139 M154 155 C165 143 181 136 198 133 M198 150 C209 142 222 138 238 138 M236 149 C244 144 252 142 262 143" fill="none" stroke="#EAFFEF" strokeLinecap="round" strokeOpacity={0.38} strokeWidth={1.2} />
      <Path d="M86 175 C96 183 108 187 122 188 M128 163 C140 172 152 175 166 174 M172 154 C186 160 198 161 212 158 M214 150 C224 154 234 154 244 152" fill="none" stroke="#D7FBE3" strokeLinecap="round" strokeOpacity={0.24} strokeWidth={1.1} />
      <Path d="M25 184 C74 176 102 147 141 134 C183 120 226 128 276 151 C224 144 190 150 151 172 C109 196 65 204 25 184 Z" fill="none" stroke="#06743A" strokeOpacity={0.45} strokeWidth={1} />
    </G>
  );
}
