import { avisarAcessoAusente } from "../usinas/cemigAcessoAviso";
import {createHash} from "node:crypto";
import {supabase} from "../../config/supabase";
import {chaveCompetencia} from "../dashboard/competencia.policy";
import {criarNotificacaoApp} from "../notificacoes/push.service";
import {competenciaRateioCompleta,faturasPendentesParaRateio,datasLeituraPorUc,proximaLeituraPendente,unidadesQueAguardamFatura,unidadesElegiveisNoCiclo,recebimentosSuspensosParaFechamento,type UcEsperada} from "./rateioAutomatico.policy";
import {destinatarioDoRateio,prepararPlanilhaRateio,enviarPlanilhaAoGerador} from "./rateioMensal.service";

function permiteConsumoAnterior(competencia: string) {
  const atual = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).format(new Date());
  return process.env.RATEIO_AUTOMATICO_CONSUMO_ANTERIOR === "true" && competencia === atual;
}

async function todas(query:()=>any) {
  const rows:any[]=[];
  for(let start=0;start<100000;start+=1000){
    const result=await query().range(start,start+999);
    if(result.error)throw result.error;
    rows.push(...result.data??[]);
    if((result.data??[]).length<1000)return rows;
  }
  throw new Error("Volume de dados excede o limite de conferência automática.");
}

export async function notificarRateioGerado(usinaId:string,empresaId:string,plano:Awaited<ReturnType<typeof prepararPlanilhaRateio>>) {
  const destino=await destinatarioDoRateio(usinaId,empresaId);
  await avisarAcessoAusente(empresaId,usinaId,[destino.id],"rateio");
  const hash=createHash("sha256").update(plano.csv).digest("hex").slice(0,24);
  await criarNotificacaoApp({usuario_id:destino.id,empresa_id:empresaId,usina_id:usinaId,tipo:"RATEIO_GERADO",
    titulo:`${plano.rascunho?"Rascunho de rateio":"Rateio"} gerado · ${plano.competencia}`,
    detalhe:plano.rascunho?`A planilha foi preparada para conferência. Pendências: ${plano.pendencias.join(" ") || "Revise os dados antes de solicitar à Cemig."}`:"O CSV no padrão Cemig está pronto para conferência. A geração não significa envio ou aprovação pela distribuidora.",
    rota:`/operacao/rateio?competencia=${encodeURIComponent(plano.competencia)}&usinaId=${encodeURIComponent(usinaId)}`,chave_dedupe:`rateio:${empresaId}:${usinaId}:${plano.competencia}:${hash}`});
}

export async function obterConfiguracaoRateio(usinaId:string,empresaId:string,competencia?:string) {
  const scope=await supabase.from("usinas").select("id").eq("id",usinaId).eq("empresa_id",empresaId).maybeSingle();
  if(scope.error)throw scope.error;
  if(!scope.data)throw new Error("Usina não encontrada nesta empresa.");
  const setup=await supabase.from("rateio_configuracoes").upsert({usina_id:usinaId,empresa_id:empresaId},{onConflict:"usina_id",ignoreDuplicates:true});
  if(setup.error)throw setup.error;
  const config=await supabase.from("rateio_configuracoes").select("*").eq("usina_id",usinaId).eq("empresa_id",empresaId).single();
  if(config.error)throw config.error;
  const registros=await supabase.from("rateios_mensais_automaticos").select("competencia,status,gerado_em,email_status,erro").eq("empresa_id",empresaId).eq("usina_id",usinaId).order("competencia",{ascending:false}).limit(12);
  if(registros.error)throw registros.error;
  const progresso = competencia && /^20\d{2}-(0[1-9]|1[0-2])$/.test(competencia)
    ? (await consultarFechamentoRateio(usinaId,empresaId,competencia,true)).progresso
    : undefined;
  return {...config.data,registros:registros.data??[],progresso};
}

