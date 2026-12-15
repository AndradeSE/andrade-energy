import { Ionicons } from "@expo/vector-icons";
import { File, Paths } from "expo-file-system";
import * as FileSystemLegacy from "expo-file-system/legacy";
import * as IntentLauncher from "expo-intent-launcher";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, RefreshControl, StyleSheet, Text, View } from "react-native";
import { TouchableOpacity } from "../components/assistant/AssistantNativeControls";

import { ElasticFlatList as FlatList, EmptyState, Loading, Screen } from "../components/ui";
import { useFaturas } from "../hooks/useFaturas";
import { referenciaContaCemig } from "../services/faturas.service";
import { Colors, Radius, Spacing, Typography } from "../theme";

export default function ContasDeLuz() {
  const { data, isLoading, error, refetch } = useFaturas();
  const baixando: string | undefined = undefined;
  const [atualizando, setAtualizando] = useState(false);
  const contas: any[] = Array.isArray(data) ? data : [];

  async function atualizarPagina() {
    setAtualizando(true);
    try {
      await refetch();
    } finally {
      setAtualizando(false);
    }
  }

  async function abrirPdf(item: any) {
    if (!item.pdf_cemig_url) return Alert.alert("PDF em preparação", "A conta da concessionária ainda não está disponível.");
    router.push({ pathname: "/documento-fatura", params: { uri: item.pdf_cemig_url } });
    return;
  }

  if (isLoading) return <Loading />;
  return <Screen><FlatList
    contentContainerStyle={styles.content}
    data={contas}
    keyExtractor={(item) => item.id}
    refreshControl={<RefreshControl refreshing={atualizando} onRefresh={atualizarPagina} tintColor={Colors.primary} colors={[Colors.primary]} />}
    ListHeaderComponent={<View><View style={styles.heading}><TouchableOpacity accessibilityLabel="Voltar" onPress={() => router.back()} style={styles.back}><Ionicons name="chevron-back" size={23} color={Colors.text} /></TouchableOpacity><View><Text style={styles.title}>Faturas Cemig</Text><Text style={styles.subtitle}>Selecione o PDF da concessionária</Text></View></View></View>}
    ListEmptyComponent={<View style={styles.empty}><EmptyState icon={error ? "alert-circle-outline" : "document-outline"} title={error ? "Não foi possível carregar" : "Nenhuma conta de luz"} subtitle={error ? "Confira sua conexão e tente novamente." : "Os PDFs da concessionária aparecerão aqui quando forem disponibilizados."} /></View>}
    renderItem={({ item }) => {
      const disponivel = Boolean(item.pdf_cemig_url); const carregando = baixando === item.id;
      return <TouchableOpacity activeOpacity={0.84} disabled={carregando} onPress={() => abrirPdf(item)} style={[styles.pdfRow, !disponivel && styles.unavailable]}>
        <View style={styles.pdfIcon}><Ionicons name="document-text-outline" size={25} color={Colors.primary} /></View>
        <View style={styles.pdfInfo}><Text style={styles.pdfTitle}>{referenciaContaCemig(item) ? `Referência ${referenciaContaCemig(item)}` : "Conta de luz"}</Text><Text style={styles.pdfSubtitle}>{!disponivel ? "PDF em preparação" : item.pdf_cemig_demonstrativo ? "Demonstrativa · já incluída na fatura Andrade Energy" : "PDF da concessionária"}</Text></View>
        <Ionicons name={carregando ? "hourglass-outline" : disponivel ? "open-outline" : "time-outline"} size={22} color={disponivel ? Colors.primary : Colors.subtitle} />
      </TouchableOpacity>;
    }}
  /></Screen>;
}

const styles = StyleSheet.create({
  content:{flexGrow:1,padding:Spacing.lg,paddingBottom:Spacing.xxl*2},heading:{flexDirection:"row",alignItems:"center",marginBottom:Spacing.xl,paddingBottom:Spacing.md,borderBottomWidth:1,borderBottomColor:Colors.border},back:{width:38,height:38,alignItems:"center",justifyContent:"center",marginRight:Spacing.xs},title:{color:Colors.text,fontSize:Typography.card,fontWeight:"900"},subtitle:{marginTop:3,color:Colors.subtitle,fontSize:Typography.small},empty:{paddingTop:Spacing.xl},pdfRow:{minHeight:76,flexDirection:"row",alignItems:"center",marginBottom:Spacing.sm,paddingHorizontal:Spacing.md,borderWidth:1,borderColor:"#C9DED1",borderRadius:Radius.lg,backgroundColor:"#F2F8F4"},unavailable:{opacity:.65},pdfIcon:{width:46,height:46,alignItems:"center",justifyContent:"center",borderRadius:Radius.md,backgroundColor:Colors.surface},pdfInfo:{flex:1,marginHorizontal:Spacing.sm},pdfTitle:{color:Colors.text,fontSize:Typography.caption,fontWeight:"900"},pdfSubtitle:{marginTop:4,color:Colors.subtitle,fontSize:Typography.small}
});
