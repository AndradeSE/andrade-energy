-- Production only. Install transactionally. Does not enable monitoring on its own.
create schema if not exists contingencia_privada;
do $$
declare t text; def text; f regprocedure;
begin
 foreach t in array array['contingencia_controle','contingencia_requisicoes','contingencia_trabalhos'] loop
   execute format('alter table public.%I drop constraint %I',t,t||'_executor_check');
   execute format('alter table public.%I add constraint %I check (executor in (''RENDER'',''NETLIFY'',''RENDER_RESERVA'',''RENDER_RESERVA_2''))',t,t||'_executor_check');
 end loop;
 -- Preserve installed locking, grants and job-specific retry policies.
 foreach f in array array['public.iniciar_requisicao_contingencia(uuid,text,text,text)'::regprocedure,
   'public.reservar_trabalho_contingencia(text,text,uuid,integer,text)'::regprocedure,
   'public.observar_retorno_render(text,boolean,text)'::regprocedure] loop
   def:=pg_get_functiondef(f);
   if position('RENDER_RESERVA_2' in def)>0 then continue; end if;
   if position('''RENDER_RESERVA''' in def)=0 then raise exception 'Unexpected function %',f; end if;
   def:=replace(def,'''NETLIFY'',''RENDER_RESERVA'')','''NETLIFY'',''RENDER_RESERVA'',''RENDER_RESERVA_2'')');
   def:=replace(def,'executor=''RENDER_RESERVA''','executor in (''RENDER_RESERVA'',''RENDER_RESERVA_2'')');
   if position('RENDER_RESERVA_2' in def)=0 or
      (def like '%p_executor%' and (def not like '%p_executor in (''RENDER_RESERVA'',''RENDER_RESERVA_2'') then render_reserva_commit_validado%' or
       def not like '%p_executor not in (''RENDER'',''NETLIFY'',''RENDER_RESERVA'',''RENDER_RESERVA_2'')%' or
       def not like '%p_executor in (''NETLIFY'',''RENDER_RESERVA'',''RENDER_RESERVA_2'')%')) then raise exception 'Review definition %',f; end if;
   execute def;
 end loop;
end $$;
create table if not exists contingencia_privada.sonda_reserva2(
 id boolean primary key check(id), revisao bigint, observado_em timestamptz, falhas integer, resultado text, versao text);
revoke all on contingencia_privada.sonda_reserva2 from public,anon,authenticated;
create or replace function contingencia_privada.avaliar_reserva2(rev bigint, falhou boolean, destino jsonb)
returns text language plpgsql set search_path='' as $$
declare c public.contingencia_controle; a contingencia_privada.sonda_reserva2;
 n integer:=0; agora timestamptz:=clock_timestamp(); r text:='SEM_EVIDENCIA';
begin
 select * into c from public.contingencia_controle where id for update;
 if c.executor is distinct from 'RENDER_RESERVA' or c.revisao is distinct from rev or
    not exists(select 1 from public.contingencia_automacao where id and ativa) then return 'INATIVA'; end if;
 select * into a from contingencia_privada.sonda_reserva2 where id;
 if a.revisao=rev and a.observado_em>agora-interval '45 seconds' then return 'INTERVALO'; end if;
 if falhou and destino @> '{"environment":"production","status":"online","contingency":{"executor":"RENDER_RESERVA_2","readyForFailover":true,"backgroundJobs":true,"writes":true}}'::jsonb
    and c.render_reserva_validado_em is not null and c.render_reserva_commit_validado ~ '^[0-9a-f]{40}$'
    and destino->>'releaseCommit'=c.render_reserva_commit_validado then
   n:=case when a.revisao=rev and a.versao=c.render_reserva_commit_validado and a.observado_em>=agora-interval '3 minutes' then least(2,a.falhas+1) else 1 end;
   r:='CONFIRMANDO';
   if n=2 then
     if exists(select 1 from public.contingencia_requisicoes) or exists(select 1 from public.contingencia_trabalhos where estado='EXECUTANDO' and (lease_ate is null or lease_ate>agora)) then
       r:='AGUARDANDO_OPERACOES';
     else
       update public.contingencia_trabalhos set estado='REVISAO',atualizado_em=agora where estado='EXECUTANDO' and lease_ate<=agora;
       update public.contingencia_controle set executor='RENDER_RESERVA_2', revisao=revisao+1, atualizado_em=agora where id;
       insert into public.auditoria_seguranca(empresa_id,usuario_id,acao,recurso,detalhes)
       values('00000000-0000-4000-8000-000000000001',null,'CONTINGENCIA_TROCA_AUTOMATICA','contingencia_controle',
         jsonb_build_object('executor','RENDER_RESERVA_2','revisao',rev+1,'commit',c.render_reserva_commit_validado));
       r:='RESERVA2_ATIVA';
     end if;
   end if;
 end if;
 insert into contingencia_privada.sonda_reserva2 values(true,rev,agora,n,r,c.render_reserva_commit_validado)
 on conflict(id) do update set revisao=excluded.revisao,observado_em=excluded.observado_em,falhas=excluded.falhas,resultado=excluded.resultado,versao=excluded.versao;
 return r;
end $$;
revoke all on function contingencia_privada.avaliar_reserva2(bigint,boolean,jsonb) from public,anon,authenticated;

create or replace function contingencia_privada.monitorar_reserva2()
returns text language plpgsql set search_path='' as $$
declare rev bigint; resposta extensions.http_response; falha boolean:=false; destino jsonb;
begin
 select revisao into rev from public.contingencia_controle where id and executor='RENDER_RESERVA';
 if not found or not exists(select 1 from public.contingencia_automacao where id and ativa) then return 'INATIVA'; end if;
 perform set_config('http.curlopt_timeout_msec','12000',true);
 begin
  select * into resposta from extensions.http_get('https://andrade-energy-api-reserva-producao.onrender.com/api/comercial/planos-publicos');
  falha:=resposta.status in (402,429) or resposta.status>=500;
  if resposta.status=200 then falha:=jsonb_typeof(resposta.content::jsonb) is distinct from 'array'; end if;
 exception when others then falha:=true; end;
 if falha then
   begin
     perform set_config('http.curlopt_timeout_msec','40000',true);
     select * into resposta from extensions.http_get('https://andrade-energy-api-reserva2-producao.onrender.com/health');
     if resposta.status=200 then destino:=resposta.content::jsonb; end if;
   exception when others then destino:=null; end;
 end if;
 return contingencia_privada.avaliar_reserva2(rev,falha,destino);
end $$;
revoke all on function contingencia_privada.monitorar_reserva2() from public,anon,authenticated;
-- Only after clients, service identity and authenticated preview checks are validated:
-- select cron.schedule('andrade-reserva2','* * * * *','select contingencia_privada.monitorar_reserva2()');
