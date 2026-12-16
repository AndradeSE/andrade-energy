-- Produção. Instalar após a migração 20261216110000_reserva2 da API.
-- O cron existente continua sendo o único monitor de saída do Netlify.
alter table contingencia_privada.sonda_netlify
  add column if not exists destino text,
  add column if not exists versao text;

create or replace function contingencia_privada.registrar_sonda_netlify(p_sonda jsonb)
returns text language plpgsql security invoker set search_path='' as $$
declare
  controle public.contingencia_controle;
  anterior contingencia_privada.sonda_netlify;
  agora timestamptz := clock_timestamp();
  alvo text := p_sonda#>>'{render,executor}';
  versao text := p_sonda#>>'{render,releaseCommit}';
  falhas integer := 0;
  resultado text := 'SEM_EVIDENCIA';
begin
  select * into controle from public.contingencia_controle where id for update;
  if controle.executor is distinct from 'NETLIFY' then return 'NETLIFY_INATIVO'; end if;
  if not exists(select 1 from public.contingencia_automacao where id and ativa) then return 'DESATIVADA'; end if;
  select * into anterior from contingencia_privada.sonda_netlify where id;
  if anterior.observado_em > agora - interval '45 seconds' and anterior.revisao = controle.revisao then
    return 'AGUARDANDO_INTERVALO';
  end if;

  if p_sonda->>'environment' = 'production'
     and p_sonda#>>'{netlify,status}' in ('0','402','429','500','502','503','504','509')
     and p_sonda#>>'{render,status}' = '200'
     and alvo in ('RENDER_RESERVA','RENDER_RESERVA_2')
     and versao = controle.render_reserva_commit_validado
     and versao = controle.commit_validado
     and p_sonda#>>'{render,ready}' = 'true'
     and controle.render_reserva_validado_em is not null
     and controle.render_reserva_commit_validado ~ '^[0-9a-f]{40}$'
     and p_sonda#>>'{render,commit}' = left(controle.render_reserva_commit_validado,7) then
    falhas := 1;
    if anterior.revisao = controle.revisao and anterior.destino=alvo and anterior.versao=versao
       and anterior.observado_em >= agora - interval '3 minutes' then
      falhas := least(anterior.falhas + 1, 2);
    end if;
    resultado := 'CONFIRMANDO_FALHA';
    if falhas >= 2 then
      if exists(select 1 from public.contingencia_requisicoes) or exists (
        select 1 from public.contingencia_trabalhos where estado='EXECUTANDO' and (lease_ate is null or lease_ate>agora)
      ) then
        resultado := 'AGUARDANDO_OPERACOES';
      else
        update public.contingencia_trabalhos set estado='REVISAO',atualizado_em=agora
          where estado='EXECUTANDO' and lease_ate<=agora;
        update public.contingencia_controle set executor=alvo, revisao=revisao+1, atualizado_em=agora
          where id returning * into controle;
        resultado := alvo||'_ATIVADA';
        insert into public.auditoria_seguranca(empresa_id,usuario_id,acao,recurso,detalhes)
          values('00000000-0000-4000-8000-000000000001',null,'CONTINGENCIA_TROCA_AUTOMATICA','contingencia_controle',
          jsonb_build_object('executor',controle.executor,'revisao',controle.revisao,'motivo','netlify_indisponivel',
            'commit',versao,'fonte','sonda_portal','status_netlify',p_sonda#>>'{netlify,status}',
            'trabalhos_em_revisao',(select coalesce(jsonb_agg(nome),'[]'::jsonb) from public.contingencia_trabalhos where estado='REVISAO')));
        perform public.avisar_contingencia_automatica(case when alvo='RENDER_RESERVA_2' then 'Reserva 2 ativada automaticamente' else 'Render reserva ativado automaticamente' end,
          'O monitor confirmou falhas consecutivas no Netlify e acesso ao Render reserva. Tarefas interrompidas permanecem em revisão.',
          'contingencia-netlify-reserva:'||controle.revisao);
      end if;
    end if;
  elsif p_sonda->>'environment' = 'production' and p_sonda#>>'{netlify,status}' = '200' then
    resultado := 'NETLIFY_ONLINE';
  end if;
  insert into contingencia_privada.sonda_netlify(id,revisao,observado_em,falhas,resultado,destino,versao)
    values(true,controle.revisao,agora,falhas,resultado,alvo,versao)
    on conflict(id) do update set revisao=excluded.revisao,observado_em=excluded.observado_em,
      falhas=excluded.falhas,resultado=excluded.resultado,destino=excluded.destino,versao=excluded.versao;
  return resultado;
