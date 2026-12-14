-- Regra do proprietário (13/12/2026): o reserva sempre assume sozinho quando o Render
-- suspende por cobrança. Duas travas manuais impediam isso:
--  1) a versão do Netlify precisava ser "validada" à mão após cada deploy;
--  2) uma requisição órfã do principal suspenso bloqueava a troca para sempre.
-- Agora: a versão que o próprio principal servia (lida na API do Render) vale como
-- validada; requisições do principal iniciadas antes da suspensão são encerradas com
-- auditoria; e o retorno aceita a mesma versão em uso no reserva ou no principal.

create or replace function public.observar_render_contingencia_v2(p_servico text,p_estado text,p_commit text,p_commit_principal text)
returns text language plpgsql security definer set search_path='' as $$
declare controle public.contingencia_controle; monitor public.contingencia_automacao; agora timestamptz:=clock_timestamp();
  resultado text; trabalhos_em_revisao text[]; orfas jsonb;
begin
  if p_servico is null or p_estado is null or p_estado not in ('ATIVO','BILLING','OUTRA_SUSPENSAO','INDETERMINADO') then raise exception 'Observação inválida'; end if;
  select * into controle from public.contingencia_controle where id=true for update;
  select * into monitor from public.contingencia_automacao where id=true for update;
  if controle.reserva_preferida<>'NETLIFY' then return 'DESTINO_DIVERGENTE'; end if;
  if not monitor.ativa then return 'DESATIVADA'; end if;
  if p_servico is distinct from monitor.render_service_id then raise exception 'Serviço divergente'; end if;
  if monitor.ultima_consulta > agora-interval '45 seconds' then return 'AGUARDANDO_INTERVALO'; end if;
  if p_estado='BILLING' and monitor.ultimo_estado='BILLING' and monitor.ultima_consulta>=agora-interval '5 minutes' then
    monitor.observacoes_billing:=monitor.observacoes_billing+1;
  elsif p_estado='BILLING' then
    monitor.observacoes_billing:=1; monitor.billing_desde:=agora;
  else
    monitor.observacoes_billing:=0; monitor.billing_desde:=null;
  end if;
  resultado:='OBSERVADO';
  if controle.executor='RENDER' and p_estado='BILLING' then
    if monitor.observacoes_billing<2 or monitor.billing_desde>agora-interval '60 seconds' then resultado:='CONFIRMANDO_BILLING';
    else
      -- Versão automática: o reserva roda exatamente o commit que o principal servia.
      if p_commit ~ '^[a-f0-9]{40}$' and p_commit=p_commit_principal
         and (controle.commit_validado is distinct from p_commit or controle.validado_em is null) then
        update public.contingencia_controle set commit_validado=p_commit,validado_em=agora,
          render_principal_commit_validado=p_commit,render_principal_validado_em=agora
          where id=true returning * into controle;
        insert into public.auditoria_seguranca(empresa_id,usuario_id,acao,recurso,detalhes)
          values('00000000-0000-4000-8000-000000000001',monitor.ativado_por,'CONTINGENCIA_VERSAO_AUTOVALIDADA','contingencia_controle',
            jsonb_build_object('commit',p_commit,'fonte','api.render.com deploys do principal','servico',p_servico));
      end if;
      -- O principal está suspenso: requisições dele abertas antes da suspensão não continuam.
      select jsonb_agg(to_jsonb(r)) into orfas from public.contingencia_requisicoes r
        where r.executor='RENDER' and r.iniciado_em<monitor.billing_desde;
      if orfas is not null then
        delete from public.contingencia_requisicoes where executor='RENDER' and iniciado_em<monitor.billing_desde;
        insert into public.auditoria_seguranca(empresa_id,usuario_id,acao,recurso,detalhes)
          values('00000000-0000-4000-8000-000000000001',monitor.ativado_por,'CONTINGENCIA_LEASE_PROCESSO_ENCERRADO','contingencia_requisicoes',
            jsonb_build_object('motivo','Principal suspenso por cobrança; requisições abertas antes da suspensão encerradas automaticamente, sem reexecução',
              'billing_desde',monitor.billing_desde,'registros',orfas));
      end if;
      if p_commit is null or controle.commit_validado is distinct from p_commit or controle.validado_em is null then resultado:='VERSAO_NAO_VALIDADA';
      elsif exists(select 1 from public.contingencia_requisicoes) or exists(select 1 from public.contingencia_trabalhos where estado='EXECUTANDO' and lease_ate>agora) then
        resultado:='AGUARDANDO_OPERACOES';
        perform public.avisar_contingencia_automatica('Servidor reserva: conferência necessária',
          'O Render confirmou suspensão por cobrança, mas existem requisições abertas ou tarefas com prazo de execução vigente. A troca automática foi bloqueada para evitar duplicações.',
          'contingencia-auto-bloqueada:'||controle.revisao);
      else
        update public.contingencia_trabalhos set estado='REVISAO',atualizado_em=agora where estado='EXECUTANDO' and lease_ate<=agora;
        select array_agg(nome order by nome) into trabalhos_em_revisao from public.contingencia_trabalhos where estado='REVISAO';
        update public.contingencia_controle set executor='NETLIFY',revisao=revisao+1,atualizado_em=agora where id=true returning * into controle;
        resultado:='NETLIFY_ATIVADA';
        insert into public.auditoria_seguranca(empresa_id,usuario_id,acao,recurso,detalhes)
          values('00000000-0000-4000-8000-000000000001',monitor.ativado_por,'CONTINGENCIA_TROCA_AUTOMATICA','contingencia_controle',
            jsonb_build_object('executor','NETLIFY','revisao',controle.revisao,'servico',p_servico,'motivo','billing','fonte','api.render.com',
              'observacoes',monitor.observacoes_billing,'desde',monitor.billing_desde,'commit_validado',p_commit,
              'trabalhos_em_revisao',coalesce(trabalhos_em_revisao,array[]::text[])));
        if trabalhos_em_revisao is not null then
          perform public.avisar_contingencia_automatica('Tarefas em revisão após troca de servidor',
            'O reserva assumiu. As tarefas abaixo continuam pausadas até conferência: '||array_to_string(trabalhos_em_revisao,', '),
            'contingencia-auto-revisao:'||controle.revisao);
        end if;
        perform public.avisar_contingencia_automatica('Servidor reserva ativado automaticamente',
          'O Netlify assumiu o processamento após o Render confirmar suspensão por cobrança. O retorno ao Render também é automático quando ele voltar.',
          'contingencia-auto-ativada:'||controle.revisao);
      end if;
    end if;
  end if;
  update public.contingencia_automacao set ultimo_estado=p_estado,ultima_consulta=agora,billing_desde=monitor.billing_desde,
    observacoes_billing=monitor.observacoes_billing,ultimo_resultado=resultado,atualizado_em=agora where id=true;
  return resultado;
