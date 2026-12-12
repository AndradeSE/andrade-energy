import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, RefreshControl, StyleSheet, Text, View } from "react-native";
import { Pressable, TextInput, TouchableOpacity } from "../../components/assistant/AssistantNativeControls";

import CadastroActions from "../../components/cadastro/CadastroActions";
import { AppHeader, Card, ElasticFlatList as FlatList, EmptyState, Loading, Screen } from "../../components/ui";
import { listarUnidadesGestor, listarUnidadesCliente } from "../../services/clientes.service";
import { reenviarConviteDaUnidade } from "../../services/convites.service";
import { Colors, Spacing, Typography } from "../../theme";
import AvisoDescontoPendente from "../../components/usinas/AvisoDescontoPendente";
import { descontoDaUc } from "../../services/desconto-uc";
import { useAuth } from "../../contexts/AuthContext";

function acaoContratualDaUc(unidade: any) {
  const contrato = unidade?.contrato_resumo;
  if (String(contrato?.status ?? "").toUpperCase() === "CANCELADO") return { label: "Ver contrato", status: "Cancelado", revisao: false, liberada: false };
  const assinado = contrato?.dados_documento?.assinatura_externa_pendente !== true
    && Boolean(contrato?.aceite_cliente_em || contrato?.contrato_assinado_url || String(contrato?.status ?? "").toUpperCase() === "VIGENTE");
  if (contrato?.dados_documento?.assinatura_externa_pendente === true) return { label: "Revisar documento", status: "Aguardando conferência", revisao: false, liberada: false };
  if (assinado) return { label: "Ver contrato", status: "Assinado", revisao: false, liberada: true };
  if (contrato?.revisao_configuracao_pendente) return { label: "Gerar nova versão", status: "Nova versão necessária", revisao: true, liberada: false };
  if (contrato?.dados_documento?.envio_email_concluido === true || unidade?.convite_resumo) return { label: "Reenviar convite", status: "Aguardando assinatura", revisao: false, liberada: false };
  if (contrato?.contrato_gerado_url) return { label: "Enviar convite", status: "Minuta pronta", revisao: false, liberada: false };
  return { label: "Configurar contrato e gerar minuta", status: "Minuta ainda não gerada", revisao: false, liberada: false };
}

