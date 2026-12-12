import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { TextInput, TouchableOpacity } from "../../components/assistant/AssistantNativeControls";

import { AppHeader, Button, Card, Divider, ElasticScrollView as ScrollView, Screen } from "../../components/ui";
import { IS_GERADOR_APP } from "../../config/appVariant";
import { useAuth } from "../../contexts/AuthContext";
import { listarUnidadesGestor } from "../../services/clientes.service";
import { conferirLeituraDaFatura } from "../../services/conferencia-leitura-fatura";
import { analisarFatura, listarFaturas, processarFatura } from "../../services/faturas.service";
import { Colors, Radius, Spacing, Typography } from "../../theme";
import OperationLoading from "../../components/ui/OperationLoading";

const moeda = (valor: unknown) => Number(valor ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default function FaturamentoManual() {
  const { suspenderBloqueioTemporariamente, usinaSelecionada } = useAuth();
  const [arquivo, setArquivo] = useState<{ uri: string; name: string }>();
  const [analise, setAnalise] = useState<any>();
  const [divergencias, setDivergencias] = useState<string[]>([]);
  const [lendo, setLendo] = useState(false);
  const [faturando, setFaturando] = useState(false);
  const [senhaPdf, setSenhaPdf] = useState("");
  const [solicitarSenhaPdf, setSolicitarSenhaPdf] = useState(false);

  async function conferir(resultado: any, nomeArquivo: string) {
    try {
      if (!usinaSelecionada?.id) return ["Nenhuma usina está selecionada para comparar o cadastro."];
      const [unidades, faturas] = await Promise.all([
        listarUnidadesGestor(usinaSelecionada.id),
        listarFaturas(undefined, undefined, usinaSelecionada.id),
      ]);
      return conferirLeituraDaFatura({ ...resultado, nomeArquivo, unidades: unidades ?? [], faturas }).divergencias;
    } catch {
      return ["Não foi possível comparar a conta com o cadastro agora."];
    }
  }

  async function selecionar() {
    if (lendo || faturando) return;
    const retomarBloqueio = suspenderBloqueioTemporariamente();
    try {
      const tentandoNovamente = solicitarSenhaPdf && arquivo && senhaPdf.length === 4;
      let item = tentandoNovamente ? arquivo : null;
      if (!item) {
        const resultado = await DocumentPicker.getDocumentAsync({ type: ["application/pdf", "image/jpeg", "image/png"], copyToCacheDirectory: true, multiple: false });
        if (resultado.canceled) return;
        item = resultado.assets[0];
        setSenhaPdf("");
        setSolicitarSenhaPdf(false);
        setAnalise(undefined);
        setDivergencias([]);
      }
      setArquivo({ uri: item.uri, name: item.name });
      setLendo(true);
      const senha = tentandoNovamente ? senhaPdf : "";
      const dados = await analisarFatura(item.uri, item.name, senha);
      const motivos = await conferir(dados, item.name);
      setDivergencias(motivos);
      setAnalise(dados);
      // A confirmação reenvia o mesmo PDF; a senha só sai da memória ao trocar de arquivo ou concluir.
      setSolicitarSenhaPdf(false);
      // Só cobra sem confirmação quando nada divergiu do cadastro e do histórico.
      if (!motivos.length) await faturar({ uri: item.uri, name: item.name }, senha, dados);
    } catch (erro: any) {
      if (erro?.response?.data?.code === "PDF_PASSWORD_REQUIRED") setSolicitarSenhaPdf(true);
      Alert.alert("Não foi possível ler a fatura", erro?.response?.data?.message ?? erro?.message ?? "Confira o PDF.");
    } finally {
      setLendo(false);
      retomarBloqueio();
    }
  }

  async function faturar(conta = arquivo, senha = senhaPdf, leitura = analise) {
    if (!conta) return;
    try {
      setFaturando(true);
      const resultado = await processarFatura(conta.uri, conta.name, senha);
      if (resultado?.resultado?.clienteNaoEncontrado) {
        const uc = String(resultado?.resultado?.dadosCadastro?.uc ?? leitura?.dados?.uc ?? "");
        Alert.alert(
          "UC ainda não cadastrada",
          `A unidade ${uc || "identificada na conta"} precisa ser vinculada a um cliente antes do faturamento.`,
          [
            { text: "Cancelar", style: "cancel" },
            {
              text: "Cadastrar UC",
              onPress: () => router.push({
                pathname: "/unidades/nova",
                params: { origem: "fatura", uc, cadastroRapido: "1" },
              }),
            },
          ]
        );
        return;
      }
      if (resultado?.resultado?.jaProcessada) {
        Alert.alert("Fatura já processada", "Esta competência já foi faturada para a unidade.");
        return;
      }
      setSenhaPdf("");
      Alert.alert("Faturamento concluído", `${leitura?.dados?.cliente || "Cliente"} · UC ${leitura?.dados?.uc || "não informada"} · ${leitura?.dados?.referencia || "competência não informada"}. A cobrança foi gerada e o envio foi colocado na fila para o e-mail cadastrado.`, [{ text: "OK", onPress: () => router.back() }]);
    } catch (erro: any) {
      if (erro?.response?.data?.code === "PDF_PASSWORD_REQUIRED") { setSenhaPdf(""); setSolicitarSenhaPdf(true); }
      Alert.alert("Não foi possível faturar", erro?.response?.data?.message ?? erro?.message ?? "Confira os dados e tente novamente.");
    } finally { setFaturando(false); }
  }

  const dados = analise?.dados;
  return <Screen>{IS_GERADOR_APP ? <AppHeader variant="subpage" title="Nova fatura" subtitle="Importar conta de energia" contextTitle="Faturamento via PDF" contextSubtitle="Importe a conta da concessionária" icon="receipt-outline" /> : null}<ScrollView contentContainerStyle={styles.content}>
    <OperationLoading visible={faturando || lendo} title={lendo ? "Conferindo a conta…" : "Gerando fatura e dados de pagamento…"} />
    <TouchableOpacity accessibilityLabel="Voltar" onPress={() => router.back()} style={styles.back}><Ionicons name="chevron-back" size={24} color={Colors.text} /></TouchableOpacity>
    <Text style={styles.eyebrow}>FINANCEIRO</Text><Text style={styles.title}>Faturamento via PDF</Text><Text style={styles.subtitle}>Selecione a conta da concessionária. Se a leitura bater com o cadastro e o histórico da UC, a cobrança é gerada na hora. Se algo divergir, você confere e confirma.</Text>

    {solicitarSenhaPdf ? <><Text style={styles.inputLabel}>Senha do PDF</Text>
    <TextInput autoCapitalize="none" autoCorrect={false} keyboardType="number-pad" maxLength={4} onChangeText={setSenhaPdf} placeholder="4 primeiros números do CPF" secureTextEntry style={styles.input} value={senhaPdf} />
    <Text style={styles.passwordHint}>Não encontramos o CPF desta UC no cadastro. A senha serve apenas para abrir o arquivo e não será armazenada.</Text></> : null}

    <TouchableOpacity disabled={lendo || faturando} activeOpacity={0.84} onPress={selecionar} style={styles.upload}>
      <View style={styles.uploadIcon}><Ionicons name="document-attach-outline" size={26} color={Colors.primary} /></View>
      <View style={styles.uploadInfo}><Text style={styles.uploadTitle}>{lendo ? "Lendo fatura..." : solicitarSenhaPdf && senhaPdf.length === 4 ? "Validar PDF com a senha" : arquivo?.name ?? "Selecionar fatura em PDF"}</Text><Text style={styles.uploadHint}>{solicitarSenhaPdf ? "Informe a senha e toque para tentar novamente" : arquivo ? "Toque para escolher outro arquivo" : "PDF da concessionária"}</Text></View>
      <Ionicons name="chevron-forward" size={20} color={Colors.primary} />
    </TouchableOpacity>

    {dados ? <Card><Info label="Cliente" value={dados.cliente || "Não identificado"} /><Divider /><Info label="Unidade consumidora" value={dados.uc || "Não identificada"} /><Divider /><Info label="Concessionária" value={dados.distribuidora || "Não identificada"} /><Divider /><Info label="Competência" value={dados.referencia || "Não identificada"} /><Divider /><Info label="Vencimento" value={dados.vencimento || "Não identificado"} /><Divider /><Info label="Consumo" value={`${Number(dados.consumo ?? 0).toLocaleString("pt-BR")} kWh`} /><Divider /><Info label="Valor da concessionária" value={moeda(dados.valorTotal)} /></Card> : null}

    {dados && divergencias.length ? <View style={styles.warning}><Text style={styles.warningTitle}>Confira antes de cobrar</Text>{divergencias.map((motivo) => <Text key={motivo} style={styles.warningText}>• {motivo}</Text>)}</View> : null}

    {dados ? <><View style={styles.notice}><Ionicons name="mail-outline" size={20} color={Colors.primary} /><Text style={styles.noticeText}>Após confirmar, os documentos serão enviados para o e-mail cadastrado no cliente vinculado a esta UC.</Text></View><Button disabled={faturando} title={faturando ? "Faturando..." : "Confirmar faturamento"} onPress={() => void faturar()} /></> : null}
  </ScrollView></Screen>;
}

function Info({ label, value }: { label: string; value: string }) { return <View style={styles.info}><Text style={styles.infoLabel}>{label}</Text><Text style={styles.infoValue}>{value}</Text></View>; }

const styles = StyleSheet.create({
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxl }, back: { width: 42, height: 42, alignItems: "center", justifyContent: "center", marginBottom: Spacing.md, borderRadius: Radius.round, backgroundColor: Colors.surface }, eyebrow: { color: Colors.primary, fontSize: Typography.small, fontWeight: "800", letterSpacing: 1.1 }, title: { marginTop: Spacing.xs, color: Colors.text, fontSize: Typography.title, fontWeight: "900" }, subtitle: { marginTop: Spacing.sm, marginBottom: Spacing.lg, color: Colors.subtitle, lineHeight: 21 }, upload: { minHeight: 76, flexDirection: "row", alignItems: "center", marginBottom: Spacing.lg, padding: Spacing.md, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.xl, backgroundColor: Colors.surface }, uploadIcon: { width: 46, height: 46, alignItems: "center", justifyContent: "center", borderRadius: Radius.md, backgroundColor: Colors.primaryLight }, uploadInfo: { flex: 1, marginHorizontal: Spacing.sm }, uploadTitle: { color: Colors.text, fontWeight: "800" }, uploadHint: { marginTop: 4, color: Colors.subtitle, fontSize: Typography.small }, info: { minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: Spacing.md }, infoLabel: { flex: 1, color: Colors.subtitle, fontSize: Typography.small }, infoValue: { flex: 1, color: Colors.text, fontWeight: "800", textAlign: "right" }, notice: { flexDirection: "row", alignItems: "flex-start", gap: Spacing.sm, marginBottom: Spacing.lg, padding: Spacing.md, borderRadius: Radius.lg, backgroundColor: Colors.primaryLight }, noticeText: { flex: 1, color: Colors.primaryDark, fontSize: Typography.small, lineHeight: 19 },
  warning: { gap: 6, marginBottom: Spacing.lg, padding: Spacing.md, borderWidth: 1, borderColor: "#E8C879", borderRadius: Radius.lg, backgroundColor: "#FFF9E8" }, warningTitle: { color: Colors.text, fontWeight: "900" }, warningText: { color: Colors.text, fontSize: Typography.small, lineHeight: 19 },
  inputLabel: { marginBottom: 6, color: Colors.text, fontWeight: "800" }, input: { minHeight: 50, paddingHorizontal: 14, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, color: Colors.text, backgroundColor: Colors.surface }, passwordHint: { marginTop: 6, marginBottom: Spacing.md, color: Colors.subtitle, fontSize: Typography.small, lineHeight: 18 },
});
