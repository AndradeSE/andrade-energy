-- FATURAS_EMAIL and RATEIOS claim their own rows (PROCESSANDO with abandonment recovery;
-- per-competência lease), so a crash or a failed run must not stop them for good.
-- They now behave like PUSH/COTAS: an expired lease or a failure just retries next cycle.
-- Jobs without row-level claims (e.g. CONVITES) keep the manual REVISAO stop.

create or replace function public.reservar_trabalho_contingencia(p_nome text,p_executor text,p_dono uuid,p_intervalo integer,p_commit text default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare alvo text; validado text; trabalho public.contingencia_trabalhos;
begin
  if p_nome not in ('PUSH','COTAS','AVISOS_CONTRATOS','AVISOS_FATURAS','RATEIOS','CONVITES','PRODUCAO_EMAIL','FATURAS_EMAIL','NOTIFICACOES_FATURA')
    or p_executor not in ('RENDER','NETLIFY','RENDER_RESERVA') or p_dono is null or p_intervalo not between 30 and 86400 then
    raise exception 'Trabalho inválido';
  end if;
  select executor,case when p_executor='RENDER_RESERVA' then render_reserva_commit_validado else commit_validado end into alvo,validado from public.contingencia_controle where id=true for share;
  if alvo is distinct from p_executor then return false; end if;
  if p_executor in ('NETLIFY','RENDER_RESERVA') and (validado is null or validado is distinct from p_commit) then return false; end if;
  -- Serialize the absent-row case as well as subsequent reservations.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('contingencia:'||p_nome,0));
  select * into trabalho from public.contingencia_trabalhos where nome=p_nome for update;
  if found then
    if trabalho.estado='REVISAO' then return false; end if;
    if trabalho.estado='EXECUTANDO' then
      if trabalho.lease_ate>clock_timestamp() then return false; end if;
      if p_nome not in ('PUSH','COTAS','FATURAS_EMAIL','RATEIOS') then
        update public.contingencia_trabalhos set estado='REVISAO',atualizado_em=clock_timestamp() where nome=p_nome;
        return false;
      end if;
    elsif trabalho.proxima_execucao>clock_timestamp() then return false;
    end if;
  end if;
  insert into public.contingencia_trabalhos(nome,estado,executor,dono,lease_ate,proxima_execucao)
    values(p_nome,'EXECUTANDO',p_executor,p_dono,clock_timestamp()+interval '18 minutes',clock_timestamp()+p_intervalo*interval '1 second')
    on conflict(nome) do update set estado=excluded.estado,executor=excluded.executor,dono=excluded.dono,
      lease_ate=excluded.lease_ate,proxima_execucao=excluded.proxima_execucao,atualizado_em=clock_timestamp();
  return true;
end;
$$;

create or replace function public.finalizar_trabalho_contingencia(p_nome text,p_dono uuid,p_sucesso boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare alterados integer;
begin
  update public.contingencia_trabalhos set estado=case when p_sucesso or nome in ('PUSH','COTAS','FATURAS_EMAIL','RATEIOS') then 'CONCLUIDO' else 'REVISAO' end,
    atualizado_em=clock_timestamp()
    where nome=p_nome and dono=p_dono and estado='EXECUTANDO';
  get diagnostics alterados=row_count;
  return alterados=1;
end;
$$;
revoke all on function public.reservar_trabalho_contingencia(text,text,uuid,integer,text) from public,anon,authenticated;
