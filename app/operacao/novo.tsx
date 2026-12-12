import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";

import ChoiceField from "../../components/cadastro/ChoiceField";
import FormField from "../../components/cadastro/FormField";
import { AppHeader, Button, Card, ElasticScrollView as ScrollView, EmptyState, Screen } from "../../components/ui";
import { IS_GERADOR_APP } from "../../config/appVariant";
import { useAuth } from "../../contexts/AuthContext";
import { fecharUsina } from "../../services/fechamentos.service";
import { Colors, Radius, Spacing, Typography } from "../../theme";
import { numeroDigitado, ultimosMeses } from "../../utils/numero-pt";

const formatar = (valor: number) => valor.toLocaleString("pt-BR", { maximumFractionDigits: 2 });

export default function NovoFechamento() {
  const { usinaSelecionada } = useAuth();
  const usinaId = usinaSelecionada?.id;
  const competencias = useMemo(() => ultimosMeses(6), []);
  const [competencia, setCompetencia] = useState(competencias[0]);
  const [energiaGerada, setEnergiaGerada] = useState("");
  const [energiaAlocada, setEnergiaAlocada] = useState("");
  const [receitaPrevista, setReceitaPrevista] = useState("");
  const [receitaRealizada, setReceitaRealizada] = useState("");
  const [salvando, setSalvando] = useState(false);

  function conferir() {
    const correspondencia = /^(0[1-9]|1[0-2])\/(\d{4})$/.exec(competencia.trim());
    if (!usinaId) return Alert.alert("Usina não selecionada", "Volte à lista de usinas e abra a usina deste fechamento.");
    if (!correspondencia) return Alert.alert("Competência inválida", "Informe no formato MM/AAAA, por exemplo 07/2026.");
    if (!energiaGerada.trim()) return Alert.alert("Energia obrigatória", "Informe a energia gerada.");

    const [, mes, ano] = correspondencia;
    const atual = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).format(new Date());
    if (`${ano}-${mes}` > atual) return Alert.alert("Competência futura", "Informe o mês atual ou um mês anterior.");
    // Campo vazio vale zero; texto que não é número nunca vira zero em silêncio.
    const campos = [["Energia gerada", energiaGerada], ["Energia alocada", energiaAlocada], ["Receita prevista", receitaPrevista], ["Receita realizada", receitaRealizada]] as const;
    const valores = campos.map(([, texto]) => texto.trim() ? numeroDigitado(texto) : 0);
    const invalido = valores.findIndex(valor => !Number.isFinite(valor));
    if (invalido >= 0) return Alert.alert("Valor inválido", `Confira o campo ${campos[invalido][0]}. Use, por exemplo, 1.234,56.`);
    const [gerada, alocada, prevista, realizada] = valores;
    if (alocada > gerada) return Alert.alert("Confira a energia", "A energia alocada não pode ser maior que a energia gerada.");
    Alert.alert(`Registrar fechamento de ${mes}/${ano}?`, `Energia gerada: ${formatar(gerada)} kWh\nEnergia alocada: ${formatar(alocada)} kWh\nReceita prevista: R$ ${formatar(prevista)}\nReceita realizada: R$ ${formatar(realizada)}`, [
      { text: "Revisar", style: "cancel" },
      { text: "Registrar", onPress: () => void salvar(`${ano}-${mes}-01`, gerada, alocada, prevista, realizada) },
    ]);
  }

  async function salvar(competenciaIso: string, gerada: number, alocada: number, prevista: number, realizada: number) {
    if (salvando) return;
    try {
      setSalvando(true);
      await fecharUsina({
        usinaId, competencia: competenciaIso,
        energiaGerada: gerada,
        energiaAlocada: alocada,
        receitaPrevista: prevista,
        receitaRealizada: realizada,
      });
      router.back();
    } catch (erro: any) {
      Alert.alert("Não foi possível salvar", erro?.response?.data?.message ?? erro?.message ?? "Tente novamente.");
    } finally { setSalvando(false); }
  }

  return <Screen>{IS_GERADOR_APP ? <AppHeader variant="subpage" title="Novo fechamento" subtitle="Operação da usina" contextTitle="Novo fechamento" contextSubtitle="Registre a competência da usina" icon="analytics-outline" /> : null}<ScrollView contentContainerStyle={styles.content} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
    <Text style={styles.eyebrow}>AJUSTE EXCEPCIONAL</Text><Text style={styles.title}>Registrar fechamento manual</Text><Text style={styles.subtitle}>Use somente quando a produção não puder ser importada automaticamente. Os valores ficam registrados no histórico da competência.</Text>
    {!usinaId ? <View><EmptyState icon="sunny-outline" title="Nenhuma usina selecionada" subtitle="Escolha uma usina antes de registrar o fechamento." /><Button title="Selecionar usina" onPress={() => router.push("/selecionar-unidade")} /></View> : <>
      <Text style={styles.label}>Usina deste fechamento: {usinaSelecionada?.nome ?? "Usina selecionada"}</Text>
      <Card>
        <ChoiceField label="Competência *" value={competencia} onChange={setCompetencia} options={competencias.map((valor) => ({ label: valor, value: valor }))} />
        <FormField label="Energia gerada (kWh)" value={energiaGerada} onChangeText={setEnergiaGerada} keyboardType="decimal-pad" />
        <FormField label="Energia alocada (kWh)" value={energiaAlocada} onChangeText={setEnergiaAlocada} keyboardType="decimal-pad" />
        <FormField label="Receita prevista (R$)" value={receitaPrevista} onChangeText={setReceitaPrevista} keyboardType="decimal-pad" />
        <FormField label="Receita realizada (R$)" value={receitaRealizada} onChangeText={setReceitaRealizada} keyboardType="decimal-pad" />
        <Button disabled={salvando} icon={<Ionicons name="checkmark" size={20} color={Colors.surface} />} title={salvando ? "Salvando..." : "Concluir fechamento"} onPress={conferir} />
      </Card>
    </>}
  </ScrollView></Screen>;
}

const styles = StyleSheet.create({
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxl }, eyebrow: { color: Colors.primary, fontSize: Typography.small, fontWeight: "800", letterSpacing: 1.2 }, title: { marginTop: Spacing.xs, color: Colors.text, fontSize: Typography.title, fontWeight: "800" }, subtitle: { marginTop: Spacing.sm, marginBottom: Spacing.lg, color: Colors.subtitle, lineHeight: 21 }, label: { marginBottom: Spacing.sm, color: Colors.text, fontSize: Typography.caption, fontWeight: "800" }, options: { gap: Spacing.xs, marginBottom: Spacing.lg }, option: { minHeight: 54, flexDirection: "row", alignItems: "center", paddingHorizontal: Spacing.md, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.lg, backgroundColor: Colors.surface }, optionSelected: { borderColor: Colors.primary, backgroundColor: Colors.primaryLight }, radio: { width: 20, height: 20, alignItems: "center", justifyContent: "center", marginRight: Spacing.sm, borderWidth: 2, borderColor: Colors.border, borderRadius: Radius.round }, radioSelected: { borderColor: Colors.primary }, radioDot: { width: 10, height: 10, borderRadius: Radius.round, backgroundColor: Colors.primary }, optionText: { flex: 1, color: Colors.text, fontWeight: "600" }, optionTextSelected: { color: Colors.primaryDark, fontWeight: "800" },
});