export async function salvarConfiguracaoRateio(usinaId:string,empresaId:string,input:any) {
  await obterConfiguracaoRateio(usinaId,empresaId);
  const ancora=String(input.ucAncora??"").trim();
  if(ancora&&!/^\d{6,20}$/.test(ancora))throw new Error("Confira o número da UC âncora.");
  const unidades=await todas(()=>supabase.from("unidades_consumidoras").select("id,numero").eq("empresa_id",empresaId).eq("usina_id",usinaId).eq("status","ATIVA").neq("tipo","GERADORA").order("id"));
  const result=await supabase.from("rateio_configuracoes").update({uc_ancora:ancora,numeros_confirmados:input.numerosAtuaisConfirmados===true,ucs_confirmadas:input.numerosAtuaisConfirmados===true?unidades.map(u=>String(u.numero)):[],atualizado_em:new Date().toISOString()}).eq("usina_id",usinaId).eq("empresa_id",empresaId);
  if(result.error)throw result.error;
  return obterConfiguracaoRateio(usinaId,empresaId);
}

export async function buscarRateioAutomatico(usinaId:string,empresaId:string,competencia:string) {
  if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(competencia))throw new Error("Competência inválida.");
  const result=await supabase.from("rateios_mensais_automaticos").select("resultado,status").eq("empresa_id",empresaId).eq("usina_id",usinaId).eq("competencia",`${competencia}-01`).maybeSingle();
  if(result.error)throw result.error;
  if(result.data?.status!=="GERADO"||!result.data.resultado)throw new Error("O rateio automático desta competência ainda não está disponível.");
  return result.data.resultado;
}

export async function prepararRateioAutorizado(usina: string, empresa: string, competencia: string) {
  const atual = new Intl.DateTimeFormat("sv-SE", {timeZone:"America/Sao_Paulo", year:"numeric", month:"2-digit"}).format(new Date());
  const usarDadosAtuais = competencia === "atual";
  if (usarDadosAtuais) {
    const producoes = await todas(() => supabase.from("fechamentos")
      .select("competencia,energia_gerada,energia_gerada_fatura")
      .eq("empresa_id", empresa).eq("usina_id", usina).lte("competencia", `${atual}-01`)
      .not("fatura_usina_validada_em", "is", null).order("competencia", {ascending:false}));
    const ultima = producoes.find(row => Number(row.energia_gerada) > 0 && Number(row.energia_gerada) === Number(row.energia_gerada_fatura));
    if (!ultima) throw new Error("Valide uma fatura de produção da usina antes de enviar o rateio.");
    competencia = chaveCompetencia(ultima.competencia);
  }
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(competencia)) throw new Error("Competência inválida.");
  if (competencia > atual) throw new Error("Selecione uma competência que já começou.");
  const fechamento = await consultarFechamentoRateio(usina, empresa, competencia);
  if (!fechamento.prontoComConsumoAnterior) throw new Error("A competência precisa de produção validada e de UCs vinculadas para gerar o rateio.");
  const dataCompetencia = `${competencia}-01`;
  const existente = await supabase.from("rateios_mensais_automaticos").select("status,resultado")
    .eq("empresa_id", empresa).eq("usina_id", usina).eq("competencia", dataCompetencia).maybeSingle();
  if (existente.error) throw existente.error;
  if (!usarDadosAtuais && existente.data?.status === "GERADO" && existente.data.resultado) return existente.data.resultado;

  const config = await supabase.from("rateio_configuracoes").select("uc_ancora,numeros_confirmados,ucs_confirmadas")
    .eq("empresa_id", empresa).eq("usina_id", usina).maybeSingle();
  if (config.error) throw config.error;
  if (!config.data?.uc_ancora) throw new Error("Selecione a UC âncora antes de enviar o rateio.");
  const {uc_ancora, numeros_confirmados, ucs_confirmadas} = config.data;
  const numerosConfirmados = numeros_confirmados === true &&
    fechamento.esperadas.every(uc => (ucs_confirmadas ?? []).includes(String(uc.numero)));
  const plano = await prepararPlanilhaRateio(usina, empresa, competencia, uc_ancora, "", numerosConfirmados, true, usarDadosAtuais ? atual : competencia);
  if (existente.data?.status === "GERADO" && existente.data.resultado) {
    if (existente.data.resultado.csv === plano.csv) return existente.data.resultado;
    const envios = await supabase.from("rateio_envios_nativos").select("id").eq("empresa_id", empresa)
      .eq("usina_id", usina).eq("competencia", dataCompetencia).limit(1);
    if (envios.error) throw envios.error;
    if (envios.data?.length) throw new Error("Já existe um envio para essa referência de produção. Confira o andamento antes de preparar um novo rateio.");
    const revisado = await supabase.from("rateios_mensais_automaticos")
      .update({resultado:plano, gerado_em:new Date().toISOString(), atualizado_em:new Date().toISOString()})
      .eq("empresa_id", empresa).eq("usina_id", usina).eq("competencia", dataCompetencia)
      .eq("status", "GERADO").eq("resultado->>csv", existente.data.resultado.csv).select("id");
    if (revisado.error) throw revisado.error;
    if (revisado.data?.length !== 1) throw new Error("A planilha mudou durante o preparo. Abra o Rateio e tente novamente.");
    return plano;
  }
  const claim = await supabase.rpc("reivindicar_rateio_mensal", {
    p_empresa: empresa, p_usina: usina, p_competencia: dataCompetencia, p_ucs: fechamento.esperadas,
  });
  if (claim.error) throw claim.error;
  const registro = claim.data?.[0];
  if (!registro) return buscarRateioAutomatico(usina, empresa, competencia);
  const salvo = await supabase.from("rateios_mensais_automaticos")
    .update({status:"GERADO", resultado:plano, gerado_em:new Date().toISOString(), email_status:"NAO_ENVIADO", erro:null, lease_ate:null})
    .eq("id", registro.id).eq("lease_id", registro.lease_id).eq("status", "GERANDO").select("id");
  if (salvo.error) throw salvo.error;
  if (salvo.data?.length !== 1) throw new Error("A planilha mudou durante o preparo. Abra o Rateio e tente novamente.");
  return plano;
}

