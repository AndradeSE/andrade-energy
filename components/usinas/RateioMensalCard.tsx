import CemigCredentialVault from './CemigCredentialVault';
import RateioSendOptions from "./RateioSendOptions";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable } from "../assistant/AssistantNativeControls";
import { Card, Metric } from "../ui";
import UcAncoraSelector from './UcAncoraSelector';
import { obterConfiguracaoRateio,salvarConfiguracaoRateio,type ConfiguracaoRateio,type UcPendenteRateio,type LeituraPendenteRateio } from "../../services/usinas.service";
import { estadoExibido } from "../../utils/prazo-leitura";
import { IndicatorGradient } from "../ui/IndicatorGradient";
import { Colors, Spacing } from "../../theme";
import {obterSaldoAncora,type SaldoAncora} from "../../services/usinas.service";
import OperationLoading from "../ui/OperationLoading";
import { listarUnidadesGestor } from "../../services/clientes.service";

type ClienteDaUc = {
  id: string;
  cliente_id?: string | null;
  clientes?: { id?: string; nome?: string | null } | null;
};

export default function RateioMensalCard({usinaId,empresaId,competencia,abrirEnvio=false,configuracaoInicial}: {usinaId:string;empresaId:string;competencia?:string;abrirEnvio?:boolean;configuracaoInicial?:ConfiguracaoRateio}) {
  const [ajustes,setAjustes]=useState(abrirEnvio);
  const [detalhes,setDetalhes]=useState(false);
  const [listaFaturasAberta, setListaFaturasAberta] = useState(false);
  const [ancora,setAncora]=useState(configuracaoInicial?.uc_ancora??"");
  const [acessoSalvo,setAcessoSalvo]=useState<boolean>();
  const [indicadoresCarregados,setIndicadoresCarregados]=useState(Boolean(configuracaoInicial));
  const [ocupado,setOcupado]=useState(false);
  const [config,setConfig]=useState<ConfiguracaoRateio|undefined>(configuracaoInicial);
  const [erroConfig,setErroConfig]=useState(false);
  const [saldoAncora,setSaldoAncora]=useState<SaldoAncora>();
  const [erroSaldo,setErroSaldo]=useState(false);
  const [consultandoSaldo,setConsultandoSaldo]=useState(false);
  const [revisaoSaldo,setRevisaoSaldo]=useState(0);
  const chave=`rateio:ancora:${empresaId}:${usinaId}`;
  const escopo=useRef("");
  escopo.current=`${chave}:${competencia}`;

  useEffect(()=>{
    let ativo=true;setSaldoAncora(undefined);setErroSaldo(false);
    if(!competencia||!config)return;
    setConsultandoSaldo(true);
    void obterSaldoAncora(usinaId,ancora,competencia).then(s=>{if(ativo)setSaldoAncora(s);}).catch(()=>{if(ativo)setErroSaldo(true);}).finally(()=>{if(ativo)setConsultandoSaldo(false);});
    return()=>{ativo=false;};
  },[usinaId,empresaId,ancora,competencia,config,revisaoSaldo]);
  async function escolherAncora(valor:string){
    if(ocupado)return;const pedido=escopo.current;setOcupado(true);
    try{const c=await salvarConfiguracaoRateio(usinaId,valor,false);if(pedido!==escopo.current)return;setAncora(c.uc_ancora);setConfig(c);await AsyncStorage.setItem(chave,c.uc_ancora);}
    catch(e:any){Alert.alert('Âncora não alterada',e?.response?.data?.message??'Não foi possível salvar a escolha. Tente novamente.');}
    finally{setOcupado(false);}
  }
  const [progresso,setProgresso]=useState<ConfiguracaoRateio["progresso"]>(configuracaoInicial?.progresso);
  const [clientesPorUc, setClientesPorUc] = useState<Record<string, ClienteDaUc>>({});
  const precisaBuscarClientes = Boolean(
    (listaFaturasAberta && progresso?.ucsPendentes?.length) || progresso?.leiturasPendentes?.length
  );
  useEffect(() => {
    if (!precisaBuscarClientes || !usinaId) return;
    let ativo = true;
    listarUnidadesGestor(usinaId)
      .then((unidades: ClienteDaUc[]) => {
        if (ativo) setClientesPorUc(Object.fromEntries(unidades.map((unidade) => [unidade.id, unidade])));
      })
      .catch(() => {
        if (ativo) setClientesPorUc({});
      });
    return () => { ativo = false; };
  }, [precisaBuscarClientes, usinaId]);
  useEffect(()=>{
    let ativo=true;
    if(configuracaoInicial && revisaoSaldo===0){
      setConfig(configuracaoInicial);setProgresso(configuracaoInicial.progresso);setIndicadoresCarregados(true);setErroConfig(false);
      setAncora(configuracaoInicial.uc_ancora??"");
      if(!configuracaoInicial.uc_ancora)void AsyncStorage.getItem(chave).then(local=>{if(ativo&&local)setAncora(local);}).catch(()=>undefined);
      return()=>{ativo=false;};
    }
    setProgresso(undefined);setIndicadoresCarregados(false);setConfig(undefined);setErroConfig(false);setAncora("");
    void Promise.all([obterConfiguracaoRateio(usinaId,competencia), AsyncStorage.getItem(chave).catch(()=>null)])
      .then(([dados,local])=>{if(ativo){setConfig(dados);setAncora(dados.uc_ancora??local??"");setProgresso(dados.progresso);}})
      .catch(()=>{if(ativo){setProgresso(undefined);setErroConfig(true);}})
      .finally(()=>{if(ativo)setIndicadoresCarregados(true);});
    return()=>{ativo=false;};
  },[usinaId,empresaId,competencia,revisaoSaldo,configuracaoInicial]);
  const carregando = (!config && !erroConfig) || (Boolean(competencia) && !indicadoresCarregados);
  return <><OperationLoading visible={ocupado} title="Preparando rateio…"/>
    {carregando?<View accessibilityRole="progressbar" style={{alignItems:"center",gap:Spacing.md,padding:Spacing.lg}}>
      <ActivityIndicator size="large" color={Colors.primary}/>
      <Text style={{color:Colors.subtitle}}>Carregando configuração do rateio…</Text>
    </View>:null}
    {!carregando && <View collapsable={false} style={{gap:Spacing.md}}>
    <Card style={{overflow:'hidden',gap:16,elevation:0,shadowOpacity:0}}>
      <IndicatorGradient radius={24}/>
      <View style={{flexDirection:'row',alignItems:'center',gap:12}}>
        <View style={{backgroundColor:'rgba(255,255,255,0.15)',borderRadius:16,padding:14}}><Ionicons name="git-merge-outline" size={24} color="#FFFFFF"/></View>
        <View style={{flex:1}}><Text style={{color:'#FFFFFF',fontSize:23,fontWeight:'700'}}>Rateio da usina</Text><Text style={{color:'#E1F4E9',marginTop:4}}>Saldo e preparo para envio à Cemig.</Text></View>
      </View>
      <View style={{backgroundColor:'rgba(255,255,255,0.13)',padding:16,borderRadius:14,gap:6}}>
        <Text style={{color:'#E1F4E9'}}>Saldo da âncora</Text>
        <Text style={{color:'#FFFFFF',fontSize:27,fontWeight:'800'}}>{consultandoSaldo?'Consultando…':erroSaldo?'Consulta indisponível':saldoAncora?.saldoKwh!=null?`${saldoAncora.saldoKwh.toLocaleString('pt-BR',{maximumFractionDigits:2})} kWh`:'Não informado'}</Text>
      </View>
    <Pressable accessibilityRole="button" accessibilityState={{expanded:ajustes}} onPress={()=>setAjustes(v=>!v)} style={{minHeight:48,flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}><Text style={{fontWeight:"700",color:"#FFFFFF"}}>UC âncora padrão</Text><Ionicons name={ajustes?"chevron-up":"chevron-down"} size={20} color={Colors.primary}/></Pressable>
    {ajustes && <View style={{gap:Spacing.sm,backgroundColor:Colors.surface,padding:16,borderRadius:16}}><UcAncoraSelector usinaId={usinaId} empresaId={empresaId} value={ancora} disabled={ocupado} onChange={v=>void escolherAncora(v)} />
    <Text style={{color:Colors.subtitle}}>Use o número atual da UC. Titulares, documentos e e-mail vêm dos cadastros existentes.</Text>
    <Text style={{color:Colors.subtitle}}>O app verifica formato, duplicidade, titulares e percentuais. A aceitação dos números cadastrados depende da validação da Cemig.</Text>
    <Text style={{color:Colors.subtitle,lineHeight:22}}>Escolha a UC âncora e confirme. Ela fica como padrão desta usina para os próximos meses; essa escolha não envia o rateio.</Text>
    </View>}

      <View style={{gap:8,marginTop:Spacing.sm}}>

      {saldoAncora?<Text style={{color:"#E1F4E9"}}>UC {saldoAncora.uc}{!ancora?" · geradora (âncora sugerida)":""}{saldoAncora.referencia?` · referência ${saldoAncora.referencia.slice(5,7)}/${saldoAncora.referencia.slice(0,4)}`:""}</Text>:null}
      {detalhes?<Text style={{color:"#E1F4E9"}}>Saldo total informado pela Cemig, incluindo créditos de outras usinas, como GD1. A injeção recebida não é somada novamente; o rateio previsto ainda não compõe este saldo.</Text>:null}
      <Pressable accessibilityRole="button" accessibilityLabel="Atualizar saldo e pendências do rateio" disabled={consultandoSaldo} onPress={()=>setRevisaoSaldo(v=>v+1)} style={{minHeight:44,justifyContent:"center"}}><Text style={{color:"#FFFFFF",fontWeight:"700"}}>Atualizar saldo e pendências</Text></Pressable>
      {!consultandoSaldo&&!erroSaldo&&saldoAncora?.saldoKwh==null?<Text style={{color:"#E1F4E9"}}>Importe uma fatura que informe o saldo de créditos para atualizar este indicador.</Text>:null}
        {progresso && progresso.competencia===competencia ? (
      <View style={{borderTopWidth:1,borderTopColor:"rgba(255,255,255,0.35)",paddingTop:Spacing.md,gap:8}}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm }}>
          <IndicadorRateio titulo="Faturas pendentes" valor={progresso.restantes} />
          <IndicadorRateio titulo="Faturas processadas" valor={progresso.total - progresso.restantes} />
          <IndicadorRateio titulo="Faturas obrigatórias" valor={progresso.total} />
          <IndicadorRateio titulo="Leituras pendentes" valor={progresso.leiturasPendentes?.length ?? "—"} />
        </View>
        {progresso.restantes > 0 && (
          <View style={{gap:8}}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: listaFaturasAberta }}
              onPress={() => setListaFaturasAberta((aberta) => !aberta)}
              style={{ minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}
            >
              <Text style={{ color: "#fff", fontWeight: "700" }}>UCs aguardando fatura · {progresso.restantes}</Text>
              <Ionicons name={listaFaturasAberta ? "chevron-up" : "chevron-down"} size={20} color="#fff" />
            </Pressable>
            {listaFaturasAberta && (progresso.ucsPendentes?.length ? (
              <PendenciasRateio unidades={progresso.ucsPendentes} clientesPorUc={clientesPorUc} usinaId={usinaId} />
            ) : (
              <Text style={{color:"#E1F4E9"}}>O servidor retornou a quantidade de pendências sem identificar as UCs. Atualize saldo e pendências para tentar novamente.</Text>
            ))}
          </View>
        )}
        <Text style={{color:"#fff",fontWeight:"700"}}>Autoleituras pendentes{progresso.leiturasPendentes ? ` · ${progresso.leiturasPendentes.length}` : ""}</Text>
        {progresso.leiturasPendentes?.length ? <PendenciasRateio unidades={progresso.leiturasPendentes} clientesPorUc={clientesPorUc} usinaId={usinaId} /> :
          <Text style={{color:"#E1F4E9"}}>{progresso.leiturasPendentes ? "Nenhuma autoleitura programada está pendente neste mês." : "Lista de autoleituras temporariamente indisponível."}</Text>}
        {!progresso.ucsPendentes && progresso.proximaLeitura ? <Text style={{color:"#fff"}}>Primeira leitura informada entre as pendências: {progresso.proximaLeitura.split("-").reverse().join("/")}.</Text> : null}
        <Text style={{color:"#fff"}}>O rateio também depende da produção validada.</Text>
      </View>
    ) : null}
      </View>
    </Card>
