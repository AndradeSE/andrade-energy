import { MobileThemeProvider } from "../theme/MobileTheme";
import SharedInvoiceInbox from "../components/cadastro/SharedInvoiceInbox";
import { notificationRoute } from "../services/notification-route";
import { router, Stack, useGlobalSearchParams, usePathname } from "expo-router";
import { Alert, AppState, BackHandler, Pressable, StyleSheet, Text, ToastAndroid, View } from "react-native";
import { useEffect, useRef, useState } from "react";

import { GestureHandlerRootView } from "react-native-gesture-handler";

import {
  QueryClient,
  QueryClientProvider,
  useQueryClient,
} from "@tanstack/react-query";

import {
  AuthProvider,
  useAuth,
} from "../contexts/AuthContext";

import BiometricLock from "./biometric-lock";
import { EmpresaProvider } from "../contexts/EmpresaContext";
import { aoExcluirConta, aoSubstituirSessao } from "../services/session-events";
import PersistentAppTabs from "../components/navigation/PersistentAppTabs";
import ContractAccessGate from "../components/navigation/ContractAccessGate";
import Loading from "../components/ui/Loading";
import { IS_GERADOR_APP } from "../config/appVariant";
import { registrarPushAndroid } from "../services/notificacoes.service";
import { markNotificationReadFromPush } from "../hooks/useReadNotifications";
import * as Notifications from "expo-notifications";
import { preloadNavigationData } from "../services/navigation-preload.service";

import FloatingAssistant from "../components/assistant/FloatingAssistant";
import NativeApkUpdateNotice from "../components/NativeApkUpdateNotice";
import AssistantWakeWord from "../components/assistant/AssistantWakeWord";
import { isAssistantEnabled as isPreviewEnvironment } from "../config/environment";
import api from "../config/api";
import { collaboratorRedirect } from "../services/collaborator-navigation";
import { consumerEntry, generatorEntry } from "../services/entry-destination";
import { selectionListKey } from "../services/selection-list";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/*
 * React Query
 *
 * Instância única para todo o aplicativo.
 */
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 1000 * 60,
      refetchOnWindowFocus: false,
    },
  },
});