end $$;
revoke all on function public.observar_render_contingencia_v2(text,text,text,text) from public,anon,authenticated;
grant execute on function public.observar_render_contingencia_v2(text,text,text,text) to service_role;
-- Versões antigas do reserva continuam chamando a assinatura de 3 parâmetros.
create or replace function public.observar_render_contingencia(p_servico text,p_estado text,p_commit text)
returns text language sql security definer set search_path='' as $$
  select public.observar_render_contingencia_v2(p_servico,p_estado,p_commit,null);
$$;
revoke all on function public.observar_render_contingencia(text,text,text) from public,anon,authenticated;
grant execute on function public.observar_render_contingencia(text,text,text) to service_role;

create or replace function public.observar_retorno_render(p_servico text,p_saudavel boolean,p_commit text)
returns text language plpgsql security definer set search_path='' as $$
declare c public.contingencia_controle; m public.contingencia_automacao;
  agora timestamptz:=clock_timestamp(); resultado text:='CONFIRMANDO_RECUPERACAO';
begin
  select * into c from public.contingencia_controle where id=true for update;
  select * into m from public.contingencia_automacao where id=true for update;
  if not m.ativa or not m.retorno_automatico then return 'DESATIVADA'; end if;
  if p_servico is null or p_servico is distinct from m.render_service_id then raise exception 'Serviço divergente'; end if;
  if c.executor='RENDER' then return 'PRINCIPAL_ATIVO'; end if;
  if m.retorno_consulta > agora-interval '45 seconds' then return 'AGUARDANDO_INTERVALO'; end if;
  -- Versão aceita automaticamente: a aprovada para o principal ou a que o reserva ativo está servindo.
  if p_saudavel is distinct from true or p_commit is null or p_commit !~ '^[a-f0-9]{40}$'
      or not ((c.render_principal_commit_validado=p_commit and c.render_principal_validado_em is not null)
           or (c.executor='NETLIFY' and c.commit_validado=p_commit and c.validado_em is not null)
           or (c.executor='RENDER_RESERVA' and c.render_reserva_commit_validado=p_commit and c.render_reserva_validado_em is not null)) then
    update public.contingencia_automacao set retorno_observacoes=0,retorno_desde=null,retorno_consulta=agora,
      retorno_commit=null,retorno_revisao=null,retorno_resultado='PRINCIPAL_NAO_VALIDADO' where id=true;
    return 'PRINCIPAL_NAO_VALIDADO';
  end if;
  if m.retorno_commit is distinct from p_commit or m.retorno_revisao is distinct from c.revisao
      or m.retorno_consulta is null or m.retorno_consulta < agora-interval '3 minutes' then
    m.retorno_observacoes:=0; m.retorno_desde:=agora;
  end if;
  m.retorno_observacoes:=m.retorno_observacoes+1;
  if m.retorno_observacoes>=3 and m.retorno_desde<=agora-interval '120 seconds' then
    if exists(select 1 from public.contingencia_requisicoes)
      or exists(select 1 from public.contingencia_trabalhos where estado='EXECUTANDO' or (estado='REVISAO' and p_servico<>'srv-das0mmfpn0mc73ec00hg')) then
      resultado:='AGUARDANDO_OPERACOES';
    else
      update public.contingencia_controle set executor='RENDER',revisao=revisao+1,atualizado_em=agora,
        render_principal_commit_validado=p_commit,render_principal_validado_em=coalesce(render_principal_validado_em,agora)
        where id=true returning * into c;
      resultado:='RENDER_REATIVADO';
      insert into public.auditoria_seguranca(empresa_id,usuario_id,acao,recurso,detalhes)
        values('00000000-0000-4000-8000-000000000001',m.ativado_por,'CONTINGENCIA_RETORNO_AUTOMATICO','contingencia_controle',
          jsonb_build_object('executor','RENDER','revisao',c.revisao,'servico',p_servico,'commit',p_commit,
            'observacoes',m.retorno_observacoes,'desde',m.retorno_desde));
      perform public.avisar_contingencia_automatica('Servidor principal restabelecido',
        'O principal voltou saudável e na versão aprovada. A execução retornou automaticamente após a conferência das operações pendentes.',
        'contingencia-retorno:'||c.revisao);
    end if;
  end if;
  update public.contingencia_automacao set retorno_observacoes=m.retorno_observacoes,retorno_desde=m.retorno_desde,
    retorno_consulta=agora,retorno_commit=p_commit,retorno_revisao=c.revisao,retorno_resultado=resultado where id=true;
  return resultado;
