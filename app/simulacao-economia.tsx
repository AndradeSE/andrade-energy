import {router,useLocalSearchParams} from "expo-router";
import {Alert} from "react-native";
import {salvarProposta,type ArquivoProposta} from "../services/propostas-enviadas";
import {useEffect,useRef,useState} from 'react';
import {Keyboard,ScrollView,Text,View} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import {File,Paths} from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {gerarPropostaEconomiaPdf} from '../utils/proposta-economia-pdf';
import {useAuth} from '../contexts/AuthContext';
import {analisarFatura} from '../services/faturas.service';
import {TextInput} from '../components/assistant/AssistantNativeControls';
import {AppHeader,Button,Card,Metric,Screen} from '../components/ui';
import ChoiceField from '../components/cadastro/ChoiceField';
import {Colors} from '../theme';
import {consultarTarifaCemig,consultarTributosCemig} from '../utils/tarifa-cemig';
import {aplicarImpostosNaTarifa} from '../utils/impostos-tarifa';
import {simularFaturasComDescontoReal,calcularDisponibilidade} from '../utils/calculadora-fatura';

const money=(n:number)=>n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const numero=(s:string)=>Number(s.replace(/\./g,'').replace(',','.'));
const decimal=(n:number,casas=8)=>n.toLocaleString('pt-BR',{useGrouping:false,maximumFractionDigits:casas});
const atual=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'}).slice(0,7);
const meses=['JAN','FEV','MAR','ABR','MAI','JUN','JUL','AGO','SET','OUT','NOV','DEZ'];
const ligacoes: Record<string,string>={MONOFASICO:'30',BIFASICO:'50',TRIFASICO:'100'};
const semAcento=(valor:unknown)=>String(valor??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
const positivo=(valor:unknown)=>Number.isFinite(Number(valor))&&Number(valor)>0;

export default function SimulacaoEconomia(){
 const {usuario,usinaSelecionada}=useAuth();
 const {arquivoUri,arquivoNome,arquivoMime}=useLocalSearchParams<{arquivoUri?:string;arquivoNome?:string;arquivoMime?:string}>();
 const recebida=useRef<string | undefined>(undefined);
 const [origemProposta,setOrigemProposta]=useState<{arquivo:ArquivoProposta;nome:string;uc:string;endereco:string}>();
 const tipoUsina=String(usinaSelecionada?.tipo_gd??'').toUpperCase().replace(/\s/g,'');
 const gdUsina=tipoUsina==='GD2'||tipoUsina==='GDII'?'GD2':tipoUsina==='GD1'||tipoUsina==='GDI'?'GD1':undefined;
 const [tarifasImportadas,setTarifasImportadas]=useState<{cheia?:number;semImpostos?:number}>();
 const [consumo,setConsumo]=useState(''),[avancado,setAvancado]=useState(false);
 const [classe,setClasse]=useState('B1'),[bandeira,setBandeira]=useState('0'),[referencia,setReferencia]=useState(atual);
 const [tarifa,setTarifa]=useState(''),[cheia,setCheia]=useState(''),[icms,setIcms]=useState(''),[pis,setPis]=useState(''),[cofins,setCofins]=useState('');
 const [resumoTributos,setResumoTributos]=useState('');
 const [fonte,setFonte]=useState(''),[tributosInfo,setTributosInfo]=useState(''),[erro,setErro]=useState(''),[avisoImpostos,setAvisoImpostos]=useState('');
 const [consultando,setConsultando]=useState(false),[reconsulta,setReconsulta]=useState(0); const sequencia=useRef(0);
 const [modalidade,setModalidade]=useState('COMPENSACAO'),[gdEscolhida,setGd]=useState('GD1'),[ligacao,setLigacao]=useState('30');
 const gd=gdUsina??gdEscolhida;
 const [desconto,setDesconto]=useState('');
 const [repasseDisponibilidade,setRepasseDisponibilidade]=useState('REPASSAR');
 const [fioB,setFioB]=useState('');
 const scrollRef=useRef<ScrollView>(null);
 const [calculoId,setCalculoId]=useState(0);
 const [resultado,setResultado]=useState<ReturnType<typeof simularFaturasComDescontoReal>>();
 const [importando,setImportando]=useState(false),[avisoImportacao,setAvisoImportacao]=useState('');
 async function importarFatura(compartilhada?:ArquivoProposta){
  setImportando(true);setErro('');setAvisoImportacao('');
  try{
   let arquivo=compartilhada;
   if(!arquivo){
    const escolha=await DocumentPicker.getDocumentAsync({type:['application/pdf','image/jpeg','image/png'],copyToCacheDirectory:true});
    if(escolha.canceled)return;
    arquivo=escolha.assets[0];
   }
   const nome=arquivo.mimeType?.startsWith('image/')&&!/\.(jpe?g|png)$/i.test(arquivo.name)?'fatura.'+(arquivo.mimeType==='image/png'?'png':'jpg'):arquivo.name;
   const analise=await analisarFatura(arquivo.uri,nome);
   const dados=analise?.dados??{};
   const cadastro=analise?.resultado?.dadosCadastro??analise?.dadosCadastro??{};
   const kwh=Number(dados?.consumo);
   if(!Number.isFinite(kwh)||kwh<=0)throw new Error('Não foi possível identificar o consumo. Confira a imagem ou preencha o consumo manualmente.');
   setOrigemProposta({arquivo:{...arquivo,name:nome},nome:String(dados.cliente??dados.nome??dados.titular??cadastro.nome??""),uc:String(dados.uc??dados.numero_instalacao??dados.numeroInstalacao??cadastro.uc??""),endereco:String(dados.endereco??dados.endereco_instalacao??cadastro.endereco??"")});
   setConsumo(decimal(kwh,3));
   const tarifaFatura=positivo(dados.tarifaCheia)?Number(dados.tarifaCheia):undefined;
   const semImpostos=positivo(dados.tarifaDisponibilidadeSemImpostos)?Number(dados.tarifaDisponibilidadeSemImpostos):undefined;
   setTarifasImportadas({cheia:tarifaFatura,semImpostos});
   const classificacao=semAcento(dados.classificacao);
   const classeLida=classificacao.match(/\bB[123]\b/)?.[0];
   if(classeLida)setClasse(classeLida);
   else if(/RESIDENCIAL/.test(classificacao))setClasse('B1');
   else if(/RURAL/.test(classificacao))setClasse('B2');
   else if(/COMERCIAL|INDUSTRIAL|DEMAIS CLASSES/.test(classificacao))setClasse('B3');
   const ligacaoLida=ligacoes[semAcento(dados.tipoLigacao)]??String(dados.franquiaDisponibilidadeKwh??'');
   if(['30','50','100'].includes(ligacaoLida))setLigacao(ligacaoLida);
   if(dados.tipoGd==='GD1'||dados.tipoGd==='GD2')setGd(dados.tipoGd);
   const competencia=semAcento(dados.referencia).match(/^([A-Z]{3})\/(20\d{2})$/);
   const mes=competencia?meses.indexOf(competencia[1])+1:0;
   setReferencia(competencia&&mes?`${competencia[2]}-${String(mes).padStart(2,'0')}`:atual);
   const bandeiraLida=semAcento(dados.bandeira);
   if(bandeiraLida==='VERDE')setBandeira('0');
   if(bandeiraLida==='AMARELA')setBandeira('1');
   if(/^VERMELHA\s*(?:PATAMAR\s*)?[12]$/.test(bandeiraLida))setBandeira(bandeiraLida.endsWith('2')?'3':'2');
   const tarifaGd2=Number(dados.tarifaGD2);
   const tarifaScee=Number(dados.tarifaScee);
   const diferenca=positivo(tarifaGd2)&&positivo(tarifaScee)?Math.max(0,tarifaScee-tarifaGd2):null;
   setFioB(diferenca===null?'':decimal(kwh*diferenca,2));
   setResultado(undefined);
   setAvisoImportacao('Dados identificados na fatura foram preenchidos. Confira os campos estimados e informe o desconto da proposta.');
  }catch(e:any){setErro(e?.response?.data?.message??e.message??'Não foi possível ler a fatura.');}
  finally{setImportando(false);}
 }
 useEffect(()=>{
  if(!arquivoUri || recebida.current===arquivoUri || !Paths.cache.uri || !arquivoUri.startsWith(Paths.cache.uri.replace(/\/$/, "") + "/") || !/^[a-f0-9-]{36}\.(pdf|jpg|png)$/.test(arquivoUri.split("/").pop()??""))return;
  recebida.current=arquivoUri;
  void importarFatura({uri:arquivoUri,name:arquivoNome??"fatura.pdf",mimeType:arquivoMime});
 },[arquivoUri,arquivoNome,arquivoMime]);
 const [compartilhando,setCompartilhando]=useState(false);
 async function enviarProposta(){
  if(!resultado||compartilhando)return;
  setCompartilhando(true);
  setErro('');
  try{
   if(!usuario?.id || !usinaSelecionada?.id)throw new Error('Selecione uma usina antes de enviar a proposta.');
   if(!await Sharing.isAvailableAsync())throw new Error('Compartilhamento de arquivos indisponível neste dispositivo.');
   const pdf=await gerarPropostaEconomiaPdf(resultado,consumo,gd==='GD2'?'GD II':'GD I');
   const arquivo=new File(Paths.cache,'proposta-andrade-energy.pdf');
   arquivo.create({overwrite:true});
   arquivo.write(pdf);
   await Sharing.shareAsync(arquivo.uri,{mimeType:'application/pdf',UTI:'com.adobe.pdf',dialogTitle:'Enviar proposta por e-mail ou WhatsApp'});
   const enviada=await new Promise<boolean>(resolve=>Alert.alert("A proposta foi enviada?","Confirme para manter a proposta no histórico por 30 dias.",[
    {text:"Não",style:"cancel",onPress:()=>resolve(false)},
    {text:"Sim, registrar",onPress:()=>resolve(true)},
   ],{cancelable:true,onDismiss:()=>resolve(false)}));
   if(enviada)await salvarProposta(String(usuario.id),String(usinaSelecionada.id),{consumo,desconto,economia:resultado.economia,nome:origemProposta?.nome??"",uc:origemProposta?.uc??"",endereco:origemProposta?.endereco??""},origemProposta?.arquivo);

  }catch(e:any){setErro(e?.message??'Não foi possível compartilhar a proposta.');}
  finally{setCompartilhando(false);}
 }
 useEffect(()=>{
  const id=++sequencia.current;if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(referencia)){setConsultando(false);setCheia('');setTributosInfo('Informe a competência no formato AAAA-MM.');return;}
  setConsultando(true);setErro('');setCheia('');setTarifa('');setIcms('');setPis('');setCofins('');setFonte('');setTributosInfo('');setAvisoImpostos('');
  Promise.allSettled([consultarTarifaCemig(classe,Number(bandeira)),consultarTributosCemig(referencia)]).then(([preco,tributos])=>{
   if(id!==sequencia.current)return;
   if(tarifasImportadas?.semImpostos!=null){setTarifa(decimal(tarifasImportadas.semImpostos));setFonte('Tarifa sem impostos lida na fatura.');}
   else if(preco.status==='fulfilled'){setTarifa(decimal(preco.value));setFonte('Tarifa convencional vigente da Cemig, com a bandeira selecionada, antes dos impostos.');}
   else setFonte('Tarifa oficial indisponível. Você pode informar a tarifa da fatura.');
   if(tributos.status==='fulfilled'&&tributos.value.tributos){
    const t=tributos.value.tributos;setResumoTributos(tributos.value.vigente?'Impostos de '+t.referencia+'.':'Impostos da última referência publicada ('+t.referencia+'), usados apenas como estimativa.');setPis(decimal(t.pis,6));setCofins(decimal(t.cofins,6));if(t.icmsPadrao!==null)setIcms(decimal(t.icmsPadrao,4));
    setTributosInfo(tributos.value.vigente?`Impostos obtidos automaticamente da Cemig para ${t.referencia}. ICMS padrão, sem benefício fiscal.`:`Referência publicada mais recente: ${t.referencia}. A Cemig ainda não publicou ${referencia}; os campos usam essa referência para a estimativa, não valores confirmados do mês. ICMS padrão, sem benefício fiscal.`);
    if(tarifasImportadas?.cheia==null&&preco.status==='fulfilled'&&t.icmsPadrao!==null)setCheia(decimal(aplicarImpostosNaTarifa(decimal(tarifasImportadas?.semImpostos??preco.value),decimal(t.icmsPadrao),decimal(t.pis),decimal(t.cofins))));
   }else setTributosInfo('Consulta automática dos impostos indisponível. Preencha as alíquotas da fatura; campos vazios não significam isenção.');
   if(tarifasImportadas?.cheia!=null)setCheia(decimal(tarifasImportadas.cheia));
  }).finally(()=>{if(id===sequencia.current)setConsultando(false);});
  return()=>{sequencia.current++;};
 },[classe,bandeira,referencia,reconsulta,tarifasImportadas]);
 // A máscara ao sair do campo não altera seu valor e não deve apagar a
 // simulação calculada pelo mesmo clique que encerra a edição.
 const valoresSimulacao=[consumo,tarifa,cheia,icms,pis,cofins,desconto,fioB].map(v=>v.trim()?numero(v):null).join('|');
 useEffect(()=>{setResultado(undefined);},[valoresSimulacao,classe,bandeira,referencia,modalidade,gd,ligacao,repasseDisponibilidade]);
 function aplicar(){Keyboard.dismiss();try{setCheia(decimal(aplicarImpostosNaTarifa(tarifa,icms,pis,cofins)));setAvisoImpostos('Impostos aplicados à tarifa cheia abaixo.');}catch(e:any){setCheia('');setAvisoImpostos(e.message);}}
 const disponibilidadeSugerida=cheia&&tarifa?Math.max(0,Number(ligacao)*(gd==='GD1'?numero(tarifa):numero(cheia)-numero(tarifa))):0;
 function calcular(){Keyboard.dismiss();try{
  if(!consumo||!cheia||!desconto)throw new Error('Informe consumo e desconto. Se a tarifa automática estiver indisponível, preencha-a nas opções avançadas.');
  const disponibilidade=calcularDisponibilidade(Number(ligacao),gd as 'GD1'|'GD2',numero(tarifa),numero(cheia));
  setResultado(simularFaturasComDescontoReal({consumo:numero(consumo),compensacao:numero(consumo),injecao:numero(consumo),tarifa:numero(cheia),modalidade:modalidade as 'INJECAO'|'COMPENSACAO',tipoGd:gd as 'GD1'|'GD2',disponibilidade,fioB:fioB.trim()?numero(fioB):gd==='GD2'?numero(consumo)*numero(cheia)*0.13:0,iluminacao:null,repassarDisponibilidade:gd==='GD2'||repasseDisponibilidade==='REPASSAR',repassarFioB:true},numero(desconto)));setCalculoId(id=>id+1);setErro('');
 }catch(e:any){setResultado(undefined);setErro(e.message);}}
 const campo=(label:string,value:string,set:(v:string)=>void,unidade='kWh',casas=3,imposto=false)=><View style={{gap:8}}><Text style={{color:Colors.text,fontWeight:'600'}}>{label}</Text><View style={{flexDirection:'row',alignItems:'center',borderWidth:1,borderColor:Colors.border,borderRadius:12,backgroundColor:Colors.surface,paddingRight:12}}><TextInput accessibilityLabel={label} value={value} onChangeText={v=>{const p=v.replace(/\./g,',').replace(/[^\d,]/g,'').split(',');set(p[0].slice(0,9)+(p.length>1?','+p.slice(1).join('').slice(0,casas):''));setErro('');if(imposto){setCheia('');setAvisoImpostos('');}}} onBlur={()=>{if(value)set(numero(value).toLocaleString('pt-BR',{useGrouping:false,minimumFractionDigits:unidade==='R$'?2:0,maximumFractionDigits:casas}));}} placeholder="Informe o valor" placeholderTextColor={Colors.subtitle} keyboardType="decimal-pad" maxLength={19} style={{flex:1,minWidth:0,padding:14,fontSize:18,color:Colors.text}}/><Text style={{color:Colors.subtitle}}>{unidade}</Text></View></View>;
 const escolha=(label:string,value:string,set:(v:string)=>void,options:[string,string][])=><ChoiceField label={label} value={value} onChange={set} options={options.map(([value,label])=>({value,label}))}/>;
 const titulo=(s:string)=><Text style={{fontSize:20,fontWeight:'700',color:Colors.text}}>{s}</Text>;
 const nota=(s:string)=><Text style={{color:Colors.subtitle,lineHeight:22}}>{s}</Text>;
 return <Screen><AppHeader variant="subpage" showPlantSwitch={false} title="Calculadora de economia" subtitle="Uma ideia da economia do cliente" contextTitle="Estimativa rápida" contextSubtitle="Compensação de 100% do consumo"/><ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{padding:20,gap:20,paddingBottom:40}}>
 <Card><View style={{gap:16}}>{titulo("Estime a economia")}
 <Button title="Importar fatura (PDF ou foto)" disabled={importando||consultando} onPress={()=>void importarFatura()}/>
 {importando?nota('Lendo fatura…'):null}
 {avisoImportacao?nota(avisoImportacao):null}
 {campo('Consumo mensal',consumo,setConsumo)}
 {campo('Desconto real',desconto,setDesconto,'%',4)}
 {nota('Informe a economia percentual desejada sobre o total sem Andrade. A calculadora determina o desconto necessário na tarifa.')}
 {escolha('Classe',classe,setClasse,[['B1','Residencial'],['B2','Rural'],['B3','Comércio e demais classes']])}
 {escolha('Ligação',ligacao,setLigacao,[['30','Monofásica'],['50','Bifásica'],['100','Trifásica']])}
 {gdUsina?nota('Usina ativa: '+usinaSelecionada?.nome+' · '+(gdUsina==='GD2'?'GD II':'GD I')):escolha('Usina',gd,setGd,[['GD1','GD I'],['GD2','GD II']])}
 {nota('Consideramos 100% do consumo compensado. Disponibilidade calculada automaticamente pela ligação.')}
 {nota(consultando?'Consultando Cemig…':cheia?'Tarifa cheia: R$ '+cheia+'/kWh. '+resumoTributos:'Tarifa indisponível: informe nas opções avançadas.')}
 {gd==='GD2'&&!fioB?nota('Fio B estimado pela referência provisória do cadastro: 13% da energia. Ajuste opcional disponível abaixo.'):null}
 {nota('Esta simulação não considera a taxa de iluminação pública.')}
 <Button title="Calcular economia" disabled={consultando} onPress={calcular}/>{erro?<Text accessibilityRole="alert" style={{color:Colors.text,fontWeight:"600"}}>{erro}</Text>:null}
 <Button variant="secondary" title={avancado?"Ocultar opções avançadas":"Opções avançadas (opcionais)"} onPress={()=>setAvancado(!avancado)}/>
 </View></Card>
 {avancado?<>
 <Card><View style={{gap:16}}>{titulo('Tarifa e impostos')}
 
  {escolha('Bandeira a considerar',bandeira,setBandeira,[['0','Verde'],['1','Amarela'],['2','Vermelha 1'],['3','Vermelha 2']])}
 <Button title={consultando?'Consultando tarifa e impostos…':'Atualizar tarifa e impostos da Cemig'} disabled={consultando} onPress={()=>setReconsulta(v=>v+1)}/>
 {fonte?nota(fonte):null}{tributosInfo?nota(tributosInfo):null}
 {campo('Tarifa sem impostos',tarifa,setTarifa,'R$/kWh',8,true)}
 {campo('ICMS',icms,setIcms,'%',6,true)}{campo('PIS/Pasep',pis,setPis,'%',6,true)}{campo('Cofins',cofins,setCofins,'%',6,true)}
 {nota('A consulta oficial preenche os campos; você pode corrigir conforme a fatura. Benefícios fiscais e isenções dependem da UC. Tarifa branca e baixa renda exigem a tarifa correspondente da fatura.')}
 <Button title="Aplicar impostos à tarifa" disabled={consultando} onPress={aplicar}/>{avisoImpostos?<Text accessibilityLiveRegion="polite" style={{color:Colors.text,fontWeight:'600'}}>{avisoImpostos}</Text>:null}
 {campo('Tarifa cheia, com impostos e bandeira',cheia,setCheia,'R$/kWh',8)}
 </View></Card>
 <Card><View style={{gap:16}}>{titulo('Disponibilidade e Fio B')}
  {gd==='GD1'?escolha(`${gd==='GD1'?'GD I':'GD II'}: disponibilidade recalculada`,repasseDisponibilidade,setRepasseDisponibilidade,[['REPASSAR','Repassar ao cliente'],['ABSORVER','Absorver pela Andrade']]):null}
 <Metric title={`Disponibilidade calculada · ${ligacao} kWh`} value={cheia&&tarifa?money(disponibilidadeSugerida):'Aguardando tarifas'}/>
 {nota('Cálculo automático pela ligação: monofásica 30 kWh, bifásica 50 kWh ou trifásica 100 kWh. A calculadora considera os custos da modalidade GD selecionada.')}
 {gd==='GD2'?<>{campo('Fio B do mês (opcional: substituir estimativa)',fioB,setFioB,'R$',2)}{nota('Deixe em branco para a estimativa provisória do cadastro, ou informe o valor da fatura para maior precisão.')}</>:null}
 </View></Card>
 </>:null}
 {resultado?<View key={calculoId} onLayout={({nativeEvent})=>scrollRef.current?.scrollTo({y:nativeEvent.layout.y,animated:true})}><Card><View style={{gap:16}}>{titulo('Comparação mensal estimada')}
 {nota('Esta simulação não considera a taxa de iluminação pública. Os totais exibidos não incluem essa cobrança municipal.')}
 <Metric title="Cemig sem Andrade" value={money(resultado.cemigSemAndrade)}/>
 <Text style={{color:Colors.subtitle}}>Cemig após compensação: {money(resultado.cemigComAndrade)} + Andrade: {money(resultado.andrade)}.</Text>
 <Metric title={'Total estimado: Cemig + Andrade'} value={money(resultado.totalComAndrade)}/>
 <Button title={compartilhando?"Preparando proposta…":"Compartilhar proposta em PDF"} disabled={compartilhando} onPress={()=>void enviarProposta()}/>
 <Metric title={resultado.economia>=0?'Economia estimada no mês':'Diferença a mais neste cenário'} value={money(Math.abs(resultado.economia))}/>
 <Metric title='Desconto real estimado' value={resultado.percentual.toLocaleString('pt-BR',{maximumFractionDigits:4})+'%'}/>
 {nota('Desconto aplicado na tarifa para atingir a meta: '+resultado.descontoAplicado.toLocaleString('pt-BR',{maximumFractionDigits:4})+'%.')}
 {nota(`Estimativa para 12 meses iguais: ${money(resultado.economiaAnual)} de economia. A fatura real depende do consumo, dos créditos, e dos tributos. A taxa de iluminação pública está excluída. Esta tela não emite cobrança.`)}
 </View></Card></View>:null}

 <Button variant="secondary" title="Propostas enviadas" onPress={()=>router.push("/propostas-enviadas")} />
 </ScrollView></Screen>;
}
