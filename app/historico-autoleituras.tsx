import { mesReferencia } from "../utils/mes-referencia";
import { useCallback, useState } from "react";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { AppHeader, Button, Card, Loading, Screen } from "../components/ui";
import { useAuth } from "../contexts/AuthContext";
import { listarMinhasAutoleituras } from "../services/clientes.service";
import { formatarDataBrasileira } from "../services/faturas.service";
import { Colors, Spacing } from "../theme";
import { estadoExibido, naoEnviadaNoPrazo, ultimoDiaEnvio } from "../utils/prazo-leitura";

type Leitura = Awaited<ReturnType<typeof listarMinhasAutoleituras>>[number];

const estados: Record<Leitura["estado"], string> = {
  RECEBIDA: "Recebida pela Andrade Energy",
  EM_ENVIO: "Envio à Cemig em andamento",
  ENVIADA: "Enviada à Cemig",
  RECUSADA: "Recusada pela Cemig",
  EM_REVISAO: "Aguardando conferência",
  NAO_ENVIADA: "Não enviada · prazo da Cemig encerrado",
};

export default function HistoricoAutoleituras() {
  const { unidadeSelecionada } = useAuth();
  const params = useLocalSearchParams<{ id?: string; numero?: string }>();
  const id = typeof params.id === "string" && params.id ? params.id : unidadeSelecionada?.id;
  const numero = id === unidadeSelecionada?.id ? unidadeSelecionada?.numero : params.numero;
  const [resultado, setResultado] = useState<{ id: string; leituras?: Leitura[] }>();
  const [revisao, setRevisao] = useState(0);

  useFocusEffect(useCallback(() => {
    if (!id) return;
    let ativa = true;
    setResultado(undefined);
    void listarMinhasAutoleituras(id).then(
      leituras => { if (ativa) setResultado({ id, leituras }); },
      () => { if (ativa) setResultado({ id }); },
    );
    return () => { ativa = false; };
  }, [id, revisao]));

  const atual = resultado?.id === id ? resultado : undefined;
  const vazio = !id || !atual?.leituras?.length;
  if (id && !atual) return <Screen><Loading /></Screen>;
  return (
    <Screen>
      <AppHeader variant="subpage" contextTitle="Unidade consumidora" contextSubtitle="Leituras do medidor" title="Histórico de leituras" subtitle={numero ? `UC ${numero}` : "Unidade consumidora"} />
      <ScrollView contentContainerStyle={styles.content}>
        {vazio ? (
          <Card>
            <View style={styles.empty}>
              <Ionicons name="time-outline" size={32} color={Colors.primary} />
              <Text style={styles.title}>{!id ? "Selecione uma unidade" : atual?.leituras ? "Nenhuma leitura registrada" : "Histórico indisponível"}</Text>
              <Text style={styles.caption}>{!id ? "Escolha uma UC para consultar suas leituras." : atual?.leituras ? "As leituras enviadas por esta UC e seus protocolos aparecerão aqui." : "Não foi possível consultar as leituras desta UC."}</Text>
              {id && !atual?.leituras ? <Button title="Tentar novamente" onPress={() => setRevisao(valor => valor + 1)} /> : null}
            </View>
          </Card>
        ) : atual?.leituras?.map(leitura => (
            <Card key={leitura.id}>
              <View style={styles.record}>
                <Text style={styles.title}>{leitura.leitura_kwh.toLocaleString("pt-BR")} kWh</Text>
                <Text style={styles.caption}>Referência · {mesReferencia(leitura.data_programada)}</Text>
                <Text style={styles.caption}>Data programada · {formatarDataBrasileira(leitura.data_programada)}</Text>
                {naoEnviadaNoPrazo(leitura) ? <View style={styles.alerta}>
                  <Ionicons name="alert-circle" size={18} color={Colors.danger} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.alertaTitulo}>{estados.NAO_ENVIADA}</Text>
                    <Text style={styles.caption}>A Cemig deixou de aceitar esta leitura em {formatarDataBrasileira(ultimoDiaEnvio(leitura.data_programada))}. A conta virá pela leitura da Cemig ou por estimativa.</Text>
                  </View>
                </View> : <Text style={styles.state}>{estados[estadoExibido(leitura) as Leitura["estado"]] ?? leitura.estado}</Text>}
                {leitura.protocolo_cemig ? <View style={styles.protocol}>
                  <Text style={styles.caption}>Protocolo Cemig</Text>
                  <Text selectable style={styles.state}>{leitura.protocolo_cemig}</Text>
                  {leitura.estimativa_cemig != null && Number.isFinite(Number(leitura.estimativa_cemig)) ? <Text style={styles.caption}>Conta Cemig estimada · {Number(leitura.estimativa_cemig).toLocaleString("pt-BR", {style:"currency",currency:"BRL"})}</Text> : <Text style={styles.caption}>Estimativa não informada pela Cemig.</Text>}
                </View> : null}
              </View>
            </Card>
          ))}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing.lg, gap: Spacing.md },
  empty: { alignItems: "center", paddingVertical: Spacing.md, gap: Spacing.sm },
  record: { gap: Spacing.sm },
  title: { color: Colors.primaryDark, fontSize: 18, fontWeight: "800" },
  caption: { color: Colors.subtitle, fontSize: 13 },
  state: { color: Colors.primaryDark, fontSize: 14, fontWeight: "700" },
  alerta: { flexDirection: "row", gap: Spacing.sm, alignItems: "flex-start", backgroundColor: "#FEF2F2", borderLeftWidth: 4, borderLeftColor: Colors.danger, borderRadius: 8, padding: Spacing.sm },
  alertaTitulo: { color: Colors.danger, fontSize: 14, fontWeight: "800" },
  protocol: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.primaryLight, paddingTop: Spacing.sm, gap: 4 },
});
