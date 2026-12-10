import { useRef, useState } from "react";
import { StyleSheet, Text } from "react-native";
import FormField from "../cadastro/FormField";
import { Button, Card } from "../ui";
import { Colors, Spacing } from "../../theme";

type DadosChamado = { telefone: string; descricao: string };
type Props = {
  unidade: string;
  enviarChamado: (dados: DadosChamado) => Promise<void>;
};

export default function FormularioFaltaDeLuz({ unidade, enviarChamado }: Props) {
  const [telefone, setTelefone] = useState("");
  const [descricao, setDescricao] = useState("");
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
    const problema = descricao.trim();
    if (!problema) {
      setErro("Descreva o problema da unidade.");
      return;
    }

    bloqueioEnvio.current = true;
    setEnviando(true);
    setErro("");
    try {
      await enviarChamado({ telefone: somenteDigitos, descricao: problema });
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
      <FormField label="Descrição do problema" required multiline maxLength={1000}
        style={styles.description} value={descricao} onChangeText={setDescricao} editable={!enviando} />
      {erro ? <Text accessibilityRole="alert" style={styles.error}>{erro}</Text> : null}
      <Button title={enviando ? "Registrando…" : "Registrar chamado"} disabled={enviando} onPress={() => void enviar()} />
    </Card>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 20, fontWeight: "700", color: Colors.text },
  unit: { color: Colors.subtitle, marginBottom: Spacing.md },
  description: { minHeight: 100, paddingTop: Spacing.sm, textAlignVertical: "top" },
  error: { color: Colors.danger, marginBottom: Spacing.sm },
});
