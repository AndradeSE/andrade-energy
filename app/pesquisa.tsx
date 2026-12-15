import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { TextInput, TouchableOpacity } from "../components/assistant/AssistantNativeControls";

import { AppHeader, ElasticScrollView as ScrollView, Screen } from "../components/ui";
import { Colors, Radius, Spacing, Typography } from "../theme";
import { IS_GERADOR_APP } from "../config/appVariant";
import { useAuth } from "../contexts/AuthContext";
import { useQuery } from "@tanstack/react-query";
import { buscarRegistros, normalizarBusca } from "../services/busca-global";
import { listarClientes, listarMinhasUnidades, listarUnidadesGestor } from "../services/clientes.service";
import { generatorTabAllowed } from "../services/collaborator-navigation";
import { listarFaturas } from "../services/faturas.service";

type Item = { icon: keyof typeof Ionicons.glyphMap; label: string; detalhe: string; rota: string };

const itens: Record<string, Item[]> = {
  consumidor: [
    { icon: "receipt-outline", label: "Faturas Andrade", detalhe: "Abertas, vencidas e pagas", rota: "/faturas" },
    { icon: "document-attach-outline", label: "Faturas Cemig", detalhe: "Contas da concessionária", rota: "/contas-de-luz" },
    { icon: "trending-up-outline", label: "Economia", detalhe: "Histórico e economia acumulada", rota: "/(tabs)/economia" },
    { icon: "document-text-outline", label: "Contrato", detalhe: "Condições e unidades vinculadas", rota: "/contrato" },
    { icon: "person-outline", label: "Perfil", detalhe: "Dados pessoais e segurança", rota: "/perfil" },
  ],
  usinas: [
    { icon: "people-outline", label: "Clientes", detalhe: "Carteira de consumidores", rota: "/clientes" },
    { icon: "business-outline", label: "Usinas", detalhe: "Ativos de geração", rota: "/usinas" },
    { icon: "flash-outline", label: "Unidades consumidoras", detalhe: "Todas as UCs vinculadas", rota: "/unidades" },
    { icon: "receipt-outline", label: "Faturas", detalhe: "Cobranças da carteira", rota: "/faturas" },
    { icon: "document-text-outline", label: "Contratos", detalhe: "Contratos por unidade", rota: "/contratos" },
    { icon: "analytics-outline", label: "Operação", detalhe: "Competências processadas", rota: "/(tabs)/operacao" },
    { icon: "wallet-outline", label: "Financeiro", detalhe: "Receita e carteira", rota: "/financeiro" },
    { icon: "card-outline", label: "Meu plano", detalhe: "Plano, recursos e upgrade", rota: "/assinatura" },
    { icon: "people-circle-outline", label: "Colaboradores", detalhe: "Convites e permissões da equipe", rota: "/colaboradores" },
  ],
  comercial: [
    { icon: "business-outline", label: "Geradores", detalhe: "Contas e assinaturas", rota: "/geradores/gestao" },
    { icon: "pulse-outline", label: "Clientes ativos", detalhe: "Dias decorridos e vencimentos", rota: "/geradores/monitoramento" },
    { icon: "cash-outline", label: "Pagamentos", detalhe: "Cobranças e faturamento", rota: "/geradores/gestao?aba=PAGAMENTOS" },
    { icon: "layers-outline", label: "Empresas parceiras", detalhe: "Administração multiempresa", rota: "/admin/empresas" },
    { icon: "person-add-outline", label: "Convidar gerador", detalhe: "Criar novo acesso", rota: "/geradores/convidar" },
    { icon: "people-circle-outline", label: "Colaboradores", detalhe: "Equipe da administração comercial", rota: "/colaboradores?ambiente=comercial" },
    { icon: "download-outline", label: "Compartilhar aplicativos", detalhe: "Apps Gerador e Consumidor", rota: "/admin/comercial" },
    { icon: "person-outline", label: "Perfil administrativo", detalhe: "Dados e segurança", rota: "/admin/perfil?origem=comercial" },
  ],
};

