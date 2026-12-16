-- Produção: substitui a sonda do cron andrade-contingencia-netlify.
-- A decisão continua em registrar_sonda_netlify (duas amostras, versão e trava).
create or replace function contingencia_privada.monitorar_netlify()
returns text language plpgsql security invoker set search_path='' as $$
declare
  resposta extensions.http_response;
  codigo integer := 0;
  reserva jsonb;
  revisao_inicial bigint;
begin
  select revisao into revisao_inicial from public.contingencia_controle where id and executor='NETLIFY';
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
    begin
      select * into resposta from extensions.http_get('https://andrade-energy-api-reserva-producao.onrender.com/health');
      if resposta.status=200 then
        reserva := resposta.content::jsonb;
        if (reserva->>'environment'='production' and reserva->>'status'='online'
            and reserva#>>'{contingency,backgroundJobs}'='true'
            and reserva#>>'{contingency,writes}'='true') is not true then
          reserva := null;
        end if;
      end if;
    exception when others then
      reserva := null;
    end;
  end if;
  -- Não manter a trava durante o acesso à rede nem aproveitar uma amostra de outra revisão.
  perform 1 from public.contingencia_controle
    where id and executor='NETLIFY' and revisao=revisao_inicial for update;
  if not found then return 'REVISAO_ALTERADA'; end if;
  return contingencia_privada.registrar_sonda_netlify(jsonb_build_object(
    'environment','production','netlify',jsonb_build_object('status',codigo),
    'render',jsonb_build_object('status',case when reserva is not null then 200 else 0 end,
      'executor',reserva#>>'{contingency,executor}','ready',reserva#>>'{contingency,readyForFailover}',
      'commit',reserva->>'commit')));
end;
$$;
revoke all on function contingencia_privada.monitorar_netlify() from public, anon, authenticated;
