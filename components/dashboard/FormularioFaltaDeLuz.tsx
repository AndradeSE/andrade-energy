import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import FormField from "../cadastro/FormField";
import { Button, Card } from "../ui";
import { useAuth } from "../../contexts/AuthContext";
import { me } from "../../services/auth.service";
import { Colors, Spacing } from "../../theme";
import { situacoesFaltaEnergia, type DadosChamadoFaltaEnergia, type SituacaoFaltaEnergia } from "../../services/falta-energia.service";

type Props = {
  unidade: string;
  enviarChamado: (dados: DadosChamadoFaltaEnergia) => Promise<void>;
};

const soDigitos = (valor: unknown) => String(valor ?? "").replace(/\D/g, "").replace(/^55(?=\d{11}$)/, "");

export default function FormularioFaltaDeLuz({ unidade, enviarChamado }: Props) {
  const { user } = useAuth();
  const [telefone, setTelefone] = useState(() => soDigitos(user?.telefone));
  // A sessão nem sempre traz o telefone: busca no cadastro sem apagar o que já foi digitado.
  useEffect(() => {
    if (user?.telefone) return;
    let ativo = true;
    void me("CONSUMIDOR").then(perfil => { if (ativo) setTelefone(atual => atual || soDigitos(perfil.telefone)); }).catch(() => undefined);
    return () => { ativo = false; };
  }, [user?.telefone]);
  const [descricao, setDescricao] = useState("");
  const [situacoes, setSituacoes] = useState<SituacaoFaltaEnergia[]>([]);
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const bloqueioEnvio = useRef(false);

  async function enviar() {
    if (bloqueioEnvio.current) return;
    const somenteDigitos = telefone.replace(/\D/g, "");
    if (!/^[1-9][0-9]9[0-9]{8}$/.test(somenteDigitos)) {
      setErro("Informe um celular com DDD.");
      return;
    }
    const problema = descricao.trim() || "Unidade sem energia elétrica.";
    if (!situacoes.length) {
      setErro("Selecione o que você observou na rede elétrica.");
      return;
    }

    bloqueioEnvio.current = true;
    setEnviando(true);
    setErro("");
    try {
      await enviarChamado({ telefone: somenteDigitos, descricao: problema, situacoes });
    } catch {
      setErro("Não foi possível confirmar o registro do chamado. Consulte o histórico antes de tentar novamente.");
    } finally {
      bloqueioEnvio.current = false;
      setEnviando(false);
    }
  }

  return (
    <Card>
      <Text accessibilityRole="header" style={styles.title}>Estou sem luz</Text>
      <Text style={styles.unit}>Unidade consumidora {unidade}</Text>
      <FormField label="Celular com DDD" required keyboardType="phone-pad" maxLength={16}
        value={telefone} onChangeText={setTelefone} editable={!enviando} />
      <FormField label="Detalhes (opcional)" multiline maxLength={1000}
        style={styles.description} value={descricao} onChangeText={setDescricao} editable={!enviando} />
      <Text style={styles.question}>Você notou alguma destas situações na rede elétrica?</Text>
      <View style={styles.choices}>
        {situacoesFaltaEnergia.map(({ id, label }) => {
          const checked = situacoes.includes(id);
          return <Pressable key={id} accessibilityRole="checkbox" accessibilityState={{ checked, disabled: enviando }}
            disabled={enviando}
            onPress={() => setSituacoes(current => current.includes(id)
              ? current.filter(item => item !== id)
              : id === "NAO_SEI_INFORMAR" ? [id] : [...current.filter(item => item !== "NAO_SEI_INFORMAR"), id])}
            style={styles.choice}>
            <Ionicons name={checked ? "checkbox" : "square-outline"} size={22} color={Colors.primary} />
            <Text style={styles.choiceLabel}>{label}</Text>
          </Pressable>;
        })}
      </View>
      {erro ? <Text accessibilityRole="alert" style={styles.error}>{erro}</Text> : null}
      <Button title={enviando ? "Registrando…" : "Registrar chamado"} disabled={enviando} onPress={() => void enviar()} />
    </Card>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 20, fontWeight: "700", color: Colors.text },
  unit: { color: Colors.subtitle, marginBottom: Spacing.md },
  description: { minHeight: 100, paddingTop: Spacing.sm, textAlignVertical: "top" },
  question: { fontWeight: "700", color: Colors.text },
  choices: { marginBottom: Spacing.md },
  choice: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  choiceLabel: { color: Colors.text, flex: 1 },
  error: { color: Colors.danger, marginBottom: Spacing.sm },
});
