import { Pressable as ShortcutButton } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useMemo, useState } from "react";
import { LinearGradient } from "expo-linear-gradient";
import { Image, type ImageSourcePropType, Modal, ScrollView as NativeScrollView, StyleSheet, Text, View } from "react-native";
import { useScrollHint } from "./useScrollHint";
import { Pressable } from "./assistant/AssistantNativeControls";
import { ScrollView } from "react-native-gesture-handler";

import { Colors, Radius, Spacing, Typography } from "../theme";

type Item = {
  id?: string;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  badge?: boolean;
  value?: string;
  image?: ImageSourcePropType;
};

type Props = {
  shortcuts?: Item[];
  items: Item[];
  storageKey?: string;
  pinnedIds?: string[];
  addedItemIds?: string[];
  /** Mostra uma grade fixa com até este número de atalhos e o restante em "Ver todos". */
  limit?: number;
  defaultIds?: string[];
};

export default function QuickAccessCarousel({ shortcuts, items: supplied, storageKey = "geral", pinnedIds = [], addedItemIds = [], limit, defaultIds = [] }: Props) {
  const items = useMemo(() => {
    if (!shortcuts?.length) return supplied;
    const primary = shortcuts.map(item => ({
      ...item,
      id: item.id ?? (item.label === "Rateio" ? "rateio-mensal" : item.label === "Faturar" ? "Faturar via PDF" : item.label),
    }));
    return [...primary, ...supplied.filter(item => !primary.some(p=>p.id===(item.id??item.label) || p.label===item.label))];
  }, [shortcuts,supplied]);
  const [ultimoUsado, setUltimoUsado] = useState<string | null>(null);
  const [selecionados, setSelecionados] = useState<string[] | null>(null);
  const [personalizando, setPersonalizando] = useState(false);
  const [vendoTodos, setVendoTodos] = useState(false);
  const chave = `andrade.quick-access.${storageKey}.v1`;
  const chaveSelecao = `andrade.quick-access.${storageKey}.selection.v1`;
  const chaveAdicionados = addedItemIds.length ? `${chaveSelecao}.added.${addedItemIds.join(",")}` : "";
  const itemId = (item: Item) => item.id ?? item.label;


  useEffect(() => {
    let ativo = true;
    AsyncStorage.getItem(chave).then((valor) => {
      if (ativo) setUltimoUsado(valor);
    }).catch(() => undefined);
    return () => { ativo = false; };
  }, [chave]);

  useEffect(() => {
    let ativo = true;
    setSelecionados(null);
    Promise.all([AsyncStorage.getItem(chaveSelecao), chaveAdicionados ? AsyncStorage.getItem(chaveAdicionados) : Promise.resolve("1")]).then(async ([valor, adicionados]) => {
      if (!ativo) return;
      const parsed = valor ? JSON.parse(valor) : null;
      if (Array.isArray(parsed)) {
        const anteriores = parsed.filter((item): item is string => typeof item === "string");
        const proxima = adicionados ? anteriores : [...new Set([...anteriores, ...addedItemIds])];
        setSelecionados(proxima);
        if (!adicionados) await AsyncStorage.setItem(chaveSelecao, JSON.stringify(proxima));
      }
      if (chaveAdicionados && !adicionados) await AsyncStorage.setItem(chaveAdicionados, "1");
    }).catch(() => undefined);
    return () => { ativo = false; };
  }, [chaveSelecao, chaveAdicionados]);

  const disponiveis = useMemo(() => items.map(itemId), [items]);
  const selecaoAnterior = selecionados?.map((valor) => items.find((item) => itemId(item) === valor || item.label === valor)).filter((item): item is Item => Boolean(item)).map(itemId);
  const selecaoValida = shortcuts?.length && selecaoAnterior && !selecaoAnterior.some(id=>id==="Clientes" || id==="Carteira" || id==="home-personalizada")
    && !selecionados?.includes("home-personalizada")
    ? [...new Set([...disponiveis.slice(0,4), ...selecaoAnterior])] : selecaoAnterior;
  const ativos = limit
    ? [...new Set(selecaoValida?.length ? selecaoValida : [...defaultIds.filter(id => disponiveis.includes(id)), ...disponiveis])].slice(0, limit)
    // Fixados (como "Mostrar Solar") vêm primeiro, para não ficarem escondidos no fim da fileira.
    : [...new Set([...pinnedIds.filter(id => disponiveis.includes(id)), ...(selecaoValida?.length ? selecaoValida : disponiveis)])];

  const itensOrdenados = useMemo(() => {
    const visiveis = ativos.map((id) => items.find((item) => itemId(item) === id)).filter((item): item is Item => Boolean(item));
    if (limit || selecionados !== null || !ultimoUsado) return visiveis;
    const indice = visiveis.findIndex((item) => itemId(item) === ultimoUsado || item.label === ultimoUsado);
    if (indice <= 0) return visiveis;
    return [visiveis[indice], ...visiveis.slice(0, indice), ...visiveis.slice(indice + 1)];
  }, [items, ativos, selecionados, ultimoUsado, limit]);
  const opcoesOrdenadas = [
    ...ativos.map((id) => items.find((item) => itemId(item) === id)).filter((item): item is Item => Boolean(item)),
    ...items.filter((item) => !ativos.includes(itemId(item))),
  ];

  function salvarSelecao(proxima: string[]) {
    const saved=shortcuts?.length ? [...proxima,"home-personalizada"] : proxima;
    setSelecionados(saved);
    void AsyncStorage.setItem(chaveSelecao, JSON.stringify(saved)).catch(() => undefined);
  }

  function alternar(id: string) {
    if (!limit && pinnedIds.includes(id)) return;
    if (limit && !ativos.includes(id) && ativos.length >= limit) return;
    if (ativos.includes(id) && ativos.length === 1) return;
    salvarSelecao(ativos.includes(id) ? ativos.filter((item) => item !== id) : [...ativos, id]);
  }

  function mover(label: string, direcao: -1 | 1) {
    const indice = ativos.indexOf(label);
    const destino = indice + direcao;
    if (indice < 0 || destino < 0 || destino >= ativos.length) return;
    const proxima = [...ativos];
    [proxima[indice], proxima[destino]] = [proxima[destino], proxima[indice]];
    salvarSelecao(proxima);
  }

  function abrir(item: Item) {
    setUltimoUsado(itemId(item));
    void AsyncStorage.setItem(chave, itemId(item)).catch(() => undefined);
    item.onPress();
  }

  const cartao = (item: Item, aoAbrir: () => void, grade = false, fixo = false) => (
    <Pressable accessibilityRole="button" accessibilityLabel={item.label} key={itemId(item)} onPress={aoAbrir} style={({ pressed }) => [styles.card, grade && styles.gridCard, fixo && styles.fixedCard, pressed && styles.cardPressed]}>
      {item.badge ? <View style={styles.badge}><Text style={styles.badgeText}>NOVO</Text></View> : null}
      <View style={[styles.icon, item.image ? styles.imageIcon : undefined]}>{item.image ? <Image source={item.image} style={styles.shortcutImage} resizeMode="contain" /> : <Ionicons name={item.icon} size={27} color="#006449" />}</View>
      <Text numberOfLines={2} style={styles.label}>{item.label}</Text>
      {item.value ? <Text numberOfLines={1} style={styles.value}>{item.value}</Text> : null}
    </Pressable>
  );

  const poucos = !limit && items.length <= 4;
  const [width,setWidth] = useState(0);
  const botoesCompactos = shortcuts ? ativos.length + 1 : 0;
  // Com mais de 4 atalhos, o próximo aparece cortado na borda para mostrar que a fileira rola.
  const passoCompacto = botoesCompactos > 4 ? (width+8)/4.45 : (width+8)/4;
  const dica = useScrollHint("acesso-rapido-dica-rolagem-v1", width > 0 && botoesCompactos > 4, passoCompacto * 0.9);
  const compactRow = () => {
    const step = passoCompacto;
    const buttons:Item[] = [...ativos.map(id=>items.find(item=>itemId(item)===id)!),{icon:"options-outline",label:"Personalizar",onPress:()=>setPersonalizando(true)}];
    return <View onLayout={e=>setWidth(e.nativeEvent.layout.width)} style={{height:64,marginBottom:10}}>
      {width>0 && <ScrollView ref={dica.ref} onScroll={dica.onScroll} scrollEventThrottle={32} horizontal nestedScrollEnabled disallowInterruption shouldActivateOnStart={false} showsHorizontalScrollIndicator={false} style={{width:"100%",height:64}} contentContainerStyle={{gap:8,width:step*buttons.length-8}}>
        {buttons.map((item,index)=><ShortcutButton key={itemId(item)+"-"+index} accessibilityRole="button" accessibilityLabel={item.label}
          onPress={index===buttons.length-1?item.onPress:()=>abrir(item)}
          style={({pressed})=>({width:step-8,flexShrink:0,height:64,alignItems:"center",justifyContent:"center",borderRadius:13,gap:3,paddingHorizontal:2,backgroundColor:pressed?"#9CE8BC":"#C8F3D4",
            ...(index === buttons.length - 1 ? styles.editIcon : {}),
            opacity: pressed && index === buttons.length - 1 ? 0.8 : 1,
          })}>
          {item.image ? <Image source={item.image} style={{width:28,height:28}} resizeMode="contain"/> : <Ionicons name={item.icon} size={23} color="#042E23"/>}
          <Text numberOfLines={2} adjustsFontSizeToFit style={{color:"#042E23",fontWeight:"700",fontSize:12,lineHeight:14,textAlign:"center"}}>{item.label}</Text>
        </ShortcutButton>)}
      </ScrollView>}
      {width>0 && !dica.atEnd ? <LinearGradient pointerEvents="none" colors={["rgba(247,249,247,0)", "rgba(247,249,247,0.85)"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: "absolute", top: 0, bottom: 0, right: 0, width: 26 }} /> : null}
    </View>;
  }

  return (<>
    {shortcuts ? compactRow() : <>
    {limit ? <View>
      <View style={styles.grid}>{itensOrdenados.map((item) => cartao(item, () => abrir(item), true))}</View>
      <Pressable accessibilityRole="button" accessibilityLabel="Ver todos os atalhos" onPress={() => setVendoTodos(true)} style={styles.seeAll}>
        <Text style={styles.restoreText}>Ver todos</Text><Ionicons name="chevron-forward" size={17} color={Colors.primary} />
      </Pressable>
      <Modal visible={vendoTodos} transparent animationType="slide" onRequestClose={() => setVendoTodos(false)}>
        <View style={styles.backdrop}><View style={styles.sheet}>
          <Text style={styles.sheetTitle}>Todos os atalhos</Text>
          <NativeScrollView style={styles.list} contentContainerStyle={[styles.grid, styles.allContent]}>
            {items.map((item) => cartao(item, () => { setVendoTodos(false); abrir(item); }, true))}
          </NativeScrollView>
          <Pressable accessibilityRole="button" onPress={() => { setVendoTodos(false); setPersonalizando(true); }} style={styles.restore}><Text style={styles.restoreText}>Escolher os {limit} da tela inicial</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => setVendoTodos(false)} style={styles.done}><Text style={styles.doneText}>Fechar</Text></Pressable>
        </View></View>
      </Modal>
    </View> : poucos ? <View style={styles.fixedRow}>
      {/* Até 4 atalhos: botões fixos na largura toda, sem carrossel nem Personalizar (pedido de 18/12). */}
      {items.map((item) => cartao(item, () => abrir(item), false, true))}
    </View> : <ScrollView
      horizontal
      alwaysBounceHorizontal={false}
      bounces={false}
      decelerationRate="fast"
      directionalLockEnabled
      overScrollMode="never"
      showsHorizontalScrollIndicator={false}
      style={styles.scroll}
      contentContainerStyle={styles.content}
    >
      {itensOrdenados.map((item) => cartao(item, () => abrir(item)))}
      <Pressable accessibilityLabel="Personalizar acesso rápido" onPress={() => setPersonalizando(true)} style={styles.card}>
        <View style={[styles.icon, styles.editIcon]}><Ionicons name="options-outline" size={27} color={Colors.primary} /></View>
        <Text numberOfLines={2} style={styles.label}>Personalizar</Text>
      </Pressable>
    </ScrollView>}
    </>}
    <Modal visible={personalizando} transparent animationType="slide" onRequestClose={() => setPersonalizando(false)}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>Personalizar acesso rápido</Text>
          <Text style={styles.sheetHint}>{limit ? `Escolha até ${limit} atalhos. Para trocar, desmarque um antes. Use as setas para mudar a ordem.` : "Escolha os atalhos deste ambiente. Use as setas para mudar a ordem."}</Text>
          <NativeScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {opcoesOrdenadas.map((item) => {
              const id = itemId(item);
              const marcado = ativos.includes(id);
              return <View key={id} style={styles.option}>
                <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: marcado, disabled: limit ? !marcado && ativos.length >= limit : pinnedIds.includes(id) }} onPress={() => alternar(id)} style={styles.optionMain}>
                  <Ionicons name={marcado ? "checkbox" : "square-outline"} size={23} color={Colors.primary} />
                  <Text style={styles.optionLabel}>{item.label}</Text>
                </Pressable>
                {marcado ? <>
                  <Pressable accessibilityLabel={`Mover ${item.label} para cima`} accessibilityRole="button" disabled={ativos.indexOf(id) === 0} onPress={() => mover(id, -1)} style={styles.moveButton}><Ionicons name="chevron-up" size={22} color={ativos.indexOf(id) === 0 ? Colors.border : Colors.primary} /></Pressable>
                  <Pressable accessibilityLabel={`Mover ${item.label} para baixo`} accessibilityRole="button" disabled={ativos.indexOf(id) === ativos.length - 1} onPress={() => mover(id, 1)} style={styles.moveButton}><Ionicons name="chevron-down" size={22} color={ativos.indexOf(id) === ativos.length - 1 ? Colors.border : Colors.primary} /></Pressable>
                </> : null}
              </View>;
            })}
          </NativeScrollView>
          <Pressable onPress={() => { setSelecionados(null); void AsyncStorage.removeItem(chaveSelecao).catch(() => undefined); }} style={styles.restore}><Text style={styles.restoreText}>Restaurar padrão</Text></Pressable>
          <Pressable onPress={() => setPersonalizando(false)} style={styles.done}><Text style={styles.doneText}>Concluir</Text></Pressable>
        </View>
      </View>
    </Modal>
  </>
  );
}

