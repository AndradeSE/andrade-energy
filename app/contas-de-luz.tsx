import { Redirect } from "expo-router";

// As contas da Cemig agora ficam dentro de Faturas (seção Cemig).
export default function ContasDeLuz() {
  return <Redirect href={{ pathname: "/(tabs)/faturas", params: { secao: "cemig" } }} />;
}