async function entregarGerado(registro:any) {
  // Revalida antes do aviso/e-mail: uma UC ativa pode ter sido incluída após a geração.
  if(!await fechamentoRateioAtualCompleto(registro.usina_id,registro.empresa_id,chaveCompetencia(registro.competencia)))return;
  const plano=registro.resultado as Awaited<ReturnType<typeof prepararPlanilhaRateio>>;
  await notificarRateioGerado(registro.usina_id,registro.empresa_id,plano);
  // Reserva persistente antes de enviar: uma interrupção não dispara outro e-mail às cegas.
  const reserva=await supabase.from("rateios_mensais_automaticos").update({email_status:"ENVIANDO"}).eq("id",registro.id).eq("email_status","PENDENTE").select("id");
  if(reserva.error)throw reserva.error;
  if(!reserva.data?.length)return;
  const envio=await enviarPlanilhaAoGerador(registro.usina_id,registro.empresa_id,plano,{},`rateio-mensal-${registro.id}`).catch(()=>({enviado:false}));
  const final=await supabase.from("rateios_mensais_automaticos").update({email_status:envio.enviado?"ENVIADO":"NAO_ENVIADO",atualizado_em:new Date().toISOString()}).eq("id",registro.id);
  if(final.error)throw final.error;
}

export async function fechamentoRateioAtualCompleto(usina:string,empresa:string,competencia:string,autorizado=false) {
  if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(competencia))return false;
  const fechamento = await consultarFechamentoRateio(usina,empresa,competencia);
  return autorizado ? fechamento.prontoComConsumoAnterior : fechamento.completo;
}

