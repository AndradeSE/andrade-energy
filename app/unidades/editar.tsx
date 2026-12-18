import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";

import ChoiceField from "../../components/cadastro/ChoiceField";





import { configurarAutoleitura } from "../../services/clientes.service";
import FormField from "../../components/cadastro/FormField";
import RealDiscountInfo from "../../components/cadastro/RealDiscountInfo";
import UsinaSelector from "../../components/cadastro/UsinaSelector";
import { AppHeader, Button, Card, ElasticScrollView as ScrollView, Loading, Screen } from "../../components/ui";
import { IS_GERADOR_APP } from "../../config/appVariant";
import { useAuth } from "../../contexts/AuthContext";
import { buscarCliente, buscarUnidade, listarFaturasAnexadasCliente } from "../../services/clientes.service";
import { buscarFaturasCliente } from "../../services/faturas.service";
import { alocarUnidade, consultarAlocacao, listarUsinas } from "../../services/usinas.service";
import { prepararRevisaoDaUnidade } from "../../services/contratos.service";
import { Colors, Radius, Spacing, Typography } from "../../theme";

type Modalidade = "INJECAO" | "COMPENSACAO";
type FormatoFatura = "UNIFICADA" | "SOMENTE_ANDRADE";
type RepasseGD2 = "REPASSAR" | "ABSORVER";

function textoDoParametro(valor: string | string[] | undefined) {
  return Array.isArray(valor) ? String(valor[0] ?? "") : String(valor ?? "");
}

function eUuid(valor: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(valor);
}

function valorNumerico(valor: unknown) {
  const texto = String(valor ?? "").trim();
  if (!texto) return 0;
  const normalizado = texto.includes(",")
    ? texto.replace(/\./g, "").replace(",", ".")
    : texto;
  const numero = Number(normalizado);
  return Number.isFinite(numero) ? numero : 0;
}

function producaoParaAlocacao(usina: any) {
  const historico = valorNumerico(usina?.producao_media_12_meses);
  return historico > 0
    ? historico
    : Math.max(0, valorNumerico(usina?.geracao_media));
}

function textoProducao(usina: any) {
  const possuiHistorico = valorNumerico(usina?.producao_media_12_meses) > 0;
  const origem = possuiHistorico
    ? "Média de produção em 12 meses"
    : "Produção média cadastrada";
  return origem + ": " + producaoParaAlocacao(usina).toLocaleString("pt-BR", {
    maximumFractionDigits: 1,
  }) + " kWh/mês";
}

function percentualPelaMedia(
  usina: any,
  consumo: string,
  modalidade: Modalidade
) {
  const producao = producaoParaAlocacao(usina);
  const media = valorNumerico(consumo);
  return producao > 0 && media > 0
    ? String(Math.min(100, media / producao * 100).toFixed(2)).replace(".", ",")
    : "";
}

