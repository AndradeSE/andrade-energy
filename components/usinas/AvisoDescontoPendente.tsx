import { useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { Pressable } from "../assistant/AssistantNativeControls";
import { faltaDescontoDoCliente } from "../../services/desconto-uc";
import { Radius, Spacing, Typography } from "../../theme";

/** Avisa antes do faturamento quais UCs GD II ainda não têm o desconto combinado com o cliente. */
export default function AvisoDescontoPendente({ unidades, tipoGdUsina }: { unidades: any[]; tipoGdUsina?: unknown }) {
  const [aberto, setAberto] = useState(false);
  const pendentes = unidades.filter((unidade) => faltaDescontoDoCliente(unidade, tipoGdUsina));
  if (!pendentes.length) return null;
  return <View accessibilityRole="alert" style={styles.card}>
    <View style={styles.heading}>
      <Ionicons name="alert-circle-outline" size={21} color="#8A5A00" />
      <Text style={styles.title}>{pendentes.length === 1 ? "1 UC sem o desconto do cliente" : `${pendentes.length} UCs sem o desconto do cliente`}</Text>
    </View>
    <Text style={styles.text}>Sem esse dado, a fatura GD II sai pelo percentual antigo. Informe o desconto combinado com cada cliente.</Text>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: aberto }} onPress={() => setAberto((valor) => !valor)} style={styles.row}>
      <Text style={styles.unit}>{aberto ? "Ocultar as UCs" : pendentes.length === 1 ? "Ver a UC" : `Ver as ${pendentes.length} UCs`}</Text>
      <Ionicons name={aberto ? "chevron-up" : "chevron-down"} size={17} color="#8A5A00" />
    </Pressable>
    {aberto && pendentes.map((unidade) => <Pressable
      key={unidade.id}
      accessibilityRole="button"
      accessibilityLabel={`Abrir a UC ${unidade.numero} sem desconto informado`}
      onPress={() => router.push({ pathname: "/unidades/[id]", params: { id: unidade.id, numero: unidade.numero, clienteId: unidade.cliente_id ?? "", cliente: unidade.clientes?.nome ?? "", usinaId: unidade.usina_id ?? "", usinaNome: unidade.usinas?.nome ?? "", titular: unidade.titular ?? "", distribuidora: unidade.distribuidora ?? "" } })}
      style={styles.row}
    >
      <Text numberOfLines={2} style={styles.unit}>{unidade.clientes?.nome ?? "Cliente não identificado"} · UC {unidade.numero}</Text>
      <Ionicons name="chevron-forward" size={17} color="#8A5A00" />
    </Pressable>)}
  </View>;
}

const styles = StyleSheet.create({
  card: { marginBottom: Spacing.lg, padding: Spacing.md, borderWidth: 1, borderColor: "#E8C879", borderRadius: Radius.lg, backgroundColor: "#FFF9E8" },
  heading: { flexDirection: "row", alignItems: "center", gap: Spacing.xs },
  title: { flex: 1, color: "#5F3F00", fontSize: Typography.body, fontWeight: "800" },
  text: { marginTop: 4, color: "#5F3F00", fontSize: Typography.small, lineHeight: 18 },
  row: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: Spacing.xs, borderTopWidth: 1, borderTopColor: "#F0DDAE", marginTop: 6 },
  unit: { flex: 1, color: "#5F3F00", fontSize: Typography.small, fontWeight: "700" },
});
