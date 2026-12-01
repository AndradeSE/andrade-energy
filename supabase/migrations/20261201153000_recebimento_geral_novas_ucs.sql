alter table public.empresas
  add column if not exists recebimento_faturas_geral_ativo boolean not null default false;

create or replace function public.herdar_recebimento_geral_uc()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from 'ATIVA'
    or new.tipo is distinct from 'BENEFICIARIA'
    or new.recebimento_email_ativo is true
    or new.recebimento_email_status is not null then
    return new;
  end if;

  if exists (
    select 1
    from public.empresas e
    join public.usinas s on s.id = new.usina_id and s.empresa_id = e.id
    join public.clientes c on c.id = new.cliente_id and c.empresa_id = e.id
    where e.id = new.empresa_id
      and e.recebimento_faturas_geral_ativo
      and coalesce(s.titularidade_ucs_recebedoras, 'GERADOR') = 'GERADOR'
      and length(coalesce(
        nullif(regexp_replace(coalesce(new.cpf_titular, ''), '[^0-9]', '', 'g'), ''),
        regexp_replace(coalesce(c.cpf, ''), '[^0-9]', '', 'g')
      )) >= 4
  ) then
    new.recebimento_email_ativo := true;
    new.recebimento_email_token := coalesce(new.recebimento_email_token, replace(gen_random_uuid()::text, '-', ''));
    new.recebimento_email_ativado_em := clock_timestamp();
    new.recebimento_email_status := 'AGUARDANDO_FATURA';
    new.recebimento_email_erro := null;
  end if;
  return new;
end;
$$;

create trigger herdar_recebimento_geral_uc
before insert or update of status, cliente_id, usina_id, tipo, cpf_titular
on public.unidades_consumidoras
for each row execute function public.herdar_recebimento_geral_uc();
