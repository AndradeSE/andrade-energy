import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useMemo, useState } from "react";
import { LinearGradient } from "expo-linear-gradient";
import { Image, type ImageSourcePropType, Modal, ScrollView as NativeScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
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
  items: Item[];
  storageKey?: string;
  customizeSignal?: number;
  pinnedIds?: string[];
  addedItemIds?: string[];
};

export default function QuickAccessCarousel({ items, storageKey = "geral", customizeSignal = 0, pinnedIds = [], addedItemIds = [] }: Props) {
  const [ultimoUsado, setUltimoUsado] = useState<string | null>(null);
  const [selecionados, setSelecionados] = useState<string[] | null>(null);
  const [personalizando, setPersonalizando] = useState(false);
  const chave = `andrade.quick-access.${storageKey}.v1`;
  const chaveSelecao = `andrade.quick-access.${storageKey}.selection.v1`;
  const chaveAdicionados = addedItemIds.length ? `${chaveSelecao}.added.${addedItemIds.join(",")}` : "";
  const itemId = (item: Item) => item.id ?? item.label;

  useEffect(() => {
    if (customizeSignal > 0) setPersonalizando(true);
  }, [customizeSignal]);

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
  const selecaoValida = selecionados?.map((valor) => items.find((item) => itemId(item) === valor || item.label === valor)).filter((item): item is Item => Boolean(item)).map(itemId);
  // Fixados (como "Mostrar Solar") vêm primeiro, para não ficarem escondidos no fim da fileira.
  const ativos = [...new Set([...pinnedIds.filter(id => disponiveis.includes(id)), ...(selecaoValida?.length ? selecaoValida : disponiveis)])];

  const itensOrdenados = useMemo(() => {
    const visiveis = ativos.map((id) => items.find((item) => itemId(item) === id)).filter((item): item is Item => Boolean(item));
    if (selecionados !== null || !ultimoUsado) return visiveis;
    const indice = visiveis.findIndex((item) => itemId(item) === ultimoUsado || item.label === ultimoUsado);
    if (indice <= 0) return visiveis;
    return [visiveis[indice], ...visiveis.slice(0, indice), ...visiveis.slice(indice + 1)];
  }, [items, ativos, selecionados, ultimoUsado]);
  const opcoesOrdenadas = [
    ...ativos.map((id) => items.find((item) => itemId(item) === id)).filter((item): item is Item => Boolean(item)),
    ...items.filter((item) => !ativos.includes(itemId(item))),
  ];

  function salvarSelecao(proxima: string[]) {
    setSelecionados(proxima);
    void AsyncStorage.setItem(chaveSelecao, JSON.stringify(proxima)).catch(() => undefined);
  }

  function alternar(id: string) {
    if (pinnedIds.includes(id)) return;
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

  // 4 atalhos inteiros e o próximo cortado na borda, para mostrar que a fileira rola.
  const { width: larguraTela } = useWindowDimensions();
  const larguraCartao = Math.max(72, Math.min(96, (larguraTela - Spacing.lg - 32) / 4.45));
  // Até 4 atalhos: botões fixos na largura toda, sem carrossel nem Personalizar (pedido de 18/12).
  const poucos = items.length <= 4;
  const sobra = !poucos && itensOrdenados.length + 1 > 4;
  const dica = useScrollHint("acesso-rapido-dica-rolagem-v1", sobra, (larguraCartao + 8) * 0.9);

  return (<>
    {poucos ? <View style={styles.fixedRow}>
      {items.map((item) => (
        <Pressable accessibilityLabel={item.label} key={itemId(item)} onPress={() => abrir(item)} style={({ pressed }) => [styles.card, styles.fixedCard, pressed && styles.cardPressed]}>
          <View style={[styles.icon, item.image ? styles.imageIcon : undefined]}>{item.image ? <Image source={item.image} style={styles.shortcutImage} resizeMode="contain" /> : <Ionicons name={item.icon} size={24} color="#042E23" />}</View>
          <Text adjustsFontSizeToFit minimumFontScale={0.75} numberOfLines={3} style={styles.label}>{item.label}</Text>
        </Pressable>
      ))}
    </View> : <View>
    <ScrollView
      ref={dica.ref}
      onScroll={dica.onScroll}
      scrollEventThrottle={32}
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
      {itensOrdenados.map((item) => (
        <Pressable accessibilityLabel={item.label} key={itemId(item)} onPress={() => abrir(item)} style={({ pressed }) => [styles.card, { width: larguraCartao }, pressed && styles.cardPressed]}>
          {item.badge ? <View style={styles.badge}><Text style={styles.badgeText}>NOVO</Text></View> : null}
          <View style={[styles.icon, item.image ? styles.imageIcon : undefined]}>{item.image ? <Image source={item.image} style={styles.shortcutImage} resizeMode="contain" /> : <Ionicons name={item.icon} size={24} color="#042E23" />}</View>
          <Text adjustsFontSizeToFit minimumFontScale={0.75} numberOfLines={3} style={styles.label}>{item.label}</Text>
          {item.value ? <Text numberOfLines={1} style={styles.value}>{item.value}</Text> : null}
        </Pressable>
      ))}
      <Pressable accessibilityLabel="Personalizar acesso rápido" onPress={() => setPersonalizando(true)} style={[styles.card, { width: larguraCartao }, styles.editCard]}>
        <View style={[styles.icon, styles.editIcon]}><Ionicons name="options-outline" size={24} color={Colors.primary} /></View>
        <Text adjustsFontSizeToFit minimumFontScale={0.75} numberOfLines={1} style={styles.label}>Personalizar</Text>
      </Pressable>
    </ScrollView>
    {!dica.atEnd ? <LinearGradient pointerEvents="none" colors={["rgba(247,249,247,0)", "rgba(247,249,247,0.85)"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: "absolute", top: 0, bottom: 0, right: -Spacing.lg, width: 26 }} /> : null}
    </View>}
    <Modal visible={personalizando} transparent animationType="slide" onRequestClose={() => setPersonalizando(false)}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>Personalizar acesso rápido</Text>
          <Text style={styles.sheetHint}>Escolha os atalhos deste ambiente. Use as setas para mudar a ordem.</Text>
          <NativeScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {opcoesOrdenadas.map((item) => {
              const id = itemId(item);
              const marcado = ativos.includes(id);
              return <View key={id} style={styles.option}>
                <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: marcado, disabled: pinnedIds.includes(id) }} onPress={() => alternar(id)} style={styles.optionMain}>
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
  content: { gap: 8, paddingHorizontal: Spacing.lg, paddingVertical: 3 },
  card: { width: 86, height: 80, alignItems: "center", justifyContent: "center", gap: 4, paddingHorizontal: 2, borderRadius: 14, backgroundColor: "#C8F3D4" },
  editCard: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#9CE8BC" },
  fixedRow: { flexDirection: "row", gap: 8, paddingVertical: 3, marginBottom: 16 },
  fixedCard: { flex: 1, width: undefined },
  cardPressed: { opacity: 0.68, transform: [{ scale: 0.96 }] },
  badge: { position: "absolute", top: -2, right: 1, zIndex: 2, paddingHorizontal: 6, paddingVertical: 3, borderRadius: Radius.round, backgroundColor: "#E11D48" },
  badgeText: { color: "#FFFFFF", fontSize: 12, fontWeight: "900", letterSpacing: 0.5 },
  icon: { width: 30, height: 30, alignItems: "center", justifyContent: "center" },
  imageIcon: {},
  shortcutImage: { width: 30, height: 30 },
  label: { color: "#042E23", fontSize: 11, lineHeight: 12.5, fontWeight: "700", textAlign: "center" },
  value: { marginTop: 2, color: Colors.primary, fontSize: 12, fontWeight: "800" },
  editIcon: {},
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
