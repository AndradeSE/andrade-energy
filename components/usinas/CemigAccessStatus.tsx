import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Text, View } from "react-native";
import { TouchableOpacity } from "../assistant/AssistantNativeControls";
import api from "../../config/api";
import { Colors, Radius, Spacing } from "../../theme";

type Estado = "CONSULTANDO" | "SALVO" | "AUSENTE" | "ERRO";
const textos: Record<Estado, string> = {
  CONSULTANDO: "Consultando…",
  SALVO: "Acesso salvo",
  AUSENTE: "Ainda não cadastrado",
  ERRO: "Não foi possível consultar",
};

/** Mostra se a usina tem acesso salvo; cadastro e remoção ficam só em /operacao/acesso-cemig. */
export default function CemigAccessStatus({ usinaId, onConfigured }: { usinaId: string; onConfigured?: (value: boolean) => void }) {
  const aviso = useRef(onConfigured);
  aviso.current = onConfigured;
  const [estado, setEstado] = useState<Estado>("CONSULTANDO");
  useFocusEffect(useCallback(() => {
    let ativo = true;
    api.get<{ configurado: boolean }>(`/usinas/${usinaId}/cemig-acesso`, { timeout: 12000 })
      .then(({ data }) => { if (!ativo) return; setEstado(data.configurado ? "SALVO" : "AUSENTE"); aviso.current?.(data.configurado); })
      .catch(() => { if (!ativo) return; setEstado("ERRO"); aviso.current?.(false); });
    return () => { ativo = false; };
  }, [usinaId]));

  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Acesso da Cemig: ${textos[estado]}. Abrir`} activeOpacity={0.8}
    onPress={() => router.push({ pathname: "/operacao/acesso-cemig", params: { usinaId } } as any)}
    style={{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: Spacing.sm, padding: Spacing.sm, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, backgroundColor: Colors.surface }}>
    <Ionicons name={estado === "SALVO" ? "checkmark-circle-outline" : "key-outline"} size={22} color={Colors.primary} />
    <View style={{ flex: 1 }}>
      <Text style={{ color: Colors.text, fontWeight: "700" }}>Acesso da Cemig</Text>
      <Text style={{ color: Colors.subtitle, marginTop: 2 }}>{textos[estado]}</Text>
    </View>
    <Text style={{ color: Colors.primary, fontWeight: "700" }}>{estado === "AUSENTE" ? "Cadastrar" : "Gerenciar"}</Text>
    <Ionicons name="chevron-forward" size={18} color={Colors.primary} />
  </TouchableOpacity>;
}
