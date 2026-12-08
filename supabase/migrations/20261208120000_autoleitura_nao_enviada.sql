-- Leitura que perdeu o prazo da Cemig (fecha 1 dia antes da data programada) sem ser enviada.
-- Novo estado NAO_ENVIADA: final, não pode mais ser reservado para envio.

do $$
declare v_nome text;
begin
  select conname into v_nome from pg_constraint
  where conrelid = 'public.autoleituras_medidor'::regclass and contype = 'c'
    and pg_get_constraintdef(oid) like '%EM_REVISAO%' and pg_get_constraintdef(oid) like '%estado%';
  if v_nome is not null then
    execute format('alter table public.autoleituras_medidor drop constraint %I', v_nome);
  end if;
end $$;

alter table public.autoleituras_medidor add constraint autoleituras_medidor_estado_check
  check (estado in ('RECEBIDA', 'EM_ENVIO', 'ENVIADA', 'RECUSADA', 'EM_REVISAO', 'NAO_ENVIADA'));

create or replace function public.marcar_autoleituras_nao_enviadas()
 returns table(id uuid, unidade_id uuid, empresa_id uuid)
 language sql
 set search_path to ''
as $function$
  update public.autoleituras_medidor leitura
     set estado = 'NAO_ENVIADA'
    from public.unidades_consumidoras uc
   where uc.id = leitura.unidade_id
     and leitura.estado = 'RECEBIDA'
     and leitura.data_programada - 1 < (now() at time zone 'America/Sao_Paulo')::date
  returning leitura.id, leitura.unidade_id, uc.empresa_id;
$function$;

revoke all on function public.marcar_autoleituras_nao_enviadas() from public, anon, authenticated;
grant execute on function public.marcar_autoleituras_nao_enviadas() to service_role;