export default function EditarAlocacaoUnidade() {
  const { usinaSelecionada: usinaDoAmbiente, selecionarUsina } = useAuth();
  const {
    id: unidadeIdImportada,
    numero,
    clienteId,
    consumoMedio: consumoMedioImportado,
    usinaId: usinaIdImportada,
    modalidade: modalidadeImportada,
    desconto: descontoImportado,
    dadosFatura: dadosFaturaParam,
    revisaoContrato,
    somenteAutoleitura,
  } = useLocalSearchParams<{
    id?: string;
    numero: string;
    clienteId: string;
    consumoMedio?: string;
    usinaId?: string;
    modalidade?: Modalidade;
    desconto?: string;
    dadosFatura?: string;
    revisaoContrato?: string;
    somenteAutoleitura?: string;
  }>();
  const [usinas, setUsinas] = useState<any[]>([]); const [usinaId, setUsinaId] = useState("");
  const [modalidade, setModalidade] = useState<Modalidade>("COMPENSACAO"); const [percentual, setPercentual] = useState("");
  const [percentualEditado, setPercentualEditado] = useState(false);
  const [zona, setZona] = useState<"" | "RURAL" | "URBANA">("");
  const [autoleituraAtiva, setAutoleituraAtiva] = useState(true);
  const [salvandoAutoleitura, setSalvandoAutoleitura] = useState(false);
  const [planoContrato, setPlanoContrato] = useState("COM_FIDELIDADE");
  const [descontoPersonalizado, setDescontoPersonalizado] = useState(false);
  const [metaDescontoReal,setMetaDescontoReal] = useState("");
  const [faturaComMeta,setFaturaComMeta] = useState<{meta:number;aplicado:number;real:number}>();
  const [desconto, setDesconto] = useState("40"); const [consumoMedio, setConsumoMedio] = useState("0");
  const [formatoFatura, setFormatoFatura] = useState<FormatoFatura>("UNIFICADA");
  const [repasseDisponibilidadeGD1, setRepasseDisponibilidadeGD1] = useState<RepasseGD2>("REPASSAR");
  const [repasseDisponibilidadeGD2, setRepasseDisponibilidadeGD2] = useState<RepasseGD2>("REPASSAR");
  const [repasseFioBGD2, setRepasseFioBGD2] = useState<RepasseGD2>("REPASSAR");
  const [dadosFatura, setDadosFatura] = useState<Record<string, any> | null>(null);
  const [clienteIdResolvido, setClienteIdResolvido] = useState("");
  const [loading, setLoading] = useState(true); const [salvando, setSalvando] = useState(false);
  const [erroCadastro, setErroCadastro] = useState("");
  const [tentativaCadastro, setTentativaCadastro] = useState(0);
  const [saldoAlocacao, setSaldoAlocacao] = useState<number | null>(null);
  const [trocandoUsina, setTrocandoUsina] = useState(false);

  const numeroDaUc = textoDoParametro(numero).replace(/\D/g, "");
  const clienteIdRecebido = textoDoParametro(clienteId);
  const unidadeIdRecebida = textoDoParametro(unidadeIdImportada);
  const atualizacaoContratual = textoDoParametro(revisaoContrato) === "1";

  useEffect(() => {
    let ativa = true;

    async function carregar() {
      setLoading(true);
      setErroCadastro("");
      try {
        // A UC é carregada pelo backend, que usa a chave de serviço e os
        // vínculos reais. Assim a tela não depende de policy RLS do cliente.
        const consultaUnidade = eUuid(unidadeIdRecebida)
          ? buscarUnidade(unidadeIdRecebida)
          : Promise.resolve(null);
        if (somenteAutoleitura === "1") {
          const unidade = await consultaUnidade;
          if (!unidade || unidade.tipo === "GERADORA") throw new Error("UC indisponível para autoleitura.");
          if (!ativa) return;
          setUsinaId(String(unidade.usina_id ?? ""));
          setAutoleituraAtiva(unidade.autoleitura_rural_ativa === true);
          setZona(unidade.zona_localizacao === "RURAL" || unidade.zona_localizacao === "URBANA" ? unidade.zona_localizacao : "");
          return;
        }
        const [lista, unidade, faturas] = await Promise.all([
          listarUsinas(),
          consultaUnidade,
          numeroDaUc ? buscarFaturasCliente(numeroDaUc).catch(() => []) : Promise.resolve([]),
        ]);
        const uc = unidade;
        if (eUuid(unidadeIdRecebida) && !uc) throw new Error("Não foi possível recuperar o cadastro atual da UC. Tente novamente antes de editar.");
        const idCliente = eUuid(clienteIdRecebido)
          ? clienteIdRecebido
          : eUuid(String(uc?.cliente_id ?? ""))
            ? String(uc.cliente_id)
            : "";
        // Os dados do cliente são apenas um fallback para cadastros antigos.
        // Uma falha nessa consulta não pode impedir a seleção das usinas nem
        // ser apresentada incorretamente como erro ao carregar o parque.
        const cliente = idCliente ? await buscarCliente(idCliente).catch(() => null) : null;
        const anexos = idCliente ? await listarFaturasAnexadasCliente(idCliente).catch(() => []) : [];
        if (!ativa) return;

        const c = cliente;
        const usinaPreferida = usinaIdImportada || uc?.usina_id || c?.usina_id || "";
        const porChave = new Map<string, any>();

        for (const usina of lista ?? []) {
          const chave = String(usina.numero_instalacao ?? usina.nome)
            .replace(/\W/g, "")
            .toLowerCase();
          if (!porChave.has(chave) || usina.id === usinaPreferida) {
            porChave.set(chave, usina);
          }
        }

        const listaUsinas = [...porChave.values()];
        const modalidadeFinal = String(
          modalidadeImportada ||
          uc?.modalidade_faturamento ||
          c?.modalidade_faturamento ||
          "COMPENSACAO"
        ).toUpperCase() as Modalidade;
        const mediaImportada = valorNumerico(consumoMedioImportado);
        const mediaFinal = mediaImportada > 0
          ? mediaImportada
          : valorNumerico(uc?.consumo_medio_kwh ?? c?.consumo_medio_kwh);
        const usinaSelecionada = listaUsinas.find((item) => item.id === usinaPreferida);
        const percentualSalvo = modalidadeFinal === "INJECAO"
          ? uc?.percentual_rateio
          : uc?.percentual_rateio ?? c?.percentual_rateio;
        const veioDaFatura = mediaImportada > 0 || Boolean(usinaIdImportada) || Boolean(modalidadeImportada);

        setUsinas(listaUsinas);
        setClienteIdResolvido(idCliente);
        setUsinaId(usinaPreferida);
        setModalidade(modalidadeFinal);
        if (uc) setAutoleituraAtiva(uc.autoleitura_rural_ativa === true);
        setZona(uc?.zona_localizacao === "RURAL" || uc?.zona_localizacao === "URBANA" ? uc.zona_localizacao : "");
        setPlanoContrato(uc?.plano_contrato ?? "COM_FIDELIDADE");
        setDescontoPersonalizado(true);
        setDesconto(String(descontoImportado ?? uc?.desconto_percentual ?? c?.desconto_percentual ?? 40));
        setMetaDescontoReal(String(uc?.meta_desconto_real_percentual ?? ""));
        setFormatoFatura(uc?.fatura_somente_andrade ? "SOMENTE_ANDRADE" : "UNIFICADA");
        setRepasseDisponibilidadeGD1((uc?.repassar_disponibilidade_gd1 ?? Number(uc?.percentual_repasse_disponibilidade ?? 100) > 0) ? "REPASSAR" : "ABSORVER");
        setRepasseDisponibilidadeGD2((uc?.repassar_disponibilidade_gd2 ?? Number(uc?.percentual_repasse_disponibilidade ?? 100) > 0) ? "REPASSAR" : "ABSORVER");
        setRepasseFioBGD2((uc?.repassar_diferenca_fio_b_gd2 ?? true) ? "REPASSAR" : "ABSORVER");
        const anexoDaUc = anexos.find((item) => String(item?.dadosFatura?.uc ?? item?.dadosFatura?.numero_instalacao ?? "").replace(/\D/g, "") === numeroDaUc);
        // A conta original preserva SCEE, tarifa GD II e disponibilidade.
        // Esses dados são indispensáveis para a projeção responder ao Fio B.
        const faturaBase = parseDadosFatura(dadosFaturaParam) ?? anexoDaUc?.dadosFatura ?? faturas[0] ?? null;
        setDadosFatura(faturaBase);
        const faturaCalculada = faturas.find(item => item.meta_desconto_real_percentual != null
          && item.desconto_contratado_percentual != null && item.desconto_real_percentual != null
          && !["RASCUNHO","CANCELADO","CANCELADA","ERRO","PROCESSANDO"].includes(String(item.status).toUpperCase()));
        setFaturaComMeta(faturaCalculada ? {
          meta: Number(faturaCalculada.meta_desconto_real_percentual),
          aplicado: Number(faturaCalculada.desconto_contratado_percentual),
          real: Number(faturaCalculada.desconto_real_percentual),
        } : undefined);
        setConsumoMedio(mediaFinal > 0 ? String(Math.round(mediaFinal)) : "");
        const alocacaoExistente = percentualSalvo == null ? "" : String(percentualSalvo);
        const sugestao = modalidadeFinal === "COMPENSACAO" && veioDaFatura
          ? percentualPelaMedia(usinaSelecionada, String(mediaFinal), modalidadeFinal)
          : "";
        setPercentual(sugestao || alocacaoExistente);
        setPercentualEditado(!sugestao && valorNumerico(alocacaoExistente) > 0);
      } catch (erro: any) {
        if (!ativa) return;
        setErroCadastro("Não foi possível carregar os dados atuais da UC. Tente novamente; nenhuma configuração foi alterada.");
      } finally {
        if (ativa) setLoading(false);
      }
    }

    void carregar();
    return () => { ativa = false; };
  }, [clienteIdRecebido, consumoMedioImportado, dadosFaturaParam, descontoImportado, modalidadeImportada, numeroDaUc, unidadeIdRecebida, usinaIdImportada, tentativaCadastro, somenteAutoleitura]);

  useEffect(() => {
    let ativo = true;
    setSaldoAlocacao(null);
    if (usinaId && somenteAutoleitura !== "1") consultarAlocacao(usinaId, unidadeIdRecebida).then((saldo) => {
      if (ativo) setSaldoAlocacao(saldo.disponivel);
    }).catch(() => { if (ativo) setSaldoAlocacao(null); });
    return () => { ativo = false; };
  }, [usinaId, unidadeIdRecebida, somenteAutoleitura]);

  async function salvar() {
    const rateio = valorNumerico(percentual); const descontoNumero = valorNumerico(desconto); const media = Math.max(0, valorNumerico(consumoMedio));
    if (!clienteIdResolvido) return Alert.alert("Vincule a UC a um cliente", "Esta UC ainda não tem um cliente vinculado. Volte ao cadastro da unidade, escolha o cliente e salve antes de fazer a alocação.");
    if (!usinaId) return Alert.alert("Escolha a usina", "Selecione a usina que fornecerá energia para esta UC.");
    if (!percentual.trim() || rateio <= 0 || rateio > 100) return Alert.alert("Percentual inválido", modalidade === "INJECAO" ? "O gerador deve informar o percentual de injeção entre 0,01% e 100%." : "Informe um percentual entre 0,01% e 100%.");
    if (saldoAlocacao !== null && rateio > saldoAlocacao + 0.000001) return Alert.alert("Usina cheia", `Restam ${saldoAlocacao.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}% para esta UC. Deseja trocar de usina?`, [
      { text: "Manter usina", style: "cancel" },
      { text: "Trocar usina", onPress: () => setTrocandoUsina(true) },
    ]);
    if (!Number.isFinite(descontoNumero) || descontoNumero < 0 || descontoNumero > 100) return Alert.alert("Desconto inválido", "Informe um desconto entre 0% e 100%.");
    try { setSalvando(true);
      await alocarUnidade(usinaId, { ...(zona ? { zona_localizacao: zona, autoleitura_rural_ativa: zona === "RURAL" && autoleituraAtiva } : {}), planoContrato, clienteId: clienteIdResolvido, numero: numeroDaUc, modalidade, percentual: rateio, desconto: descontoNumero, metaDescontoReal: metaDescontoReal.trim() ? Number(metaDescontoReal.replace(",", ".")) : null, consumoMedio: media, percentualRepasseDisponibilidade: repasseDisponibilidadeGD2 === "REPASSAR" ? 100 : 0, repassarCustoDisponibilidadeGD1: repasseDisponibilidadeGD1 === "REPASSAR", repassarCustoDisponibilidadeGD2: repasseDisponibilidadeGD2 === "REPASSAR", repassarDiferencaFioBGD2: repasseFioBGD2 === "REPASSAR", tipoGd: tipoGdEfetivo, faturaSomenteAndrade: formatoFatura === "SOMENTE_ANDRADE", calcularAutomaticamente: !percentualEditado, revisaoContrato: atualizacaoContratual });
      if (usinaId !== usinaDoAmbiente?.id && usinaSelecionada) await selecionarUsina(usinaSelecionada);
      // Esta tela pode ter sido aberta a partir de uma UC ou da criação por
      // fatura. O destino único evita ficar preso na tela anterior e exigir
      // um segundo toque para voltar à lista atualizada.
      if (atualizacaoContratual) {
        await prepararRevisaoDaUnidade(unidadeIdRecebida);
        router.replace({ pathname: "/unidades/contrato", params: { id: unidadeIdRecebida, numero: numeroDaUc, clienteId: clienteIdResolvido, descontoPadrao: String(descontoNumero), revisao: "1", revisaoToken: String(Date.now()) } });
      } else router.replace("/unidades");
    } catch (erro: any) {
      const mensagem = erro?.response?.data?.message ?? erro?.message ?? "Tente novamente.";
      if (/usina cheia|restam .*%/i.test(mensagem)) Alert.alert("Usina cheia", mensagem, [
        { text: "Manter usina", style: "cancel" },
        { text: "Trocar usina", onPress: () => setTrocandoUsina(true) },
      ]);
      else Alert.alert("Não foi possível alocar", mensagem);
    } finally { setSalvando(false); }
  }

  const gdParaPlano = String(usinas.find(item => item.id === usinaId)?.tipo_gd ?? "").toUpperCase();
  useEffect(() => {
    if (planoContrato === "SEM_FIDELIDADE" && !descontoPersonalizado && ["GD1", "GD2"].includes(gdParaPlano)) {
      setDesconto(gdParaPlano === "GD2" ? "30" : "20");
    }
  }, [planoContrato, descontoPersonalizado, gdParaPlano]);

  if (loading) return <Screen>{IS_GERADOR_APP ? <AppHeader variant="subpage" title="Editar unidade" subtitle="Alocação e faturamento" contextTitle="Unidade consumidora" contextSubtitle="Carregando cadastro" icon="flash-outline" /> : null}<Loading /></Screen>;
  if (erroCadastro) return <Screen><AppHeader title="Editar unidade" subtitle="Alocação e faturamento" contextTitle="Unidade consumidora" contextSubtitle="Cadastro indisponível" /><Card><Text>{erroCadastro}</Text><Button title="Tentar novamente" onPress={() => setTentativaCadastro(v => v + 1)} /></Card></Screen>;

  const usinaSelecionada = usinas.find((usina) => usina.id === usinaId);
  const usinaGd2 = String(usinaSelecionada?.tipo_gd ?? "").toUpperCase() === "GD2";
  const tipoGdEfetivo = String(usinaSelecionada?.tipo_gd ?? "").toUpperCase();
  const semProducaoParaSugestao =
    modalidade === "COMPENSACAO" &&
    valorNumerico(consumoMedio) > 0 &&
    producaoParaAlocacao(usinaSelecionada) <= 0;

  return (
    <Screen>
      {IS_GERADOR_APP ? (
        <AppHeader
          variant="subpage"
          title="Editar unidade"
          subtitle="Alocação e faturamento"
          contextTitle={"UC " + numeroDaUc}
          contextSubtitle="Alocação e faturamento"
          icon="flash-outline"
        />
      ) : null}
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.eyebrow}>UNIDADE CONSUMIDORA</Text>
        <View style={styles.titleRow}>
          <Text style={styles.title}>Configurar unidade</Text>
          <View style={styles.unitChip}>
            <Text numberOfLines={1} style={styles.unitChipText}>UC {numeroDaUc}</Text>
          </View>
        </View>
        <Text style={styles.subtitle}>
          {somenteAutoleitura === "1" ? "Configure a autoleitura do medidor desta UC." : "Defina a usina, a média de consumo e o percentual desta UC."}
        </Text>
        {somenteAutoleitura === "1" ? <>
            <ChoiceField label="Localização da UC" value={zona} onChange={(valor) => {
              setZona(valor);
            }} options={[{ label: "Rural", value: "RURAL" }, { label: "Urbana", value: "URBANA" }]} disabled={salvandoAutoleitura} />
            {zona === "RURAL" ? <><ChoiceField label="Autoleitura desta UC" value={autoleituraAtiva ? "ATIVA" : "DESATIVADA"} onChange={valor => setAutoleituraAtiva(valor === "ATIVA")} options={[{ label: "Desativada", value: "DESATIVADA" }, { label: "Ativada", value: "ATIVA" }]} disabled={salvandoAutoleitura || salvando} /><Text style={styles.subtitle}>A configuração vale somente para esta UC. Desativar impede novos registros de autoleitura nesta unidade, sem alterar as demais UCs rurais da usina. O histórico é mantido.</Text></> : null}

            <Button title={salvandoAutoleitura ? "Salvando..." : "Salvar configuração da UC"} disabled={!zona || salvandoAutoleitura} onPress={async () => {
              if (!zona || salvandoAutoleitura) return;
              setSalvandoAutoleitura(true);
              try {
                await configurarAutoleitura(unidadeIdRecebida, zona, zona === "RURAL" && autoleituraAtiva);
                Alert.alert(
                  "Configuração da UC salva!",
                  zona === "RURAL"
                    ? autoleituraAtiva ? "Autoleitura ativada nesta UC. Com a unidade ativa, o cliente poderá informar a leitura no app." : "Autoleitura desativada somente nesta UC. As demais unidades da usina mantêm suas configurações."
                    : "A unidade foi cadastrada como urbana.",
                );
              } catch {
                Alert.alert("Não foi possível salvar a configuração de autoleitura");
              } finally {
                setSalvandoAutoleitura(false);
              }
            }} />
        </> : null}
        {somenteAutoleitura !== "1" ? <>
        {atualizacaoContratual ? <Text style={styles.warning}>Atualização contratual iniciada. Revise as condições, salve e gere a nova minuta para assinatura.</Text> : null}
        <Card>
          <View style={styles.sectionHeading}><Text style={styles.sectionEyebrow}>USINA GERADORA</Text></View>
          <Text style={styles.hint}>Usina vinculada: {usinaSelecionada?.nome ?? "Não informada"}</Text>
          {trocandoUsina || !usinaId ? <UsinaSelector
            usinas={usinas}
            value={usinaId}
            onChange={(idDaUsina) => {
              const novaUsina = usinas.find((usina) => usina.id === idDaUsina);
              setUsinaId(idDaUsina);
              if (!percentualEditado) setPercentual(percentualPelaMedia(novaUsina, consumoMedio, modalidade));
            }}
            label="Escolha a usina"
            detail={textoProducao}
          /> : null}

            <ChoiceField label="Localização da UC" value={zona} onChange={(valor) => {
              setZona(valor);
            }} options={[{ label: "Rural", value: "RURAL" }, { label: "Urbana", value: "URBANA" }]} disabled={salvandoAutoleitura} />
            {zona === "RURAL" ? <><ChoiceField label="Autoleitura desta UC" value={autoleituraAtiva ? "ATIVA" : "DESATIVADA"} onChange={valor => setAutoleituraAtiva(valor === "ATIVA")} options={[{ label: "Desativada", value: "DESATIVADA" }, { label: "Ativada", value: "ATIVA" }]} disabled={salvandoAutoleitura || salvando} /><Text style={styles.subtitle}>A configuração vale somente para esta UC. Desativar impede novos registros de autoleitura nesta unidade, sem alterar as demais UCs rurais da usina. O histórico é mantido.</Text></> : null}

          <ChoiceField
            label="Modalidade"
            value={modalidade}
            onChange={(novaModalidade) => {
              setModalidade(novaModalidade);
              setPercentual(percentualPelaMedia(usinaSelecionada, consumoMedio, novaModalidade));
            }}
            options={[
              { label: "Por injeção", value: "INJECAO" },
              { label: "Por compensação", value: "COMPENSACAO" },
            ]}
          />
          <FormField
            label="Média de consumo em 12 meses (kWh)"
            value={consumoMedio}
            onChangeText={(valor) => {
              const limpa = valor.replace(/[^\d,.]/g, "");
              setConsumoMedio(limpa);
              if (!percentualEditado) setPercentual(percentualPelaMedia(usinaSelecionada, limpa, modalidade));
            }}
            keyboardType="decimal-pad"
          />
          <FormField
            label={modalidade === "INJECAO" ? "Percentual de injeção (%) *" : "Percentual alocado (%)"}
            value={percentual}
            onChangeText={(valor) => { setPercentualEditado(true); setPercentual(valor.replace(/[^\d,.]/g, "")); }}
            keyboardType="decimal-pad"
          />
          <Text style={styles.hint}>{producaoParaAlocacao(usinaSelecionada) > 0 ? `Energia estimada para esta UC: aproximadamente ${(producaoParaAlocacao(usinaSelecionada) * valorNumerico(percentual) / 100).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} kWh/mês (${percentual || "0"}% da produção média da usina).` : "Informe a produção média da usina para estimar os kWh mensais desta porcentagem."}</Text>
          <Text style={styles.hint}>{saldoAlocacao === null ? "Consultando saldo da usina..." : `Disponível para esta UC: ${saldoAlocacao.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`}</Text>
          <Text style={styles.hint}>
            {modalidade === "INJECAO"
              ? "A sugestão usa o consumo médio dividido pela produção média da usina, sem margem adicional. Você pode editar."
              : "Para compensação, a sugestão é calculada pela média de consumo desta UC dividida pela produção média disponível da usina. Você pode editar."}
          </Text>
          {!clienteIdResolvido ? (
            <Text style={styles.warning}>
              Esta UC ainda não está vinculada a um cliente. Escolha o cliente no cadastro da unidade antes de salvar a alocação.
            </Text>
          ) : null}
          {semProducaoParaSugestao ? (
            <Text style={styles.warning}>
              Ainda não há produção média cadastrada para esta usina. Informe a geração média da usina ou ajuste o percentual manualmente.
            </Text>
          ) : null}
          <ChoiceField label="Plano do contrato" value={planoContrato} onChange={(valor) => { setPlanoContrato(valor); setDescontoPersonalizado(false); }} options={[{ label: "Com fidelidade", value: "COM_FIDELIDADE" }, { label: "Sem fidelidade", value: "SEM_FIDELIDADE" }]} />
        {planoContrato === "SEM_FIDELIDADE" ? <Text>Prazo indeterminado, sem multa por saída antecipada e aviso prévio de 90 dias.</Text> : null}
        {tipoGdEfetivo !== "GD2" ? <FormField
            label="Desconto contratado (%)"
            value={desconto}
            onChangeText={(valor) => { setDescontoPersonalizado(true); setDesconto(valor.replace(/[^\d,.]/g, "")); }}
            keyboardType="decimal-pad"
          /> : null}
          <ChoiceField
            label="Formato da cobrança"
            value={formatoFatura}
            onChange={(valor) => setFormatoFatura(valor as FormatoFatura)}
            options={[
              { label: "Fatura Unificada Andrade Energy", value: "UNIFICADA" },
              { label: "Somente Andrade Energy", value: "SOMENTE_ANDRADE" },
            ]}
          />
          <>
            <Text style={styles.hint}>{tipoGdEfetivo ? `Modalidade identificada: ${tipoGdEfetivo === "GD2" ? "GD II" : tipoGdEfetivo === "MISTA" ? "GD I + GD II" : "GD I"}${usinaGd2 ? ", definida automaticamente pela usina selecionada" : ""}.` : "Modalidade GD ainda não identificada. As configurações continuam disponíveis; a projeção ficará em 0% até chegar uma leitura GD."}</Text>
            {(!tipoGdEfetivo || tipoGdEfetivo === "GD1") ? <ChoiceField
              label="GD I: custo de disponibilidade recalculado"
              value={repasseDisponibilidadeGD1}
              onChange={(valor) => setRepasseDisponibilidadeGD1(valor as RepasseGD2)}
              options={[{ label: "Repassar ao cliente", value: "REPASSAR" }, { label: "Absorver pela Andrade", value: "ABSORVER" }]}
            /> : null}
            {!tipoGdEfetivo ? <>
            <ChoiceField
              label="GD II: custo de disponibilidade recalculado"
              value={repasseDisponibilidadeGD2}
              onChange={(valor) => setRepasseDisponibilidadeGD2(valor as RepasseGD2)}
              options={[{ label: "Repassar ao cliente", value: "REPASSAR" }, { label: "Absorver pela Andrade", value: "ABSORVER" }]}
            />
            <ChoiceField
              label="GD II: diferença do Fio B"
              value={repasseFioBGD2}
              onChange={(valor) => setRepasseFioBGD2(valor as RepasseGD2)}
              options={[{ label: "Repassar ao cliente", value: "REPASSAR" }, { label: "Absorver pela Andrade", value: "ABSORVER" }]}
            />
            </> : null}
            <Text style={styles.hint}>{formatoFatura === "SOMENTE_ANDRADE"
              ? "Mesmo com documentos separados, a projeção considera também o valor pago diretamente à concessionária."
              : "Os demais encargos continuam na conta da concessionária."}
            </Text>
            {tipoGdEfetivo === "GD2" ? <>
              <FormField label="Desconto real (%)" value={metaDescontoReal} onChangeText={valor=>setMetaDescontoReal(valor.replace(/[^\d,.]/g,""))} keyboardType="decimal-pad" placeholder="Ex.: 20" />
              <Text style={styles.hint}>Informe a economia oferecida ao cliente. O app calcula o desconto a aplicar com os dados da fatura GD II.</Text>
              {IS_GERADOR_APP && faturaComMeta && metaDescontoReal.trim()
                && Number(metaDescontoReal.replace(",", ".")) === faturaComMeta.meta
                ? <Text style={styles.hint}>Na última fatura, foi aplicado um desconto de {faturaComMeta.aplicado.toLocaleString("pt-BR", {maximumFractionDigits:2})}% sobre a energia. O desconto real obtido foi de {faturaComMeta.real.toLocaleString("pt-BR", {maximumFractionDigits:4})}%.</Text>
                : null}
            </> : <RealDiscountInfo
              descontoPercentual={desconto}
              tipoGd={tipoGdEfetivo}
              modalidadeFaturamento={modalidade}
              consumoProjetado={consumoMedio}
              energiaInjetadaProjetada={modalidade === "INJECAO"
                ? producaoParaAlocacao(usinaSelecionada) * valorNumerico(percentual) / 100
                : 0}
              faturaSomenteAndrade={formatoFatura === "SOMENTE_ANDRADE"}
              dadosFatura={dadosFatura}
              projetarConsumoIntegral
              tarifaSceeReferencia={valorNumerico(usinaSelecionada?.tarifa_scee_referencia)}
              tarifaGd2Referencia={valorNumerico(usinaSelecionada?.tarifa_gd2_referencia)}
              historicoTarifasGd2={Array.isArray(usinaSelecionada?.historico_tarifas_gd2) ? usinaSelecionada.historico_tarifas_gd2 : []}
              disponibilidadeGd1={repasseDisponibilidadeGD1}
              disponibilidadeGd2={repasseDisponibilidadeGD2}
              fioBGd2={repasseFioBGD2}
            />}
          </>
          <Button
            disabled={salvando || !clienteIdResolvido || (tipoGdEfetivo === "GD2" && !metaDescontoReal.trim())}
            title={salvando ? "Salvando..." : atualizacaoContratual ? "Salvar e preparar revisão" : clienteIdResolvido ? "Salvar alocação da UC" : "Vincule um cliente para alocar"}
            onPress={salvar}
          />
        </Card>
        </> : null}
      </ScrollView>
    </Screen>
  );
}

