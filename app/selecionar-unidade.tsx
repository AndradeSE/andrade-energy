import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";
import { loadSelectionList, selectionListKey } from "../services/selection-list";

import { Alert, BackHandler, Image, Linking, Modal, RefreshControl, StatusBar, StyleSheet, Text, View } from "react-native";
import { Pressable, TextInput, TouchableOpacity } from "../components/assistant/AssistantNativeControls";

import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import CadastroActions from "../components/cadastro/CadastroActions";
import ImportarProducaoPdfButton from "../components/usinas/ImportarProducaoPdfButton";
import PlantWeatherCover from "../components/usinas/PlantWeatherCover";
import { textoLegivel } from "../utils/textoLegado";
import {
  ElasticFlatList as FlatList,
  EmptyState,
  Loading,
} from "../components/ui";

import {
  UnidadeConsumidora,
  UsinaSelecionada,
  useAuth,
} from "../contexts/AuthContext";
import { useEmpresa } from "../contexts/EmpresaContext";

import { nomearMinhaUnidade } from "../services/clientes.service";

import {
  Colors,
  Radius,
  Spacing,
  Typography,
} from "../theme";
import { IS_GERADOR_APP } from "../config/appVariant";
import PortalBrandLogo from "../components/brand/PortalBrandLogo";
import { preloadNavigationData } from "../services/navigation-preload.service";

