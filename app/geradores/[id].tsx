import { IndicatorGradient } from "../../components/ui/IndicatorGradient";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { TouchableOpacity } from "../../components/assistant/AssistantNativeControls";

import { ElasticScrollView as ScrollView, Loading, Screen } from "../../components/ui";
import { obterPainelComercial, PainelComercial, removerGerador } from "../../services/comercial.service";
import { Colors, Radius, Shadows, Spacing, Typography } from "../../theme";
import { useAuth } from "../../contexts/AuthContext";

const dataBr = (value: unknown) => value ? new Date(`${String(value).slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR") : "—";

export default function DetalhesGerador() {
  const { usuario } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [painel, setPainel] = useState<PainelComercial | null>(null);
  const [loading, setLoading] = useState(true);
  const [removendo, setRemovendo] = useState(false);
  useEffect(() => { void obterPainelComercial().then(setPainel).catch((error:any)=>Alert.alert("Gerador", error?.response?.data?.message ?? "Não foi possível carregar as informações.")).finally(()=>setLoading(false)); }, []);
  const gerador = painel?.geradores?.find((item:any)=>String(item.id)===String(id));
  const assinatura = painel?.assinaturas?.find((item:any)=>String(item.gerador_id)===String(id) && item.status!=="CANCELADA");
  function confirmarRemocao() {
    if (removendo || String(usuario?.papel_empresa ?? "").startsWith("COLABORADOR_")) return;
    if (gerador?.perfil === "ADMIN" || String(id) === String(usuario?.id)) {
      Alert.alert("Conta protegida", "Contas administradoras e a própria conta não podem ser removidas por esta tela.");
      return;
    }
    Alert.alert("Remover gerador", `Remover o acesso de ${gerador?.nome ?? "este gerador"}? A assinatura será cancelada e o histórico financeiro será preservado.`, [
      { text: "Cancelar", style: "cancel" },
      { text: "Remover", style: "destructive", onPress: async () => {
        try {
          setRemovendo(true);
          await removerGerador(String(id));
          Alert.alert("Gerador removido", "O acesso e as cobranças futuras foram encerrados.");
          router.replace("/geradores/gestao" as any);
        } catch (error: any) {
          const status = error?.response?.status;
          const detalhe = status === 401 ? "Sua sessão expirou. Entre novamente antes de remover o gerador." : error?.response?.data?.message ?? (status ? `O servidor retornou HTTP ${status}.` : "Não houve resposta do servidor. Verifique a conexão.");
          Alert.alert("Não foi possível remover", detalhe);
        } finally { setRemovendo(false); }
      } },
    ]);
  }
  if (loading) return <Screen><Loading /></Screen>;
  if (!gerador) return <Screen><View style={styles.state}><Text style={[styles.title, { color: Colors.text }]}>Gerador não encontrado</Text><TouchableOpacity onPress={()=>router.back()}><Text style={styles.link}>Voltar</Text></TouchableOpacity></View></Screen>;
  const metrics = [
    ["business-outline", "Usinas cadastradas", String(gerador.total_usinas ?? "Não informado")],
    ["flash-outline", "UCs ativas", String(gerador.total_ucs_ativas ?? "Não informado")],
    ["card-outline", "Plano", assinatura?.plano?.nome ?? "Sem plano"],
    ["calendar-outline", "Vencimento", dataBr(assinatura?.proximo_vencimento)],
  ];
  return <Screen><ScrollView contentContainerStyle={styles.content}><TouchableOpacity onPress={()=>router.back()} style={styles.back}><Ionicons name="arrow-back" size={22} color={Colors.primaryDark}/></TouchableOpacity><View style={styles.hero}><IndicatorGradient radius={Radius.xl} /><View style={styles.avatar}><Text style={styles.avatarText}>{String(gerador.nome??"G").charAt(0).toUpperCase()}</Text></View><Text style={styles.eyebrow}>INFORMAÇÕES DO GERADOR</Text><Text style={styles.title}>{gerador.nome}</Text><Text style={styles.subtitle}>{gerador.email ?? "E-mail não informado"}</Text><View style={styles.status}><Text>{gerador.perfil === "ADMIN" ? "ADMINISTRADOR · FIXO" : assinatura?.status ?? (gerador.ativo ? "SEM ASSINATURA" : "INATIVO")}</Text></View></View><View style={styles.grid}>{metrics.map(([icon,label,value])=><View style={styles.metric} key={label}><Ionicons name={icon as any} size={22} color={Colors.primary}/><Text style={styles.metricLabel}>{label}</Text><Text style={styles.metricValue}>{value}</Text></View>)}</View><View style={styles.info}><Text style={styles.infoTitle}>Dados da conta</Text><Row label="Nome completo" value={gerador.nome ?? "Não informado"}/><Row label="E-mail" value={gerador.email ?? "Não informado"}/><Row label="Telefone" value={gerador.telefone ?? "Não informado"}/><Row label="CPF" value={gerador.cpf ?? "Não informado"}/><Row label="Perfil" value={gerador.perfil ?? "GESTOR"}/><Row label="Cadastro" value={dataBr(gerador.created_at)}/><Row label="Início do acesso" value={dataBr(assinatura?.inicio_em)}/><Row label="Situação da conta" value={gerador.ativo ? "Ativa" : "Inativa"}/></View>{gerador.perfil === "ADMIN" || String(usuario?.papel_empresa ?? "").startsWith("COLABORADOR_") ? <View style={styles.protected}><Ionicons name="shield-checkmark-outline" size={20} color={Colors.primary}/><Text style={styles.protectedText}>{gerador.perfil === "ADMIN" ? "Conta administrativa fixa e protegida contra remoção." : "Acesso de consulta. Alterações administrativas são feitas pelo ADM."}</Text></View> : <TouchableOpacity disabled={removendo} onPress={confirmarRemocao} style={[styles.removeButton, removendo && styles.disabled]}><Ionicons name="trash-outline" size={20} color={Colors.danger}/><Text style={styles.removeText}>{removendo ? "Removendo..." : "Remover gerador"}</Text></TouchableOpacity>}</ScrollView></Screen>;
}

function Row({label,value}:{label:string;value:string}) { return <View style={styles.row}><Text style={styles.rowLabel}>{label}</Text><Text style={styles.rowValue}>{value}</Text></View>; }

const styles=StyleSheet.create({content:{padding:Spacing.lg,paddingBottom:Spacing.xxl},state:{flex:1,alignItems:"center",justifyContent:"center",gap:Spacing.md},back:{width:44,height:44,alignItems:"center",justifyContent:"center",marginBottom:Spacing.md,borderRadius:Radius.round,backgroundColor:Colors.primaryLight},hero:{alignItems:"center",padding:Spacing.xl,borderRadius:Radius.xl,backgroundColor:Colors.primaryDark,...Shadows.card},avatar:{width:68,height:68,alignItems:"center",justifyContent:"center",marginBottom:Spacing.md,borderRadius:Radius.round,backgroundColor:"#F7D75C"},avatarText:{color:Colors.primaryDark,fontSize:28,fontWeight:"900"},eyebrow:{color:"#A7F3D0",fontSize:12,fontWeight:"900",letterSpacing:1},title:{marginTop:5,color:"#FFF",fontSize:Typography.title,fontWeight:"900",textAlign:"center"},subtitle:{marginTop:4,color:"#CDEBDE",textAlign:"center"},status:{marginTop:Spacing.md,paddingHorizontal:12,paddingVertical:7,borderRadius:Radius.round,backgroundColor:"rgba(255,255,255,.12)"},grid:{flexDirection:"row",flexWrap:"wrap",gap:Spacing.sm,marginTop:Spacing.lg},metric:{width:"48%",minHeight:118,padding:Spacing.md,borderWidth:1,borderColor:Colors.border,borderRadius:Radius.lg,backgroundColor:Colors.surface},metricLabel:{marginTop:Spacing.sm,color:Colors.subtitle,fontSize:12,fontWeight:"700"},metricValue:{marginTop:4,color:Colors.text,fontWeight:"900"},info:{marginTop:Spacing.lg,padding:Spacing.lg,borderRadius:Radius.xl,backgroundColor:Colors.surface},infoTitle:{marginBottom:Spacing.sm,color:Colors.text,fontSize:Typography.card,fontWeight:"900"},row:{flexDirection:"row",justifyContent:"space-between",gap:Spacing.md,paddingVertical:12,borderBottomWidth:1,borderBottomColor:Colors.border},rowLabel:{color:Colors.subtitle},rowValue:{flex:1,color:Colors.text,fontWeight:"800",textAlign:"right"},link:{color:Colors.primary,fontWeight:"800"},protected:{minHeight:52,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:8,marginTop:Spacing.lg,paddingHorizontal:Spacing.md,borderWidth:1,borderColor:"#C7D9D0",borderRadius:Radius.lg,backgroundColor:Colors.primaryLight},protectedText:{flex:1,color:Colors.primary,fontWeight:"800"},removeButton:{minHeight:52,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:8,marginTop:Spacing.lg,borderWidth:1,borderColor:"#F3B8B8",borderRadius:Radius.lg,backgroundColor:"#FFF5F5"},removeText:{color:Colors.danger,fontWeight:"900"},disabled:{opacity:.55}});