<Card style={{elevation:0,shadowOpacity:0}}><View style={{gap:16}}>
    {config?.registros?.find(r=>r.competencia.slice(0,7)===competencia)?.status==="ERRO"?<Text style={{color:Colors.subtitle}}>Não foi possível concluir a geração automática. {config.registros.find(r=>r.competencia.slice(0,7)===competencia)?.erro}</Text>:null}
    {config && <View style={{gap:Spacing.sm}}>


    <RateioSendOptions accessControl={<CemigCredentialVault key={chave} usinaId={usinaId} disabled={!config?.uc_ancora} onConfigured={setAcessoSalvo} />} key={chave} usinaId={usinaId} competencia={competencia} ancora={ancora} manualDisabled={ocupado || !config?.uc_ancora} disabled={ocupado || !config?.uc_ancora || !acessoSalvo}/>
    </View>}
  </View></Card></View>}</>;
}

function SecaoRateio({titulo,resumo,aberto,onPress}:{titulo:string;resumo:string;aberto:boolean;onPress:()=>void}){return <Pressable accessibilityRole="button" accessibilityState={{expanded:aberto}} onPress={onPress} style={{minHeight:64,borderTopWidth:1,borderTopColor:Colors.border,paddingVertical:12,flexDirection:"row",alignItems:"center",gap:10}}><View style={{flex:1,gap:4}}><Text style={{fontWeight:"700",color:Colors.text}}>{titulo}</Text><Text style={{color:Colors.subtitle,lineHeight:20}}>{resumo}</Text></View><Ionicons name={aberto?"chevron-up":"chevron-down"} size={20} color={Colors.primary}/></Pressable>;}