async function consultarFechamentoRateio(usina:string,empresa:string,competencia:string,incluirLeituras=false) {
  const [producoes,faturas,unidades,recebimentos,contratos]=await Promise.all([
    todas(()=>supabase.from("fechamentos").select("competencia,energia_gerada,energia_gerada_fatura,fatura_usina_validada_em").eq("empresa_id",empresa).eq("usina_id",usina).gte("competencia",`${competencia}-01`).order("competencia")),
    todas(()=>supabase.from("faturas").select("id,numero_instalacao,cliente_id,referencia,status,proxima_leitura").eq("empresa_id",empresa).eq("usina_id",usina).order("id")),
    todas(()=>supabase.from("unidades_consumidoras").select("id,numero,cliente_id,created_at,zona_localizacao,autoleitura_rural_ativa").eq("empresa_id",empresa).eq("usina_id",usina).eq("status","ATIVA").neq("tipo","GERADORA").order("id")),
    todas(()=>supabase.from('recebimentos_faturas_email').select('id,empresa_id,status,unidade_consumidora_id,payload,unidades_consumidoras(numero,cliente_id,usina_id)').eq('empresa_id',empresa).eq('status','PROCESSADO').eq('payload->andrade_processamento->>tipo','FATURAMENTO_SUSPENSO').order('id')),
    todas(()=>supabase.from('contratos').select('unidade_consumidora_id,aceite_cliente_em,contrato_assinado_url,status,dados_documento,vigencia_inicio').eq('empresa_id',empresa).in('status',['ATIVO','VIGENTE']).order('id')),
  ]);
  // PDFs recebidos durante a suspensão comprovam o fechamento sem gerar cobrança.
  const recebidas=[...faturas,...recebimentosSuspensosParaFechamento(recebimentos,empresa,usina)];

  const esperadas=unidadesElegiveisNoCiclo(competencia,unidades,contratos,faturas,false) as UcEsperada[];
  const obrigatorias = unidadesQueAguardamFatura(esperadas);
  const pendentes = faturasPendentesParaRateio(competencia,obrigatorias,recebidas);
  const ucsPendentes = datasLeituraPorUc(competencia,pendentes,faturas);
  const leiturasPendentes = incluirLeituras
    ? await consultarLeiturasPendentes(usina,empresa,competencia,unidades,faturas).catch(() => undefined)
    : undefined;
  return {
    completo: competenciaRateioCompleta(competencia,esperadas,recebidas,producoes,permiteConsumoAnterior(competencia)),
    prontoComConsumoAnterior: competenciaRateioCompleta(competencia,esperadas,recebidas,producoes,true),
    esperadas,
    progresso: {competencia,total:obrigatorias.length,restantes:pendentes.length,
      proximaLeitura:proximaLeituraPendente(competencia,pendentes,faturas),ucsPendentes,leiturasPendentes},
  };
}

async function consultarLeiturasPendentes(usina: string, empresa: string, competencia: string, unidades: (UcEsperada & { zona_localizacao: string; autoleitura_rural_ativa: boolean })[], faturas: unknown[]) {
  const rurais = unidades.filter(uc => uc.zona_localizacao === "RURAL" && uc.autoleitura_rural_ativa === true);
  const programadas = datasLeituraPorUc(competencia, rurais, faturas).filter(uc => uc.proximaLeitura);
  if (!programadas.length) return [];
  const fim = new Date(`${competencia}-01T00:00:00Z`);
  fim.setUTCMonth(fim.getUTCMonth() + 1);
  const leituras = await todas(() => supabase.from("autoleituras_medidor")
    .select("id,unidade_id,data_programada,estado,unidades_consumidoras!inner(empresa_id,usina_id)")
    .eq("unidades_consumidoras.empresa_id", empresa).eq("unidades_consumidoras.usina_id", usina)
    .gte("data_programada", `${competencia}-01`).lt("data_programada", fim.toISOString().slice(0, 10)).order("id"));
  const estados = new Map(leituras.map(leitura => [`${leitura.unidade_id}:${leitura.data_programada}`, leitura.estado]));
  return programadas.flatMap(uc => {
    const estado = estados.get(`${uc.id}:${uc.proximaLeitura}`);
    return estado === "ENVIADA" ? [] : [{ ...uc, estado: estado ?? "AGUARDANDO_CLIENTE" }];
  });
}