export default function Unidades() {
  const { usinaSelecionada } = useAuth();
  const params = useLocalSearchParams<{ clienteId?: string; cliente?: string; solarBusca?: string }>();
  const clienteId = String(params.clienteId || "");
  const [unidades, setUnidades] = useState<any[]>([]);
  const [busca, setBusca] = useState("");
  useEffect(() => { if (typeof params.solarBusca === "string") setBusca(params.solarBusca.slice(0, 120)); }, [params.solarBusca]);
  const [loading, setLoading] = useState(true);
  const [atualizando, setAtualizando] = useState(false);
  const [erro, setErro] = useState("");

  const carregar = useCallback(async () => {
    try {
      setErro("");
      const dados = (await (clienteId ? listarUnidadesCliente(clienteId) : listarUnidadesGestor(usinaSelecionada?.id))) ?? [];
      setUnidades(dados.filter((uc: any) => !usinaSelecionada?.id || uc.usina_id === usinaSelecionada.id));
    } catch (error: any) {
      setErro(error?.response?.data?.message ?? "Não foi possível carregar as unidades agora.");
    } finally {
      setLoading(false);
    }
  }, [clienteId, usinaSelecionada?.id]);

  useFocusEffect(useCallback(() => { void carregar(); }, [carregar]));
  async function atualizarPagina() {
    setAtualizando(true);
    try { await carregar(); } finally { setAtualizando(false); }
  }
  const lista = useMemo(() => {
    const normalizar = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
    const termo = normalizar(busca.trim());
    return unidades.filter((item) => normalizar(`${item.apelido} ${item.numero} ${item.titular} ${item.endereco} ${item.clientes?.nome} ${item.clientes?.cpf}`).includes(termo));
  }, [busca, unidades]);

  function abrirContratoDaUnidade(item: any) {
    const acao = acaoContratualDaUc(item);
    router.push({
      pathname: "/unidades/contrato",
      params: {
        id: item.id,
        numero: item.numero,
        clienteId: item.cliente_id ?? item.clientes?.id ?? clienteId,
        cliente: item.clientes?.nome ?? params.cliente ?? "",
        revisao: acao.revisao ? "1" : undefined,
      },
    });
  }

  async function abrirOuReenviar(item: any) {
    const acao = acaoContratualDaUc(item);
    const conviteJaPodeSerEnviado = acao.label === "Enviar convite" || acao.label === "Reenviar convite";
    if (!conviteJaPodeSerEnviado) return abrirContratoDaUnidade(item);
    try {
      const resultado = await reenviarConviteDaUnidade(String(item.id));
      Alert.alert(resultado.emailEnviado ? "Convite reenviado" : "Envio não concluído", resultado.emailEnviado
        ? "Novo convite enviado com a proposta e a minuta existentes. Nenhum contrato foi recriado."
        : "O convite foi renovado, mas o e-mail não pôde ser entregue.");
      await carregar();
    } catch (error: any) {
      Alert.alert("Não foi possível reenviar", error?.response?.data?.message ?? "Tente novamente.");
    }
  }

  return (
    <Screen>
      <AppHeader title="Unidades consumidoras" subtitle={clienteId ? params.cliente || "Unidades do cliente" : "Carteira dos clientes"} contextTitle={`${unidades.length} unidades cadastradas`} contextSubtitle={clienteId ? "Unidades vinculadas a este cliente" : "Todas as unidades vinculadas aos clientes"} icon="flash-outline" />
      {loading ? <Loading /> : <FlatList
        refreshControl={<RefreshControl refreshing={atualizando} onRefresh={atualizarPagina} tintColor={Colors.primary} colors={[Colors.primary]} />}
        contentContainerStyle={styles.content}
        data={lista}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={<View><Text style={styles.title}>Unidades consumidoras</Text><Text style={styles.subtitle}>{clienteId ? "Consulte e adicione unidades deste cliente." : "Consulte as unidades de todos os clientes."}</Text><View style={styles.search}><TextInput value={busca} onChangeText={setBusca} placeholder="Buscar por UC, cliente, CPF ou endereço" placeholderTextColor={Colors.subtitle} style={styles.searchInput} /></View><CadastroActions tipo="UNIDADE" clienteId={clienteId} /><AvisoDescontoPendente unidades={unidades} tipoGdUsina={usinaSelecionada?.tipo_gd} /></View>}
        renderItem={({ item }) => { const acaoContrato = acaoContratualDaUc(item); return <Pressable onPress={() => router.push({ pathname: "/unidades/[id]", params: { id: item.id, numero: item.numero, clienteId: item.cliente_id ?? item.clientes?.id ?? "", cliente: item.clientes?.nome ?? "", usinaId: item.usina_id ?? item.usinas?.id ?? "", usinaNome: item.usinas?.nome ?? item.usina_nome ?? "", titular: item.titular ?? "", distribuidora: item.distribuidora ?? "" } })}><Card style={styles.unitCard}>
          <View style={styles.row}><View style={styles.identification}><Text numberOfLines={1} style={styles.number}>{String(item.apelido ?? "").trim() || `UC ${item.numero}`}</Text>{item.apelido ? <Text style={styles.ucNumber}>UC {item.numero}</Text> : null}{item.numero_medidor ? <Text style={styles.ucNumber}>Medidor {item.numero_medidor}</Text> : null}</View><Text style={styles.badge}>{item.tipo}</Text></View>
          <Text style={styles.client}>Cliente: <Text style={styles.clientName}>{item.clientes?.nome ?? params.cliente ?? "Não identificado"}</Text></Text>
          <Text style={[styles.detail,{fontWeight:'700'}]}>{item.rateio_ativo===undefined?'Rateio: consultar na UC':item.rateio_contrato_vigente===false?'Rateio desativado · sem contrato vigente':item.rateio_ativo===false?'Rateio desativado':item.rateio_suspenso_inadimplencia?'Rateio desativado · inadimplência':'Rateio ativado'}</Text>
          <Text style={styles.owner}>Titular da fatura: {item.titular_fatura ?? "Sem titular confirmado por fatura desta UC"}</Text>
          <Text style={styles.detail}>Consumo médio mensal: {Number(item.consumo_medio_kwh ?? 0) > 0 ? `${Number(item.consumo_medio_kwh).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} kWh` : "Não informado"}</Text>
          <Text style={styles.detail}>Usina: {item.usinas?.nome ?? item.usina_nome ?? (item.usina_id ? "Usina vinculada" : "Ainda não alocada")}</Text>
          <Text style={styles.detail}>{item.modalidade_faturamento === "INJECAO" ? "Faturamento por injeção" : "Faturamento por compensação"}{descontoDaUc(item, usinaSelecionada?.tipo_gd) ? ` · ${descontoDaUc(item, usinaSelecionada?.tipo_gd)}` : ""}</Text>
          <View style={[styles.contractStatus, acaoContrato.liberada && styles.contractStatusSigned, acaoContrato.status === "Cancelado" && styles.contractStatusCanceled]}><Text style={[styles.contractStatusText, acaoContrato.liberada && styles.contractStatusTextSigned, acaoContrato.status === "Cancelado" && styles.contractStatusTextCanceled]}>{acaoContrato.status}</Text></View>
          <TouchableOpacity
            accessibilityLabel={`Abrir contrato e convite da UC ${item.numero}`}
            onPress={(evento) => {
              evento.stopPropagation();
              void abrirOuReenviar(item);
            }}
            style={[styles.invite, acaoContrato.status === "Minuta ainda não gerada" && styles.invitePrimary]}
          >
            <Text style={[styles.inviteText, acaoContrato.status === "Minuta ainda não gerada" && styles.inviteTextPrimary]}>{acaoContrato.label}</Text>
          </TouchableOpacity>
          {acaoContrato.status === "Cancelado" ? <Text style={styles.accessHint}>Contrato encerrado. Esta UC não está liberada para faturamento.</Text> : !acaoContrato.liberada ? <Text style={styles.accessHint}>Próximos passos: configure o contrato, gere e revise a minuta e só depois envie para assinatura.</Text> : null}
        </Card></Pressable>; }}
        ListEmptyComponent={<View><EmptyState title={erro ? "Não foi possível carregar as unidades" : busca ? "Nenhuma unidade encontrada" : "Nenhuma unidade cadastrada"} subtitle={erro || (busca ? "Altere os termos da busca." : "Use uma fatura da concessionária ou faça o cadastro manual.")} /></View>}
      />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxl },
  unitCard: { padding: Spacing.md, marginBottom: Spacing.sm, borderRadius: 14 },
  title: { marginTop: Spacing.xs, color: Colors.text, fontSize: Typography.title, fontWeight: "700" },
  subtitle: { marginTop: Spacing.sm, marginBottom: Spacing.lg, color: Colors.subtitle, lineHeight: 21 },
  search: { minHeight: 52, justifyContent: "center", marginBottom: Spacing.md, paddingHorizontal: Spacing.md, borderWidth: 1, borderColor: Colors.border, borderRadius: 14, backgroundColor: Colors.surface }, searchInput: { color: Colors.text },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: Spacing.sm },
  identification: { flex: 1 },
  number: { color: Colors.text, fontSize: Typography.body, fontWeight: "800" }, badge: { color: Colors.primaryDark, fontSize: 12, fontWeight: "700" },
  ucNumber: { marginTop: 2, color: Colors.subtitle, fontSize: Typography.small, fontWeight: "600" },
  owner: { marginTop: 5, color: Colors.text, fontSize: Typography.small }, client: { marginTop: 5, color: Colors.subtitle, fontSize: Typography.small }, clientName: { color: Colors.text, fontSize: Typography.body, fontWeight: "800" }, detail: { marginTop: 3, color: Colors.subtitle, fontSize: Typography.small },
  invite: { minHeight: 44, alignItems: "center", justifyContent: "center", marginTop: Spacing.sm, paddingHorizontal: Spacing.md, borderTopWidth: 1, borderTopColor: Colors.border, borderRadius: 14 },
  invitePrimary: { minHeight: 46, borderTopWidth: 0, backgroundColor: Colors.primary },
  inviteText: { color: Colors.primary, fontSize: Typography.small, fontWeight: "800" },
  inviteTextPrimary: { color: Colors.surface, fontSize: Typography.small },
  accessHint: { marginTop: 2, color: Colors.subtitle, fontSize: 12, lineHeight: 16, textAlign: "center" },
  contractStatus: { alignSelf: "flex-start", marginTop: Spacing.sm, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, backgroundColor: "#FEF3C7" },
  contractStatusSigned: { backgroundColor: "#DCFCE7" },
  contractStatusCanceled: { backgroundColor: "#FEE2E2" },
  contractStatusText: { color: "#92400E", fontSize: 12, fontWeight: "800" },
  contractStatusTextSigned: { color: "#166534" },
  contractStatusTextCanceled: { color: "#991B1B" },
});
