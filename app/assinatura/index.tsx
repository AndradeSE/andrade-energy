import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Alert, AppState, Linking, Modal, RefreshControl, ScrollView as NativeScrollView, StyleSheet, Text, View } from "react-native";
import { TouchableOpacity } from "../../components/assistant/AssistantNativeControls";

import {
  AppHeader,
  ElasticScrollView as ScrollView,
  Loading,
  Screen,
} from "../../components/ui";
import {
  criarCheckoutAssinatura,
  obterMinhaAssinatura,
  obterTermosAssinatura,
} from "../../services/comercial.service";
import { Colors, Radius, Shadows, Spacing, Typography } from "../../theme";

const moeda = (v: unknown) =>
  Number(v ?? 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
const data = (v: unknown) =>
  v
    ? new Date(`${String(v).slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR")
    : "Não definida";
const status: Record<string, string> = {
  TESTE: "Em teste",
  ATIVA: "Ativa",
  INADIMPLENTE: "Em atraso",
  SUSPENSA: "Suspensa",
  CANCELADA: "Cancelada",
};
const statusCobranca: Record<string, string> = { PAGA: "Paga", VENCIDA: "Vencida", CANCELADA: "Cancelada" };
function linkDePagamento(cobranca: any) {
  if (!["PENDENTE", "VENCIDA"].includes(cobranca?.status)) return undefined;
  const url = String(cobranca.invoice_url ?? cobranca.bank_slip_url ?? "");
  return /^https:\/\//i.test(url) ? url : undefined;
}
const formasPagamento: Record<string, string> = {
  CREDIT_CARD: "Cartão",
  BOLETO: "Boleto",
  PIX: "Pix",
};

export default function MinhaAssinatura() {
  const [painel, setPainel] = useState<any>(null);
  const [carregando, setCarregando] = useState(true);
  const [falhou, setFalhou] = useState(false);
  const [atualizando, setAtualizando] = useState(false);
  const [abrindo, setAbrindo] = useState(false);
  const [termos, setTermos] = useState<Awaited<ReturnType<typeof obterTermosAssinatura>> | null>(null);
  const [aceitouTermos, setAceitouTermos] = useState(false);
  const [parcelamentoPendente, setParcelamentoPendente] = useState(false);
  async function carregar(refresh = false) {
    if (refresh) setAtualizando(true);
    else setCarregando(true);
    try {
      setPainel(await obterMinhaAssinatura());
      setFalhou(false);
    } catch (e: any) {
      setFalhou(true);
      Alert.alert(
        "Assinatura",
        e?.response?.data?.message ??
          "Não foi possível consultar sua assinatura.",
      );
    } finally {
      setCarregando(false);
      setAtualizando(false);
    }
  }
  useEffect(() => {
    void carregar();
    // O pagamento acontece no navegador; ao voltar, a tela mostra o estado atual.
    const retorno = AppState.addEventListener("change", (estado) => { if (estado === "active") void carregar(true); });
    return () => retorno.remove();
  }, []);
  async function pagar(parcelamentoAnual = false) {
    try {
      setAbrindo(true);
      const atuais = await obterTermosAssinatura();
      if (!atuais.pronto) {
        Alert.alert("Termos da assinatura", atuais.mensagem ?? "Os termos ainda não estão disponíveis.");
        return;
      }
      setTermos(atuais);
      setAceitouTermos(false);
      setParcelamentoPendente(parcelamentoAnual);
    } catch (e: any) {
      Alert.alert("Termos da assinatura", e?.response?.data?.message ?? "Não foi possível consultar os termos.");
    } finally {
      setAbrindo(false);
    }
  }
  async function abrirCobranca(url: string) {
    try { await Linking.openURL(url); }
    catch { Alert.alert("Cobrança", "Não foi possível abrir a página de pagamento. Tente novamente."); }
  }
  async function confirmarPagamento() {
    if (!termos?.pronto || !aceitouTermos) return;
    try {
      setAbrindo(true);
      const checkout = await criarCheckoutAssinatura(
        ["CREDIT_CARD"],
        {
          ...(parcelamentoPendente ? { parcelamentoAnual: true, parcelas: 12 } : {}),
          aceitesDocumentoIds: termos.documentos.map((documento) => documento.id),
        },
      );
      setTermos(null);
      await Linking.openURL(checkout.url);
    } catch (e: any) {
      Alert.alert(
        "Pagamento recorrente",
        e?.response?.data?.message ??
          "Não foi possível abrir o ambiente seguro.",
      );
    } finally {
      setAbrindo(false);
    }
  }
  if (carregando) return <Screen><AppHeader variant="subpage" title="Meu plano" subtitle="Assinatura, recursos e upgrade" contextTitle="Licença Andrade Energy" contextSubtitle="Carregando plano" icon="card-outline" /><Loading /></Screen>;
  const assinatura = painel?.assinatura;
  const plano = assinatura?.plano;
  // O servidor recusa o checkout nesses dois casos.
  const podeContratar = !["SUSPENSA", "CANCELADA"].includes(assinatura?.status);
  const planos = [...(painel?.planos ?? [])].sort(
    (a: any, b: any) => Number(a.valor_mensal ?? 0) - Number(b.valor_mensal ?? 0),
  );
  const cobrancas = [...(assinatura?.cobrancas ?? [])].sort((a: any, b: any) =>
    String(b.vencimento).localeCompare(String(a.vencimento)),
  );
  return (
    <Screen>
      <Modal visible={Boolean(termos)} animationType="slide" onRequestClose={() => setTermos(null)}>
        <View style={styles.termsScreen}>
          <Text style={styles.termsTitle}>Termos da assinatura</Text>
          <Text style={styles.termsIntro}>Leia as versões abaixo antes de seguir para o pagamento.</Text>
          <NativeScrollView style={styles.termsScroll}>
            {(termos?.documentos ?? []).map((documento) => (
              <View key={documento.id} style={styles.termsDocument}>
                <Text style={styles.termsDocumentTitle}>{documento.titulo} · versão {documento.versao}</Text>
                <Text style={styles.termsBody}>{documento.conteudo}</Text>
              </View>
            ))}
          </NativeScrollView>
          <TouchableOpacity accessibilityRole="checkbox" accessibilityState={{ checked: aceitouTermos }} onPress={() => setAceitouTermos((valor) => !valor)} style={styles.termsCheck}>
            <Ionicons name={aceitouTermos ? "checkbox" : "square-outline"} size={25} color={Colors.primary} />
            <Text style={styles.termsCheckText}>Li e aceito os termos de uso, a política de privacidade e a política de cancelamento nas versões exibidas.</Text>
          </TouchableOpacity>
          <TouchableOpacity disabled={!aceitouTermos || abrindo} onPress={() => void confirmarPagamento()} style={[styles.termsContinue, (!aceitouTermos || abrindo) && styles.termsContinueDisabled]}>
            <Text style={styles.termsContinueText}>{abrindo ? "Abrindo pagamento..." : "Aceitar e continuar"}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setTermos(null)} style={styles.termsCancel}><Text style={styles.termsCancelText}>Cancelar</Text></TouchableOpacity>
        </View>
      </Modal>
      <AppHeader
        variant="subpage"
        title="Meu plano"
        subtitle="Assinatura, recursos e upgrade"
        contextTitle="Licença Andrade Energy"
        contextSubtitle="Gestão da conta"
        icon="card-outline"
      />
      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={atualizando}
            onRefresh={() => void carregar(true)}
            colors={[Colors.primary]}
          />
        }
        contentContainerStyle={styles.content}
      >
        {assinatura ? (
          <>
            <View style={styles.hero}>
              <Ionicons name="shield-checkmark" size={30} color="#D1FF83" />
              <View style={styles.grow}>
                <Text style={styles.eyebrow}>PLANO ATUAL</Text>
                <Text style={styles.title}>
                  {plano?.nome ?? "Andrade Energy"}
                </Text>
                <Text style={styles.heroText}>
                  {plano?.descricao ?? "Licença de uso da plataforma"}
                </Text>
              </View>
              <Text style={styles.badge}>
                {status[assinatura.status] ?? assinatura.status}
              </Text>
            </View>
            {["INADIMPLENTE", "SUSPENSA", "CANCELADA"].includes(assinatura.status) ? (
              <View accessibilityRole="alert" style={styles.notice}>
                <Ionicons name="alert-circle-outline" size={22} color={Colors.warning} />
                <Text style={styles.noticeText}>
                  {assinatura.status === "INADIMPLENTE"
                    ? cobrancas.some(linkDePagamento)
                      ? "Há uma cobrança em atraso. Toque em Pagar no histórico de cobranças, no fim desta tela."
                      : "Há uma cobrança em atraso. Fale com a Andrade Energy para receber o link de pagamento."
                    : `Sua assinatura está ${assinatura.status === "SUSPENSA" ? "suspensa" : "cancelada"}. Fale com a Andrade Energy para reativar.`}
                </Text>
              </View>
            ) : null}
            <View style={styles.grid}>
              <Info
                label="VALOR"
                value={moeda(assinatura.valor_contratado)}
                detail={assinatura.ciclo === "ANUAL" ? "por ano" : "por mês"}
              />
              <Info
                label="VALIDADE"
                value={data(assinatura.proximo_vencimento)}
                detail="próximo vencimento"
              />
              <Info
                label="FORMA ATUAL"
                value={formasPagamento[String(assinatura.forma_pagamento ?? "").trim().toUpperCase()] ?? "Não definida"}
                detail={String(assinatura.ciclo).toLowerCase()}
              />
              <Info
                label="INÍCIO"
                value={data(assinatura.inicio_em)}
                detail="contratação"
              />
            </View>
            {podeContratar ? <TouchableOpacity
              disabled={abrindo}
              onPress={() => void pagar(false)}
              style={styles.payment}
            >
              <Ionicons name="card-outline" size={23} color="#FFF" />
              <View style={styles.grow}>
                <Text style={styles.paymentTitle}>
                  {abrindo
                    ? "Abrindo ambiente seguro..."
                    : "Ativar recorrência (opcional)"}
                </Text>
                <Text style={styles.paymentText}>
                  Cadastre o cartão no checkout seguro para renovar
                  automaticamente. Cobranças avulsas continuam disponíveis.
                </Text>
              </View>
              <Ionicons name="open-outline" size={20} color="#FFF" />
            </TouchableOpacity> : null}
            {podeContratar && assinatura.ciclo === "ANUAL" ? (
              <TouchableOpacity
                disabled={abrindo}
                onPress={() => void pagar(true)}
                style={styles.installment}
              >
                <Ionicons name="albums-outline" size={23} color={Colors.primary} />
                <View style={styles.grow}>
                  <Text style={styles.installmentTitle}>Parcelar plano anual no cartão</Text>
                  <Text style={styles.installmentText}>
                    Pague o valor anual em até 12 parcelas. A renovação do próximo ano será confirmada separadamente.
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={Colors.primary} />
              </TouchableOpacity>
            ) : null}
            <Text style={styles.section}>RECURSOS DO PLANO</Text>
            <View style={styles.card}>
              {(
                plano?.recursos ?? [
                  "Portal web",
                  "Aplicativo gerador",
                  "Gestão de usinas e clientes",
                ]
              ).map((item: string) => (
                <View key={item} style={styles.resource}>
                  <Ionicons
                    name="checkmark-circle"
                    size={19}
                    color={Colors.primary}
                  />
                  <Text style={styles.resourceText}>{item}</Text>
                </View>
              ))}
            </View>
            <Text style={styles.section}>CONHEÇA E ALTERE SEU PLANO</Text>
            <View style={styles.plans}>
              {planos.map((item: any) => {
                const atual = String(item.id) === String(plano?.id);
                return (
                  <View key={item.id} style={[styles.plan, atual && styles.currentPlan]}>
                    <View style={styles.planHeading}>
                      <View style={styles.grow}>
                        <Text style={styles.planName}>{item.nome}</Text>
                        <Text style={styles.muted}>{item.descricao}</Text>
                      </View>
                      {atual ? <Text style={styles.currentBadge}>ATUAL</Text> : null}
                    </View>
                    <Text style={styles.planPrice}>
                      {moeda(item.valor_mensal)}<Text style={styles.planPeriod}>/mês</Text>
                    </Text>
                    <Text style={styles.planLimits}>
                      {item.limite_usinas ? `Até ${item.limite_usinas} usinas` : "Usinas sem limite"}
                      {item.limite_clientes ? ` · até ${item.limite_clientes} clientes` : " · clientes sem limite"}
                    </Text>
                    {!atual ? (
                      <TouchableOpacity
                        onPress={() => void Linking.openURL("https://andradeenergy.com.br/planos")}
                        style={styles.upgrade}
                      >
                        <Text style={styles.upgradeText}>Ver condições e fazer upgrade</Text>
                        <Ionicons name="arrow-forward" size={18} color="#FFF" />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                );
              })}
            </View>
            <Text style={styles.section}>HISTÓRICO DE COBRANÇAS</Text>
            <View style={styles.card}>
              {cobrancas.length ? (
                cobrancas.map((item: any) => { const link = linkDePagamento(item); return (
                  <View key={item.id} style={styles.charge}>
                    <View>
                      <Text style={styles.chargeTitle}>
                        {item.competencia ? String(item.competencia).replace(/^(\d{4})-(\d{2}).*$/, "$2/$1") : "Mensalidade"}
                      </Text>
                      <Text style={styles.muted}>
                        Vence em {data(item.vencimento)}
                      </Text>
                    </View>
                    <View>
                      <Text style={styles.chargeValue}>
                        {moeda(item.valor)}
                      </Text>
                      <Text style={styles.chargeStatus}>
                        {statusCobranca[item.status] ?? "Pendente"}
                      </Text>
                      {link ? <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Pagar cobrança ${item.competencia ?? "da mensalidade"}`} onPress={() => void abrirCobranca(link)} style={styles.payCharge}>
                        <Text style={styles.payChargeText}>Pagar</Text>
                      </TouchableOpacity> : null}
                    </View>
                  </View>
                ); })
              ) : (
                <Text style={styles.muted}>
                  Nenhuma cobrança registrada ainda.
                </Text>
              )}
            </View>
          </>
        ) : (
          <View style={styles.empty}>
            <Ionicons name="card-outline" size={42} color={Colors.primary} />
            <Text style={styles.emptyTitle}>
              {falhou ? "Assinatura indisponível agora" : "Assinatura ainda não vinculada"}
            </Text>
            <Text style={styles.muted}>
              {falhou ? "Confira a conexão e puxe a tela para baixo para tentar novamente." : "Próximo passo: veja os planos e peça à Andrade Energy para vincular o escolhido à sua conta."}
            </Text>
            {!falhou ? <TouchableOpacity accessibilityRole="button" onPress={() => void Linking.openURL("https://andradeenergy.com.br/planos")} style={styles.upgrade}>
              <Text style={styles.upgradeText}>Ver planos</Text>
              <Ionicons name="arrow-forward" size={18} color="#FFF" />
            </TouchableOpacity> : null}
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}
function Info({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <View style={styles.info}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
      <Text style={styles.muted}>{detail}</Text>
    </View>
  );
}
const styles = StyleSheet.create({
  termsScreen: { flex: 1, padding: Spacing.lg, paddingTop: Spacing.xxl, backgroundColor: Colors.background },
  termsTitle: { color: Colors.text, fontSize: Typography.title, fontWeight: "900" },
  termsIntro: { marginTop: Spacing.sm, marginBottom: Spacing.md, color: Colors.subtitle },
  termsScroll: { flex: 1 },
  termsDocument: { marginBottom: Spacing.lg, padding: Spacing.md, borderRadius: Radius.md, backgroundColor: Colors.surface },
  termsDocumentTitle: { color: Colors.text, fontWeight: "800", marginBottom: Spacing.sm },
  termsBody: { color: Colors.text, lineHeight: 22 },
  termsCheck: { flexDirection: "row", alignItems: "flex-start", gap: Spacing.sm, paddingVertical: Spacing.md },
  termsCheckText: { flex: 1, color: Colors.text, lineHeight: 20 },
  termsContinue: { alignItems: "center", padding: Spacing.md, borderRadius: Radius.md, backgroundColor: Colors.primary },
  termsContinueDisabled: { opacity: 0.5 },
  termsContinueText: { color: "#FFF", fontWeight: "800" },
  termsCancel: { alignItems: "center", padding: Spacing.md },
  termsCancelText: { color: Colors.primary, fontWeight: "700" },
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxl },
  hero: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    padding: Spacing.lg,
    borderRadius: Radius.xl,
    backgroundColor: "#004332",
    ...Shadows.card,
  },
  grow: { flex: 1 },
  eyebrow: {
    color: "#D1FF83",
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1,
  },
  title: {
    marginTop: 3,
    color: "#FFF",
    fontSize: Typography.title,
    fontWeight: "900",
  },
  heroText: {
    marginTop: 3,
    color: "rgba(255,255,255,.72)",
    fontSize: Typography.small,
  },
  badge: {
    maxWidth: 78,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: Radius.round,
    color: "#004332",
    backgroundColor: "#D1FF83",
    fontSize: 12,
    fontWeight: "900",
    textAlign: "center",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  info: {
    width: "48%",
    minHeight: 104,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: "#C7D9D0",
    borderRadius: Radius.md,
    backgroundColor: "#E8F1EC",
  },
  infoLabel: { color: Colors.primary, fontSize: 12, fontWeight: "900" },
  infoValue: {
    marginTop: 7,
    color: Colors.text,
    fontSize: Typography.body,
    fontWeight: "900",
  },
  muted: {
    marginTop: 4,
    color: Colors.subtitle,
    fontSize: Typography.small,
    lineHeight: 18,
  },
  payment: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginTop: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.md,
    backgroundColor: Colors.primary,
  },
  paymentTitle: { color: "#FFF", fontWeight: "900" },
  paymentText: { marginTop: 2, color: "rgba(255,255,255,.75)", fontSize: 12 },
  installment: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginTop: Spacing.sm,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: "#B99A22",
    borderRadius: Radius.md,
    backgroundColor: "#FFF8D8",
  },
  installmentTitle: { color: Colors.primary, fontWeight: "900" },
  installmentText: { marginTop: 2, color: Colors.subtitle, fontSize: 12 },
  section: {
    marginTop: Spacing.lg,
    marginBottom: Spacing.sm,
    color: Colors.primary,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1,
  },
  card: {
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: "#C7D9D0",
    borderRadius: Radius.md,
    backgroundColor: "#F1F6F3",
  },
  plans: { gap: Spacing.sm },
  plan: {
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: "#C7D9D0",
    borderRadius: Radius.lg,
    backgroundColor: "#FFF",
  },
  currentPlan: { borderWidth: 2, borderColor: Colors.primary, backgroundColor: "#F1F8F4" },
  planHeading: { flexDirection: "row", alignItems: "flex-start", gap: Spacing.sm },
  planName: { color: Colors.text, fontSize: Typography.body, fontWeight: "900" },
  currentBadge: { color: Colors.primary, fontSize: 12, fontWeight: "900", backgroundColor: "#DDF1E5", paddingHorizontal: 8, paddingVertical: 5, borderRadius: Radius.round },
  planPrice: { marginTop: Spacing.sm, color: Colors.primary, fontSize: 22, fontWeight: "900" },
  planPeriod: { color: Colors.subtitle, fontSize: 12, fontWeight: "700" },
  planLimits: { marginTop: 4, color: Colors.text, fontSize: Typography.small, fontWeight: "700" },
  upgrade: { marginTop: Spacing.md, minHeight: 46, paddingHorizontal: Spacing.md, borderRadius: Radius.round, backgroundColor: Colors.primary, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.sm },
  upgradeText: { color: "#FFF", fontWeight: "900" },
  resource: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    minHeight: 36,
  },
  resourceText: { color: Colors.text },
  charge: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  chargeTitle: { color: Colors.text, fontWeight: "800" },
  chargeValue: { color: Colors.text, fontWeight: "900", textAlign: "right" },
  notice: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, padding: Spacing.md, marginTop: Spacing.md, borderWidth: 1, borderColor: Colors.warning, borderRadius: Radius.lg, backgroundColor: Colors.surface },
  noticeText: { flex: 1, color: Colors.text, fontSize: Typography.caption, lineHeight: 20 },
  payCharge: { minHeight: 44, marginTop: Spacing.xs, paddingHorizontal: Spacing.lg, alignItems: "center", justifyContent: "center", borderRadius: Radius.round, backgroundColor: Colors.primary },
  payChargeText: { color: "#FFF", fontSize: Typography.caption, fontWeight: "800" },
  chargeStatus: {
    marginTop: 3,
    color: Colors.primary,
    fontSize: 12,
    fontWeight: "800",
    textAlign: "right",
  },
  empty: {
    alignItems: "center",
    marginTop: Spacing.xl,
    padding: Spacing.xl,
    borderRadius: Radius.xl,
    backgroundColor: "#E8F1EC",
  },
  emptyTitle: {
    marginTop: Spacing.md,
    color: Colors.text,
    fontSize: Typography.title,
    fontWeight: "900",
    textAlign: "center",
  },
});
