import { LinearGradient } from "expo-linear-gradient";
import { memo, type ReactNode, useEffect, useRef, useState } from "react";
import { Animated, Easing, Image, type ImageSourcePropType, type LayoutChangeEvent, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";

// Texturas geradas por scripts/gerar-texturas-clima.cjs. Elas são compartilhadas por todos os
// cards e só a posição/opacidade é animada, na thread nativa.
const densas = ({uri:"data:image/png;base64,HOMEASSETnuvens-densasENDPNG"});
const esparsas = ({uri:"data:image/png;base64,HOMEASSETnuvens-esparsasENDPNG"});
const chuvaFundo = ({uri:"data:image/png;base64,HOMEASSETchuva-fundoENDPNG"});
const chuvaFrente = ({uri:"data:image/png;base64,HOMEASSETchuva-frenteENDPNG"});
const brilho = ({uri:"data:image/png;base64,HOMEASSETbrilhoENDPNG"});
const raios = ({uri:"data:image/png;base64,HOMEASSETraiosENDPNG"});

type Tamanho = { width: number; height: number };

/** Valor que vai de 0 a 1 sem parar; fica parado em `inicio` quando a animação está desligada. */
function useCiclo(animate: boolean, duration: number, inicio = 0) {
  const [valor] = useState(() => new Animated.Value(inicio));
  useEffect(() => {
    if (!animate) return;
    // Parte de `inicio` para as camadas não se moverem em sincronia.
    let laco: Animated.CompositeAnimation | undefined;
    const primeira = Animated.timing(valor, { toValue: 1, duration: duration * (1 - inicio), easing: Easing.linear, useNativeDriver: true, isInteraction: false });
    primeira.start(({ finished }) => {
      if (!finished) return;
      valor.setValue(0);
      laco = Animated.loop(Animated.timing(valor, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true, isInteraction: false }));
      laco.start();
    });
    return () => { primeira.stop(); laco?.stop(); valor.setValue(inicio); };
  }, [animate, duration, inicio, valor]);
  return valor;
}

function Nuvens({ animate, source, largura, proporcao, topo, opacity, duration, inicio, cor }: {
  animate: boolean; source: ImageSourcePropType; largura: number; proporcao: number; topo: number; opacity: number; duration: number; inicio: number; cor?: string;
}) {
  const fase = useCiclo(animate, duration, inicio);
  const imagem = { width: largura, height: largura * proporcao, tintColor: cor } as const;
  return <Animated.View style={[styles.linha, { top: topo, opacity, transform: [{ translateX: fase.interpolate({ inputRange: [0, 1], outputRange: [-largura, 0] }) }] }]}>
    <Image source={source} fadeDuration={0} resizeMode="stretch" style={imagem} />
    <Image source={source} fadeDuration={0} resizeMode="stretch" style={imagem} />
  </Animated.View>;
}

function Chuva({ animate, size, source, escala, velocidade, opacity, inicio }: { animate: boolean; size: Tamanho; source: ImageSourcePropType; escala: number; velocidade: number; opacity: number; inicio: number }) {
  const altura = 680 * escala;
  const fase = useCiclo(animate, (altura / velocidade) * 1000, inicio);
  const copias = Math.ceil((size.height * 1.25) / altura) + 1;
  const colunas = Math.ceil((size.width + size.height * 0.5) / (425 * escala));
  return <Animated.View style={{ position: "absolute", top: -altura - size.height * 0.1, left: -size.height * 0.25, opacity, transform: [{ translateY: fase.interpolate({ inputRange: [0, 1], outputRange: [0, altura] }) }] }}>
    {Array.from({ length: copias }, (_, linha) => <View key={linha} style={{ flexDirection: "row" }}>
      {Array.from({ length: colunas }, (_, coluna) => <Image key={coluna} source={source} fadeDuration={0} resizeMode="stretch" style={{ width: 425 * escala, height: altura }} />)}
    </View>)}
  </Animated.View>;
}

// Respingos onde a chuva bate nos painéis (metade de baixo da foto).
const respingos = Array.from({ length: 14 }, (_, i) => ({ x: (i * 0.618 + 0.07) % 1, y: 0.6 + ((i * 0.377) % 1) * 0.36, inicio: (i * 0.29) % 0.72 }));
function Respingos({ animate, size }: { animate: boolean; size: Tamanho }) {
  const fase = useCiclo(animate, 1150);
  return <>{respingos.map(({ x, y, inicio }) => {
    const fim = inicio + 0.26, escala = 0.6 + (y - 0.6) * 1.8;
    return <Animated.View key={x} style={[styles.respingo, {
      left: x * size.width, top: y * size.height,
      opacity: fase.interpolate({ inputRange: [inicio, inicio + 0.03, fim], outputRange: [0, 0.5, 0], extrapolate: "clamp" }),
      transform: [{ scale: fase.interpolate({ inputRange: [inicio, fim], outputRange: [0.15 * escala, escala], extrapolate: "clamp" }) }],
    }]} />;
  })}</>;
}