function RootNavigator() {
  const activeQueryClient = useQueryClient();
  const primeiraAutenticacaoBiometrica = useRef(true);
  const ultimoVoltarNaHome = useRef(0);
  const pathname = usePathname();
  const routeParams = useGlobalSearchParams<{ aba?: string; ambiente?: string; origem?: string }>();
  const {
    session,
    isLoading,
    digitalEnabled,
    isUnlocked,
    signOut,
    unidadeSelecionada,
    selecionarUnidade,
    selecionarUsina,
    usinaSelecionada,
    atualizarUsuario,
  } = useAuth();
  const [readyUserId, setReadyUserId] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState(false);
  const [sessionAttempt, setSessionAttempt] = useState(0);
  const [startupComplete, setStartupComplete] = useState(false);
  const [entryDestination, setEntryDestination] = useState<string | null>(null);
  const [entryScreenReady, setEntryScreenReady] = useState(false);
  const [biometricExitReady, setBiometricExitReady] = useState(false);
  useEffect(() => {
    if (!isUnlocked) {
      setBiometricExitReady(false);
      return;
    }
    let secondFrame = 0;
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => setBiometricExitReady(true));
    });
    return () => {
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
    };
  }, [isUnlocked]);
  useEffect(() => {
    if (!session?.user?.id) {
      setEntryDestination(null); setEntryScreenReady(false);
      entradaGerador.current = null;
      entradaConsumidor.current = null;
    }
  }, [session?.user?.id]);
  useEffect(() => {
    if (!entryDestination) return;
    if (pathname !== entryDestination) {
      // A área de abas pode devolver à escolha (usina removida, contrato
      // pendente). Esse desvio não pode prender a pessoa na abertura.
      const timer = setTimeout(() => setEntryScreenReady(true), 1500);
      return () => clearTimeout(timer);
    }
    let secondFrame = 0;
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => setEntryScreenReady(true));
    });
    return () => {
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
    };
  }, [entryDestination, pathname]);
  const entradaGerador = useRef<string | null>(null);
  useEffect(() => {
    if (!IS_GERADOR_APP || isLoading || !startupComplete || !session?.user?.id || !isUnlocked || readyUserId !== String(session.user.id)) return;
    const userId = String(session.user.id);
    if (entradaGerador.current === userId) return;
    entradaGerador.current = userId;
    // Abre na última usina usada; a troca fica no topo da tela.
    const entrada = generatorEntry({
      comercial: String(session.user.papel_empresa ?? "") === "COLABORADOR_COMERCIAL",
      podeEscolherArea: session.user.perfil === "ADMIN",
      salva: usinaSelecionada,
      usinas: activeQueryClient.getQueryData<any[]>(selectionListKey(true, session.user.id, session.user.empresa_id)),
    });
    const abrir = (rota: string) => { setEntryDestination(rota); router.replace(rota as any); };
    if (!entrada.usina) { abrir(entrada.rota); return; }
    void selecionarUsina(entrada.usina).then(() => abrir(entrada.rota)).catch(() => abrir("/selecionar-unidade"));
  }, [isLoading, isUnlocked, readyUserId, startupComplete, session?.user?.id]);
  const initialSelectionRef = useRef({ unidadeSelecionada, usinaSelecionada });
  initialSelectionRef.current = { unidadeSelecionada, usinaSelecionada };
  useEffect(() => {
    // A paused/interrupted animation must not trap a restored session in splash.
    const timer = setTimeout(() => setStartupComplete(true), 8000);
    return () => clearTimeout(timer);
  }, []);
  const entradaConsumidor = useRef<string | null>(null);
  useEffect(() => {
    if (!session?.user?.id) { entradaConsumidor.current = null; return; }
    if (IS_GERADOR_APP || isLoading || !startupComplete || !isUnlocked || readyUserId !== String(session.user.id)) return;
    const userId = String(session.user.id);
    if (entradaConsumidor.current === userId) return;
    entradaConsumidor.current = userId;
    // Abre na última UC usada (ou na única); a troca fica no topo da tela.
    const entrada = consumerEntry({
      salva: unidadeSelecionada,
      unidades: activeQueryClient.getQueryData<any[]>(selectionListKey(false, session.user.id, session.user.empresa_id)),
    });
    const abrir = (rota: string) => { setEntryDestination(rota); if (pathname !== rota) router.replace(rota as any); };
    void selecionarUnidade((entrada.unidade ?? null) as any).then(() => abrir(entrada.rota)).catch(() => abrir("/selecionar-unidade"));
  }, [isLoading, isUnlocked, readyUserId, startupComplete, session?.user?.id]);
  useEffect(() => {
    const currentUser = session?.user;
    if (isLoading || !currentUser?.id || readyUserId === String(currentUser.id)) return;
    let active = true;
    setSessionError(false);
    const selection = initialSelectionRef.current;
    void api.get("/auth/session", { timeout: 70000 }).then(async ({ data }) => {
      const fresh = data?.usuario;
      if (!fresh?.id || String(fresh.id) !== String(currentUser.id)) throw new Error("Sessão não confirmada.");
      if (!active) return;
      if (JSON.stringify([currentUser.empresa_id, currentUser.papel_empresa, currentUser.permissoes]) !== JSON.stringify([fresh.empresa_id, fresh.papel_empresa, fresh.permissoes])) activeQueryClient.clear();
      await atualizarUsuario(fresh);
      await preloadNavigationData(activeQueryClient, IS_GERADOR_APP, fresh, selection.unidadeSelecionada, selection.usinaSelecionada, 30000);
      if (active) setReadyUserId(String(fresh.id));
    }).catch(() => { if (active) setSessionError(true); });
    return () => { active = false; };
  }, [activeQueryClient, isLoading, readyUserId, session?.user?.id, sessionAttempt, atualizarUsuario]);
  useEffect(() => {
    if (!IS_GERADOR_APP || !entryScreenReady || readyUserId !== String(session?.user?.id) || !isUnlocked) return;
    const destino = collaboratorRedirect(session?.user?.papel_empresa, pathname, session?.user?.permissoes);
    if (destino) router.replace(destino as any);
  }, [entryScreenReady, readyUserId, isUnlocked, session?.user?.id, session?.user?.papel_empresa, session?.user?.permissoes, pathname]);
  // A seleção da UC/usina pode ser restaurada depois do pré-carregamento
  // inicial. Atualize o cache desse contexto sem remontar a navegação.
  const [readySelectionScope, setReadySelectionScope] = useState<string | null>(null);
  const selectedScopeId = IS_GERADOR_APP ? usinaSelecionada?.id : unidadeSelecionada?.id;
  const selectionScope = session?.user?.id && selectedScopeId ? String(session.user.id) + ":" + String(session.user.empresa_id ?? "") + ":" + selectedScopeId : null;
  useEffect(() => {
    const currentUser = session?.user;
    if (isLoading || !currentUser?.id || readyUserId !== String(currentUser.id)) return;
    if (!selectionScope) { setReadySelectionScope(null); return; }
    if (readySelectionScope === selectionScope) return;
    let active = true;
    void preloadNavigationData(activeQueryClient, IS_GERADOR_APP, currentUser, unidadeSelecionada, usinaSelecionada)
      .finally(() => { if (active) setReadySelectionScope(selectionScope); });
    return () => { active = false; };
  }, [activeQueryClient, isLoading, readyUserId, session?.user?.id, selectionScope, readySelectionScope]);
  const alertaSessaoAberto = useRef(false);
  const avisoPendente = useRef<string | null>(null);
  const entradaConcluida = useRef(false);
  useEffect(() => {
    entradaConcluida.current = entryScreenReady;
    if (!session?.user?.id) { avisoPendente.current = null; return; }
    if (!entryScreenReady || !avisoPendente.current || pathname.startsWith("/selecionar-") || pathname === "/admin/escolher-area") return;
    const url = avisoPendente.current;
    avisoPendente.current = null;
    router.push(url as any);
  }, [entryScreenReady, pathname, session?.user?.id]);

  useEffect(() => {
    if (!session?.user?.id) return undefined;
    let ativo = true;
    const registrar = () => void registrarPushAndroid().catch((erro) => {
      if (ativo) console.warn("Não foi possível registrar o push Android", erro);
    });
    registrar();
    const appState = AppState.addEventListener("change", (estado) => {
      if (estado === "active") registrar();
    });
    const abrirNotificacao = (evento: Notifications.NotificationResponse) => {
      if (!ativo) return;
      // Abrir o aviso pela bandeja também é lê-lo: o sino não pode continuar
      // mostrando como não lida.
      void markNotificationReadFromPush(String(session.user.id), evento.notification.request.content.data).catch(() => undefined);
      const url = notificationRoute(evento.notification.request.content.data?.url, evento.notification.request.content.data?.tipo);
      if (typeof url === "string" && url.startsWith("/") && !url.startsWith("//")) {
        // Na abertura do app, o aviso espera a entrada terminar para não ser
        // substituído pela tela inicial.
        if (entradaConcluida.current) router.push(url as any);
        else avisoPendente.current = url;
        void Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
      }
    };
    const resposta = Notifications.addNotificationResponseReceivedListener(abrirNotificacao);
    void Notifications.getLastNotificationResponseAsync().then((evento) => {
      if (evento) abrirNotificacao(evento);
    }).catch(() => undefined);
    return () => {
      ativo = false;
      appState.remove();
      resposta.remove();
    };
  }, [session?.user?.id, session?.user?.empresa_id]);

  useEffect(() => aoSubstituirSessao(() => {
    if (alertaSessaoAberto.current) return;
    alertaSessaoAberto.current = true;
    Alert.alert(
      "Conta aberta em outro aparelho",
      "Esta sessão foi substituída por um acesso mais recente. Deseja entrar novamente aqui e desconectar o outro aparelho?",
      [
        {
          text: "Voltar ao login",
          style: "cancel",
          onPress: () => {
            alertaSessaoAberto.current = false;
            void signOut().then(() => router.replace("/(auth)/login" as any));
          },
        },
        {
          text: "Entrar neste aparelho",
          onPress: () => {
            alertaSessaoAberto.current = false;
            void signOut().then(() => router.replace("/(auth)/login" as any));
          },
        },
      ],
      { cancelable: false },
    );
  }), [signOut]);

  useEffect(() => aoExcluirConta(() => {
    // Uma conta de consumidor removida pelo gerador não possui mais uma
    // sessão recuperável. Limpamos o estado local imediatamente para evitar
    // que o aplicativo permaneça numa tela interna sem dados.
    void signOut().then(() => router.replace("/(auth)/login" as any));
  }), [signOut]);

  useEffect(() => {
    if (!session || precisaRotaLivre(pathname)) return undefined;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      const papel = String(session.user?.papel_empresa ?? "");
      const ambienteComercial = IS_GERADOR_APP && (
        pathname.startsWith("/admin/comercial") ||
        pathname.startsWith("/geradores") ||
        (pathname.startsWith("/colaboradores") && (routeParams.ambiente === "comercial" || papel === "COLABORADOR_COMERCIAL")) ||
        (pathname.startsWith("/perfil") && routeParams.origem === "comercial")
      );
      const home = ambienteComercial ? "/admin/comercial" : "/(tabs)";
      const jaEstaNaHome = ambienteComercial
        ? pathname === "/admin/comercial"
        : pathname === "/" || pathname === "/index";

      if (jaEstaNaHome) {
        const agora = Date.now();
        if (agora - ultimoVoltarNaHome.current <= 2200) return false;
        ultimoVoltarNaHome.current = agora;
        ToastAndroid.show("Pressione voltar novamente para sair", ToastAndroid.SHORT);
        return true;
      }

      ultimoVoltarNaHome.current = 0;
      if (router.canGoBack()) {
        router.back();
        return true;
      }

      router.replace(home as any);
      return true;
    });
    return () => subscription.remove();
  }, [pathname, routeParams.ambiente, routeParams.origem, session]);

  /*
   * Enquanto recuperamos a sessão,
   * mantemos o Stack montado.
   */
  if (sessionError && session?.user?.id) return <View style={{ flex: 1, justifyContent: "center", padding: 28, gap: 20 }}><Text style={{ fontSize: 18 }}>Não foi possível confirmar suas permissões. Confira a conexão e tente novamente.</Text><Pressable accessibilityRole="button" onPress={() => setSessionAttempt(value => value + 1)}><Text style={{ fontSize: 18, color: "#00583D" }}>Tentar novamente</Text></Pressable><Pressable accessibilityRole="button" onPress={() => void signOut()}><Text style={{ fontSize: 18 }}>Sair da conta</Text></Pressable></View>;
  // A tela de seleção já prepara os dados antes de navegar. Trocar a seleção
  // não pode desmontar o Stack enquanto o próprio seletor aguarda esse preparo.
  const preparandoEntrada = !startupComplete || isLoading || Boolean(session?.user?.id && readyUserId !== String(session.user.id));
  const loggedIn = Boolean(session);

  /*
   * Usuário precisa validar digital quando:
   *
   * - possui sessão
   * - ativou digital
   * - ainda não desbloqueou o app
   */
  const precisaDigital =
    loggedIn &&
    digitalEnabled &&
    !isUnlocked;

  function concluirAutenticacaoBiometrica() {
    if (!primeiraAutenticacaoBiometrica.current) return;
    primeiraAutenticacaoBiometrica.current = false;
    if (!IS_GERADOR_APP && session?.user?.perfil === "ADMIN") {
      router.replace("/admin/escolher-area" as any);
    }
  }

  return (
    <>
    <View style={styles.navigator}>
    <ContractAccessGate mostrarCarregamento={!preparandoEntrada && entryScreenReady} />
    <Stack
      screenOptions={{
        headerShown: false,
        // Deslize curto ao abrir detalhes; entrada/saída do app usa esmaecer.
        animation: "slide_from_right",
      }}
    >
      {/* ============================= */}
      {/* AUTENTICAÇÃO                  */}
      {/* ============================= */}

      <Stack.Protected guard={!loggedIn}>
        <Stack.Screen
          name="(auth)/login"
          options={{
            headerShown: false,
            animation: "fade",
          }}
        />

        <Stack.Screen
          name="(auth)/criar-conta"
          options={{
            headerShown: false,
            animation: "fade",
          }}
        />

        <Stack.Screen
          name="(auth)/verificar-email"
          options={{
            headerShown: false,
            animation: "fade",
          }}
        />

        <Stack.Screen
          name="(auth)/esqueci-senha"
          options={{
            headerShown: false,
            animation: "fade",
          }}
        />
      </Stack.Protected>

      {/* A recuperação por e-mail precisa funcionar sem sessão autenticada. */}
      <Stack.Screen name="redefinir-senha" options={{ headerShown: false }} />

      {/* ============================= */}
      {/* APLICATIVO                    */}
      {/* ============================= */}

      {/*
       * As telas autenticadas permanecem montadas durante o bloqueio.
       * A biometria é exibida como sobreposição logo abaixo, preservando a
       * rota atual para a pessoa voltar exatamente de onde parou.
       */}
      <Stack.Protected guard={loggedIn}>
        <Stack.Screen
          name="(tabs)"
          options={{
            headerShown: false,
            animation: "fade",
          }}
        />

        <Stack.Screen
          name="selecionar-unidade"
          options={{
            headerShown: false,
            gestureEnabled: !IS_GERADOR_APP,
            animation: "fade",
          }}
        />

        <Stack.Screen name="admin/escolher-area" options={{ headerShown: false, animation: "fade" }} />
        <Stack.Screen name="admin/comercial" options={{ headerShown: false }} />
        <Stack.Screen name="admin/empresas" options={{ headerShown: false }} />

        <Stack.Screen
          name="modal"
          options={{
            headerShown: false,
          }}
        />

        <Stack.Screen
          name="contas-de-luz"
          options={{
            headerShown: false,
          }}
        />

        <Stack.Screen
          name="email-conectado"
          options={{
            headerShown: false,
            gestureEnabled: false,
          }}
        />

        {/* =========================== */}
        {/* CLIENTES                    */}
        {/* =========================== */}

        <Stack.Screen
          name="clientes/[id]"
          options={{
            headerShown: false,
          }}
        />

        <Stack.Screen
          name="clientes/novo"
          options={{
            headerShown: false,
          }}
        />

        <Stack.Screen
          name="clientes/editar"
          options={{
            headerShown: false,
          }}
        />

        <Stack.Screen
          name="clientes/convidar"
          options={{
            headerShown: false,
          }}
        />

        {/* =========================== */}
        {/* UNIDADES                    */}
        {/* =========================== */}

        <Stack.Screen
          name="unidades/index"
          options={{
            headerShown: false,
          }}
        />

        <Stack.Screen
          name="unidades/[id]"
          options={{
            headerShown: false,
          }}
        />

        <Stack.Screen
          name="unidades/nova"
          options={{
            headerShown: false,
          }}
        />

        <Stack.Screen
          name="unidades/editar"
          options={{
            headerShown: false,
          }}
        />

        <Stack.Screen
          name="unidades/contrato"
          options={{
            headerShown: false,
          }}
        />

        <Stack.Screen
          name="unidades/recebimento-email"
          options={{
            headerShown: false,
          }}
        />

        {/* =========================== */}
        {/* USINAS                      */}
        {/* =========================== */}

        <Stack.Screen
          name="usinas/[id]"
          options={{
            headerShown: false,
          }}
        />

        <Stack.Screen
          name="usinas/nova"
          options={{
            headerShown: false,
          }}
        />

        <Stack.Screen
          name="usinas/editar"
          options={{
            headerShown: false,
          }}
        />

        {/* =========================== */}
        {/* FATURAS                     */}
        {/* =========================== */}

        <Stack.Screen
          name="faturas/[id]"
          options={{
            headerShown: false,
          }}
        />

        <Stack.Screen
          name="faturas/confirmar"
          options={{
            headerShown: false,
          }}
        />

        <Stack.Screen
          name="faturas/pagamento"
          options={{
            headerShown: false,
          }}
        />

        {/* =========================== */}
        {/* FATURAMENTO                 */}
        {/* =========================== */}

        <Stack.Screen
          name="faturamento/manual"
          options={{
            headerShown: false,
          }}
        />

        <Stack.Screen
          name="selecionar-gerador"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen name="faturamento/criar-manual" options={{ headerShown: false }} />

        {/* =========================== */}
        {/* OPERAÇÃO                    */}
        {/* =========================== */}

        <Stack.Screen
          name="operacao/[id]"
          options={{
            headerShown: false,
          }}
        />

        <Stack.Screen
          name="operacao/novo"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen name="operacao/rateio" options={{headerShown:false}} />
        <Stack.Screen name="operacao/leituras-automaticas" options={{headerShown:false}} />

        {/* =========================== */}
        {/* CONTRATOS                   */}
        {/* =========================== */}

        <Stack.Screen
          name="contratos/index"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen name="geradores/gestao" options={{ headerShown: false }} />
        <Stack.Screen name="sobre" options={{ headerShown: false }} />
        <Stack.Screen name="configuracoes-assistente" options={{ headerShown: false }} />
        <Stack.Screen name="geradores/convidar" options={{ headerShown: false }} />
        <Stack.Screen name="colaboradores/index" options={{ headerShown: false }} />
        <Stack.Screen name="assinatura/index" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
    </View>
    <SharedInvoiceInbox enabled={IS_GERADOR_APP && loggedIn && !precisaDigital && !preparandoEntrada && entryScreenReady} />
    <PersistentAppTabs loggedIn={loggedIn && !precisaDigital && !preparandoEntrada} />
    {loggedIn && !precisaDigital && !preparandoEntrada && entryScreenReady ? <NativeApkUpdateNotice /> : null}
    {isPreviewEnvironment && loggedIn && !precisaDigital && !preparandoEntrada && entryScreenReady ? <AssistantWakeWord /> : null}
    {isPreviewEnvironment && loggedIn && !precisaDigital && !preparandoEntrada && entryScreenReady ? <FloatingAssistant /> : null}
    {preparandoEntrada || (loggedIn && !entryScreenReady) ? <View style={styles.entryOverlay}><Loading showRevision animateBrand={!startupComplete} onBrandReady={() => setStartupComplete(true)} /></View> : null}
    {!preparandoEntrada && loggedIn && digitalEnabled && (precisaDigital || !entryScreenReady || !biometricExitReady) ? <View style={styles.lockOverlay}><BiometricLock onUnlocked={concluirAutenticacaoBiometrica} /></View> : null}
    </>
  );
}

function precisaRotaLivre(pathname: string) {
  return pathname.startsWith("/login") || pathname.startsWith("/cadastro") || pathname.startsWith("/recuperar-senha") || pathname.startsWith("/redefinir-senha");
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <MobileThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <EmpresaProvider>
            <RootNavigator />
          </EmpresaProvider>
        </AuthProvider>
      </QueryClientProvider>
      </MobileThemeProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },

  navigator: {
    flex: 1,
  },

  lockOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 100,
  },
  entryOverlay: { ...StyleSheet.absoluteFillObject, zIndex: 99, backgroundColor: "#F7F9F7" },

});
