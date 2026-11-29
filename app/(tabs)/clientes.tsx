import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, RefreshControl, StyleSheet, Text, View } from "react-native";
import { Pressable, TextInput, TouchableOpacity } from "../../components/assistant/AssistantNativeControls";

import { AppHeader, Badge, Card, ElasticFlatList as FlatList, EmptyState, Screen } from "../../components/ui";
import TabDataPending from "../../components/ui/TabDataPending";
import CadastroActions from "../../components/cadastro/CadastroActions";
import { excluirCliente, listarClientes, listarUnidadesGestor } from "../../services/clientes.service";
import { useAuth } from "../../contexts/AuthContext";
import { initialTabKey } from "../../services/navigation-preload.service";
import { Colors, Radius, Spacing, Typography } from "../../theme";

function formatarDocumento(valor?: string) {
  const numeros = String(valor ?? "").replace(/\D/g, "");
  if (numeros.length === 11) return numeros.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  if (numeros.length === 14) return numeros.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  return valor ?? "";
}

function documentoDoCliente(cliente: any) {
  return cliente?.cpf ?? cliente?.cpf_cnpj ?? "";
}

function unidadeDoCliente(cliente: any) {
  return cliente?.uc ?? cliente?.numero_instalacao ?? "";
}

function statusCadastro(cliente: any) {
  const status = String(cliente?.cadastro_status ?? cliente?.status ?? "ATIVO").toUpperCase();
  if (status === "AGUARDANDO_VERIFICACAO_EMAIL") return { label: "Aguardando e-mail", variant: "warning" as const };
  if (status === "AGUARDANDO_CONFIRMACAO_GERADOR") return { label: "Aguardando confirmação", variant: "warning" as const };
  if (status === "INATIVO" || status === "REJEITADO") return { label: status === "REJEITADO" ? "Recusado" : "Inativo", variant: "danger" as const };
  if (cliente?.aguardando_assinatura === true) return { label: "Aguardando assinatura", variant: "warning" as const };
  return { label: "Ativo", variant: "success" as const };
}