// Clarões com intervalos irregulares; cada um pisca no máximo duas vezes, para não incomodar.
function Relampagos({ animate, size }: { animate: boolean; size: Tamanho }) {
  const [claroes] = useState(() => [new Animated.Value(0), new Animated.Value(0)]);
  useEffect(() => {
    if (!animate) return;
    const piscar = (valor: Animated.Value, espera: number) => Animated.sequence([
      Animated.delay(espera),
      ...([[1, 60], [0.25, 110], [0.8, 70], [0, 620]] as const).map(([toValue, duration]) => Animated.timing(valor, { toValue, duration, useNativeDriver: true, isInteraction: false })),
    ]);
    const laco = Animated.loop(Animated.sequence([piscar(claroes[0], 2600), piscar(claroes[1], 5200), piscar(claroes[0], 7400)]));
    laco.start();
    return () => { laco.stop(); claroes.forEach(valor => valor.setValue(0)); };
  }, [animate, claroes]);
  return <>{claroes.map((valor, i) => {
    const x = size.width * (i ? 0.24 : 0.8);
    return <Animated.View key={i} style={[StyleSheet.absoluteFill, { opacity: valor }]}>
      <View style={[StyleSheet.absoluteFill, styles.clarao]} />
      <Image source={brilho} fadeDuration={0} style={{ position: "absolute", width: 420, height: 320, left: x - 210, top: -150, tintColor: "#DCE6FF" }} />
      <Svg width={70} height={size.height * 0.42} viewBox="0 0 70 140" preserveAspectRatio="none" style={{ position: "absolute", left: x - 35, top: 0, transform: [{ scaleX: i ? -1 : 1 }] }}>
        <Path d="M38 0 L33 22 L41 38 L28 62 L36 78 L22 104 L27 116 L16 140 M28 62 L14 80 L10 96 M41 38 L54 56 L52 70" stroke="#BFD0FF" strokeOpacity={0.35} strokeWidth={5} strokeLinejoin="round" fill="none" />
        <Path d="M38 0 L33 22 L41 38 L28 62 L36 78 L22 104 L27 116 L16 140 M28 62 L14 80 L10 96 M41 38 L54 56 L52 70" stroke="#FFFFFF" strokeWidth={1.3} strokeLinejoin="round" fill="none" />
      </Svg>
    </Animated.View>;
  })}</>;
}

function Brilho({ animate, x, y, tamanho, cor, duration, opacidades }: { animate: boolean; x: number; y: number; tamanho: number; cor: string; duration: number; opacidades: [number, number] }) {
  const fase = useCiclo(animate, duration);
  return <Animated.Image source={brilho} fadeDuration={0} style={{
    position: "absolute", width: tamanho, height: tamanho, left: x - tamanho / 2, top: y - tamanho / 2, tintColor: cor,
    opacity: fase.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [opacidades[0], (opacidades[0] + opacidades[1]) / 2, opacidades[1], (opacidades[0] + opacidades[1]) / 2, opacidades[0]] }),
    transform: [{ scale: fase.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.07, 1] }) }],
  }} />;
}