export default function SelecionarUnidade() {
  const queryClient = useQueryClient();
  const { empresa } = useEmpresa();
  const corPrincipal = empresa.cor_primaria || "#00583D";
  const {
    usuario,
    selecionarUnidade,
    selecionarUsina,
    logout,
  } = useAuth();

  // A experiência é definida pelo aplicativo aberto, não pelo perfil da conta.
  // Assim, um proprietário pode consultar as próprias UCs no app Consumidor.
  const gestor = IS_GERADOR_APP;
  const listKey = selectionListKey(gestor, usuario?.id, usuario?.empresa_id);
  const cachedItems = queryClient.getQueryData<any[]>(listKey);

  const [itens, setItens] =
    useState<
      (
        | UnidadeConsumidora
        | UsinaSelecionada
      )[]
    >(cachedItems ?? []);

  const [loading, setLoading] =
    useState(!cachedItems);
  const itemsRef = useRef(itens);
  itemsRef.current = itens;

  const [erro, setErro] =
    useState(false);

  const [atualizando, setAtualizando] =
    useState(false);

  const [busca, setBusca] =
    useState("");

  const [
    menuAberto,
    setMenuAberto,
  ] = useState(false);

  const [unidadeNomeando, setUnidadeNomeando] = useState<UnidadeConsumidora | null>(null);
  const [apelido, setApelido] = useState("");
  const [salvandoApelido, setSalvandoApelido] = useState(false);

  const insets =
    useSafeAreaInsets();

  /*
   * ========================================================
   * CARREGAR UNIDADES / USINAS
   * ========================================================
   */

  const carregar =
    useCallback(async (mostrarLoading = true) => {
      if (mostrarLoading && !itemsRef.current.length) setLoading(true);
      setErro(false);

      try {
        const items = await queryClient.fetchQuery({ queryKey: selectionListKey(gestor, usuario?.id, usuario?.empresa_id), queryFn: () => loadSelectionList(gestor), staleTime: mostrarLoading ? 60000 : 0 });
        setItens(items);
      } catch (error) {
        console.log(
          gestor
            ? "Erro ao carregar usinas:"
            : "Erro ao carregar unidades:",
          error
        );
        setErro(true);
      } finally {
        if (mostrarLoading) setLoading(false);
      }
    }, [
      gestor,
      usuario?.cpf,
      empresa.id,
      usuario?.id,
      usuario?.empresa_id,
      queryClient,
    ]);

  /*
   * Recarrega sempre que a tela
   * recebe foco.
   */
  useFocusEffect(
    useCallback(() => {
      void carregar();
      if (!gestor) return;
      const subscription = BackHandler.addEventListener("hardwareBackPress", () => true);
      return () => subscription.remove();
    }, [carregar, gestor])
  );

  async function atualizarPagina() {
    setAtualizando(true);
    try {
      await carregar(false);
    } finally {
      setAtualizando(false);
    }
  }

  async function salvarApelido() {
    if (!unidadeNomeando?.id || salvandoApelido) return;
    setSalvandoApelido(true);
    try {
      const atualizada = await nomearMinhaUnidade(unidadeNomeando.id, apelido);
      setItens((atuais) => atuais.map((item) => item.id === unidadeNomeando.id ? { ...item, apelido: atualizada.apelido } : item));
      setUnidadeNomeando(null);
    } catch (error: any) {
      Alert.alert("Não foi possível salvar", error?.response?.data?.message ?? "Tente novamente.");
    } finally {
      setSalvandoApelido(false);
    }
  }

  async function personalizarFundoUsina(usina: UsinaSelecionada) {
    try {
      const resultado = await DocumentPicker.getDocumentAsync({ type: "image/*", copyToCacheDirectory: true, multiple: false });
      if (resultado.canceled || !resultado.assets?.[0]?.uri) return;
      const extensao = resultado.assets[0].name?.split(".").pop()?.replace(/[^a-zA-Z0-9]/g, "") || "jpg";
      const destino = `${FileSystem.documentDirectory}card-usina-${usina.id}.${extensao}`;
      await FileSystem.copyAsync({ from: resultado.assets[0].uri, to: destino });
      await AsyncStorage.setItem(`foto-card-usina:${usina.id}`, destino);
      setItens((atuais) => atuais.map((item) => item.id === usina.id ? { ...item, foto_card_local: destino } : item));
    } catch {
      Alert.alert("Não foi possível alterar o fundo", "Escolha outra imagem e tente novamente.");
    }
  }

  async function personalizarFundo(unidade: UnidadeConsumidora) {
    const resultado = await DocumentPicker.getDocumentAsync({ type: "image/*", copyToCacheDirectory: true, multiple: false });
    if (resultado.canceled || !resultado.assets?.[0]?.uri) return;
    try {
      const extensao = resultado.assets[0].name?.split(".").pop()?.replace(/[^a-zA-Z0-9]/g, "") || "jpg";
      const destino = `${FileSystem.documentDirectory}card-uc-${unidade.id}.${extensao}`;
      await FileSystem.copyAsync({ from: resultado.assets[0].uri, to: destino });
      await AsyncStorage.setItem(`foto-card-uc:${unidade.id}`, destino);
      setItens((atuais) => atuais.map((item) => item.id === unidade.id ? { ...item, foto_card_local: destino } : item));
    } catch {
      Alert.alert("Não foi possível alterar o fundo", "Escolha outra imagem e tente novamente.");
    }
  }

  /*
   * ========================================================
   * SELECIONAR UNIDADE CONSUMIDORA
   * ========================================================
   */

  async function escolher(
    unidade: UnidadeConsumidora
  ) {
    try {
      const acesso = unidade as UnidadeConsumidora & { liberado?: boolean; contratoId?: string | null };
      if (acesso.liberado === false && !acesso.contratoId) {
        Alert.alert(
          "Contrato em preparação",
          "Esta UC já foi cadastrada, mas ainda precisa ter o contrato próprio gerado e enviado pelo gerador.",
        );
        return;
      }
      /*
       * IMPORTANTE:
       *
       * Esperamos o contexto salvar
       * a unidade antes de navegar.
       */
      await selecionarUnidade(
        unidade
      );
      if (usuario) {
        await preloadNavigationData(queryClient, false, usuario, unidade, null);
      }

      if (acesso.liberado === false && acesso.contratoId) {
        router.replace("/(tabs)/contrato");
        return;
      }

      console.log(
        "ENTRANDO NA UNIDADE:",
        unidade.numero
      );

      // Abra sempre a Home da UC. Navegar apenas para o contêiner das abas
      // preservava a última aba ativa e podia devolver o consumidor à tela
      // de contrato mesmo quando não havia bloqueio de assinatura.
      router.replace(
        "/"
      );
    } catch (error) {
      console.log(
        "Erro ao entrar na unidade:",
        error
      );

      Alert.alert(
        "Não foi possível acessar",
        "Não foi possível selecionar esta unidade. Tente novamente."
      );
    }
  }

  /*
   * ========================================================
   * SELECIONAR USINA
   * ========================================================
   */

  async function escolherUsina(
    usina: UsinaSelecionada
  ) {
    try {
      await selecionarUsina(
        usina
      );
      if (usuario) {
        await preloadNavigationData(queryClient, true, usuario, null, usina);
      }

      console.log(
        "ENTRANDO NA USINA:",
        usina.nome
      );

      router.replace(
        "/(tabs)"
      );
    } catch (error) {
      console.log(
        "Erro ao entrar na usina:",
        error
      );

      Alert.alert(
        "Não foi possível acessar",
        "Não foi possível selecionar esta usina. Tente novamente."
      );
    }
  }

  /*
   * ========================================================
   * LOADING
   * ========================================================
   */

  if (loading) {
    return <Loading label={gestor ? "Carregando usinas" : "Carregando unidades consumidoras"} />;
  }

  /*
   * ========================================================
   * FILTRO
   * ========================================================
   */

  const termo =
    busca
      .trim()
      .toLocaleLowerCase(
        "pt-BR"
      );

  const itensFiltrados =
    itens.filter(
      (item) =>
        Object.values(
          item
        ).some(
          (valor) =>
            String(
              valor ?? ""
            )
              .toLocaleLowerCase(
                "pt-BR"
              )
              .includes(
                termo
              )
        )
    );

  /*
   * ========================================================
   * TELA
   * ========================================================
   */

  return (
    <SafeAreaView
      edges={[
        "left",
        "right",
        "bottom",
      ]}
      style={
        styles.screen
      }
    >
      <StatusBar
        backgroundColor="#F7F9F7"
        barStyle="dark-content"
      />

      <LinearGradient
        colors={["#F7F9F7", "#F7F9F7"]}
        start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.85 }}
        style={[styles.header, { paddingTop: insets.top + Spacing.sm }]}
      >
        <View style={[styles.headerTop, gestor && styles.headerTopGerador]}>
          <TouchableOpacity accessibilityLabel="Opções da conta" onPress={() => setMenuAberto(true)} style={[styles.menuButton, gestor && styles.menuButtonGerador]}>
            <Ionicons name="menu" size={27} color="#042F26" />
          </TouchableOpacity>
          <View pointerEvents={gestor ? "none" : "auto"} style={[styles.logoBox, gestor && styles.logoBoxGerador]}>
            <PortalBrandLogo height={44} light={false} width={158} />
          </View>
          {gestor && usuario?.perfil === "ADMIN" ? (
            <TouchableOpacity
              accessibilityLabel="Trocar ambiente"
              accessibilityHint="Abre a escolha entre os ambientes do aplicativo"
              onPress={() => router.replace("/admin/escolher-area" as any)}
              style={styles.environmentButton}
            >
              <View style={styles.environmentButtonCircle}>
                <Ionicons name="grid-outline" size={23} color={corPrincipal} />
              </View>
              <Text style={styles.environmentButtonLabel}>Trocar ambiente</Text>
            </TouchableOpacity>
          ) : null}
        </View>
        <Text numberOfLines={2} style={styles.welcome}>Olá, {textoLegivel(usuario?.nome?.trim()) || "bem-vindo"}</Text>
      </LinearGradient>

      <FlatList
        contentContainerStyle={
          styles.content
        }
        data={
          itensFiltrados
        }
        keyExtractor={(
          item
        ) =>
          String(
            item.id
          )
        }
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={atualizando} onRefresh={atualizarPagina} />}
        ListHeaderComponent={
          <>
            {/* TÍTULO */}

            <View
              style={
                styles.intro
              }
            >
              <Text
                style={
                  styles.title
                }
              >
                {gestor
                  ? "Escolha uma usina"
                  : "Escolha sua unidade consumidora"}
              </Text>
            </View>

            {/* BUSCA */}

            <View
              style={
                styles.actions
              }
            >
              <View
                style={
                  styles.search
                }
              >
                <Ionicons
                  name="search-outline"
                  size={20}
                  color={
                    Colors.subtitle
                  }
                />

                <TextInput
                  accessibilityLabel={`Buscar ${
                    gestor
                      ? "usina"
                      : "unidade"
                  }`}
                  onChangeText={
                    setBusca
                  }
                  placeholder={
                    gestor
                      ? "Buscar por nome ou instalação"
                      : "Buscar por UC, titular ou endereço"
                  }
                  placeholderTextColor={
                    Colors.subtitle
                  }
                  style={
                    styles.searchInput
                  }
                  value={
                    busca
                  }
                />

                {busca ? (
                  <TouchableOpacity
                    accessibilityLabel="Limpar busca"
                    hitSlop={10}
                    onPress={() =>
                      setBusca(
                        ""
                      )
                    }
                  >
                    <Ionicons
                      name="close-circle"
                      size={20}
                      color={
                        Colors.subtitle
                      }
                    />
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          </>
        }
        ListEmptyComponent={
          <EmptyState
            icon={
              erro
                ? "alert-circle-outline"
                : gestor
                  ? "sunny-outline"
                  : "home-outline"
            }
            title={
              erro
                ? `Não foi possível carregar ${
                    gestor
                      ? "as usinas"
                      : "as unidades"
                  }`
                : busca
                  ? "Nenhum resultado encontrado"
                  : `Nenhuma ${
                      gestor
                        ? "usina"
                        : "unidade"
                    } vinculada`
            }
            subtitle={
              erro
                ? "Confira sua conexão e tente entrar novamente."
                : busca
                  ? "Altere os termos da busca e tente novamente."
                  : gestor
                    ? "Use as opções abaixo para adicionar uma usina."
                    : "As unidades são localizadas pelo CPF da sua conta."
            }
          />
        }
        renderItem={({
          item,
        }) => {
          const usina =
            gestor
              ? (item as UsinaSelecionada)
              : null;

          const unidade =
            !gestor
              ? (item as UnidadeConsumidora)
              : null;
          const contratoLiberado = unidade?.liberado === true;
          const unidadeInativa = unidade?.status === "INATIVA";

          if (gestor && usina) {
            const inativa = usina.status === "INATIVA";
            const energiaCompetencia = Math.max(0, Number(usina.fechamento_atual?.energia_gerada ?? 0));
            const producaoMedia = Math.max(0, Number(usina.producao_media_12_meses ?? usina.geracao_media ?? 0));
            const geracaoTotal = Math.max(energiaCompetencia, Number(usina.geracao_total ?? 0));
            const autonomia = usina.capacidade_livre == null ? null : Math.max(0, Math.min(100, Number(usina.capacidade_livre)));
            const energia = (valor: number) => `${valor.toLocaleString("pt-BR", { maximumFractionDigits: 0 })} kWh`;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Acessar usina ${usina.nome}`}
                onPress={() => void escolherUsina(usina)}
                style={({ pressed }) => [styles.plantCard, pressed && styles.plantPressed]}
              >
                <PlantWeatherCover usinaId={usina.id} photoUri={usina.foto_card_local} source={require("../assets/images/login-solar-header.png")}>
                    <View style={styles.plantCoverTop}><View style={styles.plantLiveBadge}><View style={[styles.plantLiveDot, inativa && styles.plantLiveDotInactive]} /><Text style={styles.plantLiveText}>{inativa ? "INATIVA" : "EM OPERAÇÃO"}</Text></View><TouchableOpacity accessibilityRole="button" accessibilityLabel={`Personalizar fundo da usina ${usina.nome}`} hitSlop={8} onPress={(event) => { event.stopPropagation(); void personalizarFundoUsina(usina); }} style={styles.unitPhotoButton}><Ionicons name="image-outline" size={18} color="#FFF" /></TouchableOpacity></View>
                    <View style={styles.plantGeneration}><Text style={styles.plantGenerationLabel}>GERAÇÃO NESTA COMPETÊNCIA</Text><Text style={styles.plantGenerationValue}>{energia(energiaCompetencia)}</Text></View>
                    <View style={styles.plantCoverMetrics}><View style={styles.plantCoverMetric}><Text style={styles.plantCoverMetricLabel}>MÉDIA MENSAL</Text><Text style={styles.plantCoverMetricValue}>{energia(producaoMedia)}</Text></View><View style={styles.plantCoverDivider} /><View style={styles.plantCoverMetric}><Text style={styles.plantCoverMetricLabel}>ACUMULADA</Text><Text style={styles.plantCoverMetricValue}>{energia(geracaoTotal)}</Text></View></View>
                </PlantWeatherCover>
                <View style={styles.plantBody}>
                  <View style={styles.plantHeading}>
                    <View style={styles.plantIcon}>
                      <Image resizeMode="contain" source={require("../assets/images/android-icon-gerador-safe.png")} style={styles.plantAppIcon} />
                    </View>
                    <View style={styles.plantIdentity}>
                      <Text numberOfLines={2} style={styles.plantName}>{usina.nome}</Text>
                      <View style={styles.plantStatusRow}>
                        <View style={[styles.plantStatusPill, inativa && styles.plantStatusPillInactive]}>
                          <View style={[styles.plantStatusDot, inativa && styles.plantInactive]} />
                          <Text style={[styles.plantStatusText, inativa && styles.plantStatusTextInactive]}>{inativa ? "Inativa" : usina.status === "ATIVA" ? "Ativa" : "Cadastrada"}</Text>
                        </View>
                        {usina.distribuidora ? <Text numberOfLines={1} style={styles.plantUtility}>{usina.distribuidora}</Text> : null}
                      </View>
                    </View>
                  </View>
                  <View style={styles.plantTiles}>
                    <View style={styles.plantTile}>
                      <Ionicons name="people-outline" size={17} color={corPrincipal} />
                      <Text style={styles.plantTileValue}>{Number((usina as any).quantidade_clientes ?? 0)}</Text>
                      <Text style={styles.plantTileLabel}>{Number((usina as any).quantidade_clientes ?? 0) === 1 ? "cliente" : "clientes"}</Text>
                    </View>
                    <View style={styles.plantTile}>
                      <Ionicons name="battery-half-outline" size={17} color={corPrincipal} />
                      <Text style={styles.plantTileValue}>{autonomia === null ? "—" : `${autonomia.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`}</Text>
                      <Text style={styles.plantTileLabel}>capacidade livre</Text>
                    </View>
                    {usina.numero_instalacao ? (
                      <View style={styles.plantTile}>
                        <Ionicons name="flash-outline" size={17} color={corPrincipal} />
                        <Text adjustsFontSizeToFit numberOfLines={1} style={styles.plantTileValue}>{usina.numero_instalacao}</Text>
                        <Text style={styles.plantTileLabel}>instalação</Text>
                      </View>
                    ) : null}
                  </View>
                  {usina.endereco ? (
                    <View style={styles.plantDetail}>
                      <Ionicons name="location-outline" size={16} color="#577268" />
                      <Text numberOfLines={2} style={styles.plantDetailText}>{usina.endereco}</Text>
                    </View>
                  ) : null}
                  <View style={styles.plantFooter}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Editar dados da usina ${usina.nome}`}
                      onPress={(event) => {
                        event.stopPropagation();
                        router.push({ pathname: "/usinas/editar", params: { id: usina.id } });
                      }}
                      style={styles.plantEditButton}
                    >
                      <Ionicons name="create-outline" size={18} color={corPrincipal} />
                      <Text style={[styles.plantEditText, { color: corPrincipal }]}>Editar</Text>
                    </Pressable>
                    <View style={[styles.plantPrimary, { backgroundColor: corPrincipal }]}>
                      <Text style={styles.plantPrimaryText}>Acessar gestão</Text>
                      <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                    </View>
                  </View>
                </View>
              </Pressable>
            );
          }

          const titulo =
            gestor
              ? usina!.nome
              : String(unidade!.apelido ?? "").trim() || `UC ${unidade!.numero}`;

          const detalhe =
            gestor
              ? usina!
                  .numero_instalacao
                ? `Instalação ${usina!.numero_instalacao}`
                : usina!
                      .endereco ||
                    usina!
                      .distribuidora ||
                    "Usina solar"
              : unidade!
                    .titular ||
                unidade!
                  .endereco ||
                unidade!
                  .distribuidora ||
                "CEMIG";

          return (
            <TouchableOpacity
              accessibilityLabel={`Selecionar ${
                gestor
                  ? "usina"
                  : "unidade"
              } ${titulo}`}
              activeOpacity={
                0.84
              }
              onPress={() => {
                if (
                  gestor &&
                  usina
                ) {
                  escolherUsina(
                    usina
                  );

                  return;
                }

                if (
                  unidade
                ) {
                  escolher(
                    unidade
                  );
                }
              }}
            >
              <View
                style={
                  styles.unitCard
                }
              >
                <PlantWeatherCover unidadeId={unidade!.id} photoUri={unidade?.foto_card_local} source={require("../assets/images/login-solar-header.png")}>
                  <View style={styles.unitCoverContent}>
                    <View style={styles.unitCoverTop}>
                      <View style={styles.unitLiveBadge}><View style={styles.unitLiveDot} /><Text style={styles.unitLiveText}>{unidadeInativa ? "INATIVA" : contratoLiberado ? "ATIVA" : "AGUARDANDO CONTRATO"}</Text></View>
                      <TouchableOpacity accessibilityLabel={`Personalizar fundo da UC ${unidade!.numero}`} hitSlop={8} onPress={(event) => { event.stopPropagation(); void personalizarFundo(unidade!); }} style={styles.unitPhotoButton}><Ionicons name="image-outline" size={18} color="#FFF" /></TouchableOpacity>
                    </View>
                    <View style={styles.unitCoverIdentity}>
                      <Text style={styles.unitCoverEyebrow}>MINHA UNIDADE</Text>
                      <Text numberOfLines={1} style={styles.unitCoverTitle}>{unidade!.apelido || `UC ${unidade!.numero}`}</Text>
                    </View>
                    <View style={styles.unitCoverMetrics}>
                      <View style={styles.unitCoverMetric}><Text style={styles.unitCoverMetricLabel}>MODALIDADE</Text><Text style={styles.unitCoverMetricValue}>{unidade!.modalidade_faturamento === "INJECAO" ? "INJEÇÃO" : "COMPENSAÇÃO"}</Text></View>
                      <View style={styles.unitCoverDivider} />
                      <View style={styles.unitCoverMetric}><Text style={styles.unitCoverMetricLabel}>DESCONTO</Text><Text style={styles.unitCoverMetricValue}>{Number(unidade!.desconto_percentual ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%</Text></View>
                    </View>
                  </View>
                </PlantWeatherCover>
                <View style={styles.unitBody}>
                <View
                  style={
                    styles.unitTop
                  }
                >
                  <View
                    style={
                      styles.unitInfo
                    }
                  >
                    <Text
                      style={
                        styles.unitLabel
                      }
                    >
                      NÚMERO DA UC
                    </Text>

                    <Text
                      style={
                        styles.unitNumber
                      }
                    >
                      {unidade!.numero}
                    </Text>
                    {unidade!.numero_medidor ? <Text style={styles.unitNumber}>Medidor {unidade!.numero_medidor}</Text> : null}
                  </View>

                  <View
                    style={[styles.activeBadge, !contratoLiberado && styles.pendingBadge]}
                  >
                    <Text
                      style={
                        styles.activeText
                      }
                    >
                      {unidadeInativa ? "Inativa" : contratoLiberado ? "Contrato vigente" : "Contrato pendente"}
                    </Text>
                  </View>
                </View>

                <View style={styles.unitFacts}>
                  <View style={styles.unitFact}>
                    <Text style={styles.holderLabel}>TITULAR DA FATURA</Text>
                    <Text numberOfLines={1} style={styles.holder}>{unidade!.titular || usuario?.nome}</Text>
                  </View>
                  <View style={styles.unitFact}>
                    <Text style={styles.holderLabel}>CONCESSIONÁRIA</Text>
                    <Text numberOfLines={1} style={styles.holder}>{unidade!.distribuidora || "Não informada"}</Text>
                  </View>
                </View>

                {!gestor ? <Text style={styles.unitAddress}>Consumo médio mensal: {Number(unidade!.consumo_medio_kwh ?? 0) > 0 ? `${Number(unidade!.consumo_medio_kwh).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} kWh` : "Não informado"}</Text> : null}
                {!gestor &&
                unidade!
                  .endereco ? (
                  <Text
                    style={
                      styles.unitAddress
                    }
                  >
                    {
                      unidade!
                        .endereco
                    }
                  </Text>
                ) : null}

                <View style={styles.unitActionsRow}>
                  {unidade?.autoleitura_rural_ativa && unidade.status === "ATIVA" ? (
                    <TouchableOpacity onPress={(event) => {
                      event.stopPropagation();
                      router.push({ pathname: "/autoleitura", params: { id: unidade.id, numero: unidade.numero } });
                    }} style={styles.renameButton}>
                      <Text style={styles.renameText}>Informar leitura do medidor</Text>
                    </TouchableOpacity>
                  ) : null}
                  <TouchableOpacity accessibilityLabel={`Nomear UC ${unidade!.numero}`} hitSlop={8} onPress={(event) => { event.stopPropagation(); setUnidadeNomeando(unidade!); setApelido(String(unidade!.apelido ?? "")); }} style={styles.renameButton}><Ionicons name="pencil-outline" size={17} color={Colors.primary} /><Text style={styles.renameText}>{unidade!.apelido ? "Alterar nome" : "Dar um nome"}</Text></TouchableOpacity>
                  <View style={styles.openHint}>
                    <Text style={styles.openText}>Acessar</Text>
                    <Ionicons name="arrow-forward" size={17} color="#FFFFFF" />
                  </View>
                </View>
                </View>
              </View>
            </TouchableOpacity>
          );
        }}
        ListFooterComponent={
          <View>
            {gestor ? (
              <View style={styles.generatorActions}>
                <Text style={styles.generatorActionsTitle}>Adicionar nova usina</Text>
                <CadastroActions tipo="USINA" />
              </View>
            ) : null}
            {gestor && itens.length > 0 ? (
              <View style={styles.generatorActions}>
                <Text style={styles.generatorActionsTitle}>Produção da usina</Text>
                <ImportarProducaoPdfButton onSuccess={() => carregar(false)} />
              </View>
            ) : null}
            {!gestor ? (
              <View
                style={
                  styles.cpfNotice
                }
              >
                <Ionicons
                  name="shield-checkmark-outline"
                  size={19}
                  color={
                    Colors.primary
                  }
                />

                <Text
                  style={
                    styles.cpfNoticeText
                  }
                >
                  As unidades são localizadas automaticamente pelo CPF da sua conta.
                </Text>
              </View>
            ) : null}

            <TouchableOpacity
              onPress={
                logout
              }
              style={
                styles.logout
              }
            >
              <Ionicons
                name="log-out-outline"
                size={19}
                color={
                  Colors.subtitle
                }
              />

              <Text
                style={
                  styles.logoutText
                }
              >
                Sair da conta
              </Text>
            </TouchableOpacity>
          </View>
        }
      />

      <Modal animationType="fade" transparent visible={Boolean(unidadeNomeando)} onRequestClose={() => setUnidadeNomeando(null)}>
        <Pressable style={styles.backdrop} onPress={() => setUnidadeNomeando(null)}>
          <Pressable style={styles.renameDialog} onPress={(event) => event.stopPropagation()}>
            <View style={styles.renameIcon}><Ionicons name="home-outline" size={24} color={Colors.primary} /></View>
            <Text style={styles.renameTitle}>Nomear esta unidade</Text>
            <Text style={styles.renameSubtitle}>Use um nome fácil de reconhecer. O número oficial da UC continuará visível.</Text>
            <TextInput autoFocus maxLength={40} value={apelido} onChangeText={setApelido} placeholder="Ex.: Casa, Loja ou Escritório" placeholderTextColor={Colors.subtitle} style={styles.renameInput} />
            <View style={styles.renameActions}><TouchableOpacity disabled={salvandoApelido} onPress={() => setUnidadeNomeando(null)}><Text style={styles.renameCancel}>Cancelar</Text></TouchableOpacity><TouchableOpacity disabled={salvandoApelido} onPress={() => void salvarApelido()} style={styles.renameSave}><Text style={styles.renameSaveText}>{salvandoApelido ? "Salvando..." : "Salvar nome"}</Text></TouchableOpacity></View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* MENU */}

      <Modal
        animationType="fade"
        transparent
        visible={
          menuAberto
        }
        onRequestClose={() =>
          setMenuAberto(
            false
          )
        }
      >
        <Pressable
          style={
            styles.backdrop
          }
          onPress={() =>
            setMenuAberto(
              false
            )
          }
        >
          <Pressable
            style={[
              styles.drawer,
              {
                paddingTop:
                  insets.top,
              },
            ]}
            onPress={(
              event
            ) =>
              event.stopPropagation()
            }
          >
            <View
              style={
                styles.drawerHeader
              }
            >
              <View
                style={
                  styles.drawerAvatar
                }
              >
                <Ionicons
                  name="person"
                  size={22}
                  color={
                    Colors.surface
                  }
                />
              </View>

              <View
                style={
                  styles.drawerUser
                }
              >
                <Text
                  numberOfLines={
                    1
                  }
                  style={
                    styles.drawerName
                  }
                >
                  {usuario?.nome}
                </Text>

                <Text
                  numberOfLines={
                    1
                  }
                  style={
                    styles.drawerEmail
                  }
                >
                  {usuario?.email}
                </Text>
              </View>

              <TouchableOpacity
                accessibilityLabel="Fechar menu"
                onPress={() =>
                  setMenuAberto(
                    false
                  )
                }
              >
                <Ionicons
                  name="close"
                  size={25}
                  color={
                    Colors.surface
                  }
                />
              </TouchableOpacity>
            </View>

            <View
              style={
                styles.drawerAccent
              }
            />

            <View
              style={
                styles.drawerGroup
              }
            >
              <DrawerItem
                icon="person-outline"
                label="Gerenciar conta"
                onPress={() =>
                  Alert.alert(
                    "Sua conta",
                    `${usuario?.nome}\n${usuario?.email}`
                  )
                }
              />

              {!gestor ? (
                <DrawerItem
                  icon="business-outline"
                  label="Trocar gerador"
                  onPress={() => {
                    setMenuAberto(false);
                    router.replace("/selecionar-gerador" as any);
                  }}
                />
              ) : null}

              <DrawerItem
                icon="document-text-outline"
                label="Meus contratos"
                onPress={() =>
                  Alert.alert(
                    "Escolha necessária",
                    `Selecione ${
                      gestor
                        ? "uma usina"
                        : "uma unidade"
                    } para consultar os contratos.`
                  )
                }
              />

              <DrawerItem
                icon="shield-checkmark-outline"
                label="Política de privacidade"
                onPress={() => void Linking.openURL("https://www.andradeenergy.com.br/privacidade")}
              />

              <DrawerItem
                icon="help-circle-outline"
                label="Ajuda e suporte"
                onPress={() =>
                  Alert.alert(
                    "Ajuda",
                    "Entre em contato com a equipe Andrade Energy para receber atendimento."
                  )
                }
              />
            </View>

            <View
              style={
                styles.drawerGroup
              }
            >
              <DrawerItem
                danger
                icon="log-out-outline"
                label="Sair da conta"
                onPress={() =>
                  Alert.alert(
                    "Sair",
                    "Deseja encerrar sua sessão?",
                    [
                      {
                        text:
                          "Cancelar",
                        style:
                          "cancel",
                      },
                      {
                        text:
                          "Sair",
                        style:
                          "destructive",
                        onPress:
                          logout,
                      },
                    ]
                  )
                }
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

function DrawerItem({
  icon,
  label,
  onPress,
  danger = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <TouchableOpacity
      onPress={
        onPress
      }
      style={
        styles.drawerItem
      }
    >
      <View
        style={[
          styles.drawerItemIcon,
          danger &&
            styles.drawerItemIconDanger,
        ]}
      >
        <Ionicons
          name={
            icon
          }
          size={19}
          color={
            danger
              ? Colors.danger
              : Colors.primary
          }
        />
      </View>

      <Text
        style={[
          styles.drawerItemText,
          danger &&
            styles.drawerItemTextDanger,
        ]}
      >
        {label}
      </Text>

      <Ionicons
        name="chevron-forward"
        size={17}
        color={
          Colors.subtitle
        }
      />
    </TouchableOpacity>
  );
}

const styles =
  StyleSheet.create({
    plantCard: {
      marginBottom: 16, padding: 0, overflow: "hidden", borderRadius: 22,
      backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#D4E5DC",
      shadowColor: "#163F30", shadowOpacity: 0.07, shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 }, elevation: 2,
    },
    plantCover: { height: 210, justifyContent: "flex-end" },
    plantCoverImage: { borderTopLeftRadius: 22, borderTopRightRadius: 22 },
    plantCoverShade: { flex: 1, justifyContent: "space-between", padding: Spacing.md },
    plantCoverTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    plantLiveBadge: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 9, paddingVertical: 5, borderRadius: Radius.round, backgroundColor: "rgba(2,32,23,.62)" },
    plantLiveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#38E184" },
    plantLiveDotInactive: { backgroundColor: "#FBBF24" },
    plantLiveText: { color: "#FFF", fontSize: 12, fontWeight: "900", letterSpacing: .8 },
    plantGeneration: { alignItems: "center" },
    plantGenerationLabel: { color: "rgba(255,255,255,.76)", fontSize: 12, fontWeight: "900", letterSpacing: .8 },
    plantGenerationValue: { marginTop: 4, color: "#FFF", fontSize: 32, fontWeight: "900", textShadowColor: "rgba(0,0,0,.35)", textShadowRadius: 4 },
    plantCoverMetrics: { flexDirection: "row", alignItems: "center", paddingTop: Spacing.sm, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,.28)" },
    plantCoverMetric: { flex: 1, alignItems: "center" },
    plantCoverMetricLabel: { color: "rgba(255,255,255,.68)", fontSize: 12, fontWeight: "800" },
    plantCoverMetricValue: { marginTop: 3, color: "#FFF", fontSize: Typography.small, fontWeight: "900" },
    plantCoverDivider: { width: 1, height: 28, backgroundColor: "rgba(255,255,255,.3)" },
    plantBody: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16 },
    plantPressed: { opacity: 0.85, backgroundColor: "#F1F8F4" },
    plantHeading: { flexDirection: "row", alignItems: "center", gap: 12 },
    plantIcon: { width: 52, height: 52, overflow: "hidden", borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E3EEE8" },
    plantAppIcon: { width: 62, height: 62 },
    plantIdentity: { flex: 1, minWidth: 0 },
    plantName: { color: "#042F26", fontSize: 19, fontWeight: "800" },
    plantStatusRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6 },
    plantStatusPill: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: "#E3F4EA" },
    plantStatusPillInactive: { backgroundColor: "#FFF4D6" },
    plantStatusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#169B63" },
    plantInactive: { backgroundColor: "#947329" },
    plantStatusText: { fontSize: 12, color: "#0D6B43", fontWeight: "800" },
    plantStatusTextInactive: { color: "#7A5A12" },
    plantUtility: { fontSize: 12, color: "#577268", fontWeight: "700", flexShrink: 1 },
    plantTiles: { flexDirection: "row", gap: 8, marginTop: 14 },
    plantTile: { flex: 1, minWidth: 0, paddingHorizontal: 10, paddingVertical: 10, borderRadius: 14, backgroundColor: "#F2F8F4", borderWidth: 1, borderColor: "#E0ECE5" },
    plantTileValue: { marginTop: 6, color: "#042F26", fontSize: 16, fontWeight: "900" },
    plantTileLabel: { marginTop: 1, color: "#577268", fontSize: 12, fontWeight: "600" },
    plantDetail: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginTop: 12 },
    plantDetailText: { flex: 1, color: "#577268", fontSize: 13, lineHeight: 19 },
    plantFooter: { marginTop: 14, flexDirection: "row", alignItems: "center", gap: 10 },
    plantEditButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 44, paddingHorizontal: 16, borderRadius: 14, backgroundColor: "#E3F4EA" },
    plantEditText: { fontSize: 14, fontWeight: "800" },
    plantPrimary: { flex: 1, height: 44, borderRadius: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
    plantPrimaryText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
    screen: {
      flex: 1,
      backgroundColor:
        Colors.background,
    },

    content: {
      flexGrow: 1,
      paddingHorizontal:
        Spacing.lg,
      paddingBottom:
        Spacing.xl,
    },

    header: {
      paddingHorizontal:
        Spacing.lg,
      paddingBottom:
        Spacing.md,
      flexShrink: 0,
    },

    headerTop: {
      minHeight: 48,
      position: "relative",
      justifyContent: "center",
      flexDirection:
        "row",
      alignItems:
        "center",
    },

    headerTopGerador: {
      justifyContent: "center",
      position: "relative",
      minHeight: 76,
    },

    menuButton: {
      position: "absolute",
      left: 0,
      zIndex: 2,
      width: 44,
      height: 44,
      alignItems:
        "center",
      justifyContent:
        "center",
      marginRight:
        Spacing.xs,
    },

    menuButtonGerador: {
      position: "absolute",
      left: 0,
      zIndex: 2,
      marginRight: 0,
    },

    avatar: {
      width: 48,
      height: 48,
      alignItems:
        "center",
      justifyContent:
        "center",
      borderRadius:
        Radius.round,
      backgroundColor:
        "rgba(255,255,255,0.18)",
    },

    welcome: {
      marginTop: Spacing.xs,
      color: "#042F26",
      fontSize: 20,
      fontWeight: "800",
    },

    logoBox: {
      width: 158,
      height: 44,
      alignItems:
        "center",
      justifyContent:
        "center",
    },

    logoBoxGerador: {
      flex: 0,
      width: 158,
      alignItems: "center",
    },

    environmentButton: {
      position: "absolute",
      right: 0,
      zIndex: 2,
      width: 100,
      minHeight: 72,
      alignItems: "center",
      justifyContent: "center",
    },

    environmentButtonCircle: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: "#E3F4EA",
      alignItems: "center",
      justifyContent: "center",
    },

    environmentButtonLabel: {
      marginTop: 3,
      color: "#042F26",
      fontSize: 12,
      fontWeight: "800",
      textAlign: "center",
    },

    intro: {
      paddingTop: Spacing.md,
      paddingBottom: Spacing.sm,
    },

    title: {
      color: Colors.text,
      fontSize: 18,
      fontWeight: "800",
    },

    actions: {
      marginBottom:
        Spacing.lg,
    },

    search: {
      minHeight: 54,
      flexDirection:
        "row",
      alignItems:
        "center",
      paddingHorizontal:
        Spacing.md,
      borderWidth: 1,
      borderColor:
        Colors.border,
      borderRadius:
        Radius.md,
      backgroundColor:
        Colors.surface,
    },

    searchInput: {
      flex: 1,
      marginHorizontal:
        Spacing.xs,
      color:
        Colors.text,
      fontSize:
        Typography.caption,
    },

    cpfNotice: {
      flexDirection:
        "row",
      alignItems:
        "center",
      gap:
        Spacing.xs,
      marginTop:
        Spacing.xxl,
      padding:
        Spacing.md,
      borderWidth: 1,
      borderColor:
        Colors.border,
      borderRadius:
        Radius.lg,
      backgroundColor:
        Colors.primaryLight,
    },

    cpfNoticeText: {
      flex: 1,
      color:
        Colors.primaryDark,
      fontSize:
        Typography.small,
      fontWeight:
        "600",
      lineHeight: 18,
    },

    generatorActions: {
      marginTop: Spacing.md,
      marginBottom: Spacing.lg,
    },

    generatorActionsTitle: {
      marginBottom:
        Spacing.md,
      color:
        Colors.primary,
      fontSize: 20,
      fontWeight:
        "900",
      letterSpacing:
        0.2,
      textAlign:
        "center",
    },

    unitCard: {
      marginBottom:
        Spacing.md,
      padding: 0,
      overflow: "hidden",
      borderRadius:
        Radius.xl,
      backgroundColor:
        "#FFFFFF",
      borderWidth: 1,
      borderColor: "#D4E5DC",
      shadowColor:
        "#000",
      shadowOpacity:
        0.07,
      shadowRadius: 12,
      shadowOffset: {
        width: 0,
        height: 4,
      },
      elevation: 2,
    },

    unitCover: { height: 196, justifyContent: "flex-end" },
    unitCoverImage: { borderTopLeftRadius: Radius.xl, borderTopRightRadius: Radius.xl },
    unitCoverShade: { flex: 1, justifyContent: "space-between", padding: Spacing.md },
    unitCoverContent: { minHeight: 164, justifyContent: "space-between", gap: 14 },
    unitCoverTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    unitLiveBadge: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 9, paddingVertical: 5, borderRadius: Radius.round, backgroundColor: "rgba(2,32,23,.62)" },
    unitLiveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#38E184" },
    unitLiveText: { color: "#FFF", fontSize: 12, fontWeight: "900", letterSpacing: .8 },
    unitPhotoButton: { width: 36, height: 36, alignItems: "center", justifyContent: "center", borderRadius: Radius.round, backgroundColor: "rgba(2,32,23,.62)" },
    unitCoverEyebrow: { color: "rgba(255,255,255,.72)", fontSize: 12, fontWeight: "900", letterSpacing: 1 },
    unitCoverIdentity: { alignItems: "center" },
    unitCoverTitle: { marginTop: 4, color: "#FFF", fontSize: 28, fontWeight: "900", textShadowColor: "rgba(0,0,0,.35)", textShadowRadius: 4 },
    unitCoverMetrics: { flexDirection: "row", alignItems: "center", paddingTop: Spacing.sm, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,.28)" },
    unitCoverMetric: { flex: 1, alignItems: "center" },
    unitCoverMetricLabel: { color: "rgba(255,255,255,.68)", fontSize: 12, fontWeight: "800" },
    unitCoverMetricValue: { marginTop: 3, color: "#FFF", fontSize: Typography.small, fontWeight: "900" },
    unitCoverDivider: { width: 1, height: 28, backgroundColor: "rgba(255,255,255,.3)" },
    unitBody: { padding: Spacing.md },

    unitTop: {
      flexDirection:
        "row",
      alignItems:
        "center",
      justifyContent:
        "space-between",
    },

    unitInfo: {
      flex: 1,
      marginRight:
        Spacing.sm,
    },

    unitLabel: {
      color:
        Colors.text,
      fontSize:
        Typography.caption,
      fontWeight:
        "800",
    },

    unitNumber: {
      marginTop: 3,
      color:
        Colors.text,
      fontSize:
        Typography.card,
      fontWeight:
        "800",
    },

    activeBadge: {
      paddingHorizontal:
        Spacing.sm,
      paddingVertical: 6,
      borderRadius:
        Radius.round,
      backgroundColor:
        Colors.success,
    },
    pendingBadge: {
      backgroundColor: Colors.warning,
    },

    activeText: {
      color:
        Colors.surface,
      fontSize:
        Typography.small,
      fontWeight:
        "800",
    },

    energyFlow: {
      flexDirection:
        "row",
      alignItems:
        "center",
      marginVertical:
        Spacing.xl,
      paddingHorizontal:
        Spacing.lg,
    },

    flowDot: {
      width: 15,
      height: 15,
      borderRadius:
        Radius.round,
      backgroundColor:
        "#858984",
    },

    flowLine: {
      flex: 1,
      height: 3,
      backgroundColor:
        "#858984",
    },

    holderLabel: {
      color:
        Colors.text,
      fontSize:
        Typography.small,
      fontWeight:
        "800",
    },

    holder: {
      marginTop: 4,
      color:
        Colors.text,
      fontSize:
        Typography.caption,
      fontWeight:
        "700",
    },

    unitFacts: {
      flexDirection: "row",
      gap: Spacing.sm,
      marginTop: Spacing.md,
    },

    unitFact: {
      flex: 1,
      minWidth: 0,
      padding: Spacing.sm,
      borderWidth: 1,
      borderColor: "#D7E6DE",
      borderRadius: Radius.md,
      backgroundColor: "#F2F7F4",
    },

    unitDetail: {
      marginTop:
        Spacing.md,
      color:
        Colors.subtitle,
      fontSize:
        Typography.small,
      lineHeight: 18,
    },

    unitAddress: {
      marginTop: 3,
      color:
        Colors.subtitle,
      fontSize:
        Typography.small,
    },

    openHint: {
      flexDirection:
        "row",
      alignItems:
        "center",
      justifyContent: "center",
      gap: 4,
      minHeight: 40,
      paddingHorizontal: 14,
      borderRadius: Radius.round,
      backgroundColor: Colors.primary,
    },

    openText: {
      color: "#FFFFFF",
      fontSize:
        Typography.small,
      fontWeight:
        "800",
    },

    renameButton: {
      flex: 1,
      minHeight: 40,
      justifyContent: "center",
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderWidth: 1,
      borderColor: "#B9D8C7",
      borderRadius: Radius.md,
      backgroundColor: Colors.primaryLight,
    },

    unitActionsRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: Spacing.sm,
      marginTop: Spacing.md,
      paddingTop: Spacing.md,
      borderTopWidth: 1,
      borderTopColor: "#E0EAE5",
    },

    renameText: { color: Colors.primary, fontSize: Typography.small, fontWeight: "800" },
    renameDialog: { width: "88%", maxWidth: 430, alignSelf: "center", marginTop: "auto", marginBottom: "auto", padding: Spacing.lg, borderRadius: Radius.xl, backgroundColor: Colors.surface },
    renameIcon: { width: 48, height: 48, alignItems: "center", justifyContent: "center", borderRadius: Radius.lg, backgroundColor: Colors.primaryLight },
    renameTitle: { marginTop: Spacing.md, color: Colors.text, fontSize: Typography.section, fontWeight: "900" },
    renameSubtitle: { marginTop: 6, color: Colors.subtitle, fontSize: Typography.small, lineHeight: 19 },
    renameInput: { minHeight: 50, marginTop: Spacing.lg, paddingHorizontal: 14, borderWidth: 1, borderColor: "#BED5C8", borderRadius: Radius.md, color: Colors.text, backgroundColor: Colors.background },
    renameActions: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: Spacing.lg, marginTop: Spacing.lg },
    renameCancel: { color: Colors.subtitle, fontWeight: "800" },
    renameSave: { minHeight: 44, justifyContent: "center", paddingHorizontal: 18, borderRadius: Radius.md, backgroundColor: Colors.primary },
    renameSaveText: { color: Colors.surface, fontWeight: "900" },

    logout: {
      flexDirection:
        "row",
      alignItems:
        "center",
      justifyContent:
        "center",
      gap:
        Spacing.xs,
      marginTop:
        Spacing.xl,
      padding:
        Spacing.md,
    },

    logoutText: {
      color:
        Colors.subtitle,
      fontSize:
        Typography.caption,
      fontWeight:
        "600",
    },

    backdrop: {
      flex: 1,
      backgroundColor:
        "rgba(17,24,39,0.42)",
    },

    drawer: {
      width: "86%",
      height: "100%",
      overflow:
        "hidden",
      borderTopRightRadius:
        24,
      borderBottomRightRadius:
        24,
      backgroundColor:
        Colors.surface,
    },

    drawerHeader: {
      minHeight: 92,
      flexDirection:
        "row",
      alignItems:
        "center",
      paddingHorizontal:
        Spacing.lg,
      backgroundColor:
        "#8F938D",
    },

    drawerAvatar: {
      width: 42,
      height: 42,
      alignItems:
        "center",
      justifyContent:
        "center",
      borderRadius:
        Radius.round,
      backgroundColor:
        "rgba(255,255,255,0.18)",
    },

    drawerUser: {
      flex: 1,
      marginHorizontal:
        Spacing.sm,
    },

    drawerName: {
      color:
        Colors.surface,
      fontSize:
        Typography.caption,
      fontWeight:
        "800",
    },

    drawerEmail: {
      marginTop: 2,
      color:
        "rgba(255,255,255,0.76)",
      fontSize:
        Typography.small,
    },

    drawerAccent: {
      width: 72,
      height: 4,
      marginTop:
        Spacing.md,
      marginLeft:
        Spacing.lg,
      borderRadius:
        Radius.round,
      backgroundColor:
        Colors.primary,
    },

    drawerGroup: {
      margin:
        Spacing.md,
      overflow:
        "hidden",
      borderRadius:
        Radius.lg,
      backgroundColor:
        "#EAF4ED",
    },

    drawerItem: {
      minHeight: 58,
      flexDirection:
        "row",
      alignItems:
        "center",
      paddingHorizontal:
        Spacing.sm,
      borderBottomWidth:
        1,
      borderBottomColor:
        Colors.surface,
    },

    drawerItemIcon: {
      width: 34,
      height: 34,
      alignItems:
        "center",
      justifyContent:
        "center",
      borderRadius:
        Radius.md,
      backgroundColor:
        Colors.primaryLight,
    },

    drawerItemIconDanger: {
      backgroundColor:
        "#FEF2F2",
    },

    drawerItemText: {
      flex: 1,
      marginLeft:
        Spacing.sm,
      color:
        Colors.text,
      fontSize:
        Typography.caption,
      fontWeight:
        "600",
    },

    drawerItemTextDanger: {
      color:
        Colors.danger,
    },
  });