export default function Clientes() {
  const { solarBusca } = useLocalSearchParams<{ solarBusca?: string }>();
  const { user, usinaSelecionada } = useAuth();
  const queryClient = useQueryClient();
  const inicial = queryClient.getQueryData<any[]>(initialTabKey(String(user?.id ?? ""), usinaSelecionada?.id ?? user?.usina_id, "clientes"));
  const [clientes, setClientes] = useState<any[]>(inicial ?? []); const [busca, setBusca] = useState(""); const [loading, setLoading] = useState(!inicial); const [atualizando, setAtualizando] = useState(false); const [erro, setErro] = useState<string | null>(null);
  useEffect(() => { if (typeof solarBusca === "string") setBusca(solarBusca.slice(0, 120)); }, [solarBusca]);
  const carregar = useCallback(async () => {
    try {
      setErro(null);
      const [dados, unidades] = await Promise.all([
        listarClientes(usinaSelecionada?.id),
        queryClient.fetchQuery({
          queryKey: initialTabKey(String(user?.id ?? ""), usinaSelecionada?.id ?? user?.usina_id, "faturamento"),
          queryFn: () => listarUnidadesGestor(usinaSelecionada?.id),
          staleTime: 0,
        }).catch(() => null),
      ]);
      const totalPorCliente = new Map<string, number>();
      const clientesComAssinaturaPendente = new Set<string>();
      if (Array.isArray(unidades)) {
        for (const unidade of unidades) {
          const clienteId = String(unidade?.cliente_id ?? "");
          if (clienteId) totalPorCliente.set(clienteId, (totalPorCliente.get(clienteId) ?? 0) + 1);
          const contrato = unidade?.contrato_resumo;
          if (clienteId && contrato?.dados_documento?.envio_email_concluido === true &&
              ["RASCUNHO", "ATIVO"].includes(String(contrato.status).toUpperCase()) &&
              contrato.dados_documento.assinatura_externa_pendente !== true &&
              !contrato.revisao_configuracao_pendente &&
              !contrato.aceite_cliente_em && !contrato.contrato_assinado_url) {
            clientesComAssinaturaPendente.add(clienteId);
          }
        }
      }
      setClientes(Array.isArray(dados) ? dados.map((cliente) => ({
        ...cliente,
        aguardando_assinatura: cliente.aguardando_assinatura === true || clientesComAssinaturaPendente.has(String(cliente.id)),
        total_ucs: Array.isArray(unidades)
          ? totalPorCliente.get(String(cliente.id)) ?? 0
          : cliente.total_ucs ?? null,
      })) : []);
    } catch (erro: any) {
      setClientes([]);
      setErro(erro?.response?.data?.message ?? "Não foi possível carregar a carteira agora.");
    } finally {
      setLoading(false);
    }
  }, [queryClient, user?.id, user?.usina_id, usinaSelecionada?.id]);
  useFocusEffect(useCallback(() => { void carregar(); }, [carregar]));
  async function atualizarPagina() { setAtualizando(true); try { await carregar(); } finally { setAtualizando(false); } }
  const lista = useMemo(() => {
    const normalizar = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    return clientes.filter((c) => normalizar(`${c.nome} ${unidadeDoCliente(c)} ${c.telefone} ${c.email} ${documentoDoCliente(c)}`).includes(normalizar(busca)));
  }, [busca, clientes]);

  function confirmarExclusao(item: any) {
    if (Array.isArray(item.contratos_status) && item.contratos_status.some((status: unknown) => !["CANCELADO", "ENCERRADO"].includes(String(status).toUpperCase()))) {
      Alert.alert("Cliente com contrato", "Cancele ou encerre os contratos deste cliente antes de excluí-lo.");
      return;
    }
    Alert.alert("Excluir cliente", `Deseja excluir ${item.nome}? Esta ação não pode ser desfeita.`, [
      { text: "Cancelar", style: "cancel" },
      { text: "Excluir", style: "destructive", onPress: async () => {
        try {
          await excluirCliente(item.id);
          setClientes((atuais) => atuais.filter((cliente) => cliente.id !== item.id));
        } catch (erro: any) {
          Alert.alert("Não foi possível excluir", erro?.response?.data?.message ?? erro?.message);
        }
      } },
    ]);
  }

  return <Screen>
    <AppHeader title="Clientes" subtitle="Gestão da carteira" contextTitle={`${clientes.length} clientes cadastrados`} contextSubtitle="Cadastre primeiro; depois envie o convite" icon="people-outline" />
    {loading ? <TabDataPending /> : <FlatList bounces alwaysBounceVertical overScrollMode="always" refreshControl={<RefreshControl refreshing={atualizando} onRefresh={atualizarPagina} tintColor={Colors.primary} colors={[Colors.primary]} />} contentContainerStyle={styles.content} data={lista} keyExtractor={(item, index) => item?.id ? String(item.id) : `cliente-${index}`} showsVerticalScrollIndicator={false}
      ListHeaderComponent={<View><View style={styles.heading}><Text style={styles.title}>Sua carteira</Text><Text style={styles.subtitle}>Consulte clientes, contatos e unidades vinculadas.</Text></View><View style={styles.search}><Ionicons name="search-outline" size={20} color={Colors.subtitle} /><TextInput value={busca} onChangeText={setBusca} placeholder="Buscar por nome, CPF, UC ou telefone" placeholderTextColor={Colors.subtitle} style={styles.input} /></View><CadastroActions tipo="CLIENTE" /><Text style={styles.inviteHint}>O gerador cadastra o cliente e a UC pela fatura. Depois, o convite é enviado pelo próprio card do cliente.</Text></View>}
      renderItem={({ item }) => { const status = statusCadastro(item); const totalUcs = Number(item.total_ucs ?? 0); const totalContratos = Number(item.total_contratos ?? 0); return <Pressable onPress={() => router.push(`/clientes/${item.id}`)}><Card style={styles.clientCard}><View style={styles.row}><View style={styles.avatar}><Text style={styles.avatarText}>{item.nome?.charAt(0)?.toUpperCase() ?? "C"}</Text></View><View style={styles.info}><Text numberOfLines={2} style={styles.name}>{item.nome}</Text><View style={styles.documentInfo}><Ionicons name="person-outline" size={14} color={Colors.primary} /><Text style={styles.detail}>{documentoDoCliente(item) ? `CPF/CNPJ ${formatarDocumento(documentoDoCliente(item))}` : "CPF não informado"}</Text></View></View><TouchableOpacity accessibilityLabel={`Excluir cliente ${item.nome}`} onPress={(event) => { event.stopPropagation(); confirmarExclusao(item); }} style={styles.delete}><Ionicons name="trash-outline" size={18} color={Colors.danger} /></TouchableOpacity></View><View style={styles.meta}><View style={styles.metaItem}><Ionicons name="flash-outline" size={14} color={Colors.primary} /><Text style={styles.metaText}>{totalUcs} UC{totalUcs === 1 ? "" : "s"} vinculada{totalUcs === 1 ? "" : "s"}</Text></View><View style={styles.metaItem}><Ionicons name="business-outline" size={14} color={Colors.primary} /><Text style={styles.metaText}>{item.distribuidora ?? "Concessionária não informada"}</Text></View><View style={styles.metaItem}><Ionicons name="document-text-outline" size={14} color={Colors.primary} /><Text style={styles.metaText}>{totalContratos ? `${totalContratos} contrato${totalContratos === 1 ? "" : "s"}` : "Nenhum contrato cadastrado"}</Text></View><View style={styles.metaItem}><Ionicons name="call-outline" size={14} color={Colors.primary} /><Text style={styles.metaText}>{item.telefone || "Contato não informado"}</Text></View></View><View style={styles.footer}><Badge label={status.label} variant={status.variant} /><View style={styles.openLink}><Text style={styles.openText}>Ver cliente</Text><Ionicons name="chevron-forward" size={16} color={Colors.primary} /></View></View></Card></Pressable>; }}
      ListEmptyComponent={<View><EmptyState icon={erro ? "alert-circle-outline" : "people-outline"} title={erro ? "Não foi possível carregar os clientes" : "Nenhum cliente encontrado"} subtitle={erro ?? (busca ? "Altere a busca e tente novamente." : "Envie um convite. O cliente será adicionado depois que criar a conta.")} />{erro ? <TouchableOpacity onPress={atualizarPagina} style={styles.retry}><Ionicons name="refresh-outline" size={18} color={Colors.primary} /><Text style={styles.retryText}>Tentar novamente</Text></TouchableOpacity> : null}</View>}
    />}
  </Screen>;
}