function IndicadorRateio({ titulo, valor }: { titulo: string; valor: number | string }) {
  return (
    <View style={{ flexGrow: 1, flexBasis: "45%", minWidth: 110, backgroundColor: "rgba(255,255,255,0.13)", borderRadius: 12, padding: Spacing.sm }}>
      <Text style={{ color: "#FFFFFF", fontSize: 25, fontWeight: "800" }}>{valor}</Text>
      <Text style={{ color: "#E2F5EC", fontSize: 13, lineHeight: 19 }}>{titulo}</Text>
    </View>
  );
}

const estadosLeitura: Record<string,string> = {
  AGUARDANDO_CLIENTE: "Aguardando leitura do cliente",
  RECEBIDA: "Aguardando envio à Cemig",
  EM_ENVIO: "Envio em andamento",
  RECUSADA: "Recusada pela Cemig",
  EM_REVISAO: "Requer revisão",
  NAO_ENVIADA: "Não enviada · prazo da Cemig encerrado",
};

function PendenciasRateio({ unidades, clientesPorUc, usinaId }: {
  unidades: (UcPendenteRateio | LeituraPendenteRateio)[];
  clientesPorUc: Record<string, ClienteDaUc>;
  usinaId: string;
}) {
  return <View style={{ gap: 8 }}>{unidades.map(uc => {
    const vinculo = clientesPorUc[uc.id];
    const cliente = vinculo?.clientes?.nome?.trim() ?? "";
    return <Pressable
      key={uc.id}
      accessibilityRole="button"
      accessibilityLabel={cliente ? `Abrir UC ${uc.numero}, ${cliente}` : `Abrir UC ${uc.numero}`}
      onPress={() => router.push({
        pathname: "/unidades/[id]",
        params: { id: uc.id, numero: uc.numero, usinaId, cliente, clienteId: vinculo?.cliente_id ?? vinculo?.clientes?.id ?? "" },
      })}
      style={{ minHeight: 44, padding: 10, borderRadius: 8, backgroundColor: "rgba(255,255,255,0.12)", flexDirection: "row", alignItems: "center", gap: 8 }}
    >
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ color: "#fff", fontWeight: "700" }}>UC {uc.numero}</Text>
        {cliente ? <Text style={{ color: "#fff" }}>{cliente}</Text> : null}
        <Text style={{color:"#E1F4E9"}}>{uc.proximaLeitura ? `Leitura prevista em ${uc.proximaLeitura.split("-").reverse().join("/")}` : "Data da leitura não informada"}</Text>
        {"estado" in uc ? <Text style={{color:"#E1F4E9"}}>{estadosLeitura[estadoExibido({ estado: uc.estado, data_programada: uc.proximaLeitura ?? "" })] ?? "Consulte o histórico da UC"}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color="#fff" />
    </Pressable>;
  })}</View>;
}
