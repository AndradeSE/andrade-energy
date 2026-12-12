import { situacaoLeitura } from "../utils/situacao-leitura";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../contexts/AuthContext";
import { listarFaturasAnexadasCliente, listarMinhasAutoleituras } from "../services/clientes.service";
import { janelaLeitura, proximaLeituraDaUnidade } from "../utils/janela-leitura";
import { useFaturas } from "./useFaturas";

export function useJanelaAutoleitura(id?: string, numero?: string) {
  const { user, unidadeSelecionada } = useAuth();
  const clienteId = unidadeSelecionada?.cliente_id ?? user?.cliente_id;
  const faturas = useFaturas();
  const dataFaturada = proximaLeituraDaUnidade(faturas.data, id, numero);
  const anexos = useQuery({
    queryKey: ["autoleitura-faturas-cadastro", user?.id, clienteId],
    enabled: !!id && !!numero && !!clienteId && !dataFaturada && !faturas.isLoading,
    queryFn: () => listarFaturasAnexadasCliente(String(clienteId)),
    staleTime: 60_000,
  });
  const janela = janelaLeitura(dataFaturada ?? proximaLeituraDaUnidade(undefined, id, numero, anexos.data));
  const leituras = useQuery({queryKey:["cliente-autoleituras",user?.id,id],enabled:!!user?.id&&!!id,queryFn:()=>listarMinhasAutoleituras(id!),refetchInterval:15000});
  const situacao = situacaoLeitura(janela, leituras.data);
  return {
    janela,
    historicoLeituras: leituras.data,
    textoLeitura: situacao.texto,
    enviadaNestaJanela: situacao.enviadaNestaJanela,
    consultandoLeituras: leituras.isLoading,
    atualizarLeituras: leituras.refetch,
    consultandoPrazo: faturas.isLoading || anexos.isLoading,
  };
}