end $$;
revoke all on function public.observar_retorno_render(text,boolean,text) from public,anon,authenticated;
grant execute on function public.observar_retorno_render(text,boolean,text) to service_role;

-- Regra do proprietário (14/12/2026): servidores sempre atualizados automaticamente.
-- O reserva Netlify registra a própria versão quando ela é o head do ramo revisado do
-- ambiente (conferido na API do GitHub). O principal faz deploy do mesmo ramo, então a
-- mesma versão também vale para o retorno automático.
create or replace function public.registrar_versao_ramo_contingencia(p_commit text,p_ramo_head text,p_ramo text)
returns text language plpgsql security definer set search_path='' as $$
declare c public.contingencia_controle; m public.contingencia_automacao; agora timestamptz:=clock_timestamp();
begin
  if p_commit is null or p_commit !~ '^[a-f0-9]{40}$' or p_commit is distinct from p_ramo_head
     or p_ramo not in ('codex/render-reserva-producao-20261024','codex/render-reserva-preview-20261024') then
    raise exception 'Versão fora do ramo revisado';
  end if;
  select * into c from public.contingencia_controle where id=true for update;
  select * into m from public.contingencia_automacao where id=true;
  if c.commit_validado=p_commit and c.validado_em is not null then return 'EM_DIA'; end if;
  update public.contingencia_controle set commit_validado=p_commit,validado_em=agora,
    render_principal_commit_validado=p_commit,render_principal_validado_em=agora where id=true;
  insert into public.auditoria_seguranca(empresa_id,usuario_id,acao,recurso,detalhes)
    values('00000000-0000-4000-8000-000000000001',m.ativado_por,'CONTINGENCIA_VERSAO_AUTOVALIDADA','contingencia_controle',
      jsonb_build_object('commit',p_commit,'anterior',c.commit_validado,'fonte','head do ramo no GitHub','ramo',p_ramo,'executor',c.executor));
  return 'REGISTRADA';
