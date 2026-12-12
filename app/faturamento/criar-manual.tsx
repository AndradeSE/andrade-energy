import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Alert, StyleSheet, Text } from "react-native";

import ChoiceField from "../../components/cadastro/ChoiceField";
import FormField from "../../components/cadastro/FormField";
import SearchSelect from "../../components/cadastro/SearchSelect";
import { AppHeader, Button, Card, ElasticScrollView as ScrollView, Screen } from "../../components/ui";
import OperationLoading from "../../components/ui/OperationLoading";
import { useAuth } from "../../contexts/AuthContext";
import { listarUnidadesGestor } from "../../services/clientes.service";
import { criarFaturaManual } from "../../services/faturas.service";
import { Colors, Spacing, Typography } from "../../theme";
import { mascaraUcCemig } from "../../utils/input-masks";
import { dataValida, mascaraData, numeroDigitado, ultimasCompetencias } from "../../utils/numero-pt";

const moeda = (valor: number) => valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const relacao = (valor: any) => Array.isArray(valor) ? valor[0] : valor;

export default function CriarFaturaManual() {
  const { usinaSelecionada } = useAuth();
  const competencias = useMemo(() => ultimasCompetencias(3), []);
  const [clienteId, setClienteId] = useState("");
  const [unidadeId, setUnidadeId] = useState("");
  const [dados, setDados] = useState({ referencia: competencias[0], vencimento: "", consumo: "", energiaCompensada: "", energiaInjetada: "", tarifaCheia: "", valorTotal: "", saldoAtual: "" });
  const [salvando, setSalvando] = useState(false);
  const campo = (nome: keyof typeof dados) => (valor: string) => setDados((atual) => ({ ...atual, [nome]: valor }));

  const consulta = useQuery<any[]>({
    queryKey: ["faturamento-manual-unidades", usinaSelecionada?.id],
    enabled: Boolean(usinaSelecionada?.id),
    queryFn: () => listarUnidadesGestor(usinaSelecionada!.id),
  });
  const unidades = useMemo(() => (consulta.data ?? []).filter((item) =>
    String(item.tipo ?? "").toUpperCase() !== "GERADORA" && item.status !== "INATIVA" && item.numero && (item.cliente_id ?? relacao(item.clientes)?.id)), [consulta.data]);
  const idCliente = (item: any) => String(item.cliente_id ?? relacao(item.clientes)?.id);
  const clientes = useMemo(() => [...new Map(unidades.map((item) => [idCliente(item), {
    id: idCliente(item), titulo: String(relacao(item.clientes)?.nome ?? item.titular ?? "Cliente sem nome"),
  }])).values()].sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR")), [unidades]);
  const doCliente = unidades.filter((item) => idCliente(item) === clienteId);
  const unidade = doCliente.find((item) => String(item.id) === unidadeId);
  const cliente = clientes.find((item) => item.id === clienteId);

  function escolherCliente(id: string) {
    setClienteId(id);
    const opcoes = unidades.filter((item) => idCliente(item) === id);
    setUnidadeId(opcoes.length === 1 ? String(opcoes[0].id) : "");
  }

  function revisar() {
    if (!cliente || !unidade) return Alert.alert("Escolha a unidade", "Selecione o cliente e a UC que receberá a cobrança.");
    if (!dataValida(dados.vencimento)) return Alert.alert("Vencimento inválido", "Informe a data no formato DD/MM/AAAA.");
    const opcional = (valor: string) => valor.trim() ? numeroDigitado(valor) : 0;
    const valores = {
      consumo: numeroDigitado(dados.consumo), energiaCompensada: opcional(dados.energiaCompensada), energiaInjetada: opcional(dados.energiaInjetada),
      tarifaCheia: numeroDigitado(dados.tarifaCheia, false), valorTotal: numeroDigitado(dados.valorTotal), saldoAtual: opcional(dados.saldoAtual),
    };
    if (Object.values(valores).some((valor) => !Number.isFinite(valor))) return Alert.alert("Confira os números", "Preencha consumo, tarifa e valor da concessionária usando apenas números.");
    if (!(valores.consumo > 0) || !(valores.valorTotal > 0)) return Alert.alert("Confira os números", "Consumo e valor da concessionária precisam ser maiores que zero.");
    if (!(valores.tarifaCheia > 0 && valores.tarifaCheia < 5)) return Alert.alert("Confira a tarifa", "Informe a tarifa por kWh em reais, por exemplo 0,95.");
    Alert.alert("Gerar esta cobrança?", `${cliente.titulo}\nUC ${mascaraUcCemig(String(unidade.numero))}\nCompetência ${dados.referencia}, vencimento ${dados.vencimento}\nConsumo ${valores.consumo.toLocaleString("pt-BR")} kWh\nConta da concessionária ${moeda(valores.valorTotal)}`, [
      { text: "Revisar", style: "cancel" },
      { text: "Gerar cobrança", onPress: () => void salvar(valores) },
    ]);
  }

  async function salvar(valores: Record<string, number>) {
    if (salvando || !cliente || !unidade) return;
    try {
      setSalvando(true);
      const resultado = await criarFaturaManual({ cliente: cliente.titulo, uc: String(unidade.numero), distribuidora: unidade.distribuidora || undefined, referencia: dados.referencia, vencimento: dados.vencimento, ...valores });
      if (resultado?.clienteNaoEncontrado) throw new Error("A UC informada ainda não está vinculada a um cliente.");
      if (resultado?.jaProcessada) return Alert.alert("Fatura já existe", "Esta competência já foi faturada para a unidade. Nenhuma nova cobrança foi gerada.");
      Alert.alert("Fatura criada", "A cobrança manual foi registrada com sucesso.", [{ text: "OK", onPress: () => router.replace("/(tabs)/faturas") }]);
    } catch (erro: any) {
      Alert.alert("Não foi possível criar", erro?.response?.data?.message ?? erro?.message ?? "Revise os dados e tente novamente.");
    } finally { setSalvando(false); }
  }

  return <Screen><AppHeader variant="subpage" title="Faturamento manual" subtitle="Lançamento sem PDF" contextTitle="Faturamento manual" contextSubtitle={usinaSelecionada?.nome ?? "Escolha uma usina"} icon="create-outline" /><ScrollView contentContainerStyle={styles.content} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
    <Card>
      <Text accessibilityRole="header" style={styles.section}>Quem será cobrado</Text>
      <SearchSelect label="Cliente *" placeholder={consulta.isLoading ? "Carregando clientes…" : "Escolher cliente"} options={clientes} value={clienteId} onChange={escolherCliente} vazio="Nenhum cliente com UC nesta usina." />
      {consulta.isError ? <><Text accessibilityRole="alert" style={styles.error}>Não foi possível carregar os clientes desta usina.</Text><Button variant="secondary" title="Tentar novamente" onPress={() => void consulta.refetch()} style={styles.retry} /></> : null}
      <SearchSelect label="Unidade consumidora *" placeholder={clienteId ? "Escolher UC" : "Escolha o cliente primeiro"} disabled={!clienteId} options={doCliente.map((item) => ({ id: String(item.id), titulo: `UC ${mascaraUcCemig(String(item.numero))}`, detalhe: String(item.endereco ?? "") }))} value={unidadeId} onChange={setUnidadeId} />
      <ChoiceField label="Competência *" value={dados.referencia} onChange={campo("referencia")} options={competencias.map((valor) => ({ label: valor, value: valor }))} />
      <FormField label="Vencimento *" value={dados.vencimento} onChangeText={(valor) => campo("vencimento")(mascaraData(valor))} placeholder="DD/MM/AAAA" maxLength={10} keyboardType="numeric" />
    </Card>
    <Card>
      <Text accessibilityRole="header" style={styles.section}>Dados da conta</Text>
      <FormField label="Consumo (kWh) *" value={dados.consumo} onChangeText={campo("consumo")} keyboardType="decimal-pad" />
      <FormField label="Tarifa cheia por kWh (R$) *" value={dados.tarifaCheia} onChangeText={campo("tarifaCheia")} placeholder="0,95" keyboardType="decimal-pad" />
      <FormField label="Valor da conta da concessionária (R$) *" value={dados.valorTotal} onChangeText={campo("valorTotal")} keyboardType="decimal-pad" />
      <FormField label="Energia compensada (kWh)" value={dados.energiaCompensada} onChangeText={campo("energiaCompensada")} keyboardType="decimal-pad" />
      <FormField label="Energia injetada (kWh)" value={dados.energiaInjetada} onChangeText={campo("energiaInjetada")} keyboardType="decimal-pad" />
      <FormField label="Saldo atual (kWh)" value={dados.saldoAtual} onChangeText={campo("saldoAtual")} keyboardType="decimal-pad" />
    </Card>
    <Button disabled={salvando} icon={<Ionicons name="checkmark-circle-outline" size={20} color={Colors.surface} />} title={salvando ? "Gerando..." : "Revisar e gerar fatura"} onPress={revisar} />
  </ScrollView><OperationLoading visible={salvando} title="Gerando fatura e dados de pagamento…" /></Screen>;
}

const styles = StyleSheet.create({
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxl * 2 },
  section: { marginBottom: Spacing.md, color: Colors.text, fontSize: Typography.card, fontWeight: "800" },
  error: { marginBottom: Spacing.sm, color: Colors.danger, fontSize: Typography.small },
  retry: { marginBottom: Spacing.md },
});
