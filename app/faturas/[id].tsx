import CardPreview from "../../components/CardPreview";import {isPreviewEnvironment} from "../../config/environment";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, RefreshControl, StyleSheet, Text, View } from "react-native";
import { TouchableOpacity } from "../../components/assistant/AssistantNativeControls";

import { Badge, AppHeader, Button, Card, Divider, ElasticScrollView as ScrollView, EmptyState, Loading, Screen } from "../../components/ui";
import { registrarBaixaFatura, formatarCompetenciaBrasileira, referenciaContaCemig } from "../../services/faturas.service";
import { IS_GERADOR_APP } from "../../config/appVariant";
import { buscarFatura, confirmarFaturaRascunho, excluirFatura, formatarDataBrasileira, gerarCobrancaAsaas, obterRelatorioCalculoFatura, regenerarDocumentosFatura } from "../../services/faturas.service";
import { Colors, Radius, Spacing, Typography } from "../../theme";
import { invoiceDisplayStatus } from "../../services/invoice-display-status";

const formatarMoeda = (valor: number) =>
  Number(valor || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });

const formatarEnergia = (valor: unknown) =>
  `${Number(valor ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 3 })} kWh`;

export default function DetalheFatura() {
  const { id } = useLocalSearchParams();
  const [fatura, setFatura] = useState<any>();
  const [erro, setErro] = useState(false);
  const [documentoBaixando, setDocumentoBaixando] = useState<string>();
  const [atualizando, setAtualizando] = useState(false);
  const [regenerandoPdf, setRegenerandoPdf] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [gerandoCobranca, setGerandoCobranca] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const [registrandoBaixa, setRegistrandoBaixa] = useState(false);

  const carregar = useCallback(async () => {
    setErro(false);
    try {
      setFatura(await buscarFatura(String(id)));
    } catch {
      setErro(true);
    }
  }, [id]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function atualizarPagina() {
    setAtualizando(true);
    try {
      await carregar();
    } finally {
      setAtualizando(false);
    }
  }

  async function regenerarPdf() {
    setRegenerandoPdf(true);
    try {
      const atualizada = await regenerarDocumentosFatura(String(id));
      setFatura(atualizada);
      Alert.alert("Fatura atualizada", "O PDF Andrade Energy foi gerado novamente. Abra o download outra vez.");
    } catch {
      Alert.alert("Não foi possível atualizar o PDF", "Tente novamente em instantes.");
    } finally {
      setRegenerandoPdf(false);
    }
  }

  function solicitarConfirmacao() {
    Alert.alert(
      "Confirmar fatura?",
      `Será criada uma cobrança de ${formatarMoeda(Number(fatura?.valor_total_unificado ?? fatura?.valor_total ?? 0))}.`,
      [
        { text: "Cancelar", style: "cancel" },
        { text: "Confirmar", onPress: () => void confirmarRascunho() },
      ],
    );
  }

  async function confirmarRascunho() {
    try {
      setConfirmando(true);
      const confirmada = await confirmarFaturaRascunho(String(id));
      setFatura(confirmada);
      Alert.alert("Fatura confirmada", "A fatura está aberta e a cobrança foi criada.");
    } catch (erro: any) {
      Alert.alert("Não foi possível confirmar", erro?.response?.data?.message ?? "Atualize a página e tente novamente.");
    } finally {
      setConfirmando(false);
    }
  }

  async function gerarCobranca(refaturar = false) {
    try {
      setGerandoCobranca(true);
      await gerarCobrancaAsaas(String(id), { refaturar });
      const atualizada = await buscarFatura(String(id));
      setFatura(atualizada);
      const temBoleto = Boolean(atualizada?.linha_digitavel || atualizada?.pdf_boleto_url);
      const temPix = Boolean(atualizada?.codigo_pix);
      if (temBoleto && temPix) {
        Alert.alert(refaturar ? "Dados de pagamento atualizados" : "Cobrança criada", refaturar ? `Vencimento original: ${formatarDataBrasileira(atualizada?.vencimento)}.` : "O boleto e o PIX já estão disponíveis para o cliente.");
      } else if (temBoleto) {
        Alert.alert(
          "Boleto criado; PIX pendente",
          "O boleto foi gerado. Para incluir o QR PIX no boleto, cadastre uma chave PIX na conta Asaas e toque em Atualizar boleto, PIX e fatura.",
        );
      } else {
        Alert.alert(
          "Cobrança ainda em processamento",
          "O Asaas aceitou a cobrança, mas ainda não liberou os dados bancários. Aguarde alguns segundos e toque novamente em atualizar.",
        );
      }
    } catch (erro: any) {
      Alert.alert("Não foi possível gerar a cobrança", erro?.response?.data?.message ?? "Confira os dados do cliente e tente novamente.");
    } finally {
      setGerandoCobranca(false);
    }
  }

  if (erro) {
    return (
      <Screen>
        <AppHeader variant="subpage" title="Detalhe da fatura" subtitle={IS_GERADOR_APP ? "Cobranças da carteira" : "Pagamento e documentos"} contextTitle="Detalhe da fatura" contextSubtitle="Não foi possível carregar" icon="receipt-outline" />
        <View style={styles.stateContainer}>
          <EmptyState
            icon="alert-circle-outline"
            title="Não foi possível carregar esta fatura"
            subtitle="Verifique sua conexão e tente novamente."
          />
        </View>
      </Screen>
    );
  }

  if (!fatura) return <Screen><AppHeader variant="subpage" title="Detalhe da fatura" subtitle={IS_GERADOR_APP ? "Cobranças da carteira" : "Pagamento e documentos"} contextTitle="Detalhe da fatura" contextSubtitle="Carregando cobrança" icon="receipt-outline" /><Loading /></Screen>;

  const valorUnificado = Number(
    fatura.valor_total_unificado ?? fatura.valor_total ?? 0
  );
  const situacao = invoiceDisplayStatus(fatura);
  const { paga, vencida: cobrancaVencida } = situacao;
  const podePagar = situacao.label === "Em aberto" || situacao.label === "Vencida";
  const faturaSomenteAndrade = Boolean(fatura.fatura_somente_andrade);
  // Sem parcela solar não há boleto nem Pix do Asaas: o pagamento é o da própria conta CEMIG.
  const pagaNaCemig = Boolean(fatura.somente_conta_cemig) || fatura.cobranca_status === "CEMIG";
  const tituloCobranca = faturaSomenteAndrade ? "Cobrança Andrade Energy" : "Total unificado";
  const descricaoCobranca = pagaNaCemig ? "Somente conta da CEMIG" : faturaSomenteAndrade ? "Energia solar Andrade Energy" : "CEMIG + energia solar Andrade Energy";
  const economiaReal = Number(fatura.economia_real ?? fatura.economia ?? 0);
  const descontoContratado = Number(
    fatura.desconto_contratado_percentual ?? fatura.desconto_percentual ?? 0
  );
  const descontoReal = Number(fatura.desconto_real_percentual ?? 0);
  const consumoKwh = Number(fatura.consumo_kwh ?? fatura.consumo ?? 0);
  const energiaInjetada = Number(fatura.energia_injetada ?? 0);
  const energiaCompensada = Number(fatura.energia_compensada ?? 0);
  const saldoCreditos = Number(fatura.saldo_atual ?? 0);
  const energiaCobrada = Number(fatura.base_calculo_kwh ?? fatura.energia_compensada ?? fatura.consumo_kwh ?? fatura.consumo ?? 0);
  const tarifaCemig = Number(fatura.tarifa_cheia ?? 0);
  const tarifaAndrade = Number(fatura.tarifa_andrade ?? 0);
  const valorCemigOriginal = Number(fatura.valor_cemig ?? 0);
  const valorCemigRepassado = Number(fatura.valor_cemig_repassado ?? valorCemigOriginal);
  const valorTotalAbsorvido = Number(fatura.valor_total_absorvido ?? 0);
  const valorAbsorvidoDisponibilidade = Number(fatura.valor_absorvido_disponibilidade ?? 0);
  const valorAbsorvidoFioB = Number(fatura.valor_absorvido_fio_b ?? 0);
  const valorTotalDoMes = faturaSomenteAndrade
    ? Math.max(0, valorCemigOriginal + valorUnificado)
    : valorUnificado;
  // O comparativo visual inclui tudo o que o consumidor desembolsa no mês.
  // A porcentagem de desconto continua excluindo iluminação, multas e itens
  // extraordinários para não inflar nem reduzir artificialmente a economia.
  const valorSemAndrade = Math.max(0, valorTotalDoMes + economiaReal);
  const clienteFatura = fatura.clientes ?? {};
  const unidadeFatura = fatura.unidades_consumidoras ?? {};
  const referenciaCemig = referenciaContaCemig(fatura);
  const enderecoFatura = unidadeFatura.endereco ?? clienteFatura.endereco ?? "Endereço não informado";
  const possuiCustosGD2 =
    String(fatura.modalidade_faturamento ?? "").toUpperCase() === "COMPENSACAO" &&
    (Number(fatura.custo_disponibilidade ?? 0) > 0 ||
      (Number(fatura.tarifa_gd ?? 0) > 0 && Number(fatura.tarifa_gd) < Number(fatura.tarifa_cheia ?? 0)));

  async function baixarDocumento(url: string | undefined, nomeArquivo: string) {
    if (!url) {
      Alert.alert("Documento em preparação", "Este PDF ainda não está disponível.");
      return;
    }

    try {
      setDocumentoBaixando(nomeArquivo);

      router.push({ pathname: "/documento-fatura", params: { uri: url, nome: nomeArquivo } });
      return;
    } catch (erro: any) {
      if (/cancel/i.test(String(erro?.message ?? erro))) return;
      Alert.alert("Não foi possível baixar o PDF", "Confira sua conexão e tente novamente.");
    } finally {
      setDocumentoBaixando(undefined);
    }
  }

  function solicitarRefaturamento() {
    Alert.alert(
      "Atualizar dados de pagamento?",
      "O boleto existente será consultado, mantendo o vencimento original. Encargos registrados no Asaas são calculados no pagamento.",
      [
        { text: "Cancelar", style: "cancel" },
        { text: "Atualizar", onPress: () => void gerarCobranca(true) },
      ],
    );
  }

  async function baixarRelatorioCalculo() {
    const nome = `relatorio-calculo-${referenciaArquivo}.pdf`;
    try {
      setDocumentoBaixando(nome);
      const url = await obterRelatorioCalculoFatura(String(id));
      await baixarDocumento(url, nome);
    } catch (erro: any) {
      Alert.alert("Não foi possível gerar o relatório", erro?.response?.data?.message ?? "Confira sua conexão e tente novamente.");
    } finally {
      setDocumentoBaixando(undefined);
    }
  }

  const referenciaArquivo = String(fatura.referencia ?? "fatura")
    .replace(/[^a-zA-Z0-9_-]/g, "-");

  async function copiarPagamento(codigo?: string) {
    if (!codigo) {
      Alert.alert("Pagamento em preparação", "O código PIX ainda não está disponível.");
      return;
    }
    await Clipboard.setStringAsync(codigo);
    Alert.alert("Código PIX copiado", IS_GERADOR_APP ? "Compartilhe o código com o cliente para pagamento." : "Cole o código no aplicativo do seu banco para pagar.");
  }

  async function abrirBoleto() {
    const url = String(fatura?.pdf_boleto_url ?? "").trim();
    if (!url) return Alert.alert("Boleto em preparação", "O Asaas ainda não liberou o boleto.");
    try {
      router.push({ pathname: "/documento-fatura", params: { uri: url, nome: `boleto-${referenciaArquivo}.pdf` } });
    } catch {
      Alert.alert("Não foi possível abrir o boleto", "Confira sua conexão e tente novamente.");
    }
  }

  function confirmarExclusao() {
    Alert.alert(
      "Excluir fatura?",
      `A fatura ${fatura?.referencia ?? "selecionada"} será removida. Se houver cobrança pendente, ela será cancelada no Asaas antes da exclusão. Cobranças já pagas não podem ser apagadas.`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Excluir",
          style: "destructive",
          onPress: async () => {
            try {
              setExcluindo(true);
              await excluirFatura(String(id));
              Alert.alert("Fatura excluída", "A cobrança pendente foi cancelada no Asaas, quando existente, e a fatura foi removida.", [
                { text: "OK", onPress: () => router.back() },
              ]);
            } catch (erro: any) {
              Alert.alert("Não foi possível excluir", erro?.response?.data?.message ?? "Atualize a tela e tente novamente.");
            } finally {
              setExcluindo(false);
            }
          },
        },
      ],
    );
  }

  return (
    <Screen>
      <AppHeader variant="subpage" title="Detalhe da fatura" subtitle={IS_GERADOR_APP ? "Cobranças da carteira" : "Pagamento e documentos"} contextTitle={`Fatura ${fatura.referencia ?? ""}`.trim()} contextSubtitle={`Vencimento ${formatarDataBrasileira(fatura.vencimento)}`} icon="receipt-outline" />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={atualizando} onRefresh={atualizarPagina} tintColor={Colors.primary} colors={[Colors.primary]} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heading}>
          <Text style={styles.title}>Fatura {formatarCompetenciaBrasileira(fatura.referencia)}</Text>
          {IS_GERADOR_APP ? <>
            <Text style={styles.headingDueDate}>Vencimento {formatarDataBrasileira(fatura.vencimento)}</Text>
            <View style={styles.headingValueRow}>
              <Text style={styles.headingValue}>{formatarMoeda(valorUnificado)}</Text>
              <Badge label={situacao.label} variant={situacao.variant} />
            </View>
          </> : null}
        </View>

        {!IS_GERADOR_APP ? (
          <Card style={styles.summaryCard}>
            <View style={styles.payHeader}>
              <Text style={styles.summaryEyebrow}>{paga ? "VALOR DA FATURA" : "VALOR A PAGAR"}</Text>
              <Badge label={situacao.label} variant={situacao.variant} />
            </View>
            <Text style={styles.summaryValue}>{formatarMoeda(valorUnificado)}</Text>
            <Text style={styles.payDueDate}>{cobrancaVencida ? "Venceu em" : "Vencimento"} {formatarDataBrasileira(fatura.vencimento)}</Text>
            <Text style={styles.summaryCaption}>{descricaoCobranca}</Text>
            {podePagar && pagaNaCemig ? <Text style={styles.payNote}>{fatura.pdf_cemig_url ? fatura.cobranca_mensagem || "Use o Pix ou o código de barras da conta original da CEMIG." : "A conta original da CEMIG ainda está em preparação aqui. Se precisar pagar agora, use a conta que a CEMIG enviou ou a segunda via no site dela."}</Text> : null}
            {isPreviewEnvironment && !IS_GERADOR_APP && podePagar && !pagaNaCemig && situacao.label==="Em aberto" ? <CardPreview onPaid={()=>void carregar()} key={String(id)} id={String(id)}/>:null}{podePagar && !pagaNaCemig ? <View style={styles.payActions}>
              {fatura.codigo_pix ? <Button title="Copiar código Pix" onPress={() => void copiarPagamento(fatura.codigo_pix)} icon={<Ionicons name="qr-code-outline" size={20} color={Colors.surface} />} /> : null}
              {fatura.codigo_pix && fatura.pix_expira_em ? <Text style={styles.payNote}>Pix válido até {formatarDataBrasileira(fatura.pix_expira_em)}</Text> : null}
              {fatura.pdf_boleto_url ? <Button variant={fatura.codigo_pix ? "secondary" : "primary"} title="Abrir boleto" onPress={() => void abrirBoleto()} /> : null}
              {!fatura.codigo_pix && !fatura.pdf_boleto_url ? <Text style={styles.payNote}>Os dados de pagamento ainda estão sendo preparados. Puxe a tela para baixo para atualizar.</Text> : null}
              {cobrancaVencida && (fatura.codigo_pix || fatura.pdf_boleto_url) ? <Text style={styles.payNote}>Juros e multa, quando houver, aparecem no seu banco antes da confirmação e não estão no valor acima.</Text> : null}
            </View> : null}
          </Card>
        ) : null}

        <Card style={styles.customerCard}>
          <View style={styles.customerCardIcon}><Ionicons name="person-outline" size={20} color={Colors.primary} /></View>
          <View style={styles.customerCardCopy}>
            <Text style={styles.customerCardLabel}>CLIENTE</Text>
            <Text style={styles.customerCardName}>{clienteFatura.nome ?? "Cliente não informado"}</Text>
            <Text style={styles.customerCardUnitValue}>UC {fatura.numero_instalacao ?? unidadeFatura.numero ?? "-"}</Text>
            <Text style={styles.customerCardText}>{clienteFatura.cpf ? `CPF/CNPJ: ${clienteFatura.cpf}` : "CPF/CNPJ não informado"}</Text>
            <Text style={styles.customerCardText}>{enderecoFatura} · {unidadeFatura.distribuidora ?? fatura.distribuidora ?? "Concessionária"}</Text>
          </View>
        </Card>

        <View style={[styles.downloadActions, styles.downloadActionsTop]}>
          {IS_GERADOR_APP && !paga && ["ABERTA", "PENDENTE", "VENCIDA"].includes(String(fatura.status)) ? (
            <Button title={registrandoBaixa ? "Registrando baixa…" : "Dar baixa na fatura"} disabled={registrandoBaixa}
              onPress={() => Alert.alert("Confirmar recebimento", "Use esta opção se o cliente já pagou fora do Asaas. A fatura será preservada.", [
                { text: "Cancelar", style: "cancel" },
                { text: "Registrar baixa", onPress: async () => {
                  setRegistrandoBaixa(true);
                  try {
                    await registrarBaixaFatura(String(id));
                    await carregar();
                  } catch (erro: any) {
                    Alert.alert("Não foi possível confirmar a baixa", erro?.response?.data?.message ?? "Atualize a fatura e tente novamente.");
                  } finally {
                    setRegistrandoBaixa(false);
                  }
                } },
              ])}
            />
          ) : null}
          {IS_GERADOR_APP && !paga && String(fatura.status ?? "").toUpperCase() === "RASCUNHO" ? (
            <TouchableOpacity
              accessibilityRole="button"
              activeOpacity={0.84}
              disabled={confirmando}
              onPress={solicitarConfirmacao}
              style={[styles.confirmButton, confirmando && styles.confirmButtonDisabled]}
            >
              {confirmando ? <ActivityIndicator color={Colors.surface} /> : <Ionicons name="checkmark-circle-outline" size={20} color={Colors.surface} />}
              <Text style={styles.confirmButtonText}>{confirmando ? "Confirmando..." : "Confirmar fatura"}</Text>
            </TouchableOpacity>
          ) : null}
          {IS_GERADOR_APP && !paga ? (
            <TouchableOpacity
              activeOpacity={0.82}
              onPress={regenerarPdf}
              disabled={regenerandoPdf}
              style={styles.regenerateButton}
            >
              <Ionicons name={regenerandoPdf ? "hourglass-outline" : "refresh-outline"} size={18} color={Colors.primary} />
              <Text style={styles.regenerateButtonText}>{regenerandoPdf ? "Atualizando PDF..." : "Atualizar somente o PDF"}</Text>
            </TouchableOpacity>
          ) : null}
          {IS_GERADOR_APP && !paga && !pagaNaCemig && String(fatura.status ?? "").toUpperCase() !== "RASCUNHO" && !(fatura.pdf_boleto_url || fatura.codigo_pix || fatura.linha_digitavel) ? (
            <TouchableOpacity
              accessibilityRole="button"
              activeOpacity={0.84}
              disabled={gerandoCobranca}
              onPress={() => void gerarCobranca()}
              style={[styles.confirmButton, gerandoCobranca && styles.confirmButtonDisabled]}
            >
              {gerandoCobranca ? <ActivityIndicator color={Colors.surface} /> : <Ionicons name="barcode-outline" size={20} color={Colors.surface} />}
              <Text style={styles.confirmButtonText}>
                {gerandoCobranca
                  ? "Atualizando cobrança..."
                  : fatura.pdf_boleto_url || fatura.codigo_pix
                    ? "Atualizar boleto, PIX e fatura"
                    : "Gerar boleto, PIX e fatura"}
              </Text>
            </TouchableOpacity>
          ) : null}
          {IS_GERADOR_APP && !paga && !pagaNaCemig && String(fatura.status ?? "").toUpperCase() !== "RASCUNHO" && (fatura.pdf_boleto_url || fatura.codigo_pix || fatura.linha_digitavel) ? (
            <TouchableOpacity
              accessibilityRole="button"
              activeOpacity={0.82}
              disabled={gerandoCobranca}
              onPress={solicitarRefaturamento}
              style={[styles.regenerateButton, gerandoCobranca && styles.confirmButtonDisabled]}
            >
              <Ionicons name="calendar-outline" size={18} color={Colors.primary} />
              <Text style={styles.regenerateButtonText}>Consultar boleto e Pix</Text>
            </TouchableOpacity>
          ) : null}
          {IS_GERADOR_APP && !pagaNaCemig && fatura.cobranca_mensagem && !fatura.codigo_pix && !fatura.linha_digitavel ? (
            <View style={styles.chargeWarning}>
              <Ionicons name="alert-circle-outline" size={20} color="#9A5B00" />
              <View style={styles.chargeWarningCopy}>
                <Text style={styles.chargeWarningTitle}>Cobrança não emitida</Text>
                <Text style={styles.chargeWarningText}>{fatura.cobranca_mensagem}</Text>
              </View>
            </View>
          ) : null}
          <DownloadButton
            available={Boolean(fatura.pdf_cemig_url)}
            label={`${fatura.pdf_cemig_demonstrativo ? "Conta CEMIG demonstrativa" : "Conta original da CEMIG"}${referenciaCemig ? ` · ${referenciaCemig}` : ""}`}
            detail={fatura.pdf_cemig_demonstrativo ? "Já incluída na fatura unificada. Sem código de barras ou Pix: não pague a CEMIG." : undefined}
            loading={documentoBaixando === `cemig-${referenciaArquivo}.pdf`}
            onPress={() => baixarDocumento(fatura.pdf_cemig_url, `cemig-${referenciaArquivo}.pdf`)}
          />
          {fatura.somente_conta_cemig ? (
            paga || !IS_GERADOR_APP ? null : <Text style={styles.chargeWarningText}>{fatura.cobranca_mensagem}</Text>
          ) : (
            <>
          <DownloadButton
            available={Boolean(fatura.pdf_unificada_url)}
            label={faturaSomenteAndrade ? "Fatura Andrade Energy" : "Fatura unificada Andrade Energy"}
            loading={documentoBaixando === `${faturaSomenteAndrade ? "fatura-andrade" : "fatura-unificada"}-${referenciaArquivo}.pdf`}
            onPress={() => baixarDocumento(fatura.pdf_unificada_url, `${faturaSomenteAndrade ? "fatura-andrade" : "fatura-unificada"}-${referenciaArquivo}.pdf`)}
          />
          {!pagaNaCemig ? <DownloadButton
            available
            label="Memória de cálculo"
            loading={documentoBaixando === `relatorio-calculo-${referenciaArquivo}.pdf`}
            onPress={() => void baixarRelatorioCalculo()}
          /> : null}
          {IS_GERADOR_APP && !paga && !pagaNaCemig ? <>
          <DownloadButton
            available={Boolean(fatura.pdf_boleto_url)}
            label="Boleto da fatura"
            loading={documentoBaixando === `boleto-${referenciaArquivo}.pdf`}
            onPress={() => void abrirBoleto()}
          />
          <TouchableOpacity
            accessibilityLabel="Copiar código PIX"
            activeOpacity={0.82}
            onPress={() => copiarPagamento(fatura.codigo_pix)}
            style={[styles.paymentCode, !fatura.codigo_pix && styles.downloadButtonUnavailable]}
          >
            <View style={styles.downloadIcon}>
              <Ionicons name="qr-code-outline" size={20} color={Colors.surface} />
            </View>
            <View style={styles.downloadContent}>
              <Text style={styles.downloadLabel}>PIX copia e cola</Text>
              <Text numberOfLines={1} style={styles.paymentCodeValue}>{fatura.codigo_pix || "PIX ainda não disponibilizado pelo Asaas"}</Text>
              {fatura.codigo_pix && fatura.pix_expira_em ? <Text style={styles.paymentCodeExpiry}>Válido até {formatarDataBrasileira(fatura.pix_expira_em)}</Text> : null}
            </View>
            <View style={styles.copyAction}>
              <Ionicons name="copy-outline" size={19} color={Colors.text} />
              <Text style={styles.copyText}>Copiar</Text>
            </View>
          </TouchableOpacity>
          </> : null}
            </>
          )}
        </View>

        {pagaNaCemig ? (IS_GERADOR_APP ? <Card style={styles.summaryCard}>
          <Text style={styles.summaryCaption}>{descricaoCobranca}</Text>
          <ComparisonRow label="Conta da concessionária" value={formatarMoeda(valorUnificado)} emphasis />
          <Text style={styles.payNote}>Não há cobrança da Andrade nesta conta. O cliente paga direto à concessionária, pelo Pix ou código de barras da conta original.</Text>
        </Card> : null) : <Card style={styles.summaryCard}>
          {IS_GERADOR_APP ? <>
          <Text style={styles.summaryCaption}>{descricaoCobranca}</Text>
          {cobrancaVencida ? <Text style={styles.summaryCaption}>Use o mesmo boleto enquanto estiver disponível para pagamento. Os juros e a multa registrados no Asaas serão apresentados pelo banco antes da confirmação. O valor desta fatura não inclui esses acréscimos.</Text> : null}
          </> : null}
          <View style={styles.noBenefitHighlight}>
            <Text style={styles.noBenefitLabel}>SEM O BENEFÍCIO ANDRADE ENERGY</Text>
            <Text style={styles.noBenefitValue}>{formatarMoeda(valorSemAndrade)}</Text>
          </View>
          <View style={styles.summaryDivider} />
          {faturaSomenteAndrade ? <>
            <ComparisonRow label="Nesta cobrança Andrade" value={formatarMoeda(valorUnificado)} emphasis />
            <ComparisonRow label="Conta da concessionária (separada)" value={formatarMoeda(valorCemigOriginal)} />
          </> : null}
          <ComparisonRow label={IS_GERADOR_APP ? faturaSomenteAndrade ? "Total do cliente nas duas faturas" : "Total cobrado do cliente neste mês" : faturaSomenteAndrade ? "Total do mês nas duas faturas" : "Você paga neste mês"} value={formatarMoeda(valorTotalDoMes)} emphasis />
          <ComparisonRow label={IS_GERADOR_APP ? "Economia real do cliente" : "Sua economia real"} value={formatarMoeda(economiaReal)} success />
          <View style={styles.discountPills}>
            <View style={styles.discountPill}><Text style={styles.discountPillLabel}>Desconto contratado</Text><Text style={styles.discountPillValue}>{descontoContratado.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%</Text></View>
            <View style={styles.discountPill}><Text style={styles.discountPillLabel}>Desconto final real</Text><Text style={styles.discountPillValue}>{descontoReal.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%</Text></View>
          </View>
        </Card>}

        {faturaSomenteAndrade ? <View style={styles.gd2Notice}><Ionicons name="warning-outline" size={22} color="#8A5A00" /><View style={styles.gd2Copy}><Text style={styles.gd2Title}>Atenção: pagamento separado</Text><Text style={styles.gd2Text}>Esta cobrança inclui somente a energia Andrade Energy. A fatura da CEMIG ou da concessionária vigente também precisa ser paga separadamente.</Text></View></View> : null}

        <Text style={styles.sectionTitle}>DEMONSTRATIVO DE ENERGIA</Text>
        <Card style={styles.energyStatementCard}>
          <Text style={styles.energyStatementCaption}>Leitura da competência {fatura.referencia ?? "atual"}</Text>
          <View style={styles.energyGrid}>
            <EnergyMetric icon="flash-outline" label="Consumo da UC" value={formatarEnergia(consumoKwh)} />
            <EnergyMetric icon="git-merge-outline" label="Energia consumida da usina" value={formatarEnergia(energiaCompensada)} />
            <EnergyMetric icon="sunny-outline" label="Energia injetada no mês" value={formatarEnergia(energiaInjetada)} />
            <EnergyMetric icon="battery-half-outline" label="Saldo atual de energia" value={formatarEnergia(saldoCreditos)} highlight />
          </View>
          <Text style={styles.energyStatementFootnote}>O saldo de energia é o informado na conta da concessionária e permanece disponível para compensação em competências futuras, conforme as regras vigentes.</Text>
        </Card>

        <Text style={styles.sectionTitle}>COMPOSIÇÃO DO VALOR</Text>
        <Card>
          {!pagaNaCemig ? <><ValueRow label={`Energia considerada (${formatarEnergia(energiaCobrada)})`} value="" />
          <Divider />
          <ValueRow label="Tarifa CEMIG por kWh" value={formatarMoeda(tarifaCemig)} />
          <Divider />
          <ValueRow label="Tarifa Andrade Energy por kWh" value={formatarMoeda(tarifaAndrade)} />
          <Divider /></> : null}
          {!faturaSomenteAndrade ? <><ValueRow label="Conta original da CEMIG" value={formatarMoeda(valorCemigOriginal)} /><Divider />{valorTotalAbsorvido > 0 ? <><ValueRow label="Custos assumidos pela usina" value={`− ${formatarMoeda(valorTotalAbsorvido)}`} /><Divider /><ValueRow label="Parcela CEMIG do cliente" value={formatarMoeda(valorCemigRepassado)} /><Divider /></> : null}</> : null}
          {!pagaNaCemig ? <><ValueRow label="Energia solar Andrade Energy" value={formatarMoeda(Number(fatura.valor_usina ?? fatura.valor_andrade ?? 0))} />
          <Divider /></> : null}
          <ValueRow label={tituloCobranca} value={formatarMoeda(valorUnificado)} emphasis />
        </Card>
        {!pagaNaCemig ? <Text style={styles.calculationHint}>{faturaSomenteAndrade ? "Cálculo: energia solar Andrade Energy. A conta da CEMIG é paga diretamente à concessionária." : valorTotalAbsorvido > 0 ? "Cálculo: conta CEMIG − custos assumidos pela usina + energia solar = total unificado." : "Cálculo: conta CEMIG + energia solar Andrade Energy = total unificado."} As tarifas por kWh mostram os valores usados nesta competência.</Text> : null}

        {valorTotalAbsorvido > 0 ? <Card><ValueRow label="Disponibilidade absorvida" value={formatarMoeda(valorAbsorvidoDisponibilidade)} /><Divider /><ValueRow label="Fio B absorvido" value={formatarMoeda(valorAbsorvidoFioB)} /></Card> : null}

        {possuiCustosGD2 && !pagaNaCemig ? <View style={styles.gd2Notice}><Ionicons name="information-circle-outline" size={21} color="#8A5A00" /><View style={styles.gd2Copy}><Text style={styles.gd2Title}>Entenda o desconto real na GD II</Text><Text style={styles.gd2Text}>Custos obrigatórios da rede e de disponibilidade continuam na conta da CEMIG. Por isso, o desconto final pode ser menor que o desconto contratado.</Text></View></View> : null}

        {IS_GERADOR_APP ? <>
        <Text style={styles.sectionTitle}>DADOS DA FATURA</Text>
        <Card>
          <DataRow icon="cash-outline" label="Valor" value={formatarMoeda(valorUnificado)} />
          <Divider />
          <DataRow icon="calendar-outline" label="Período" value={fatura.referencia || "Não informado"} />
          <Divider />
          <DataRow icon="calendar-number-outline" label="Vencimento" value={formatarDataBrasileira(fatura.vencimento)} />
        </Card>
        </> : null}
        {IS_GERADOR_APP ? (
          <TouchableOpacity
            accessibilityLabel="Excluir fatura"
            activeOpacity={0.82}
            disabled={excluindo}
            onPress={confirmarExclusao}
            style={[styles.deleteInvoiceButton, excluindo && styles.confirmButtonDisabled]}
          >
            {excluindo ? <ActivityIndicator color={Colors.danger} /> : <Ionicons name="trash-outline" size={19} color={Colors.danger} />}
            <Text style={styles.deleteInvoiceText}>{excluindo ? "Excluindo fatura..." : "Excluir fatura"}</Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

function DataRow({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }) {
  return (
    <View style={styles.dataRow}>
      <View style={styles.dataIcon}><Ionicons name={icon} size={18} color={Colors.surface} /></View>
      <View style={styles.dataContent}>
        <Text style={styles.dataLabel}>{label}</Text>
        <Text style={styles.dataValue}>{value}</Text>
      </View>
    </View>
  );
}

function ComparisonRow({ label, value, emphasis = false, success = false }: { label: string; value: string; emphasis?: boolean; success?: boolean }) {
  return (
    <View style={styles.comparisonRow}>
      <Text style={[styles.comparisonLabel, emphasis && styles.comparisonLabelEmphasis, success && styles.comparisonLabelSuccess]}>{label}</Text>
      <Text style={[styles.comparisonValue, emphasis && styles.comparisonValueEmphasis, success && styles.comparisonValueSuccess]}>{value}</Text>
    </View>
  );
}

function ValueRow({ label, value, emphasis = false }: { label: string; value: string; emphasis?: boolean }) {
  return (
    <View style={styles.valueRow}>
      <Text style={[styles.rowLabel, emphasis && styles.emphasisLabel]}>{label}</Text>
      <Text style={[styles.rowValue, emphasis && styles.emphasisValue]}>{value}</Text>
    </View>
  );
}

function EnergyMetric({ icon, label, value, highlight = false }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string; highlight?: boolean }) {
  return (
    <View style={[styles.energyMetric, highlight && styles.energyMetricHighlight]}>
      <Ionicons name={icon} size={18} color={highlight ? Colors.primary : Colors.subtitle} />
      <Text style={styles.energyMetricLabel}>{label}</Text>
      <Text style={[styles.energyMetricValue, highlight && styles.energyMetricValueHighlight]}>{value}</Text>
    </View>
  );
}

function DownloadButton({
  available,
  label,
  detail,
  loading,
  onPress,
}: {
  available: boolean;
  label: string;
  detail?: string;
  loading: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      accessibilityLabel={label}
      activeOpacity={0.82}
      disabled={loading}
      onPress={onPress}
      style={[styles.downloadButton, !available && styles.downloadButtonUnavailable]}
    >
      <View style={styles.downloadIcon}>
        <Ionicons
          name={loading ? "hourglass-outline" : available ? "download-outline" : "time-outline"}
          size={22}
          color={Colors.surface}
        />
      </View>
      <View style={styles.downloadContent}>
        <Text style={styles.downloadLabel}>
          {loading ? "Baixando PDF..." : label}
        </Text>
        {!available ? <Text style={styles.downloadStatus}>Em preparação</Text> : detail ? <Text style={styles.downloadStatus}>{detail}</Text> : null}
      </View>
      <Ionicons
        name="chevron-forward"
        size={20}
        color={Colors.text}
      />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  payHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: Spacing.sm },
  payDueDate: { marginTop: Spacing.xs, color: Colors.text, fontSize: Typography.body, fontWeight: "800" },
  payActions: { gap: Spacing.sm, marginTop: Spacing.md },
  payNote: { marginTop: Spacing.xs, color: Colors.subtitle, fontSize: Typography.small, lineHeight: 18 },
  content: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxl * 3,
  },
  stateContainer: {
    flex: 1,
    justifyContent: "center",
    padding: Spacing.lg,
  },
  heading: {
    marginBottom: Spacing.xl,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  title: {
    color: Colors.text,
    fontSize: Typography.card,
    fontWeight: "800",
  },
  headingValueRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: Spacing.sm, marginTop: Spacing.sm },
  headingValue: { color: Colors.text, fontSize: 26, fontWeight: "900" },
  headingDueDate: {
    marginTop: 3,
    color: Colors.subtitle,
    fontSize: Typography.small,
  },
  customerCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: Spacing.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: "#F8FBF9",
  },
  customerCardIcon: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: Radius.md,
    backgroundColor: Colors.primaryLight,
  },
  customerCardCopy: { flex: 1, marginLeft: Spacing.sm },
  customerCardLabel: { color: Colors.subtitle, fontSize: 12, fontWeight: "900", letterSpacing: 0.6 },
  customerCardName: { marginTop: 3, color: Colors.text, fontSize: Typography.small, fontWeight: "900" },
  customerCardText: { marginTop: 3, color: Colors.subtitle, fontSize: 12, lineHeight: 16 },
  customerCardUnit: { width: 82, alignItems: "flex-end", marginLeft: Spacing.sm },
  customerCardUnitValue: { marginTop: 3, color: Colors.primaryDark, fontSize: Typography.small, fontWeight: "900" },
  summaryCard: {
    marginBottom: Spacing.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: "#BFE7D6",
    borderRadius: Radius.lg,
    backgroundColor: "#F4FBF8",
  },
  summaryEyebrow: {
    color: Colors.primaryDark,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.8,
  },
  summaryValue: {
    marginTop: Spacing.xs,
    color: Colors.primaryDark,
    fontSize: 32,
    fontWeight: "900",
    letterSpacing: -0.8,
  },
  summaryCaption: {
    marginTop: 2,
    color: Colors.subtitle,
    fontSize: Typography.caption,
  },
  summaryDivider: {
    height: 1,
    marginVertical: Spacing.md,
    backgroundColor: "#CFE9DD",
  },
  comparisonRow: {
    minHeight: 33,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.sm,
  },
  comparisonLabel: {
    flex: 1,
    color: Colors.subtitle,
    fontSize: Typography.caption,
  },
  comparisonLabelEmphasis: {
    color: Colors.text,
    fontWeight: "800",
  },
  comparisonLabelSuccess: {
    color: Colors.primaryDark,
    fontWeight: "800",
  },
  comparisonValue: {
    color: Colors.text,
    fontSize: Typography.small,
    fontWeight: "800",
  },
  comparisonValueEmphasis: {
    color: Colors.primaryDark,
    fontSize: Typography.body,
    fontWeight: "900",
  },
  comparisonValueSuccess: {
    color: Colors.primary,
    fontSize: Typography.body,
    fontWeight: "900",
  },
  discountPills: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  discountPill: {
    flex: 1,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
  },
  discountPillLabel: {
    color: Colors.subtitle,
    fontSize: 12,
    fontWeight: "700",
  },
  discountPillValue: {
    marginTop: 2,
    color: Colors.primaryDark,
    fontSize: Typography.body,
    fontWeight: "900",
  },
  downloadActionsTop: {
    marginTop: -Spacing.sm,
    marginBottom: Spacing.lg,
  },
  regenerateButton: {
    minHeight: 44,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.primary,
    paddingHorizontal: Spacing.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
  },
  regenerateButtonText: {
    fontSize: Typography.caption,
    fontWeight: "800",
    color: Colors.primary,
  },
  confirmButton: {
    minHeight: 48,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    backgroundColor: Colors.primary,
  },
  confirmButtonDisabled: { opacity: 0.65 },
  confirmButtonText: { color: Colors.surface, fontSize: Typography.caption, fontWeight: "900" },
  noBenefitHighlight: {
    marginTop: Spacing.md,
    padding: Spacing.sm,
    borderWidth: 1,
    borderColor: "#B8D8CA",
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
  },
  noBenefitLabel: {
    color: Colors.subtitle,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.5,
  },
  noBenefitValue: {
    marginTop: 3,
    color: Colors.text,
    fontSize: Typography.card,
    fontWeight: "900",
  },
  energyStatementCard: {
    marginBottom: Spacing.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: "#F8FBF9",
  },
  energyStatementCaption: {
    marginBottom: Spacing.sm,
    color: Colors.subtitle,
    fontSize: Typography.caption,
  },
  energyGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    overflow: "hidden",
  },
  energyMetric: {
    width: "50%",
    minHeight: 98,
    padding: Spacing.sm,
    justifyContent: "flex-start",
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  energyMetricHighlight: {
    borderLeftWidth: 3,
    borderLeftColor: Colors.primary,
    backgroundColor: Colors.primaryLight,
  },
  energyMetricLabel: {
    marginTop: 6,
    minHeight: 28,
    color: Colors.subtitle,
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 16,
    textAlign: "center",
  },
  energyMetricValue: {
    marginTop: 6,
    color: Colors.text,
    fontSize: Typography.body,
    fontWeight: "900",
    lineHeight: 22,
    textAlign: "center",
  },
  energyMetricValueHighlight: {
    color: Colors.primaryDark,
    fontSize: Typography.card,
  },
  energyStatementFootnote: {
    marginTop: Spacing.sm,
    color: Colors.subtitle,
    fontSize: 12,
    lineHeight: 16,
  },
  gd2Notice: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginTop: Spacing.lg,
    padding: Spacing.md,
    borderRadius: Radius.md,
    backgroundColor: "#FFF7E8",
  },
  gd2Copy: {
    flex: 1,
  },
  gd2Title: {
    color: "#8A5A00",
    fontSize: Typography.small,
    fontWeight: "900",
  },
  gd2Text: {
    marginTop: 3,
    color: "#725B2D",
    fontSize: Typography.caption,
    lineHeight: 18,
  },
  hero: {
    position: "relative",
    overflow: "hidden",
    marginBottom: Spacing.xl,
    padding: Spacing.lg,
    borderRadius: Radius.xl,
    backgroundColor: Colors.secondary,
  },
  heroBackground: {
    borderRadius: Radius.xl,
  },
  heroOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(15, 23, 42, 0.56)",
  },
  heroHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  heroLabel: {
    color: "#CBD5E1",
    fontSize: Typography.caption,
  },
  heroValue: {
    marginTop: Spacing.md,
    color: Colors.surface,
    fontSize: 40,
    fontWeight: "800",
    letterSpacing: -1,
  },
  dueDate: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: Spacing.md,
  },
  dueDateText: {
    marginLeft: Spacing.xs,
    color: "#CBD5E1",
    fontSize: Typography.caption,
  },
  sectionTitle: {
    marginTop: Spacing.xl,
    marginBottom: Spacing.sm,
    color: Colors.text,
    fontSize: Typography.small,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  valueRow: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  rowLabel: {
    flex: 1,
    color: Colors.subtitle,
    fontSize: Typography.caption,
  },
  rowValue: {
    color: Colors.text,
    fontSize: Typography.body,
    fontWeight: "700",
  },
  calculationHint: {
    marginTop: Spacing.sm,
    color: Colors.subtitle,
    fontSize: Typography.caption,
    lineHeight: 18,
  },
  emphasisLabel: {
    color: Colors.text,
    fontWeight: "700",
  },
  emphasisValue: {
    color: Colors.primary,
    fontSize: Typography.card,
  },
  infoRow: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  infoLabel: {
    flex: 1,
    color: Colors.subtitle,
    fontSize: Typography.caption,
  },
  infoValue: {
    maxWidth: "48%",
    color: Colors.text,
    fontSize: Typography.caption,
    fontWeight: "700",
    textAlign: "right",
  },
  discountCard: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: Spacing.lg,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    backgroundColor: Colors.primaryLight,
  },
  discountIcon: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: Radius.round,
    backgroundColor: Colors.surface,
  },
  discountContent: {
    flex: 1,
    marginLeft: Spacing.sm,
  },
  discountLabel: {
    color: Colors.subtitle,
    fontSize: Typography.small,
  },
  discountValue: {
    marginTop: 3,
    color: Colors.text,
    fontSize: Typography.body,
    fontWeight: "800",
  },
  realDiscount: {
    alignItems: "flex-end",
  },
  realDiscountLabel: {
    color: Colors.primaryDark,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.7,
  },
  realDiscountValue: {
    marginTop: 3,
    color: Colors.primaryDark,
    fontSize: Typography.section,
    fontWeight: "800",
  },
  savingHint: {
    marginTop: Spacing.sm,
    color: Colors.subtitle,
    fontSize: Typography.small,
    lineHeight: 18,
  },
  downloadActions: {
    gap: Spacing.sm,
  },
  downloadButton: {
    minHeight: 62,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    backgroundColor: "#F2F8F4",
  },
  downloadButtonUnavailable: {
    opacity: 0.66,
  },
  paymentCode: {
    minHeight: 70,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    backgroundColor: "#F2F8F4",
  },
  chargeWarning: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.sm,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: "#E8C66B",
    borderRadius: Radius.md,
    backgroundColor: "#FFF8E1",
  },
  chargeWarningCopy: { flex: 1 },
  chargeWarningTitle: { color: "#7A4A00", fontSize: Typography.caption, fontWeight: "900" },
  chargeWarningText: { marginTop: 3, color: "#7A4A00", fontSize: Typography.small, lineHeight: 18 },
  paymentCodeValue: {
    marginTop: 3,
    color: Colors.subtitle,
    fontSize: Typography.small,
  },
  paymentCodeExpiry: {
    marginTop: 3,
    color: Colors.primary,
    fontSize: Typography.small,
    fontWeight: "700",
  },
  copyAction: {
    alignItems: "center",
  },
  copyText: {
    marginTop: 2,
    color: Colors.text,
    fontSize: 12,
    fontWeight: "700",
  },
  downloadIcon: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: Radius.md,
    backgroundColor: "#9CA3AF",
  },
  downloadContent: {
    flex: 1,
    marginHorizontal: Spacing.sm,
  },
  downloadLabel: {
    color: Colors.text,
    fontSize: Typography.caption,
    fontWeight: "800",
  },
  downloadLabelUnavailable: {
    color: Colors.text,
  },
  downloadStatus: {
    marginTop: 3,
    color: Colors.subtitle,
    fontSize: Typography.small,
  },
  downloadStatusUnavailable: {
    color: Colors.subtitle,
  },
  dataRow: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
  },
  dataIcon: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: Radius.md,
    backgroundColor: "#9CA3AF",
  },
  dataContent: {
    flex: 1,
    marginLeft: Spacing.sm,
  },
  dataLabel: {
    color: Colors.subtitle,
    fontSize: Typography.small,
  },
  dataValue: {
    marginTop: 2,
    color: Colors.text,
    fontSize: Typography.caption,
    fontWeight: "800",
  },
  deleteInvoiceButton: {
    minHeight: 48,
    marginTop: Spacing.xl,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    borderWidth: 1,
    borderColor: Colors.danger,
    borderRadius: Radius.md,
    backgroundColor: "#FFF5F5",
  },
  deleteInvoiceText: {
    color: Colors.danger,
    fontSize: Typography.caption,
    fontWeight: "900",
  },
});
