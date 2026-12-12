import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Modal, Platform, RefreshControl, StyleSheet, Text, View } from "react-native";
import { Switch } from "../../components/assistant/AssistantNativeControls";
import { TextInput, TouchableOpacity } from "../../components/assistant/AssistantNativeControls";

import { AppHeader, Card, ElasticScrollView as ScrollView, Loading, Screen } from "../../components/ui";
import { useAuth } from "../../contexts/AuthContext";
import { atualizarEmpresa, criarEmpresa, excluirEmpresa, IdentidadeEmpresa, listarEmpresas, NovaEmpresa } from "../../services/empresas.service";
import { useEmpresa } from "../../contexts/EmpresaContext";
import { Colors, Radius, Spacing, Typography } from "../../theme";
import { emailOpcionalValido, normalizarEmail } from "../../utils/email";

const inicial: NovaEmpresa = { nome: "", slug: "", documento: "", emailSuporte: "", telefoneSuporte: "", dominio: "", logoUrl: "", corPrimaria: "#087A46", corSecundaria: "#F7D75C", identidadePersonalizada: true, nomeRemetente: "", emailRemetente: "", emailResposta: "", dominioEmailVerificado: false };

export default function EmpresasAdmin() {
  const { empresa: empresaAtiva, trocarEmpresa } = useEmpresa();
  const { usuario } = useAuth();
  const [empresas, setEmpresas] = useState<IdentidadeEmpresa[]>([]);
  const [loading, setLoading] = useState(true);
  const [inicializado, setInicializado] = useState(false);
  const [aberto, setAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [editando, setEditando] = useState<IdentidadeEmpresa | null>(null);
  const [form, setForm] = useState<NovaEmpresa>(inicial);
  const [excluindo, setExcluindo] = useState<IdentidadeEmpresa | null>(null);
  const [confirmacaoNome, setConfirmacaoNome] = useState("");
  const carregar = useCallback(async () => {
    setLoading(true);
    try { setEmpresas(await listarEmpresas()); }
    catch (error: any) { Alert.alert("Empresas", error?.response?.data?.message ?? "Não foi possível carregar as empresas."); }
    finally { setLoading(false); setInicializado(true); }
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);
  useEffect(() => {
    if (usuario && usuario.perfil !== "ADMIN") router.replace("/");
  }, [usuario]);
  if (!usuario || usuario.perfil !== "ADMIN") return null;
  if (loading && !inicializado) return <Screen>
    <AppHeader variant="subpage" title="Empresas" subtitle="Ecossistema multiempresa" contextTitle="Empresas parceiras" contextSubtitle="Identidade e dados isolados" icon="layers-outline" />
    <Loading />
  </Screen>;
  const alterar = (campo: keyof NovaEmpresa, valor: any) => setForm((atual) => ({ ...atual, [campo]: valor }));
  function abrirEdicao(empresa: IdentidadeEmpresa) {
    setEditando(empresa);
    setForm({ nome: empresa.nome, slug: empresa.slug, razaoSocial: empresa.razao_social ?? "", documento: empresa.documento ?? "", emailSuporte: empresa.email_suporte ?? "", telefoneSuporte: empresa.telefone_suporte ?? "", dominio: empresa.dominio ?? "", logoUrl: empresa.logo_url ?? "", corPrimaria: empresa.cor_primaria, corSecundaria: empresa.cor_secundaria, identidadePersonalizada: empresa.identidade_personalizada, nomeRemetente: empresa.nome_remetente ?? empresa.nome, emailRemetente: empresa.email_remetente ?? "", emailResposta: empresa.email_resposta ?? empresa.email_suporte ?? "", dominioEmailVerificado: empresa.dominio_email_verificado ?? false });
    setAberto(true);
  }
  function fechar() { setAberto(false); setEditando(null); setForm(inicial); }
  async function confirmarExclusao() {
    if (!excluindo || salvando || confirmacaoNome.trim() !== excluindo.nome.trim()) return;
    setSalvando(true);
    try {
      await excluirEmpresa(excluindo.id, confirmacaoNome.trim());
      setExcluindo(null); setConfirmacaoNome(""); fechar(); await carregar();
      Alert.alert("Empresa excluída", "A empresa foi removida da lista e o acesso foi desativado. O histórico foi preservado.");
    } catch (error: any) { Alert.alert("Não foi possível excluir", error?.response?.data?.message ?? "Tente novamente."); }
    finally { setSalvando(false); }
  }
  async function salvar() {
    if (!form.nome.trim()) return Alert.alert("Nome obrigatório", "Informe o nome da empresa.");
    if (!emailOpcionalValido(form.emailSuporte ?? "")) return Alert.alert("E-mail inválido", "Informe um e-mail de suporte válido ou deixe o campo vazio.");
    if (!emailOpcionalValido(form.emailRemetente ?? "") || !emailOpcionalValido(form.emailResposta ?? "")) return Alert.alert("E-mail inválido", "Revise o remetente e o e-mail de resposta.");
    const dados = { ...form, emailSuporte: normalizarEmail(form.emailSuporte ?? "") };
    setSalvando(true);
    try { if (editando) await atualizarEmpresa(editando.id, { ...dados, ativo: editando.ativo !== false }); else await criarEmpresa(dados); fechar(); await carregar(); Alert.alert(editando ? "Empresa atualizada" : "Empresa criada", editando ? "A identidade foi atualizada." : "A empresa já pode receber usuários, usinas, clientes e faturas isolados."); }
    catch (error: any) { Alert.alert("Não foi possível criar", error?.response?.data?.message ?? error?.message); }
    finally { setSalvando(false); }
  }
  return <Screen>
    <AppHeader variant="subpage" title="Empresas" subtitle="Ecossistema multiempresa" contextTitle="Empresas parceiras" contextSubtitle="Identidade e dados isolados" icon="layers-outline" />
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={loading && inicializado} onRefresh={carregar} colors={[Colors.primary]} />}>
      <View style={styles.intro}><View style={styles.introCopy}><Text style={styles.eyebrow}>ADMINISTRAÇÃO MULTIEMPRESA</Text><Text style={styles.title}>{empresas.length} {empresas.length === 1 ? "empresa no ecossistema" : "empresas no ecossistema"}</Text></View><TouchableOpacity onPress={() => setAberto(true)} style={styles.add}><Ionicons name="add" size={20} color="#FFF" /><Text style={styles.addText}>Nova empresa</Text></TouchableOpacity></View>
      <Text style={styles.help}>Cada empresa possui identidade, usuários e operação separados. Andrade Energy permanece como ambiente padrão e proprietário.</Text>
      {inicializado && !empresas.length ? <Card style={styles.empty}><Ionicons name="business-outline" size={30} color={Colors.primary} /><Text style={styles.emptyTitle}>Nenhuma empresa parceira</Text><Text style={styles.emptyText}>Cadastre a primeira empresa para separar identidade, usuários e operação.</Text></Card> : null}
      {empresas.map((empresa) => <TouchableOpacity key={empresa.id} activeOpacity={0.82} onPress={() => abrirEdicao(empresa)}><Card style={styles.card}>
        <View style={styles.cardTop}>
          {empresa.logo_url ? <Image source={{ uri: empresa.logo_url }} resizeMode="contain" style={styles.brandImage} /> : <View style={[styles.brand, { backgroundColor: empresa.cor_primaria || Colors.primary }]}><Text style={styles.brandText}>{empresa.nome.slice(0, 2).toUpperCase()}</Text></View>}
          <View style={styles.copy}><Text numberOfLines={2} style={styles.name}>{empresa.nome}</Text><Text numberOfLines={2} style={styles.meta}>{empresa.empresa_proprietaria ? "Empresa proprietária · ambiente padrão" : empresa.identidade_personalizada ? "Identidade própria ativa" : "Identidade Andrade Energy"}</Text></View>
          <View style={[styles.status, empresa.ativo === false && styles.statusInactive]}><View style={[styles.statusDot, empresa.ativo === false && styles.statusDotInactive]} /><Text style={[styles.statusText, empresa.ativo === false && styles.statusTextInactive]}>{empresa.ativo === false ? "Inativa" : "Ativa"}</Text></View>
        </View>
        <View style={styles.divider} />
        <View style={styles.cardBottom}><View style={styles.colors}><View style={[styles.dot, { backgroundColor: empresa.cor_primaria || Colors.primary }]} /><View style={[styles.dot, { backgroundColor: empresa.cor_secundaria || Colors.secondary }]} /><Text numberOfLines={1} style={styles.slug}>{empresa.slug}</Text></View><View style={styles.editHint}><Text style={styles.editText}>Ver e editar</Text><Ionicons name="chevron-forward" size={16} color={Colors.primary} /></View></View>
        <TouchableOpacity disabled={empresaAtiva.id === empresa.id} onPress={async (evento) => { evento.stopPropagation(); try { await trocarEmpresa(empresa.id); Alert.alert("Ambiente alterado", `Agora você está operando ${empresa.nome}.`); } catch (error: any) { Alert.alert("Empresas", error?.response?.data?.message ?? "Não foi possível trocar o ambiente."); } }} style={[styles.save, { marginTop: 12 }, empresaAtiva.id === empresa.id && { opacity: 0.55 }]}><Text style={styles.saveText}>{empresaAtiva.id === empresa.id ? "Ambiente atual" : "Operar esta empresa"}</Text></TouchableOpacity>
        {!empresa.empresa_proprietaria ? <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Excluir empresa ${empresa.nome}`} disabled={salvando || empresaAtiva.id === empresa.id} onPress={(evento) => { evento.stopPropagation(); setConfirmacaoNome(""); setExcluindo(empresa); }} style={{ minHeight: 48, marginTop: 10, borderRadius: 12, borderWidth: 1, borderColor: "#E6B8B8", backgroundColor: "#FFF3F3", flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", opacity: empresaAtiva.id === empresa.id ? 0.5 : 1 }}><Ionicons name="trash-outline" size={18} color="#B42318" /><Text style={{ color: "#B42318", fontWeight: "700" }}>Excluir empresa</Text></TouchableOpacity> : null}
        {!empresa.empresa_proprietaria && empresaAtiva.id === empresa.id ? <Text style={styles.meta}>Troque para Andrade Energy para excluir esta empresa.</Text> : null}
      </Card></TouchableOpacity>)}
    </ScrollView>
    <Modal transparent visible={Boolean(excluindo)} animationType="fade" onRequestClose={() => { if (!salvando) setExcluindo(null); }}><KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={[styles.backdrop, { justifyContent: "center", padding: Spacing.lg }]}><View style={{ backgroundColor: Colors.surface, borderRadius: Radius.xl, padding: Spacing.lg, gap: 16 }}><Text style={styles.modalTitle}>Excluir empresa?</Text><Text style={styles.help}>{excluindo?.nome} será removida da lista e ficará sem acesso. Usuários, documentos e histórico serão preservados.</Text><Text style={styles.label}>Digite o nome da empresa para confirmar</Text><TextInput accessibilityLabel="Nome da empresa para confirmar exclusão" value={confirmacaoNome} onChangeText={setConfirmacaoNome} autoCapitalize="none" autoCorrect={false} editable={!salvando} style={styles.input} /><TouchableOpacity accessibilityRole="button" disabled={salvando || !excluindo || confirmacaoNome.trim() !== excluindo.nome.trim()} onPress={() => void confirmarExclusao()} style={[styles.save, { backgroundColor: "#B42318", opacity: salvando || !excluindo || confirmacaoNome.trim() !== excluindo.nome.trim() ? 0.45 : 1 }]}>{salvando ? <ActivityIndicator color="#FFF" /> : <Text style={styles.saveText}>Confirmar exclusão</Text>}</TouchableOpacity><TouchableOpacity disabled={salvando} onPress={() => setExcluindo(null)} style={{ minHeight: 44, alignItems: "center", justifyContent: "center" }}><Text style={styles.editText}>Cancelar</Text></TouchableOpacity></View></KeyboardAvoidingView></Modal>
    <Modal animationType="slide" transparent visible={aberto} onRequestClose={fechar}><KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.backdrop}><View style={styles.modal}><View style={styles.modalHeader}><View style={styles.modalTitleCopy}><Text style={styles.modalEyebrow}>{editando ? "EMPRESA PARCEIRA" : "NOVA PARCERIA"}</Text><Text style={styles.modalTitle}>{editando ? "Editar empresa" : "Nova empresa"}</Text></View><TouchableOpacity accessibilityLabel="Fechar" hitSlop={12} onPress={fechar} style={styles.close}><Ionicons name="close" size={24} color={Colors.text} /></TouchableOpacity></View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.form}>{([['nome','Nome da empresa'],['razaoSocial','Razão social'],['slug','Identificador (slug)'],['documento','CNPJ/CPF'],['emailSuporte','E-mail de suporte'],['telefoneSuporte','Telefone de suporte'],['dominio','Domínio'],['logoUrl','URL da logo'],['corPrimaria','Cor principal'],['corSecundaria','Cor secundária'],['nomeRemetente','Nome exibido nos e-mails'],['emailRemetente','E-mail remetente (From)'],['emailResposta','E-mail para respostas (Reply-To)']] as [keyof NovaEmpresa,string][]).map(([campo,label]) => <View key={campo}><Text style={styles.label}>{label}</Text><TextInput autoCapitalize={campo === 'nome' || campo === 'razaoSocial' || campo === 'nomeRemetente' ? 'words' : 'none'} autoCorrect={false} keyboardType={['emailSuporte','emailRemetente','emailResposta'].includes(campo) ? 'email-address' : 'default'} onChangeText={(v) => alterar(campo, ['emailSuporte','emailRemetente','emailResposta'].includes(campo) ? normalizarEmail(v) : v)} placeholder={label} placeholderTextColor={Colors.subtitle} style={styles.input} value={String(form[campo] ?? '')} /></View>)}
        <View style={styles.switchRow}><View style={styles.copy}><Text style={styles.name}>Domínio de e-mail verificado</Text><Text style={styles.meta}>Ative somente depois de validar o domínio no Resend. Até lá, o sistema usa o domínio padrão com o nome desta empresa.</Text></View><Switch value={Boolean(form.dominioEmailVerificado)} onValueChange={(v) => alterar('dominioEmailVerificado',v)} /></View>
        <View style={styles.switchRow}><View style={styles.copy}><Text style={styles.name}>Identidade própria</Text><Text style={styles.meta}>Usar logo e cores desta empresa no app.</Text></View><Switch value={Boolean(form.identidadePersonalizada)} onValueChange={(v) => alterar('identidadePersonalizada',v)} /></View>
        {editando && !editando.empresa_proprietaria ? <View style={styles.switchRow}><View style={styles.copy}><Text style={styles.name}>Empresa ativa</Text><Text style={styles.meta}>Permite que os usuários acessem esta operação.</Text></View><Switch value={editando.ativo !== false} onValueChange={(v) => setEditando((atual) => atual ? { ...atual, ativo: v } : atual)} /></View> : null}
        <TouchableOpacity disabled={salvando} onPress={salvar} style={styles.save}>{salvando ? <ActivityIndicator color="#FFF" /> : <Text style={styles.saveText}>{editando ? "Salvar alterações" : "Criar empresa"}</Text>}</TouchableOpacity>
      </ScrollView></View></KeyboardAvoidingView></Modal>
  </Screen>;
}

const styles = StyleSheet.create({ content:{padding:Spacing.lg,paddingBottom:Spacing.xxl},intro:{gap:Spacing.md},introCopy:{minWidth:0},eyebrow:{color:Colors.primary,fontSize:12,fontWeight:'900',letterSpacing:1},title:{marginTop:4,color:Colors.text,fontSize:Typography.title,fontWeight:'900'},help:{marginVertical:Spacing.md,color:Colors.subtitle,lineHeight:19},add:{alignSelf:'flex-start',minHeight:42,flexDirection:'row',alignItems:'center',gap:5,paddingHorizontal:Spacing.md,borderRadius:Radius.round,backgroundColor:Colors.primary},addText:{color:'#FFF',fontWeight:'900'},loading:{alignItems:'center',gap:8,paddingVertical:Spacing.xl},loadingText:{color:Colors.subtitle,fontSize:12},empty:{alignItems:'center',paddingVertical:Spacing.xl},emptyTitle:{marginTop:Spacing.sm,color:Colors.text,fontWeight:'900'},emptyText:{marginTop:5,maxWidth:280,color:Colors.subtitle,textAlign:'center',lineHeight:18},card:{marginBottom:Spacing.sm,padding:Spacing.md},cardTop:{flexDirection:'row',alignItems:'center'},brand:{width:48,height:48,alignItems:'center',justifyContent:'center',borderRadius:Radius.md},brandImage:{width:48,height:48,borderRadius:Radius.md,backgroundColor:'#FFF'},brandText:{color:'#FFF',fontWeight:'900'},copy:{flex:1,minWidth:0,marginHorizontal:Spacing.sm},name:{color:Colors.text,fontWeight:'800'},meta:{marginTop:3,color:Colors.subtitle,fontSize:12,lineHeight:16},status:{flexDirection:'row',alignItems:'center',gap:4,paddingHorizontal:8,paddingVertical:5,borderRadius:Radius.round,backgroundColor:'#E5F5EC'},statusInactive:{backgroundColor:'#F1F3F4'},statusDot:{width:7,height:7,borderRadius:4,backgroundColor:Colors.success},statusDotInactive:{backgroundColor:Colors.subtitle},statusText:{color:Colors.success,fontSize:12,fontWeight:'900'},statusTextInactive:{color:Colors.subtitle},divider:{height:1,marginVertical:Spacing.sm,backgroundColor:Colors.border},cardBottom:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:Spacing.sm},colors:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:5},dot:{width:12,height:12,borderRadius:6},slug:{flex:1,marginLeft:3,color:Colors.subtitle,fontSize:12},editHint:{flexDirection:'row',alignItems:'center'},editText:{color:Colors.primary,fontSize:12,fontWeight:'800'},backdrop:{flex:1,justifyContent:'flex-end',backgroundColor:'rgba(15,23,42,.45)'},modal:{maxHeight:'94%',borderTopLeftRadius:Radius.xl,borderTopRightRadius:Radius.xl,backgroundColor:Colors.surface,overflow:'hidden'},modalHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',padding:Spacing.lg,borderBottomWidth:1,borderBottomColor:Colors.border},modalTitleCopy:{flex:1,minWidth:0},modalEyebrow:{color:Colors.primary,fontSize:12,fontWeight:'900',letterSpacing:1},modalTitle:{marginTop:3,color:Colors.text,fontSize:Typography.title,fontWeight:'900'},close:{width:40,height:40,alignItems:'center',justifyContent:'center',borderRadius:20,backgroundColor:Colors.background},form:{padding:Spacing.lg,paddingBottom:Spacing.xxl},label:{marginTop:Spacing.sm,marginBottom:5,color:Colors.text,fontSize:12,fontWeight:'800'},input:{minHeight:48,paddingHorizontal:Spacing.md,borderWidth:1,borderColor:Colors.border,borderRadius:Radius.md,color:Colors.text,backgroundColor:Colors.background},switchRow:{flexDirection:'row',alignItems:'center',marginTop:Spacing.lg},save:{minHeight:52,alignItems:'center',justifyContent:'center',marginTop:Spacing.lg,borderRadius:Radius.round,backgroundColor:Colors.primary},saveText:{color:'#FFF',fontWeight:'900'} });