function Sol({ animate, size, x, y }: { animate: boolean; size: Tamanho; x: number; y: number }) {
  const giro = useCiclo(animate, 150_000);
  const giroInverso = useCiclo(animate, 210_000);
  const reflexo = useCiclo(animate, 9000);
  const lado = size.height * 2.3;
  const posicao = { position: "absolute", width: lado, height: lado, left: x - lado / 2, top: y - lado / 2, tintColor: "#FFE9AE" } as const;
  return <>
    <Brilho animate={animate} x={x} y={y} tamanho={size.height * 1.7} cor="#FFD98A" duration={7000} opacidades={[0.7, 0.95]} />
    <Animated.Image source={raios} fadeDuration={0} style={[posicao, { opacity: 0.8, transform: [{ rotate: giro.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }] }]} />
    <Animated.Image source={raios} fadeDuration={0} style={[posicao, { opacity: 0.6, transform: [{ rotate: giroInverso.interpolate({ inputRange: [0, 1], outputRange: ["140deg", "-220deg"] }) }] }]} />
    <Brilho animate={animate} x={x} y={y} tamanho={size.height * 0.42} cor="#FFFDF2" duration={4300} opacidades={[0.8, 1]} />
    {/* Reflexo do sol correndo sobre os painéis. */}
    <Animated.View style={{ position: "absolute", top: size.height * 0.62, height: size.height * 0.38, width: size.width * 0.45, left: 0,
      opacity: reflexo.interpolate({ inputRange: [0, 0.1, 0.3, 0.5, 1], outputRange: [0, 0, 0.55, 0, 0] }),
      transform: [{ translateX: reflexo.interpolate({ inputRange: [0, 0.5, 1], outputRange: [-size.width * 0.3, size.width, size.width] }) }, { skewX: "-32deg" }] }}>
      <LinearGradient colors={["rgba(255,246,214,0)", "rgba(255,246,214,.55)", "rgba(255,246,214,0)"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
    </Animated.View>
  </>;
}

/** Escurece o alto do céu, onde a foto noturna tem lua e estrelas. */
function CeuFechado() {
  return <LinearGradient colors={["rgba(17,24,41,.94)", "rgba(17,24,41,.82)", "rgba(17,24,41,0)"]} locations={[0, 0.55, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, height: "58%" }} />;
}

const estrelas = Array.from({ length: 34 }, (_, i) => ({ x: (i * 0.618 + 0.03) % 1, y: ((i * 0.755 + 0.11) % 1) ** 1.3 * 0.5, r: 0.9 + ((i * 0.43) % 1) ** 3 * 1.9, grupo: i % 4 }));
function Estrelas({ animate, size }: { animate: boolean; size: Tamanho }) {
  const a = useCiclo(animate, 3100), b = useCiclo(animate, 4700, 0.3), c = useCiclo(animate, 6100, 0.6), d = useCiclo(animate, 2300, 0.8);
  const grupos = [a, b, c, d].map(fase => fase.interpolate({ inputRange: [0, 0.35, 0.5, 0.62, 1], outputRange: [0.95, 0.75, 0.2, 0.7, 0.95] }));
  return <>{grupos.map((opacity, grupo) => <Animated.View key={grupo} style={[StyleSheet.absoluteFill, { opacity }]}>
    {estrelas.filter(item => item.grupo === grupo).map(item => <View key={item.x} style={{ position: "absolute", left: item.x * size.width, top: item.y * size.height, width: item.r, height: item.r, borderRadius: item.r, backgroundColor: item.r > 1.8 ? "#FFF4D6" : "#DCE8FF" }} />)}
  </Animated.View>)}</>;
}

function EstrelaCadente({ animate, size }: { animate: boolean; size: Tamanho }) {
  const fase = useCiclo(animate, 17_000);
  if (!animate) return null;
  // Aparece por menos de um segundo a cada volta.
  return <Animated.View style={{ position: "absolute", left: size.width * 0.3, top: size.height * 0.06, width: 74, height: 1.4,
    opacity: fase.interpolate({ inputRange: [0, 0.3, 0.31, 0.335, 0.345, 1], outputRange: [0, 0, 0.9, 0.7, 0, 0] }),
    transform: [
      { translateX: fase.interpolate({ inputRange: [0, 0.3, 0.345, 1], outputRange: [0, 0, 150, 150] }) },
      { translateY: fase.interpolate({ inputRange: [0, 0.3, 0.345, 1], outputRange: [0, 0, 62, 62] }) },
      { rotate: "22.5deg" },
    ] }}>
    <LinearGradient colors={["rgba(255,255,255,0)", "#FFFFFF"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
  </Animated.View>;
}

type Props = { tipo: "sol" | "nublado" | "chuva" | "noite"; noite?: boolean; descricao?: string; animate: boolean };

/** Camadas animadas de clima desenhadas sobre a foto do card. */
function WeatherScene({ tipo, noite = false, descricao = "", animate }: Props) {
  const [size, setSize] = useState<Tamanho>({ width: 0, height: 0 });
  const medida = useRef(size);
  function medir(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    if (medida.current.width === width && medida.current.height === height) return;
    medida.current = { width, height };
    setSize(medida.current);
  }
  const { width, height } = size;
  // Posição do sol e da lua nas fotos 3:2 de fundo, considerando o corte "cover" do card.
  const escala = Math.max(width / 1536, height / 1024);
  const naFoto = (fx: number, fy: number) => ({ x: fx * 1536 * escala - (1536 * escala - width) / 2, y: fy * 1024 * escala - (1024 * escala - height) / 2 });
  const trovoada = /trovoada/i.test(descricao);
  const nublada = /nublad/i.test(descricao);
  // Em telas estreitas o sol da foto fica fora do corte: o brilho entra um pouco para dentro do card.
  const solNaFoto = naFoto(0.12, 0.19);
  const sol = { x: Math.max(solNaFoto.x, width * 0.12), y: solNaFoto.y };
  let cena: ReactNode = null;
  if (width > 0 && height > 0) {
    if (tipo === "chuva") {
      const cor = noite ? "#1B2436" : trovoada ? "#39424F" : "#67727F";
      cena = <>
        {noite ? <CeuFechado /> : null}
        <Nuvens animate={animate} source={densas} largura={width * 2.1} proporcao={0.3} topo={-height * 0.12} opacity={0.6} duration={62_000} inicio={0.15} cor={cor} />
        <Nuvens animate={animate} source={densas} largura={width * 1.5} proporcao={0.36} topo={-height * 0.2} opacity={0.75} duration={34_000} inicio={0.6} cor={cor} />
        {trovoada ? <Relampagos animate={animate} size={size} /> : null}
        <LinearGradient colors={["rgba(196,210,222,0)", noite ? "rgba(120,140,170,.14)" : "rgba(206,218,228,.26)", "rgba(196,210,222,0)"]} style={{ position: "absolute", left: 0, right: 0, top: height * 0.36, height: height * 0.4 }} />
        {animate ? <View style={[StyleSheet.absoluteFill, styles.vento]}>
          <Chuva animate={animate} size={size} source={chuvaFundo} escala={0.72} velocidade={620} opacity={noite ? 0.5 : 0.75} inicio={0.4} />
          <Chuva animate={animate} size={size} source={chuvaFundo} escala={1.15} velocidade={930} opacity={noite ? 0.55 : 0.85} inicio={0.1} />
          <Chuva animate={animate} size={size} source={chuvaFrente} escala={1.3} velocidade={1380} opacity={noite ? 0.55 : 0.8} inicio={0} />
        </View> : null}
        {animate ? <Respingos animate={animate} size={size} /> : null}
      </>;
    } else if (noite || tipo === "noite") {
      const lua = naFoto(0.825, 0.135);
      cena = <>
        {nublada ? null : <Estrelas animate={animate} size={size} />}
        {nublada ? null : <EstrelaCadente animate={animate} size={size} />}
        {nublada ? null : <Brilho animate={animate} x={lua.x} y={lua.y} tamanho={height * 0.75} cor="#BFD3FF" duration={8200} opacidades={[0.32, 0.5]} />}
        {nublada ? <CeuFechado /> : null}
        {nublada ? <Nuvens animate={animate} source={densas} largura={width * 2} proporcao={0.32} topo={-height * 0.1} opacity={0.8} duration={58_000} inicio={0.3} cor="#2A3856" /> : null}
        <Nuvens animate={animate} source={esparsas} largura={width * 1.7} proporcao={0.3} topo={height * 0.04} opacity={nublada ? 0.7 : 0.4} duration={72_000} inicio={0.55} cor="#4A5A7C" />
      </>;
    } else if (tipo === "nublado") {
      const parcial = /parcial/i.test(descricao);
      cena = <>
        {parcial ? <Sol animate={animate} size={size} x={sol.x} y={sol.y} /> : null}
        <Nuvens animate={animate} source={parcial ? esparsas : densas} largura={width * 2.2} proporcao={0.28} topo={height * 0.06} opacity={parcial ? 0.9 : 0.5} duration={70_000} inicio={0.2} />
        <Nuvens animate={animate} source={densas} largura={width * 1.8} proporcao={0.36} topo={-height * 0.1} opacity={0.85} duration={42_000} inicio={0.65} />
        {parcial ? null : <Nuvens animate={animate} source={densas} largura={width * 1.4} proporcao={0.34} topo={-height * 0.2} opacity={0.55} duration={26_000} inicio={0.4} cor="#7D8894" />}
      </>;
    } else {
      cena = <>
        <Sol animate={animate} size={size} x={sol.x} y={sol.y} />
        <Nuvens animate={animate} source={esparsas} largura={width * 1.9} proporcao={0.3} topo={height * 0.06} opacity={0.8} duration={64_000} inicio={0.45} />
      </>;
    }
  }
  return <View pointerEvents="none" style={styles.cena} onLayout={medir}>{cena}</View>;
}

export default memo(WeatherScene);

const styles = StyleSheet.create({
  cena: { ...StyleSheet.absoluteFillObject, overflow: "hidden" },
  linha: { position: "absolute", left: 0, flexDirection: "row" },
  vento: { transform: [{ rotate: "9deg" }] },
  respingo: { position: "absolute", width: 13, height: 5, marginLeft: -6, borderRadius: 7, borderWidth: 0.8, borderColor: "#E6F1FA" },
  clarao: { backgroundColor: "rgba(214,226,255,.2)" },
});