const styles = StyleSheet.create({
  scroll: { marginHorizontal: -Spacing.lg },
  content: { gap: Spacing.md, paddingHorizontal: Spacing.lg, paddingVertical: 3 },
  card: { width: 86, minHeight: 104, alignItems: "center", justifyContent: "flex-start", paddingTop: 2 },
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: Spacing.sm },
  fixedRow: { flexDirection: "row", gap: Spacing.sm, paddingVertical: 3, marginBottom: 16 },
  fixedCard: { flex: 1, width: undefined },
  gridCard: { width: "33.33%" },
  allContent: { paddingTop: Spacing.md, paddingBottom: Spacing.md },
  seeAll: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 },
  cardPressed: { opacity: 0.68, transform: [{ scale: 0.96 }] },
  badge: { position: "absolute", top: -2, right: 1, zIndex: 2, paddingHorizontal: 6, paddingVertical: 3, borderRadius: Radius.round, backgroundColor: "#E11D48" },
  badgeText: { color: "#FFFFFF", fontSize: 12, fontWeight: "900", letterSpacing: 0.5 },
  icon: { width: 62, height: 62, alignItems: "center", justifyContent: "center", borderRadius: 19, backgroundColor: "#DCF6EB", shadowColor: Colors.primaryDark, shadowOpacity: 0.16, shadowRadius: 7, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  imageIcon: { backgroundColor: "transparent", elevation: 0, shadowOpacity: 0 },
  shortcutImage: { width: 62, height: 62 },
  label: { marginTop: 8, color: Colors.text, fontSize: 12, lineHeight: 16, fontWeight: "700", textAlign: "center" },
  value: { marginTop: 2, color: Colors.primary, fontSize: 12, fontWeight: "800" },
  editIcon: { backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.primary },
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.45)" },
  sheet: { maxHeight: "80%", padding: Spacing.lg, borderTopLeftRadius: Radius.lg, borderTopRightRadius: Radius.lg, backgroundColor: Colors.surface },
  sheetTitle: { color: Colors.text, fontSize: Typography.card, fontWeight: "800" },
  sheetHint: { color: Colors.subtitle, marginTop: Spacing.xs, marginBottom: Spacing.md },
  list: { flexGrow: 0 },
  listContent: { paddingBottom: Spacing.sm },
  option: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: Spacing.sm, borderBottomWidth: 1, borderBottomColor: Colors.border },
  optionMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  optionLabel: { flex: 1, color: Colors.text, fontWeight: "600" },
  moveButton: { width: 38, height: 42, alignItems: "center", justifyContent: "center" },
  restore: { alignItems: "center", padding: Spacing.md },
  restoreText: { color: Colors.primary, fontWeight: "700" },
  done: { alignItems: "center", padding: Spacing.md, borderRadius: Radius.round, backgroundColor: Colors.primary },
  doneText: { color: "#FFF", fontWeight: "800" },
});