const styles = StyleSheet.create({
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxl * 3 }, heading: { marginBottom: Spacing.md }, title: { color: Colors.text, fontSize: Typography.section, fontWeight: "800" }, subtitle: { marginTop: Spacing.xs, color: Colors.subtitle, lineHeight: 20 },
  search: { minHeight: 54, flexDirection: "row", alignItems: "center", marginBottom: Spacing.md, paddingHorizontal: Spacing.md, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.lg, backgroundColor: Colors.surface }, input: { flex: 1, marginLeft: Spacing.sm, color: Colors.text },
  clientCard: { padding: Spacing.md, marginBottom: Spacing.sm, borderRadius: Radius.lg }, row: { flexDirection: "row", alignItems: "flex-start" }, avatar: { width: 40, height: 40, alignItems: "center", justifyContent: "center", borderRadius: Radius.round, backgroundColor: Colors.primaryLight }, avatarText: { color: Colors.primaryDark, fontSize: Typography.body, fontWeight: "800" }, info: { flex: 1, minWidth: 0, marginHorizontal: Spacing.sm }, name: { color: Colors.text, fontSize: Typography.body, lineHeight: 20, fontWeight: "700" }, documentInfo: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 3 }, detail: { flexShrink: 1, color: Colors.subtitle, fontSize: Typography.small },
  meta: { gap: 4, marginTop: Spacing.sm, paddingTop: Spacing.sm, borderTopWidth: 1, borderTopColor: Colors.border }, metaItem: { minHeight: 20, flexDirection: "row", alignItems: "center", gap: Spacing.xs }, metaText: { flex: 1, color: Colors.subtitle, fontSize: Typography.small }, footer: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: Spacing.sm }, openLink: { flexDirection: "row", alignItems: "center", gap: 3 }, openText: { color: Colors.primary, fontSize: Typography.small, fontWeight: "800" },
  invite: { minHeight: 54, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.xs, borderRadius: Radius.lg, backgroundColor: Colors.primary }, inviteText: { color: "#FFF", fontWeight: "800" }, inviteHint: { marginTop: Spacing.sm, marginBottom: Spacing.lg, color: Colors.subtitle, fontSize: Typography.small, lineHeight: 18, textAlign: "center" }, delete: { width: 34, height: 34, alignItems: "center", justifyContent: "center", marginLeft: Spacing.xs, borderRadius: Radius.round, backgroundColor: "#FEE2E2" }, retry: { minHeight: 46, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.xs, marginTop: Spacing.md, borderWidth: 1, borderColor: Colors.primary, borderRadius: Radius.md }, retryText: { color: Colors.primary, fontWeight: "800" },
});