end;
$$;
revoke all on function contingencia_privada.registrar_sonda_netlify(jsonb) from public, anon, authenticated;

create or replace function contingencia_privada.monitorar_netlify()
returns text language plpgsql security invoker set search_path='' as $$
declare
  resposta extensions.http_response;
  codigo integer := 0;
  reserva jsonb;
  versao text;
  alvo text;
  url text;
  revisao_inicial bigint;
begin
  select revisao,render_reserva_commit_validado into revisao_inicial,versao from public.contingencia_controle where id and executor='NETLIFY';
  if not found or not exists(select 1 from public.contingencia_automacao where id and ativa) then
    return 'MONITOR_INATIVO';
  end if;
  perform set_config('http.curlopt_connecttimeout_msec','4000',true);
  perform set_config('http.curlopt_timeout_msec','12000',true);
  -- Consulta real, sem login, sem cache do portal e sem repetir operações de clientes.
  begin
    select * into resposta from extensions.http_get('https://andrade-energy-api-reserva.netlify.app/api/comercial/planos-publicos');
    codigo := resposta.status;
    if codigo=200 then
      if jsonb_typeof(resposta.content::jsonb) is distinct from 'array' then codigo := 502; end if;
    elsif codigo between 500 and 599 then
      codigo := 503;
    end if;
  exception when others then
    codigo := 0;
  end;
  -- Só consulta o destino em caso de erro. Recusa ambiente, versão ou agendadores incorretos.
  if codigo in (0,402,429,502,503) then
    -- Priorize a primeira reserva. A segunda pode precisar sair de suspensão por ociosidade.
    foreach alvo in array array['RENDER_RESERVA','RENDER_RESERVA_2'] loop
      url := case when alvo='RENDER_RESERVA'
        then 'https://andrade-energy-api-reserva-producao.onrender.com/health'
        else 'https://andrade-energy-api-reserva2-producao.onrender.com/health' end;
      begin
        if alvo='RENDER_RESERVA_2' then
          perform set_config('http.curlopt_timeout_msec','40000',true);
        end if;
        select * into resposta from extensions.http_get(url);
        if resposta.status=200 then
          reserva := resposta.content::jsonb;
          exit when reserva @> '{"environment":"production","status":"online","contingency":{"readyForFailover":true,"backgroundJobs":true,"writes":true}}'::jsonb
            and reserva#>>'{contingency,executor}'=alvo
            and reserva->>'releaseCommit'=versao and reserva->>'commit'=left(versao,7);
        end if;
      exception when others then
        reserva := null;
      end;
      reserva := null;
    end loop;
  end if;
  -- Não manter a trava durante o acesso à rede nem aproveitar uma amostra de outra revisão.
  perform 1 from public.contingencia_controle
    where id and executor='NETLIFY' and revisao=revisao_inicial for update;
  if not found then return 'REVISAO_ALTERADA'; end if;
  return contingencia_privada.registrar_sonda_netlify(jsonb_build_object(
    'environment','production','netlify',jsonb_build_object('status',codigo),
    'render',jsonb_build_object('status',case when reserva is not null then 200 else 0 end,
      'executor',reserva#>>'{contingency,executor}','ready',reserva#>>'{contingency,readyForFailover}',
      'releaseCommit',reserva->>'releaseCommit','commit',reserva->>'commit')));
end;
$$;
revoke all on function contingencia_privada.monitorar_netlify() from public, anon, authenticated;
