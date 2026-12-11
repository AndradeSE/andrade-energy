create table public.chamados_falta_energia (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  unidade_id uuid not null references public.unidades_consumidoras(id),
  cliente_id uuid not null,
  usina_id uuid not null,
  telefone text not null check (telefone ~ '^[1-9][0-9]9[0-9]{8}$'),
  descricao text not null check (char_length(btrim(descricao)) between 1 and 1000),
  situacoes text[] not null check (
    situacoes = array['NAO_SEI_INFORMAR']::text[]
    or situacoes <@ array['ARVORE_CAIDA', 'TRANSFORMADOR_CHAVE_ABERTA']::text[]
      and cardinality(situacoes) between 1 and 2
  ),
  estado text not null default 'PENDENTE'
    check (estado in ('PENDENTE', 'EM_ENVIO', 'EM_REVISAO', 'CONFIRMADO')),
  protocolo text check (char_length(btrim(protocolo)) between 1 and 120),
  criado_em timestamptz not null default now(),
  envio_iniciado_em timestamptz,
  confirmado_em timestamptz,
  check ((estado = 'CONFIRMADO') = (protocolo is not null and confirmado_em is not null))
);

alter table public.chamados_falta_energia enable row level security;
revoke all on public.chamados_falta_energia from public, anon, authenticated;
grant select, insert, update on public.chamados_falta_energia to service_role;

create unique index chamados_falta_energia_um_aberto_por_uc
  on public.chamados_falta_energia (unidade_id)
  where estado in ('PENDENTE', 'EM_ENVIO', 'EM_REVISAO');

create index chamados_falta_energia_fila_usina
  on public.chamados_falta_energia (empresa_id, usina_id, criado_em)
  where estado = 'PENDENTE';

create function public.reservar_chamado_falta_energia(
  p_empresa uuid,
  p_usina uuid,
  p_chamado uuid
) returns setof public.chamados_falta_energia
language sql
set search_path = ''
as $$
  update public.chamados_falta_energia c
  set estado = 'EM_ENVIO', envio_iniciado_em = now()
  where c.id = p_chamado
    and c.empresa_id = p_empresa and c.usina_id = p_usina
    and c.estado = 'PENDENTE'
    and exists (
      select 1 from public.unidades_consumidoras uc
      join public.usinas u on u.id = uc.usina_id
      where uc.id = c.unidade_id and uc.cliente_id = c.cliente_id
        and uc.empresa_id = p_empresa and u.empresa_id = p_empresa and u.id = p_usina
        and uc.status = 'ATIVA' and uc.tipo <> 'GERADORA'
        and upper(coalesce(uc.distribuidora, '')) like '%CEMIG%'
        and u.titularidade_ucs_recebedoras = 'GERADOR'
    )
  returning c.*;
$$;

revoke all on function public.reservar_chamado_falta_energia(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.reservar_chamado_falta_energia(uuid, uuid, uuid) to service_role;