function parseDadosFatura(valor?: string) {
  try { return valor ? JSON.parse(valor) : null; }
  catch { return null; }
}


const styles = StyleSheet.create({
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxl },
  eyebrow: { color: Colors.primary, fontSize: Typography.small, fontWeight: "800", letterSpacing: 1.1 },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: Spacing.sm, marginTop: Spacing.xs },
  title: { flex: 1, color: Colors.text, fontSize: Typography.title, fontWeight: "900" },
  unitChip: { maxWidth: "46%", paddingHorizontal: Spacing.sm, paddingVertical: 6, borderRadius: Radius.round, backgroundColor: Colors.primaryLight },
  unitChipText: { color: Colors.primaryDark, fontSize: Typography.caption, fontWeight: "800" },
  subtitle: { marginTop: Spacing.xs, marginBottom: Spacing.lg, color: Colors.subtitle },
  sectionHeading: { marginBottom: Spacing.sm },
  sectionEyebrow: { marginBottom: 3, color: Colors.subtitle, fontSize: 12, fontWeight: "800", letterSpacing: 0.8 },
  label: { marginBottom: Spacing.xs, color: Colors.text, fontWeight: "700" },
  hint: { marginTop: -Spacing.sm, marginBottom: Spacing.md, color: Colors.subtitle, fontSize: Typography.small, lineHeight: 18 },
  warning: { marginTop: -Spacing.sm, marginBottom: Spacing.md, padding: Spacing.sm, borderRadius: Radius.md, color: "#92400E", fontSize: Typography.small, lineHeight: 18, backgroundColor: "#FEF3C7" },
});
