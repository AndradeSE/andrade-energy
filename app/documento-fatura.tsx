import { requireOptionalNativeModule } from "expo";
import { File, Paths } from "expo-file-system";
import { getContentUriAsync } from "expo-file-system/legacy";
import { startActivityAsync } from "expo-intent-launcher";
import { router, useLocalSearchParams } from "expo-router";
import * as Sharing from "expo-sharing";
import { Ionicons } from "@expo/vector-icons";
import { useRef, useState } from "react";
import { Alert, Platform, Pressable, StyleSheet, Text, UIManager, View } from "react-native";
import { Screen } from "../components/ui";
import { Colors } from "../theme";

export default function DocumentoFatura() {
  const { uri, nome } = useLocalSearchParams<{ uri: string; nome?: string }>();
  const [erro, setErro] = useState(false);
  const [acao, setAcao] = useState<"Compartilhar" | "Imprimir">();
  const local = useRef<{ origem: string; uri: string } | undefined>(undefined);
  const endereco = typeof uri === "string" && /^(https:\/\/|file:\/\/)/i.test(uri) ? uri : undefined;
  const impressaoNativa = Platform.OS !== "web" && Boolean(requireOptionalNativeModule("ExpoPrint"));
  const Pdf = Platform.OS !== "web" && UIManager.getViewManagerConfig("RNPDFPdfView") && endereco ? require("react-native-pdf").default : null;

  async function usarDocumento(opcao: "Compartilhar" | "Imprimir") {
    if (!endereco || acao) return;
    setAcao(opcao);
    try {
      const nomeSeguro = (typeof nome === "string" ? nome : "fatura").replace(/\.pdf$/i, "").replace(/[^a-zA-Z0-9_-]/g, "-") || "fatura";
      if (local.current?.origem !== endereco) {
        const destino = new File(Paths.cache, `${Date.now()}-${nomeSeguro}.pdf`);
        const arquivo = endereco.startsWith("file://") ? new File(endereco) : await File.downloadFileAsync(endereco, destino);
        local.current = { origem: endereco, uri: arquivo.uri };
      }
      const arquivo = local.current.uri;
      if (opcao === "Imprimir" && impressaoNativa) {
        const { printAsync } = await import("expo-print");
        await printAsync({ uri: arquivo });
      } else if (opcao === "Imprimir" && Platform.OS === "android") {
        const contentUri = await getContentUriAsync(arquivo);
        await startActivityAsync("android.intent.action.VIEW", { data: contentUri, flags: 1, type: "application/pdf" });
      } else {
        await Sharing.shareAsync(arquivo, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: opcao === "Imprimir" ? "Escolher app de impressão" : "Compartilhar PDF" });
      }
    } catch {
      Alert.alert(`Não foi possível ${opcao.toLowerCase()} o PDF`, "Confira sua conexão e tente novamente.");
    } finally {
      setAcao(undefined);
    }
  }

  return <Screen>
    <View style={styles.toolbar}>
      <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={() => router.back()} style={styles.action}>
        <Ionicons name="chevron-back" color={Colors.primary} size={21} />
        <Text style={styles.label}>Voltar</Text>
      </Pressable>
      {Platform.OS !== "web" && endereco ? <View style={styles.tools}>
        {(["Compartilhar", "Imprimir"] as const).map(opcao => <Pressable key={opcao} accessibilityRole="button" accessibilityLabel={opcao === "Imprimir" && !impressaoNativa ? "Imprimir em outro aplicativo" : opcao} accessibilityState={{ disabled: Boolean(acao), busy: acao === opcao }} disabled={Boolean(acao)} onPress={() => void usarDocumento(opcao)} style={styles.action}>
          <Ionicons name={opcao === "Compartilhar" ? "share-social-outline" : "print-outline"} color={Colors.primary} size={21} />
          <Text style={styles.label}>{acao === opcao ? "Preparando…" : opcao}</Text>
        </Pressable>)}
      </View> : null}
    </View>
    <View style={styles.reader}>
      {!endereco || erro ? <Text>Não foi possível abrir a fatura. Volte e tente novamente.</Text>
        : Platform.OS === "web" ? <iframe title="Fatura" src={endereco} style={{ width: "100%", height: "100%", border: 0 }} />
        : Pdf ? <Pdf source={{ uri: endereco }} trustAllCerts={false} onError={() => setErro(true)} style={{ flex: 1, width: "100%" }} /> : <Text style={{ padding: 16 }}>Atualize o aplicativo pelo link em Sobre o app para usar o leitor integrado de faturas.</Text>}
    </View>
  </Screen>;
}

const styles = StyleSheet.create({
  toolbar: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: Colors.border },
  tools: { flexDirection: "row", flexWrap: "wrap" },
  action: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 48, paddingHorizontal: 8 },
  label: { color: Colors.primary, fontWeight: "600" },
  reader: { flex: 1, backgroundColor: Colors.background },
});
