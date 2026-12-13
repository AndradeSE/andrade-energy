import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BackHandler, Linking, RefreshControl, StyleSheet, Text, View } from "react-native";
import { TouchableOpacity } from "../../components/assistant/AssistantNativeControls";

import { AppHeader, ElasticFlatList as FlatList, EmptyState, Screen } from "../../components/ui";
import ClienteHeader from "../../components/cliente/ClienteHeader";
import TabDataPending from "../../components/ui/TabDataPending";
import { IS_GERADOR_APP } from "../../config/appVariant";
import { useAuth } from "../../contexts/AuthContext";
import { useFaturas } from "../../hooks/useFaturas";
import { FaturaAnexadaCliente, listarFaturasAnexadasCliente } from "../../services/clientes.service";
import { formatarCompetenciaBrasileira, formatarDataBrasileira, referenciaContaCemig } from "../../services/faturas.service";
import { Colors, Radius, Spacing, Typography } from "../../theme";
import { ordenarFaturasRecentes } from "../../services/ordem-faturas";
import { invoiceDisplayStatus } from "../../services/invoice-display-status";

type Filtro = "todas" | "abertas" | "vencidas" | "pagas";

const estaPaga = (item: any) => invoiceDisplayStatus(item).paga;
const estaVencida = (item: any) => invoiceDisplayStatus(item).vencida;
const moeda = (valor: unknown) => Number(valor ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default function Faturas() {
  const proprietario = IS_GERADOR_APP;
  const { user, unidadeSelecionada } = useAuth();
  const { origem, solarFiltro } = useLocalSearchParams<{ origem?: string; solarFiltro?: string }>();
  useFocusEffect(useCallback(() => {
    if (origem !== "faturamento") return undefined;
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      router.replace("/(tabs)/faturamento" as any);
      return true;
    });
    return () => listener.remove();
  }, [origem]));
  const { data, isLoading, error, refetch } = useFaturas();
  const [filtro, setFiltro] = useState<Filtro>("todas");
  useEffect(() => {
    if (["todas", "abertas", "vencidas", "pagas"].includes(String(solarFiltro))) setFiltro(solarFiltro as Filtro);
  }, [solarFiltro]);
  const [categoria, setCategoria] = useState<"andrade" | "cemig">("andrade");
  const [anexadas, setAnexadas] = useState<FaturaAnexadaCliente[]>([]);
  const [atualizando, setAtualizando] = useState(false);
  const faturas = useMemo(() => data ?? [], [data]);

  useFocusEffect(useCallback(() => {
    if (proprietario || !user?.cliente_id) return;
    let ativo = true;
    listarFaturasAnexadasCliente(String(user.cliente_id))
      .then((itens) => { if (ativo) setAnexadas(itens); })
      .catch(() => { if (ativo) setAnexadas([]); });
    return () => { ativo = false; };
  }, [proprietario, user?.cliente_id]));

  const faturasCemig = useMemo(() => {
    const urls = new Set<string>();
    const itens = [
      ...faturas.filter((item: any) => item.pdf_cemig_url).map((item: any) => {
        const referencia = referenciaContaCemig(item);
        const uc = String(item.numero_instalacao || unidadeSelecionada?.numero || "");
        return {
          id: `fatura-${item.id}`,
          chave: referencia && uc ? `${uc.replace(/\D/g, "")}:${referencia}` : "",
          url: String(item.pdf_cemig_url),
          titulo: `Conta CEMIG · ${referencia ? `Referência ${referencia}` : formatarCompetenciaBrasileira(item.referencia)}`,
          detalhe: `UC ${uc || "não informada"}${item.pdf_cemig_demonstrativo ? " · demonstrativa, já incluída na fatura Andrade Energy" : ""}`,
        };
      }),
      ...anexadas.map((item) => {
        const referencia = referenciaContaCemig({ referencia_conta_cemig: item.referencia, referencia: item.dadosFatura?.referencia, vencimento: item.dadosFatura?.vencimento });
        const uc = String(item.dadosFatura?.uc ?? item.dadosFatura?.numero_instalacao ?? "");
        return {
          id: `anexo-${item.id}`,
          chave: referencia && uc ? `${uc.replace(/\D/g, "")}:${referencia}` : "",
          url: item.url,
          titulo: referencia ? `Conta CEMIG · Referência ${referencia}` : item.nome || "Conta CEMIG anexada",
          detalhe: `UC ${uc || "não informada"}${item.demonstrativo ? " · demonstrativa, já incluída na fatura Andrade Energy" : ""}`,
        };
      }),
    ];
    const chaves = new Set<string>();
    return itens.filter((item) => {
      // A mesma conta pode chegar pela fatura e como anexo: mostra uma vez só.
      if (!item.url || urls.has(item.url) || (item.chave && chaves.has(item.chave))) return false;
      urls.add(item.url);
      if (item.chave) chaves.add(item.chave);
      return true;
    });
  }, [anexadas, faturas, unidadeSelecionada?.numero]);

  const lista = useMemo(() => ordenarFaturasRecentes(faturas).filter((item: any) => {
    if (filtro === "pagas") return estaPaga(item);
    if (filtro === "abertas") return invoiceDisplayStatus(item).label === "Em aberto";
    if (filtro === "vencidas") return estaVencida(item);
    return true;
  }), [faturas, filtro]);

  async function atualizarPagina() {
    setAtualizando(true);
    try {
      await refetch();
    } finally {
      setAtualizando(false);
    }
  }

  if (isLoading) return <Screen>{proprietario ? <AppHeader title="Faturas" subtitle="Todos os clientes" contextTitle="Faturas da carteira" contextSubtitle="Abertas, vencidas e pagas" icon="receipt-outline" /> : <ClienteHeader cliente={user?.nome ?? "Cliente"} uc={unidadeSelecionada?.numero ?? ""} distribuidora={unidadeSelecionada?.distribuidora ?? "CEMIG"} fullBleed />}<TabDataPending /></Screen>;

  return (
    <Screen>
      {proprietario ? <AppHeader title="Faturas" subtitle="Todos os clientes" contextTitle={`${faturas.length} faturas cadastradas`} contextSubtitle="Abertas, vencidas e pagas" icon="receipt-outline" /> : <ClienteHeader cliente={user?.nome ?? "Cliente"} uc={unidadeSelecionada?.numero ?? ""} distribuidora={unidadeSelecionada?.distribuidora ?? "CEMIG"} fullBleed />}
      <FlatList
        bounces
        alwaysBounceVertical
        overScrollMode="always"
        refreshControl={<RefreshControl refreshing={atualizando} onRefresh={atualizarPagina} tintColor={Colors.primary} colors={[Colors.primary]} />}
        contentContainerStyle={styles.content}
        data={proprietario || categoria === "andrade" ? lista : []}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={<>
          <View style={styles.heading}>
            {!proprietario ? <TouchableOpacity accessibilityLabel="Voltar" onPress={() => router.back()} style={styles.back}>
              <Ionicons name="chevron-back" size={23} color={Colors.text} />
            </TouchableOpacity> : null}
            <View><Text style={styles.title}>{proprietario ? "Todas as faturas" : "Faturas"}</Text>{proprietario ? <Text style={styles.subtitle}>Acompanhe as cobranças de toda a carteira.</Text> : null}</View>
          </View>

          {!proprietario ? <View style={styles.categoryTabs}>
            <TouchableOpacity accessibilityRole="tab" accessibilityState={{ selected: categoria === "andrade" }} onPress={() => setCategoria("andrade")} style={[styles.categoryButton, categoria === "andrade" && styles.categoryButtonActive]}><Text style={[styles.categoryText, categoria === "andrade" && styles.categoryTextActive]}>Andrade Energy</Text></TouchableOpacity>
            <TouchableOpacity accessibilityRole="tab" accessibilityState={{ selected: categoria === "cemig" }} onPress={() => setCategoria("cemig")} style={[styles.categoryButton, categoria === "cemig" && styles.categoryButtonActive]}><Text style={[styles.categoryText, categoria === "cemig" && styles.categoryTextActive]}>CEMIG</Text></TouchableOpacity>
          </View> : null}
          {categoria === "cemig" && !proprietario ? <View>
            <Text style={styles.categoryHint}>Contas originais da concessionária. Cobranças e pagamentos Andrade Energy ficam na outra categoria.</Text>
            {faturasCemig.map((item) => <TouchableOpacity key={item.id} accessibilityLabel={`Abrir ${item.titulo}`} onPress={() => void Linking.openURL(item.url)} style={styles.cemigCard}>
              <Ionicons name="document-text-outline" size={25} color={Colors.primary} />
              <View style={styles.cemigCopy}><Text style={styles.cemigTitle}>{item.titulo}</Text><Text style={styles.cemigDetail}>{item.detalhe}</Text></View>
              <Ionicons name="open-outline" size={19} color={Colors.primary} />
            </TouchableOpacity>)}
            {!faturasCemig.length ? <EmptyState icon="document-outline" title="Nenhuma conta CEMIG" subtitle="As contas recebidas ou anexadas aparecerão aqui." /> : null}
            <TouchableOpacity onPress={() => router.push({ pathname: "/clientes/faturas-anexadas" as never, params: { clienteId: String(user?.cliente_id ?? "") } })} style={styles.anexarConta}><Ionicons name="add-circle-outline" size={19} color={Colors.primary} /><Text style={styles.anexarContaText}>Ver ou anexar conta CEMIG</Text></TouchableOpacity>
          </View> : null}
          {categoria === "andrade" || proprietario ? <View style={styles.filterTabs}>
            <FilterButton active={filtro === "todas"} label="Todas" onPress={() => setFiltro("todas")} />
            <FilterButton active={filtro === "abertas"} label="Abertas" onPress={() => setFiltro("abertas")} />
            <FilterButton active={filtro === "vencidas"} label="Vencidas" onPress={() => setFiltro("vencidas")} />
            <FilterButton active={filtro === "pagas"} label="Pagas" onPress={() => setFiltro("pagas")} />
          </View> : null}
        </>}
        ListEmptyComponent={categoria === "cemig" && !proprietario ? null : <View style={styles.empty}>
          <EmptyState
            icon={error ? "alert-circle-outline" : "receipt-outline"}
            title={error ? "Não foi possível carregar as faturas" : `0 faturas ${filtro === "todas" ? "" : filtro}`.trim()}
            subtitle={error ? "Confira sua conexão e tente novamente." : "Nenhuma fatura Andrade Energy encontrada neste filtro."}
          />
        </View>}
        renderItem={({ item }) => {
          const exibicao = invoiceDisplayStatus(item);
          const paga = exibicao.paga;
          const vencida = estaVencida(item);
          const valor = item.valor_total_unificado ?? item.valor_total;
          // Conta paga direto à Cemig: a lista não oferece fatura nem cálculo da Andrade.
          const somenteCemig = !IS_GERADOR_APP && item.cobranca_status === "CEMIG";
          return (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={`Abrir fatura ${formatarCompetenciaBrasileira(item.referencia)}${proprietario ? ` de ${item.clientes?.nome || "cliente não identificado"}` : ""}`}
              activeOpacity={0.84}
              onPress={() => router.push(`/faturas/${item.id}`)}
              style={[styles.invoiceCard, styles.invoiceCompact]}
            >
              <View style={styles.compactLine}>
                <Text numberOfLines={1} style={styles.compactName}>{proprietario ? item.clientes?.nome || "Cliente não identificado" : formatarCompetenciaBrasileira(item.referencia)}</Text>
                <Text style={styles.value}>{moeda(valor)}</Text>
              </View>
              <View style={styles.compactLine}>
                <View style={styles.compactCopy}>
                  <Text style={styles.compactDetail}>{proprietario ? `${formatarCompetenciaBrasileira(item.referencia)} · ` : somenteCemig ? "Só conta da Cemig · " : ""}UC {item.numero_instalacao || "não informada"}</Text>
                  <Text style={styles.compactDetail}>{paga ? `Pagamento ${formatarDataBrasileira(item.cobrancas?.[0]?.pago_em || item.data_pagamento, "confirmado")}` : item.vencimento ? `Vencimento ${formatarDataBrasileira(item.vencimento)}` : "Sem vencimento"}</Text>
                </View>
                <View style={[styles.status, styles.compactStatus, exibicao.variant === "success" ? styles.statusPaid : vencida ? styles.statusOverdue : styles.statusOpen]}><Text style={styles.statusText}>{exibicao.label}</Text></View>
                <Ionicons name="chevron-forward" size={17} color={Colors.subtitle} />
              </View>
            </TouchableOpacity>
          );
        }}
      />
    </Screen>
  );
}

