import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { AppHeader, Button, Card, Screen } from '../../components/ui';
import { Pressable } from '../../components/assistant/AssistantNativeControls';
import TabDataPending from '../../components/ui/TabDataPending';
import Loading from '../../components/ui/Loading';
import {obterConfiguracaoRateio} from '../../services/usinas.service';
import RateioMensalCard from '../../components/usinas/RateioMensalCard';
import CemigNativeBrowserPreview from '../../components/usinas/CemigNativeBrowserPreview';
import CemigAutomationPreview from '../../components/usinas/CemigAutomationPreview';
import { useAuth } from '../../contexts/AuthContext';
import { obterResumoOperacao } from '../../services/fechamentos.service';
import { buscarUsina } from '../../services/usinas.service';
import { Colors } from '../../theme';
import {isPreviewEnvironment} from '../../config/environment';
import {canViewServiceQuotas} from '../../utils/service-quota-access';

export default function RateioOperacao({simulationOnly=false}:{simulationOnly?:boolean}={}) {
  const mesAtual = new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit"}).format(new Date());
  const { user, usinaSelecionada } = useAuth();
  const testesTecnicos=isPreviewEnvironment&&canViewServiceQuotas(user);
  const params = useLocalSearchParams<{competencia?:string;usinaId?:string;secao?:string}>();
  const [mes,setMes] = useState<string|undefined>(typeof params.competencia==='string'&&/^20\d{2}-(0[1-9]|1[0-2])$/.test(params.competencia)?params.competencia:undefined);
  const papel=String(user?.papel_empresa??'');
  const permitido=papel==='COLABORADOR_COMERCIAL'?user?.permissoes?.gerador_operacao===true:papel==='COLABORADOR_GERADOR'?user?.permissoes?.operacao===true:true;
  useEffect(()=>{if(typeof params.competencia==='string'&&/^20\d{2}-(0[1-9]|1[0-2])$/.test(params.competencia))setMes(params.competencia);},[params.competencia]);
  const alvo=typeof params.usinaId==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(params.usinaId)?params.usinaId:undefined;
  const id=alvo??usinaSelecionada?.id;
  // A notification can belong to a different plant. Resolve it through the
  // authenticated API instead of showing the currently selected plant's data.
  const usinaAviso=useQuery({queryKey:['rateio-usina-aviso',user?.id,user?.empresa_id,alvo],enabled:!!alvo&&permitido,queryFn:()=>buscarUsina(alvo!)});
  const acessoConfirmado=!alvo||usinaAviso.data?.id===alvo;
  const nome=alvo?usinaAviso.data?.nome:usinaSelecionada?.nome;
  const resumo=useQuery({queryKey:['rateio-competencias',user?.empresa_id,id,mes],staleTime:30000,enabled:!!id&&permitido&&acessoConfirmado,queryFn:()=>obterResumoOperacao(mes,id!)});
  const competencia=mes??(resumo.data?.competencia && resumo.data.competencia<=mesAtual ? resumo.data.competencia : mesAtual);
  const configuracao=useQuery({queryKey:["rateio-configuracao-tela",user?.id,user?.empresa_id,id,competencia],enabled:!!id&&permitido&&acessoConfirmado&&!resumo.isPending&&!resumo.isError&&!simulationOnly,queryFn:()=>obterConfiguracaoRateio(id!,competencia),staleTime:30000});
  if (permitido && id && ((!acessoConfirmado && usinaAviso.isPending) || (acessoConfirmado && (resumo.isPending || (!resumo.isError && !simulationOnly && configuracao.isPending))))) {
    return <Screen><AppHeader variant="subpage" showPlantSwitch={false} title={simulationOnly?"Teste técnico da Cemig":"Rateio"} subtitle="Operação da usina" contextTitle={simulationOnly?"Teste sem envio à Cemig":"Planilha mensal de rateio"} contextSubtitle={nome??(alvo?"Usina do aviso":"Selecione uma usina")} icon="git-merge-outline"/><Loading label="Carregando rateio…" /></Screen>;
  }
  return <Screen><AppHeader variant="subpage" showPlantSwitch={false} title={simulationOnly?"Teste técnico da Cemig":"Rateio"} subtitle="Operação da usina" contextTitle={simulationOnly?"Teste sem envio à Cemig":"Planilha mensal de rateio"} contextSubtitle={nome??(alvo?'Usina do aviso':'Selecione uma usina')} icon="git-merge-outline"/>
    <ScrollView removeClippedSubviews={false} contentContainerStyle={{padding:20,gap:16,paddingBottom:40}} keyboardShouldPersistTaps="handled">
      {!permitido?<Card><Text>Seu acesso à operação não foi liberado pelo titular.</Text></Card>:!id?<Card><Text>Escolha uma usina para consultar o rateio.</Text><Button title="Selecionar usina" onPress={()=>router.push('/selecionar-unidade')}/></Card>:!acessoConfirmado?usinaAviso.isError?<Card><Text>Não foi possível acessar a usina deste aviso.</Text><Button title="Tentar novamente" onPress={()=>void usinaAviso.refetch()}/></Card>:<TabDataPending />:<>
        {simulationOnly&&testesTecnicos&&competencia?<CemigNativeBrowserPreview usinaId={id} competencia={competencia}/>:null}
        {simulationOnly&&testesTecnicos?<CemigAutomationPreview usinaId={id}/>:null}
        <ScrollView removeClippedSubviews={false} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>
          {[...new Set([...(resumo.data?.competencias??[]),competencia])].filter(item=>item<=mesAtual||item===mes).sort().reverse().map((item:string)=><Pressable key={item} accessibilityRole="button" accessibilityState={{selected:item===competencia}} onPress={()=>setMes(item)} style={{padding:12,borderRadius:24,backgroundColor:item===competencia?Colors.primary:Colors.surface}}><Text style={{color:item===competencia?'#fff':Colors.text}}>{item.slice(5,7)}/{item.slice(0,4)}</Text></Pressable>)}
        </ScrollView>
        {resumo.isError?<Card><Text>Não foi possível consultar as competências.</Text><Button title="Tentar novamente" onPress={()=>void resumo.refetch()}/></Card>:configuracao.isError&&!simulationOnly?<Card><Text>Não foi possível consultar a configuração do rateio.</Text><Button title="Tentar novamente" onPress={()=>void configuracao.refetch()}/></Card>:competencia?simulationOnly?<Card><Text>Teste técnico restrito ao ADM de homologação. Não é uma simulação de economia do cliente.</Text></Card>:<RateioMensalCard configuracaoInicial={configuracao.data} abrirEnvio={params.secao==="envio"} key={`${id}:${competencia}`} usinaId={id} empresaId={String(user?.empresa_id??'')} competencia={competencia}/>:<TabDataPending />}
        {!simulationOnly&&testesTecnicos&&competencia?<Pressable accessibilityRole="button" onPress={()=>router.push({pathname:'/operacao/simulacao-rateio' as any,params:{usinaId:id,competencia}})} style={{paddingVertical:20}}><Text style={{color:Colors.primary,fontWeight:'700'}}>Teste técnico da Cemig · ADM</Text><Text style={{color:Colors.subtitle,marginTop:6}}>Homologação do navegador e anexo. Não faz parte do fluxo mensal.</Text></Pressable>:null}
      </>}
    </ScrollView>
  </Screen>;
}
