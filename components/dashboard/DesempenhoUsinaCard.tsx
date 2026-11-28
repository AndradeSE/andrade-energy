import { Text, View } from "react-native";
import { Card } from "../ui";
import { Colors, Spacing } from "../../theme";
import { indicadoresUsina, moedaUsina, type DesempenhoUsina } from "../../utils/desempenho-usina";

export function DesempenhoUsinaCard({ dados }: { dados: DesempenhoUsina }) {
  const maior = Math.max(1, ...dados.historico.map(mes => Math.max(mes.faturado, mes.recebido)));
  const progresso = dados.investimento ? dados.recebidoHistorico / dados.investimento * 100 : null;
  return <Card>
    <View style={{ gap: Spacing.sm }}>
      <Text style={{ color: Colors.text, fontSize: 19, fontWeight: "800" }}>Desempenho financeiro da usina</Text>
      {indicadoresUsina(dados).map(([label, valor]) => (
        <View key={label} style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
          <Text style={{ color: Colors.subtitle, flex: 1 }}>{label}</Text>
          <Text style={{ color: Colors.text, fontWeight: "700" }}>{valor}</Text>
        </View>
      ))}
      {!!dados.historico.length && <Text style={{ color: Colors.text, fontWeight: "700" }}>Faturado e recebido por competência</Text>}
      {dados.historico.map(mes => <View key={mes.competencia} style={{ gap: 4 }}>
        <Text style={{ color: Colors.subtitle }}>{mes.competencia.split("-").reverse().join("/")} · {moedaUsina(mes.faturado)} faturado · {moedaUsina(mes.recebido)} recebido</Text>
        <View style={{ height: 8, width: `${100 * mes.faturado / maior}%`, backgroundColor: "#88B6A1", borderRadius: 4 }} />
        <View style={{ height: 8, width: `${100 * mes.recebido / maior}%`, backgroundColor: Colors.primary, borderRadius: 4 }} />
      </View>)}
      <Text style={{ color: Colors.text, fontWeight: "700" }}>Recuperação bruta do investimento</Text>
      <Text style={{ color: Colors.subtitle }}>{progresso == null ? "Informe o investimento no cadastro da usina." : `${progresso.toFixed(1).replace(".", ",")}% recebido em relação ao investimento.`}</Text>
      <Text style={{ color: Colors.subtitle }}>O payback líquido depende do fluxo de caixa e dos custos operacionais.</Text>
    </View>
  </Card>;
}