function FilterButton({ active, label, onPress }: { active: boolean; label: string; onPress: () => void }) {
  return <TouchableOpacity onPress={onPress} style={[styles.filterButton, active && styles.filterButtonActive]}><Text style={[styles.filterLabel, active && styles.filterLabelActive]}>{label}</Text></TouchableOpacity>;
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, padding: Spacing.lg, paddingBottom: Spacing.xxl * 2 },
  heading: { flexDirection: "row", alignItems: "center", marginBottom: Spacing.lg, paddingBottom: Spacing.md, borderBottomWidth: 1, borderBottomColor: Colors.border },
  back: { width: 38, height: 38, alignItems: "center", justifyContent: "center", marginRight: Spacing.xs },
  title: { color: Colors.text, fontSize: Typography.card, fontWeight: "800" },
  subtitle: { marginTop: 3, color: Colors.subtitle, fontSize: Typography.small },
  autoReceiveCard: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: Spacing.sm, marginBottom: Spacing.lg, padding: Spacing.md, backgroundColor: "#E6F4EA" },
  autoReceiveIcon: { width: 46, height: 46, alignItems: "center", justifyContent: "center", borderRadius: Radius.round, backgroundColor: Colors.surface },
  autoReceiveCopy: { flex: 1, minWidth: 190 },
  autoReceiveTitle: { color: Colors.text, fontSize: Typography.caption, fontWeight: "900" },
  autoReceiveText: { marginTop: 3, color: Colors.subtitle, fontSize: Typography.small, lineHeight: 17 },
  autoReceiveButton: { width: "100%", height: 46, borderRadius: Radius.md },
  filterTabs: { flexDirection: "row", marginBottom: Spacing.lg, borderBottomWidth: 1, borderBottomColor: Colors.border },
  categoryTabs: { flexDirection: "row", gap: Spacing.sm, marginBottom: Spacing.lg },
  categoryButton: { flex: 1, minHeight: 46, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, backgroundColor: Colors.surface },
  categoryButtonActive: { borderColor: Colors.primary, backgroundColor: Colors.primaryLight },
  categoryText: { color: Colors.subtitle, fontSize: Typography.small, fontWeight: "800" },
  categoryTextActive: { color: Colors.primaryDark },
  categoryHint: { marginBottom: Spacing.md, color: Colors.subtitle, fontSize: Typography.small, lineHeight: 19 },
  cemigCard: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, minHeight: 76, marginBottom: Spacing.sm, padding: Spacing.md, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  cemigCopy: { flex: 1 },
  cemigTitle: { color: Colors.text, fontSize: Typography.caption, fontWeight: "800" },
  cemigDetail: { marginTop: 4, color: Colors.subtitle, fontSize: Typography.small },
  anexarConta: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.xs, minHeight: 45, marginTop: Spacing.md, borderWidth: 1, borderColor: Colors.primary, borderRadius: Radius.md },
  anexarContaText: { color: Colors.primary, fontSize: Typography.small, fontWeight: "800" },
  filterButton: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", borderBottomWidth: 3, borderBottomColor: "transparent" },
  filterButtonActive: { borderBottomColor: "#8F938D" },
  filterLabel: { color: Colors.subtitle, fontSize: Typography.small, fontWeight: "700" },
  filterLabelActive: { color: Colors.text, fontWeight: "900" },
  empty: { paddingTop: Spacing.xl },
  invoiceCard: { marginBottom: Spacing.md, padding: Spacing.md, borderWidth: 1, borderColor: "#C9DED1", borderRadius: Radius.lg, backgroundColor: "#F2F8F4", shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  invoiceTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: Spacing.sm },
  invoiceHeading: { flex: 1, minWidth: 0 },
  value: { color: Colors.text, fontSize: Typography.body, fontWeight: "900" },
  reference: { marginTop: 3, color: Colors.subtitle, fontSize: Typography.small },
  status: { minWidth: 92, flexShrink: 0, alignItems: "center", justifyContent: "center", paddingHorizontal: Spacing.sm, paddingVertical: 8, borderRadius: Radius.round },
  statusOpen: { backgroundColor: "#F59E0B" },
  statusPaid: { backgroundColor: Colors.success },
  statusOverdue: { backgroundColor: Colors.danger },
  statusText: { color: Colors.surface, fontSize: Typography.small, fontWeight: "800", textAlign: "center", includeFontPadding: false },
  invoiceDivider: { height: 1, marginVertical: Spacing.md, backgroundColor: "rgba(100,116,139,0.20)" },
  invoiceCompact: { gap: 4, marginBottom: Spacing.sm, paddingVertical: 12 },
  compactLine: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  compactName: { flex: 1, color: Colors.text, fontSize: Typography.small, fontWeight: "800" },
  compactCopy: { flex: 1, minWidth: 0 },
  compactDetail: { color: Colors.subtitle, fontSize: Typography.small, lineHeight: 19 },
  compactStatus: { minWidth: 0, paddingHorizontal: 10, paddingVertical: 5 },
  invoiceBottom: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  metaLabel: { color: Colors.subtitle, fontSize: 12, fontWeight: "800", letterSpacing: 0.5 },
  metaValue: { marginTop: 4, color: Colors.text, fontSize: Typography.small, fontWeight: "700" },
  documentType: { maxWidth: "48%", alignItems: "flex-end" },
  documentLabel: { color: Colors.text, fontSize: 12, fontWeight: "900" },
  documentCode: { marginTop: 4, color: Colors.subtitle, fontSize: 12 },
  downloads: { flexDirection: "row", gap: Spacing.sm, marginTop: Spacing.md }, download: { flex: 1, minHeight: 42, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, borderWidth: 1, borderColor: Colors.primary, borderRadius: Radius.md }, downloadUnavailable: { borderColor: Colors.border, opacity: 0.58 }, downloadText: { color: Colors.primary, fontSize: Typography.small, fontWeight: "800" }, downloadTextUnavailable: { color: Colors.subtitle },
  reportDownload: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, marginTop: Spacing.sm, borderRadius: Radius.md, backgroundColor: "#E1F1E6", borderWidth: 1, borderColor: "#B4D7BD" }, reportDownloadText: { color: Colors.primary, fontSize: Typography.small, fontWeight: "900" },
});