async function processarUsina(config:any) {
  const empresa=config.empresa_id,usina=config.usina_id;
  const [producoes,faturas,unidades,recebimentos,contratos]=await Promise.all([
    todas(()=>supabase.from("fechamentos").select("competencia,energia_gerada,energia_gerada_fatura,fatura_usina_validada_em").eq("empresa_id",empresa).eq("usina_id",usina).gte("competencia",config.competencia_inicio).order("competencia")),
    todas(()=>supabase.from("faturas").select("id,numero_instalacao,cliente_id,referencia,status,proxima_leitura").eq("empresa_id",empresa).eq("usina_id",usina).order("id")),
    todas(()=>supabase.from("unidades_consumidoras").select("id,numero,cliente_id,created_at").eq("empresa_id",empresa).eq("usina_id",usina).eq("status","ATIVA").neq("tipo","GERADORA").order("id")),
    todas(()=>supabase.from('recebimentos_faturas_email').select('id,empresa_id,status,unidade_consumidora_id,payload,unidades_consumidoras(numero,cliente_id,usina_id)').eq('empresa_id',empresa).eq('status','PROCESSADO').eq('payload->andrade_processamento->>tipo','FATURAMENTO_SUSPENSO').order('id')),
    todas(()=>supabase.from('contratos').select('unidade_consumidora_id,aceite_cliente_em,contrato_assinado_url,status,dados_documento,vigencia_inicio').eq('empresa_id',empresa).in('status',['ATIVO','VIGENTE']).order('id')),
  ]);
  // PDFs recebidos durante a suspensão comprovam o fechamento sem gerar cobrança.
  const recebidas=[...faturas,...recebimentosSuspensosParaFechamento(recebimentos,empresa,usina)];
  const hoje=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit"}).formatToParts(new Date());
  const competenciaAtual=`${hoje.find(p=>p.type==="year")!.value}-${hoje.find(p=>p.type==="month")!.value}`;
  for(const competencia of [...new Set(producoes.map(p=>chaveCompetencia(p.competencia)))]) {
    if(competencia>competenciaAtual)continue;
    const esperadas=unidadesElegiveisNoCiclo(competencia,unidades,contratos,faturas,false) as UcEsperada[];
    if(!competenciaRateioCompleta(competencia,esperadas,recebidas,producoes,permiteConsumoAnterior(competencia)))continue;
    const claim=await supabase.rpc("reivindicar_rateio_mensal",{p_empresa:empresa,p_usina:usina,p_competencia:`${competencia}-01`,p_ucs:esperadas});
    if(claim.error)throw claim.error;
    const registro=claim.data?.[0];
    if(!registro)continue;
    try {
      const numerosConfirmados=config.numeros_confirmados===true&&esperadas.every(u=>(config.ucs_confirmadas??[]).includes(String(u.numero)));
      let plano=await prepararPlanilhaRateio(usina,empresa,competencia,config.uc_ancora,"",numerosConfirmados,false);
      if(!plano.pendencias.length)plano=await prepararPlanilhaRateio(usina,empresa,competencia,config.uc_ancora,"",numerosConfirmados,true);
      const pronto=await supabase.from("rateios_mensais_automaticos").update({status:"GERADO",resultado:plano,gerado_em:new Date().toISOString(),erro:null,lease_ate:null}).eq("id",registro.id).eq("lease_id",registro.lease_id).eq("status","GERANDO").select("*");
      if(pronto.error)throw pronto.error;
      if(pronto.data?.[0])await entregarGerado(pronto.data[0]);
    }catch(error:any){
      // Se a geração já terminou, não a desfaz por uma falha de entrega.
      await supabase.from("rateios_mensais_automaticos").update({status:"ERRO",erro:String(error?.message??"Falha ao gerar rateio").slice(0,500),lease_ate:new Date(Date.now()+5*60_000).toISOString()}).eq("id",registro.id).eq("lease_id",registro.lease_id).eq("status","GERANDO");
    }
  }
  const pendentes=await supabase.from("rateios_mensais_automaticos").select("*").eq("empresa_id",empresa).eq("usina_id",usina).eq("status","GERADO").order("competencia",{ascending:false}).limit(12);
  if(pendentes.error)throw pendentes.error;
  for(const registro of pendentes.data??[])await entregarGerado(registro);
}

let executando=false;
export async function processarRateiosAutomaticos() {
  if(executando)return;
  executando=true;
  try {
    // Também inclui usinas novas; nunca substitui uma configuração já salva.
    const usinas=await todas(()=>supabase.from("usinas").select("id,empresa_id").order("id"));
    if(usinas.length){const setup=await supabase.from("rateio_configuracoes").upsert(usinas.filter(u=>u.empresa_id).map(u=>({usina_id:u.id,empresa_id:u.empresa_id})),{onConflict:"usina_id",ignoreDuplicates:true});if(setup.error)throw setup.error;}
    const configs=await todas(()=>supabase.from("rateio_configuracoes").select("*").eq("habilitado",true).order("usina_id"));
    for(const config of configs)await processarUsina(config).catch(error=>console.error("Falha no rateio automático",{usinaId:config.usina_id,tipo:error?.code??error?.name??"Error"}));
  }finally{executando=false;}
}
