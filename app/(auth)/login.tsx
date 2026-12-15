import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { ActivityIndicator, Alert, Image, ImageBackground, KeyboardAvoidingView, Platform, StatusBar, StyleSheet, Switch, Text, View } from "react-native";
import { TextInput, TouchableOpacity } from "../../components/assistant/AssistantNativeControls";
import { SafeAreaView } from "react-native-safe-area-context";

import { ElasticScrollView as ScrollView } from "../../components/ui/ElasticScroll";
import PortalBrandLogo from "../../components/brand/PortalBrandLogo";
import { useAuth } from "../../contexts/AuthContext";
import { login } from "../../services/auth.service";
import { ativarDigital, autenticarComDigital, verificarDigitalDisponivel } from "../../services/biometric.service";
import { APP_DISPLAY_NAME, IS_GERADOR_APP } from "../../config/appVariant";
import { solicitarReenvioConvite } from "../../services/convites.service";
import { Colors, Radius, Spacing, Typography } from "../../theme";

export default function Login() {
  const { login: salvarSessao, refreshDigitalStatus } = useAuth();
  const senhaRef = useRef<TextInput>(null);
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [loading, setLoading] = useState(false);
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [ativarBiometria, setAtivarBiometria] = useState(false);
  const [erroEmail, setErroEmail] = useState("");
  const [erroSenha, setErroSenha] = useState("");
  const [reenviandoConvite, setReenviandoConvite] = useState(false);

  async function solicitarNovoConvite() {
    const emailNormalizado = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNormalizado)) {
      setErroEmail("Informe o e-mail do convite.");
      return;
    }
    try {
      setReenviandoConvite(true);
      const resultado = await solicitarReenvioConvite(emailNormalizado);
      Alert.alert("Solicitação recebida", resultado.message);
    } catch {
      Alert.alert("Solicitação recebida", "Se houver um convite pendente para este e-mail, enviaremos um novo link.");
    } finally { setReenviandoConvite(false); }
  }

  async function entrar(ativarBiometria = false) {
    if (loading) return;

    const emailNormalizado = email.trim().toLowerCase();
    const emailValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNormalizado);
    setErroEmail(emailValido ? "" : "Informe um e-mail válido.");
    setErroSenha(senha ? "" : "Informe sua senha.");
    if (!emailValido || !senha) return;

    try {
      setLoading(true);
      const resposta = await login(emailNormalizado, senha, IS_GERADOR_APP ? "GERADOR" : "CONSUMIDOR");
      await salvarSessao(resposta.token, resposta.usuario);
      if (ativarBiometria) {
        const disponivel = await verificarDigitalDisponivel();
        if (!disponivel) {
          Alert.alert("Biometria indisponível", "Cadastre uma impressão digital ou rosto nas configurações do aparelho e tente novamente.");
        } else {
          const resultado = await autenticarComDigital();
          if (resultado.success && resposta.usuario?.id) {
            await ativarDigital(resposta.usuario?.id);
            await refreshDigitalStatus();
            Alert.alert("Biometria ativada", "Nos próximos acessos, você poderá entrar usando a biometria do aparelho.");
          } else if (resultado.success) {
            Alert.alert("Não foi possível ativar", "Não identificamos sua conta para salvar a preferência de biometria.");
          }
        }
      }
      const colaboradorComercial = resposta.usuario?.papel_empresa === "COLABORADOR_COMERCIAL";
      router.replace((colaboradorComercial ? "/admin/comercial" : resposta.usuario?.perfil === "ADMIN" && IS_GERADOR_APP ? "/admin/escolher-area" : IS_GERADOR_APP ? "/selecionar-unidade" : "/selecionar-gerador") as any);
    } catch (erro: any) {
      Alert.alert(
        "Não foi possível entrar",
        erro?.response?.data?.message ?? erro?.message ?? "Confira seu e-mail, sua senha e tente novamente."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar backgroundColor="#00583D" barStyle="light-content" />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.keyboard}>
        <ScrollView
          bounces={false}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets
          showsVerticalScrollIndicator={false}
        >
          <ImageBackground
            resizeMode="cover"
            source={require("../../assets/images/login-solar-header.png")}
            style={styles.brandArea}
          >
            <View style={styles.logoPanel}>
              {/* Logo nova (vetor), a mesma do topo do app; a imagem antiga trazia a logo velha. */}
              <PortalBrandLogo height={86} light={false} width={300} />
            </View>
            <View style={styles.brandCaption}>
              <Text style={styles.appName}>{APP_DISPLAY_NAME}</Text>
              <Text style={styles.brandSubtitle}>Energia inteligente, simples e transparente</Text>
            </View>
          </ImageBackground>

          <View style={styles.formCard}>
            <Text style={styles.title}>{IS_GERADOR_APP ? "Entrar como gerador" : "Entrar como cliente"}</Text>
            <Text style={styles.subtitle}>{IS_GERADOR_APP ? "Usinas, clientes, faturas e operação." : "Economia, faturas e contratos."}</Text>

            <Text style={styles.label}>E-mail</Text>
            <View style={[styles.inputContainer, Boolean(erroEmail) && styles.inputError]}>
              <Ionicons name="mail-outline" size={20} color={Colors.subtitle} />
              <TextInput
                accessibilityLabel="E-mail"
                autoCapitalize="none"
                autoComplete="email"
                autoCorrect={false}
                keyboardType="email-address"
                onChangeText={(valor) => { setEmail(valor); if (erroEmail) setErroEmail(""); }}
                onSubmitEditing={() => senhaRef.current?.focus()}
                placeholder="seu@email.com"
                placeholderTextColor="#92979F"
                returnKeyType="next"
                style={styles.input}
                value={email}
              />
            </View>
            {erroEmail ? <Text style={styles.errorText}>{erroEmail}</Text> : null}

            <Text style={styles.label}>Senha</Text>
            <View style={[styles.inputContainer, Boolean(erroSenha) && styles.inputError]}>
              <Ionicons name="lock-closed-outline" size={20} color={Colors.subtitle} />
              <TextInput
                ref={senhaRef}
                accessibilityLabel="Senha"
                autoCapitalize="none"
                autoComplete="current-password"
                onChangeText={(valor) => { setSenha(valor); if (erroSenha) setErroSenha(""); }}
                onSubmitEditing={() => void entrar(ativarBiometria)}
                placeholder="Digite sua senha"
                placeholderTextColor="#92979F"
                returnKeyType="done"
                secureTextEntry={!mostrarSenha}
                style={styles.input}
                value={senha}
              />
              <TouchableOpacity accessibilityLabel={mostrarSenha ? "Ocultar senha" : "Mostrar senha"} onPress={() => setMostrarSenha((atual) => !atual)} style={styles.eyeButton}>
                <Ionicons name={mostrarSenha ? "eye-off-outline" : "eye-outline"} size={21} color={Colors.subtitle} />
              </TouchableOpacity>
            </View>
            {erroSenha ? <Text style={styles.errorText}>{erroSenha}</Text> : null}

            <TouchableOpacity activeOpacity={0.84} disabled={loading} onPress={() => void entrar(ativarBiometria)} style={[styles.loginButton, loading && styles.loginButtonDisabled]}>
              {loading ? <ActivityIndicator color={Colors.surface} /> : <><Text style={styles.loginText}>Entrar</Text><Ionicons name="arrow-forward" size={20} color={Colors.surface} /></>}
            </TouchableOpacity>

            <View style={styles.accessActions}>
              <View style={styles.biometricControl}>
                <View style={styles.biometricCopy}>
                  <View style={styles.biometricIcon}><Ionicons name="finger-print-outline" size={21} color={Colors.primary} /></View>
                  <View style={styles.biometricTextGroup}>
                    <Text style={styles.biometricLabel}>Entrar com biometria</Text>
                    <Text style={styles.biometricHint}>Ativar para os próximos acessos</Text>
                  </View>
                </View>
                <View style={styles.biometricToggle}>
                  <Switch
                    accessibilityLabel={ativarBiometria ? "Desligar ativação da biometria" : "Ligar ativação da biometria"}
                    disabled={loading}
                    ios_backgroundColor="#AEB4BA"
                    onValueChange={setAtivarBiometria}
                    thumbColor={Colors.surface}
                    trackColor={{ false: "#AEB4BA", true: Colors.primary }}
                    value={ativarBiometria}
                  />
                  <Text style={[styles.biometricState, ativarBiometria && styles.biometricStateEnabled]}>{ativarBiometria ? "Ativada" : "Desativada"}</Text>
                </View>
              </View>

              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => router.push("/(auth)/esqueci-senha")}
                style={styles.forgotButton}
              >
                <Ionicons name="key-outline" size={17} color={Colors.primary} />
                <Text style={styles.forgotText}>Esqueceu sua senha?</Text>
                <Ionicons name="chevron-forward" size={17} color={Colors.primary} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity accessibilityRole="button" activeOpacity={0.8} onPress={() => router.push("/(auth)/criar-conta")} style={styles.createAccountButton}>
              <Ionicons name={IS_GERADOR_APP ? "person-add-outline" : "mail-open-outline"} size={20} color={Colors.primary} />
              <Text style={styles.createAccountButtonText}>Aceitar convite e criar conta</Text>
            </TouchableOpacity>
            {!IS_GERADOR_APP ? <TouchableOpacity accessibilityRole="button" disabled={reenviandoConvite} onPress={() => void solicitarNovoConvite()} style={styles.resendInviteButton}>
              {reenviandoConvite ? <ActivityIndicator color={Colors.primary} /> : <><Ionicons name="refresh-outline" size={18} color={Colors.primary} /><Text style={styles.resendInviteText}>Solicitar reenvio do convite</Text></>}
            </TouchableOpacity> : null}

            <View style={styles.securityRow}>
              <Ionicons name="shield-checkmark-outline" size={17} color={Colors.primary} />
              <Text style={styles.securityText}>Acesso protegido aos seus dados de energia</Text>
            </View>
          </View>

          <Text style={styles.footer}>© 2026 Andrade Energy</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F5F6F5" },
  keyboard: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xl, backgroundColor: "#F5F6F5" },
  brandArea: { alignItems: "center", marginHorizontal: -Spacing.lg, marginBottom: Spacing.md, paddingHorizontal: Spacing.lg, paddingTop: Spacing.xs, paddingBottom: Spacing.md, overflow: "hidden", backgroundColor: "#F5F6F5" },
  logoPanel: { width: "112%", maxWidth: 430, height: 104, alignItems: "center", justifyContent: "center" },
  brandLogo: { width: "100%", height: 98, resizeMode: "contain" },
  brandCaption: { alignItems: "center", paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs, borderRadius: Radius.md, backgroundColor: "rgba(8,47,38,0.82)" },
  appName: { color: Colors.surface, fontSize: Typography.body, fontWeight: "900" },
  brandSubtitle: { marginTop: 2, color: Colors.surface, fontSize: Typography.small, textAlign: "center" },
  formCard: { padding: Spacing.lg, borderWidth: 1, borderColor: "#C9DED1", borderRadius: Radius.xl, backgroundColor: "#F2F8F4", shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  title: { color: Colors.text, fontSize: Typography.section, fontWeight: "900" },
  subtitle: { marginTop: 4, marginBottom: Spacing.xs, color: Colors.subtitle, fontSize: Typography.caption, lineHeight: 20 },
  label: { marginTop: Spacing.sm, marginBottom: 6, color: Colors.text, fontSize: Typography.small, fontWeight: "800" },
  inputContainer: { minHeight: 54, flexDirection: "row", alignItems: "center", paddingHorizontal: Spacing.md, borderWidth: 1, borderColor: "#C7CACD", borderRadius: Radius.md, backgroundColor: Colors.surface },
  inputError: { borderColor: Colors.danger },
  input: { flex: 1, height: 52, marginLeft: Spacing.xs, color: Colors.text, fontSize: Typography.body },
  eyeButton: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
  errorText: { marginTop: 5, color: Colors.danger, fontSize: Typography.small },
  accessActions: { gap: Spacing.sm, marginTop: Spacing.md },
  forgotButton: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.xs, paddingHorizontal: Spacing.sm, borderRadius: Radius.md },
  forgotText: { flex: 1, color: Colors.primary, fontSize: Typography.small, fontWeight: "800", textAlign: "center" },
  biometricControl: { minHeight: 66, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: Spacing.sm, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.sm, borderWidth: 1, borderColor: "#C7CACD", borderRadius: Radius.md, backgroundColor: "rgba(255,255,255,0.55)" },
  biometricCopy: { flex: 1, flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  biometricIcon: { width: 38, height: 38, alignItems: "center", justifyContent: "center", borderRadius: 19, backgroundColor: "#E7F2EC" },
  biometricTextGroup: { flex: 1 },
  biometricLabel: { color: Colors.text, fontSize: Typography.small, fontWeight: "900" },
  biometricHint: { marginTop: 2, color: Colors.subtitle, fontSize: 12, lineHeight: 16 },
  biometricToggle: { alignItems: "center", justifyContent: "center" },
  biometricState: { marginTop: 1, color: Colors.subtitle, fontSize: 12, fontWeight: "900" },
  biometricStateEnabled: { color: Colors.primary },
  loginButton: { minHeight: 56, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.xs, marginTop: Spacing.md, borderRadius: Radius.md, backgroundColor: Colors.primary },
  loginButtonDisabled: { opacity: 0.7 },
  loginText: { color: Colors.surface, fontSize: Typography.body, fontWeight: "900" },
  createAccountButton: { minHeight: 54, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.xs, marginTop: Spacing.sm, borderWidth: 1.5, borderColor: Colors.primary, borderRadius: Radius.md, backgroundColor: "rgba(255,255,255,0.45)" },
  createAccountButtonText: { color: Colors.primary, fontSize: Typography.body, fontWeight: "900" },
  resendInviteButton: { minHeight: 46, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.xs, marginTop: Spacing.xs },
  resendInviteText: { color: Colors.primary, fontSize: Typography.small, fontWeight: "800" },
  securityRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", marginTop: Spacing.md },
  securityText: { marginLeft: 6, color: Colors.subtitle, fontSize: 12 },
  footer: { marginTop: Spacing.lg, color: Colors.subtitle, fontSize: Typography.small, textAlign: "center" },
});