const tipos = { cliente: { nome: "Clientes", icon: "person-outline" }, uc: { nome: "Unidades consumidoras", icon: "flash-outline" }, fatura: { nome: "Faturas", icon: "receipt-outline" } } as const;

export default function Pesquisa() {
  const { user, usinaSelecionada, unidadeSelecionada } = useAuth();
  const { perfil = IS_GERADOR_APP ? "usinas" : "consumidor" } = useLocalSearchParams<{ perfil?: string }>();
  const [busca, setBusca] = useState("");
  const colaborador = String(user?.papel_empresa ?? "").startsWith("COLABORADOR_");
  const bloqueadas = colaborador ? ["Financeiro", "Meu plano", "Pagamentos", "Empresas parceiras", "Convidar gerador", "Colaboradores"] : [];
  const lista = (itens[perfil] ?? itens.usinas).filter((item) => !bloqueadas.includes(item.label));
  const filtrados = useMemo(() => {
    const termos = normalizarBusca(busca).split(/\s+/).filter(Boolean);
    if (!termos.length) return [];
    return lista.filter((item) => {
      const conteudo = normalizarBusca(`${item.label} ${item.detalhe}`);
      return termos.every((termo) => conteudo.includes(termo));
    });
  }, [busca, lista]);

  const gerador = perfil === "usinas";
  const comDados = perfil !== "comercial";
  const usinaId = usinaSelecionada?.id;
  const papel = user?.papel_empresa;
  const pode = (aba: string) => !gerador || generatorTabAllowed(aba, papel, user?.permissoes);
  const podeUnidades = !gerador || (papel === "COLABORADOR_COMERCIAL" ? user?.permissoes?.gerador_unidades === true : user?.permissoes?.unidades !== false);
  const registros = useQuery({
    queryKey: ["pesquisa-registros", perfil, user?.id, user?.empresa_id, usinaId, unidadeSelecionada?.id, pode("clientes"), podeUnidades, pode("faturamento")],
    enabled: comDados && Boolean(user?.id) && (!gerador || Boolean(usinaId)) && normalizarBusca(busca).length >= 2,
    staleTime: 60_000,
    queryFn: async () => {
      const partes = await Promise.allSettled([
        gerador && pode("clientes") ? listarClientes(usinaId) : Promise.resolve([]),
        !podeUnidades ? Promise.resolve([]) : gerador ? listarUnidadesGestor(usinaId) : listarMinhasUnidades(),
        !pode("faturamento") ? Promise.resolve([]) : gerador ? listarFaturas(undefined, undefined, usinaId) : unidadeSelecionada?.numero ? listarFaturas(undefined, unidadeSelecionada.numero) : Promise.resolve([]),
      ]);
      const [clientes, unidades, faturas] = partes.map(parte => parte.status === "fulfilled" && Array.isArray(parte.value) ? parte.value : []);
      return { clientes, unidades, faturas, incompleto: partes.some(parte => parte.status === "rejected") };
    },
  });
  const encontrados = useMemo(() => comDados ? buscarRegistros(busca, registros.data ?? {}, gerador) : [], [busca, comDados, gerador, registros.data]);
  const total = filtrados.length + encontrados.length;
  const consultando = registros.isFetching && !registros.data;

  return <Screen>
    <AppHeader variant="subpage" title="Pesquisar" subtitle="Busca rápida" contextTitle="Pesquisa" contextSubtitle={comDados ? gerador ? "Clientes, UCs, faturas e áreas do app" : "Faturas, unidades e áreas do app" : "Encontre qualquer área"} icon="search-outline" />
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.searchBox}><Ionicons name="search-outline" size={21} color={Colors.subtitle} /><TextInput autoFocus accessibilityLabel="Pesquisar" placeholder={comDados ? gerador ? "Nome, UC, CPF ou mês" : "Mês, UC ou função" : "O que você procura?"} placeholderTextColor={Colors.subtitle} value={busca} onChangeText={setBusca} style={styles.input} /></View>
      <Text style={styles.hint}>{!busca.trim() ? gerador && usinaSelecionada?.nome ? `Buscando em ${usinaSelecionada.nome}` : "Digite para pesquisar" : consultando ? "Pesquisando…" : `${total} resultado${total === 1 ? "" : "s"}`}</Text>
      {registros.data?.incompleto || registros.isError ? <Text accessibilityRole="alert" style={styles.hint}>Parte dos cadastros não pôde ser consultada agora.</Text> : null}
      {(["cliente", "uc", "fatura"] as const).map((tipo) => {
        const grupo = encontrados.filter((item) => item.tipo === tipo);
        return grupo.length ? <View key={tipo}><Text accessibilityRole="header" style={styles.group}>{tipos[tipo].nome}</Text>{grupo.map((item) => <TouchableOpacity accessibilityRole="button" activeOpacity={0.82} key={item.id} onPress={() => router.push(item.rota as any)} style={styles.item}>
          <View style={styles.icon}><Ionicons name={tipos[tipo].icon} size={21} color={Colors.primary} /></View><View style={styles.copy}><Text numberOfLines={1} style={styles.label}>{item.titulo}</Text><Text numberOfLines={2} style={styles.detail}>{item.detalhe}</Text></View><Ionicons name="chevron-forward" size={19} color={Colors.subtitle} />
        </TouchableOpacity>)}</View> : null;
      })}
      {filtrados.length && encontrados.length ? <Text accessibilityRole="header" style={styles.group}>Áreas do app</Text> : null}
      {filtrados.map((item) => <TouchableOpacity activeOpacity={0.82} key={item.label} onPress={() => router.push(item.rota as any)} style={styles.item}>
        <View style={styles.icon}><Ionicons name={item.icon} size={21} color={Colors.primary} /></View><View style={styles.copy}><Text style={styles.label}>{item.label}</Text><Text style={styles.detail}>{item.detalhe}</Text></View><Ionicons name="chevron-forward" size={19} color={Colors.subtitle} />
      </TouchableOpacity>)}
      {busca.trim() && !total && !consultando ? <View style={styles.empty}><Ionicons name="search-outline" size={34} color={Colors.subtitle} /><Text style={styles.emptyTitle}>Nenhum resultado</Text><Text style={styles.detail}>Tente pesquisar com outra palavra.</Text></View> : null}
    </ScrollView>
  </Screen>;
}

