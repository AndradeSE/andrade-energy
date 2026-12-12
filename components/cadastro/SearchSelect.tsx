import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { FlatList, KeyboardAvoidingView, Modal, Platform, StyleSheet, Text, View } from "react-native";
import { Pressable, TextInput } from "../assistant/AssistantNativeControls";

import { textoCombina } from "../../services/busca-global";
import { Colors, Radius, Spacing, Typography } from "../../theme";

export type SelectOption = { id: string; titulo: string; detalhe?: string };

type Props = {
  label: string;
  placeholder: string;
  options: SelectOption[];
  value?: string;
  onChange: (id: string) => void;
  vazio?: string;
  disabled?: boolean;
};

/** Campo que abre uma lista pesquisável, no lugar de digitar nome ou número. */
export default function SearchSelect({ label, placeholder, options, value, onChange, vazio = "Nenhum cadastro encontrado.", disabled = false }: Props) {
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const atual = options.find(item => item.id === value);
  const lista = useMemo(() => busca.trim() ? options.filter(item => textoCombina(busca, [item.titulo, item.detalhe])) : options, [busca, options]);
  const fechar = () => { setAberto(false); setBusca(""); };

  return <View style={styles.group}>
    <Text style={styles.label}>{label}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${atual?.titulo ?? placeholder}`} disabled={disabled} onPress={() => setAberto(true)} style={[styles.field, disabled && styles.disabled]}>
      <View style={styles.copy}>
        <Text numberOfLines={1} style={[styles.value, !atual && styles.placeholder]}>{atual?.titulo ?? placeholder}</Text>
        {atual?.detalhe ? <Text numberOfLines={1} style={styles.detail}>{atual.detalhe}</Text> : null}
      </View>
      <Ionicons name="chevron-down" size={20} color={Colors.subtitle} />
    </Pressable>
    <Modal transparent animationType="slide" visible={aberto} onRequestClose={fechar}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}><Text style={styles.title}>{label.replace(/\s*\*$/, "")}</Text><Pressable accessibilityRole="button" accessibilityLabel="Fechar lista" hitSlop={10} onPress={fechar} style={styles.close}><Ionicons name="close" size={24} color={Colors.text} /></Pressable></View>
          <TextInput accessibilityLabel="Pesquisar na lista" placeholder="Pesquisar" placeholderTextColor={Colors.subtitle} value={busca} onChangeText={setBusca} autoCorrect={false} style={styles.search} />
          <FlatList data={lista} keyExtractor={item => item.id} keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Text style={styles.empty}>{vazio}</Text>}
            renderItem={({ item }) => <Pressable accessibilityRole="button" accessibilityState={{ selected: item.id === value }} onPress={() => { onChange(item.id); fechar(); }} style={styles.option}>
              <View style={styles.copy}><Text style={styles.value}>{item.titulo}</Text>{item.detalhe ? <Text style={styles.detail}>{item.detalhe}</Text> : null}</View>
              {item.id === value ? <Ionicons name="checkmark-circle" size={22} color={Colors.primary} /> : null}
            </Pressable>} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  group: { marginBottom: Spacing.md },
  label: { marginBottom: Spacing.xs, color: Colors.text, fontSize: Typography.caption, fontWeight: "700" },
  field: { minHeight: 54, flexDirection: "row", alignItems: "center", paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, backgroundColor: Colors.surface },
  disabled: { opacity: 0.55 },
  copy: { flex: 1, minWidth: 0, marginRight: Spacing.sm },
  value: { color: Colors.text, fontSize: Typography.caption, fontWeight: "700" },
  placeholder: { color: Colors.subtitle, fontWeight: "500" },
  detail: { marginTop: 2, color: Colors.subtitle, fontSize: Typography.small, lineHeight: 17 },
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.45)" },
  sheet: { maxHeight: "80%", minHeight: "45%", padding: Spacing.lg, borderTopLeftRadius: Radius.lg, borderTopRightRadius: Radius.lg, backgroundColor: Colors.surface },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { color: Colors.text, fontSize: Typography.card, fontWeight: "800" },
  close: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  search: { minHeight: 50, marginVertical: Spacing.sm, paddingHorizontal: Spacing.md, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, color: Colors.text },
  option: { minHeight: 56, flexDirection: "row", alignItems: "center", paddingVertical: Spacing.sm, borderBottomWidth: 1, borderBottomColor: Colors.border },
  empty: { paddingVertical: Spacing.lg, color: Colors.subtitle, textAlign: "center" },
});
