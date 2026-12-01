import CemigNativeBrowserProduction from './CemigNativeBrowserProduction';
import RateioSendOptions from "./RateioSendOptions";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useRef, useState } from "react";
import { Alert, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable } from "../assistant/AssistantNativeControls";
import { Button, Card, Metric } from "../ui";
import UcAncoraSelector from './UcAncoraSelector';
import { gerarPlanilhaRateio,obterConfiguracaoRateio,salvarConfiguracaoRateio,buscarRateioAutomatico,type ConfiguracaoRateio,type UcPendenteRateio,type LeituraPendenteRateio } from "../../services/usinas.service";
import { Colors, Spacing } from "../../theme";
import {obterSaldoAncora,type SaldoAncora} from "../../services/usinas.service";
import OperationLoading from "../ui/OperationLoading";
import RateioFileViewer from './RateioFileViewer';
import { listarUnidadesGestor } from "../../services/clientes.service";

type ClienteDaUc = {
  id: string;
  cliente_id?: string | null;
  clientes?: { id?: string; nome?: string | null } | null;
};

export default function RateioMensalCard({usinaId,empresaId,competencia,abrirEnvio=false}: {usinaId:string;empresaId:string;competencia?:string;abrirEnvio?:boolean}) {
  const [visualizando,setVisualizando]=useState(false);
  const [ajustes,setAjustes]=useState(false);
  const [detalhes,setDetalhes]=useState(false);
  const [revisaoAberta,setRevisaoAberta]=useState(false);
  const [arquivoAberto,setArquivoAberto]=useState(false);
  const [listaFaturasAberta, setListaFaturasAberta] = useState(false);
  const [ancora,setAncora]=useState("");
  // A conferência é estrutural no servidor; não registramos aceite humano fictício.
  const numerosAtuaisConfirmados=false;
  const [ocupado,setOcupado]=useState(false);
  const [resultado,setResultado]=useState<Awaited<ReturnType<typeof gerarPlanilhaRateio>>>();
  const [config,setConfig]=useState<ConfiguracaoRateio>();
  const [erroConfig,setErroConfig]=useState(false);
  const [saldoAncora,setSaldoAncora]=useState<SaldoAncora>();
  const [erroSaldo,setErroSaldo]=useState(false);
  const [consultandoSaldo,setConsultandoSaldo]=useState(false);
  const [revisaoSaldo,setRevisaoSaldo]=useState(0);
  const chave=`rateio:ancora:${empresaId}:${usinaId}`;
  const escopo=useRef("");
  escopo.current=`${chave}:${competencia}`;
  useEffect(()=>{let ativo=true;setAncora("");setResultado(undefined);setConfig(undefined);setErroConfig(false);void obterConfiguracaoRateio(usinaId).then(async c=>{const local=await AsyncStorage.getItem(chave);if(ativo){setConfig(c);setAncora(c.uc_ancora??local??"");}}).catch(()=>{if(ativo)setErroConfig(true);});return()=>{ativo=false;};},[chave,usinaId]);
  useEffect(()=>{setResultado(undefined);setVisualizando(false);},[competencia]);
  useEffect(()=>{
    let ativo=true;setSaldoAncora(undefined);setErroSaldo(false);
    if(!competencia||!config)return;
    setConsultandoSaldo(true);
    const timer=setTimeout(()=>void obterSaldoAncora(usinaId,ancora,competencia).then(s=>{if(ativo)setSaldoAncora(s);}).catch(()=>{if(ativo)setErroSaldo(true);}).finally(()=>{if(ativo)setConsultandoSaldo(false);}),350);
    return()=>{ativo=false;clearTimeout(timer);};
  },[usinaId,empresaId,ancora,competencia,config,revisaoSaldo]);
  async function escolherAncora(valor:string){
    if(ocupado)return;const pedido=escopo.current;setOcupado(true);
    try{const c=await salvarConfiguracaoRateio(usinaId,valor,false);if(pedido!==escopo.current)return;setAncora(c.uc_ancora);setConfig(c);setResultado(undefined);await AsyncStorage.setItem(chave,c.uc_ancora);}
    catch(e:any){Alert.alert('Âncora não alterada',e?.response?.data?.message??'Não foi possível salvar a escolha. Tente novamente.');}
    finally{setOcupado(false);}
  }
  const [progresso,setProgresso]=useState<ConfiguracaoRateio["progresso"]>();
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
    setProgresso(undefined);
    if(competencia) void obterConfiguracaoRateio(usinaId,competencia)
      .then(dados=>{if(ativo)setProgresso(dados.progresso);})
      .catch(()=>{if(ativo)setProgresso(undefined);});
    return()=>{ativo=false;};
  },[usinaId,empresaId,competencia,revisaoSaldo]);
  async function baixarAuto(){if(!competencia||ocupado)return;const pedido=escopo.current;setOcupado(true);try{const plano=await buscarRateioAutomatico(usinaId,competencia);if(pedido!==escopo.current)return;setResultado(plano);setVisualizando(true);}catch(e:any){Alert.alert("Rateio automático",e?.response?.data?.message??e.message??"Tente novamente.");}finally{setOcupado(false);}}
  async function gerar() {
    if(!competencia||ocupado)return;
    const pedido=escopo.current;
    setOcupado(true);
    try {
      const plano=await gerarPlanilhaRateio(usinaId,competencia,ancora,true,{numerosAtuaisConfirmados,formatoCemig:!!ancora});
      if(pedido!==escopo.current)return;
      setResultado(plano);
      await AsyncStorage.setItem(chave,ancora);
      if(!plano.emailEnviado)Alert.alert("E-mail não confirmado","A planilha foi gerada, mas o envio ao gerador não foi confirmado. Você pode ler e salvar o arquivo.");
      setVisualizando(true);
    }catch(e:any){if(pedido===escopo.current)Alert.alert("Não foi possível gerar o rateio",e?.response?.data?.message??e.message??"Tente novamente.");}
    finally{setOcupado(false);}
  }
  const [envioAberto, setEnvioAberto] = useState(abrirEnvio);
  return <><OperationLoading visible={ocupado} title="Preparando rateio…"/><RateioFileViewer arquivo={visualizando?resultado:undefined} onClose={()=>setVisualizando(false)}/>
    <Metric variant="primary" title="Saldo acumulado da âncora" value={consultandoSaldo?"Consultando…":erroSaldo?"Consulta indisponível":saldoAncora?.saldoKwh!=null?`${saldoAncora.saldoKwh.toLocaleString("pt-BR",{maximumFractionDigits:2})} kWh`:"Saldo não informado"} icon={<Ionicons name="layers-outline" size={24} color="#FFFFFF"/>} subtitle="Créditos informados na última fatura · kWh">
      <View style={{gap:8,marginTop:Spacing.sm}}>

      {saldoAncora?<Text style={{color:"#E1F4E9"}}>UC {saldoAncora.uc}{!ancora?" · geradora (âncora sugerida)":""}{saldoAncora.referencia?` · referência ${saldoAncora.referencia.slice(5,7)}/${saldoAncora.referencia.slice(0,4)}`:""}</Text>:null}
      {detalhes?<Text style={{color:"#E1F4E9"}}>Saldo total informado pela Cemig, incluindo créditos de outras usinas, como GD1. A injeção recebida não é somada novamente; o rateio previsto ainda não compõe este saldo.</Text>:null}
      <Pressable accessibilityRole="button" accessibilityLabel="Atualizar saldo e pendências do rateio" disabled={consultandoSaldo} onPress={()=>setRevisaoSaldo(v=>v+1)} style={{minHeight:44,justifyContent:"center"}}><Text style={{color:"#FFFFFF",fontWeight:"700"}}>Atualizar saldo e pendências</Text></Pressable>
      {!consultandoSaldo&&!erroSaldo&&saldoAncora?.saldoKwh==null?<Text style={{color:"#E1F4E9"}}>Importe uma fatura que informe o saldo de créditos para atualizar este indicador.</Text>:null}
        {progresso && progresso.competencia===competencia ? (
      <View style={{borderTopWidth:1,borderTopColor:"rgba(255,255,255,0.35)",paddingTop:Spacing.md,gap:8}}>
        <Text style={{color:"#fff",fontWeight:"700"}}>Faturas restantes para o rateio automático</Text>
        <Text style={{color:"#fff",fontSize:32,fontWeight:"800"}} accessibilityLabel={`${progresso.restantes} faturas restantes`}>{progresso.restantes}</Text>
        <Text style={{color:"#fff"}}>{progresso.total-progresso.restantes} de {progresso.total} faturas obrigatórias processadas.</Text>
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
    </Metric>
<Card><View style={{gap:Spacing.sm}}>
    <Text style={{fontSize:18,fontWeight:"700",color:Colors.text}}>Rateio mensal</Text>
    <Text style={{color:Colors.subtitle}}>Planilha da competência {competencia?.replace(/^(\d{4})-(\d{2})$/, "$2/$1") ?? "selecionada"}. Configuração salva para os próximos meses.</Text>
    <Pressable accessibilityRole="button" accessibilityState={{expanded:detalhes}} onPress={()=>setDetalhes(v=>!v)} style={{minHeight:44,flexDirection:"row",alignItems:"center",gap:8}}><Ionicons name="information-circle-outline" size={20} color={Colors.primary}/><Text style={{color:Colors.primary}}>Como é calculado?</Text></Pressable>
    {detalhes?<Text style={{color:Colors.subtitle}}>(Consumo de referência − saldo de créditos da UC) ÷ produção média real da usina × 100, sem adicional e com mínimo de zero. O restante fica na UC âncora. Recalcule a cada competência antes de solicitar a alteração à Cemig.</Text>:null}
    <Pressable accessibilityRole="button" accessibilityState={{expanded:ajustes}} onPress={()=>setAjustes(v=>!v)} style={{minHeight:48,flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}><Text style={{fontWeight:"700",color:Colors.text}}>UC âncora padrão</Text><Ionicons name={ajustes?"chevron-up":"chevron-down"} size={20} color={Colors.primary}/></Pressable>
    <View style={{display:ajustes?"flex":"none",gap:Spacing.sm}}><UcAncoraSelector usinaId={usinaId} empresaId={empresaId} value={ancora} disabled={ocupado} onChange={v=>void escolherAncora(v)} />
    <Text style={{color:Colors.subtitle}}>Use o número atual da UC. Sem âncora, gera rascunho. Titulares, documentos e e-mail vêm dos cadastros existentes.</Text>
    <Text style={{color:Colors.subtitle}}>O app verifica formato, duplicidade, titulares e percentuais. A aceitação dos números cadastrados depende da validação da Cemig.</Text>
    <Text style={{color:Colors.subtitle,lineHeight:22}}>Escolha a UC âncora e confirme. Ela fica como padrão desta usina para os próximos meses; essa escolha não envia o rateio.</Text>
    </View>
    <Text style={{color:Colors.subtitle}}>{erroConfig?"Não foi possível consultar a automação. Tente consultar a configuração novamente.":config?.habilitado?"O rateio automático aguarda a produção e as faturas das UCs elegíveis cadastradas há mais de 30 dias. O cálculo usa o consumo da fatura do mês, da última fatura válida ou a média do cadastro, nessa ordem. Ao gerar a planilha, avisa o gerador.":config?"Geração automática não habilitada. Confira a configuração com a gestão.":"Consultando configuração automática…"}</Text>
    {config?.registros?.find(r=>r.competencia.slice(0,7)===competencia)?.status==="GERADO"?<Button title="Abrir planilha gerada automaticamente" disabled={ocupado} onPress={()=>void baixarAuto()} />:null}
    {config?.registros?.find(r=>r.competencia.slice(0,7)===competencia)?.status==="ERRO"?<Text style={{color:Colors.subtitle}}>Não foi possível concluir a geração automática. {config.registros.find(r=>r.competencia.slice(0,7)===competencia)?.erro}</Text>:null}
    {resultado?<><Text style={{color:Colors.primary,fontWeight:"700"}}>{resultado.rascunho?"Rascunho para conferência":"CSV no padrão Cemig"}</Text><SecaoRateio titulo="Conferência dos dados" resumo={`${resultado.pendencias?.length??0} pendência(s) · base ${resultado.producaoMedia.toLocaleString("pt-BR",{maximumFractionDigits:2})} kWh/mês`} aberto={revisaoAberta} onPress={()=>setRevisaoAberta(v=>!v)}/></>:null}
    {resultado&&revisaoAberta?<View style={{gap:8}}>
    <Text style={{color:Colors.subtitle}}>Média baseada em {resultado.mesesNaMedia} mês(es). {resultado.ucsExcluidas?`${resultado.ucsExcluidas} UC(s) sem contrato vigente assinado não incluída(s).`:""}</Text>
    {resultado?.suspensas?.length?<Text style={{color:Colors.subtitle}}>{resultado.suspensas.length} UC(s) sem nova alocação porque o saldo cobre a previsão de consumo. Elas aparecem no rascunho para conferência e não entram como beneficiárias com cota zero no CSV Cemig. Seus contratos permanecem ativos.</Text>:null}
    {resultado?.saldosSemHistorico?<Text style={{color:Colors.subtitle}}>{resultado.saldosSemHistorico} UC(s) sem saldo registrado: considerado zero. Confira o saldo e sua competência no rascunho antes de solicitar o rateio.</Text>:null}
    {resultado?.pendencias?.length?<Text style={{color:Colors.subtitle}}>Para o CSV Cemig: {resultado.pendencias.join(" ")}</Text>:null}
    </View>:null}
    {resultado && !resultado.rascunho?<Text style={{color:Colors.primary,fontWeight:"700"}}>CSV pronto · prossiga em Enviar à Cemig</Text>:null}
    <SecaoRateio titulo="1. Planilha do mês" resumo="Geração automática · conferência e arquivo" aberto={arquivoAberto} onPress={()=>setArquivoAberto(v=>!v)}/>
    {arquivoAberto?<View style={{borderTopWidth:1,borderColor:Colors.border,paddingTop:12,gap:8}}>
      <Text style={{color:Colors.subtitle}}>O arquivo usa o padrão Cemig quando a âncora e os números das UCs estão conferidos; caso contrário, gera um rascunho. Ao gerar, uma cópia é enviada ao e-mail cadastrado do gerador.</Text>
      <Button title={ocupado?"Preparando…":resultado?"Abrir planilha":"Gerar e abrir planilha"} disabled={ocupado||!competencia} onPress={()=>resultado?setVisualizando(true):void gerar()} />
      {resultado?<Button title="Atualizar planilha" disabled={ocupado} onPress={()=>Alert.alert("Atualizar planilha","Recalcular esta competência e enviar a nova cópia ao gerador?",[{text:"Cancelar",style:"cancel"},{text:"Atualizar",onPress:()=>void gerar()}])}/>:null}
    </View>:null}
    <View style={{marginTop:8}}><SecaoRateio titulo="2. Enviar à Cemig" resumo="Manual, autorizado ou automático" aberto={envioAberto} onPress={()=>setEnvioAberto(v=>!v)}/>{envioAberto?<View style={{gap:16}}><RateioSendOptions usinaId={usinaId} competencia={competencia} disabled={ocupado}/>{competencia?<CemigNativeBrowserProduction key={competencia} usinaId={usinaId} competencia={competencia}/>:null}</View>:null}</View>
  </View></Card></>;
}

function SecaoRateio({titulo,resumo,aberto,onPress}:{titulo:string;resumo:string;aberto:boolean;onPress:()=>void}){return <Pressable accessibilityRole="button" accessibilityState={{expanded:aberto}} onPress={onPress} style={{minHeight:64,borderTopWidth:1,borderTopColor:Colors.border,paddingVertical:12,flexDirection:"row",alignItems:"center",gap:10}}><View style={{flex:1,gap:4}}><Text style={{fontWeight:"700",color:Colors.text}}>{titulo}</Text><Text style={{color:Colors.subtitle,lineHeight:20}}>{resumo}</Text></View><Ionicons name={aberto?"chevron-up":"chevron-down"} size={20} color={Colors.primary}/></Pressable>;}

const estadosLeitura: Record<string,string> = {
  AGUARDANDO_CLIENTE: "Aguardando leitura do cliente",
  RECEBIDA: "Aguardando envio à Cemig",
  EM_ENVIO: "Envio em andamento",
  RECUSADA: "Recusada pela Cemig",
  EM_REVISAO: "Requer revisão",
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
        {"estado" in uc ? <Text style={{color:"#E1F4E9"}}>{estadosLeitura[uc.estado] ?? "Consulte o histórico da UC"}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color="#fff" />
    </Pressable>;
  })}</View>;
}