const styles = StyleSheet.create({
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxl },
  searchBox: { height: 54, flexDirection: "row", alignItems: "center", gap: Spacing.sm, paddingHorizontal: Spacing.md, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.lg, backgroundColor: Colors.surface },
  input: { flex: 1, color: Colors.text, fontSize: Typography.body },
  hint: { marginVertical: Spacing.md, color: Colors.subtitle, fontSize: Typography.small, fontWeight: "700" },
  group: { marginTop: Spacing.xs, marginBottom: Spacing.xs, color: Colors.text, fontSize: Typography.caption, fontWeight: "800" },
  item: { minHeight: 72, flexDirection: "row", alignItems: "center", marginBottom: Spacing.sm, padding: Spacing.md, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.lg, backgroundColor: Colors.surface },
  icon: { width: 42, height: 42, alignItems: "center", justifyContent: "center", borderRadius: Radius.md, backgroundColor: Colors.primaryLight },
  copy: { flex: 1, marginLeft: Spacing.sm }, label: { color: Colors.text, fontSize: Typography.body, fontWeight: "800" }, detail: { marginTop: 3, color: Colors.subtitle, fontSize: Typography.small },
  empty: { alignItems: "center", paddingVertical: Spacing.xxl }, emptyTitle: { marginTop: Spacing.sm, marginBottom: 3, color: Colors.text, fontSize: Typography.body, fontWeight: "800" },
});