end $$;
revoke all on function public.registrar_versao_ramo_contingencia(text,text,text) from public,anon,authenticated;
grant execute on function public.registrar_versao_ramo_contingencia(text,text,text) to service_role;

-- 14/12/2026: o reserva Render também faz auto-deploy do ramo; o head vale para ele
-- (o endpoint de roteamento dos apps depende dessa validação).
create or replace function public.registrar_versao_ramo_contingencia(p_commit text,p_ramo_head text,p_ramo text)
returns text language plpgsql security definer set search_path='' as $$
declare c public.contingencia_controle; m public.contingencia_automacao; agora timestamptz:=clock_timestamp();
begin
  if p_commit is null or p_commit !~ '^[a-f0-9]{40}$' or p_commit is distinct from p_ramo_head
     or p_ramo not in ('codex/render-reserva-producao-20261024','codex/render-reserva-preview-20261024') then
    raise exception 'Versão fora do ramo revisado';
  end if;
  select * into c from public.contingencia_controle where id=true for update;
  select * into m from public.contingencia_automacao where id=true;
  if c.commit_validado=p_commit and c.validado_em is not null and c.render_reserva_commit_validado=p_commit then return 'EM_DIA'; end if;
  update public.contingencia_controle set commit_validado=p_commit,validado_em=agora,
    render_principal_commit_validado=p_commit,render_principal_validado_em=agora,
    render_reserva_commit_validado=p_commit,render_reserva_validado_em=agora where id=true;
  insert into public.auditoria_seguranca(empresa_id,usuario_id,acao,recurso,detalhes)
    values('00000000-0000-4000-8000-000000000001',m.ativado_por,'CONTINGENCIA_VERSAO_AUTOVALIDADA','contingencia_controle',
      jsonb_build_object('commit',p_commit,'anterior',c.commit_validado,'fonte','head do ramo no GitHub','ramo',p_ramo,'executor',c.executor));
  return 'REGISTRADA';
end $$;
revoke all on function public.registrar_versao_ramo_contingencia(text,text,text) from public,anon,authenticated;
grant execute on function public.registrar_versao_ramo_contingencia(text,text,text) to service_role;
