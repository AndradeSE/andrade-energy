-- Janela da autoleitura em produção: abre 5 dias antes da próxima leitura da fatura e fecha 1 dia antes dela.
-- Gerada a partir dos corpos atuais de produção (08/12/2026); altera apenas os limites da janela.
CREATE OR REPLACE FUNCTION public.enfileirar_lembretes_autoleitura()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  perform public.criar_notificacao_com_push(jsonb_build_object(
    'usuario_id', acesso.usuario_id,
    'empresa_id', uc.empresa_id,
    'tipo', case when fatura.proxima_leitura - 1 < hoje.data then 'AUTOLEITURA_PRAZO_ENCERRADO' else 'AUTOLEITURA_LEMBRETE' end,
    'titulo', case when fatura.proxima_leitura - 1 < hoje.data then 'Prazo de leitura encerrado' else 'Hora de informar a leitura do medidor' end,
    'detalhe', case when fatura.proxima_leitura - 1 < hoje.data then format('O prazo para informar a leitura da UC %s terminou em %s. A fatura virá por estimativa.', uc.numero || coalesce(' (' || nullif(btrim(uc.apelido), '') || ')', ''), to_char(fatura.proxima_leitura - 1, 'DD/MM/YYYY')) else format('É hora de enviar a leitura da unidade consumidora %s. A próxima leitura está programada para %s.',
      uc.numero || coalesce(' (' || nullif(btrim(uc.apelido), '') || ')', ''), to_char(fatura.proxima_leitura, 'DD/MM/YYYY')) end,
    'rota', '/selecionar-unidade',
    'chave_dedupe', format('%s:%s:%s:%s', case when fatura.proxima_leitura - 1 < hoje.data then 'autoleitura-prazo-encerrado' else 'autoleitura' end, uc.id, fatura.proxima_leitura, acesso.usuario_id)
  ))
  from public.unidades_consumidoras uc
  join public.empresa_usuarios acesso on acesso.empresa_id = uc.empresa_id
    and acesso.cliente_id = uc.cliente_id and acesso.papel = 'LEITURA' and acesso.ativo
  cross join lateral (
    select public.proxima_leitura_autoleitura(uc.empresa_id, uc.cliente_id, uc.id, uc.numero) as proxima_leitura
  ) fatura
  cross join (select (now() at time zone 'America/Sao_Paulo')::date as data) hoje
  where uc.status = 'ATIVA' and uc.tipo <> 'GERADORA'
    and uc.zona_localizacao = 'RURAL' and uc.autoleitura_rural_ativa
    and fatura.proxima_leitura between hoje.data and hoje.data + 5
    and not exists (
      select 1 from public.autoleituras_medidor leitura
      where leitura.unidade_id = uc.id and leitura.data_programada = fatura.proxima_leitura
    );
end;
$function$;

CREATE OR REPLACE FUNCTION public.registrar_autoleitura_medidor(p_empresa uuid, p_cliente uuid, p_unidade uuid, p_leitura integer, p_foto_base64 text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_data date; v_numero text; v_hoje date := (now() at time zone 'America/Sao_Paulo')::date; v_id uuid;
begin
select numero into v_numero from public.unidades_consumidoras where id=p_unidade and empresa_id=p_empresa and cliente_id=p_cliente and status='ATIVA' and tipo <> 'GERADORA' and zona_localizacao='RURAL' and autoleitura_rural_ativa for update;
if not found then raise exception using errcode='P0001',message='Autoleitura indisponível para esta unidade.'; end if;
v_data := public.proxima_leitura_autoleitura(p_empresa, p_cliente, p_unidade, v_numero);
if v_data is null or v_hoje not between v_data-5 and v_data-1 then raise exception using errcode='P0001',message='Fora do período de registro baseado na última fatura da UC.'; end if;
insert into public.autoleituras_medidor(unidade_id,data_programada,leitura_kwh,foto) values(p_unidade,v_data,p_leitura,decode(p_foto_base64,'base64')) on conflict(unidade_id,data_programada) do nothing returning id into v_id;
if v_id is null then
select id into v_id from public.autoleituras_medidor where unidade_id=p_unidade and data_programada=v_data and leitura_kwh=p_leitura and estado <> 'RECUSADA' and (p_foto_base64 is null or foto=decode(p_foto_base64,'base64'));
if v_id is null then update public.autoleituras_medidor set leitura_kwh=p_leitura,foto=decode(p_foto_base64,'base64'),estado='RECEBIDA' where unidade_id=p_unidade and data_programada=v_data and estado in ('RECEBIDA','RECUSADA') returning id into v_id;
if v_id is null then raise exception using errcode='P0001',message='Esta leitura está em envio, já foi enviada ou aguarda revisão.'; end if; end if;
else
perform public.criar_notificacao_com_push(jsonb_build_object('usuario_id',acesso.usuario_id,'empresa_id',p_empresa,'tipo','AUTOLEITURA_RECEBIDA','titulo', case when acesso.papel = 'LEITURA' then 'Leitura do medidor enviada' else 'Leitura registrada na Andrade Energy' end,'detalhe',format('A leitura da UC %s para %s foi registrada na Andrade Energy e aguarda envio à Cemig.',v_numero,to_char(v_data,'DD/MM/YYYY')),'rota',case when acesso.papel='LEITURA' then '/selecionar-unidade' else '/unidades' end,'chave_dedupe',format('autoleitura-recebida:%s:%s',v_id,acesso.usuario_id))) from public.empresa_usuarios acesso where acesso.empresa_id=p_empresa and acesso.ativo and (acesso.papel in ('ADMIN_EMPRESA','SUPERADMIN') or (acesso.papel='LEITURA' and acesso.cliente_id=p_cliente));
end if; return v_id; end; $function$;

CREATE OR REPLACE FUNCTION public.reservar_envio_autoleitura(p_empresa uuid, p_leitura uuid, p_valor_conferido integer)
 RETURNS TABLE(id uuid, numero text, data_programada date, leitura_kwh integer)
 LANGUAGE sql
 SET search_path TO ''
AS $function$ update public.autoleituras_medidor leitura set estado='EM_ENVIO' from public.unidades_consumidoras uc where leitura.id=p_leitura and leitura.unidade_id=uc.id and uc.empresa_id=p_empresa and uc.status='ATIVA' and uc.tipo <> 'GERADORA' and uc.zona_localizacao='RURAL' and uc.autoleitura_rural_ativa and leitura.estado='RECEBIDA' and leitura.leitura_kwh=p_valor_conferido and (now() at time zone 'America/Sao_Paulo')::date between leitura.data_programada-5 and leitura.data_programada-1 returning leitura.id,uc.numero,leitura.data_programada,leitura.leitura_kwh; $function$;
