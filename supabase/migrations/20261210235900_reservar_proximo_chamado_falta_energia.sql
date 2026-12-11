create function public.reservar_proximo_chamado_falta_energia(p_empresa uuid, p_usina uuid)
returns setof public.chamados_falta_energia
language sql
set search_path = ''
as $$
  select reservado.*
  from (
    select c.id
    from public.chamados_falta_energia c
    join public.unidades_consumidoras uc on uc.id = c.unidade_id
    join public.usinas u on u.id = uc.usina_id
    where c.empresa_id = p_empresa and c.usina_id = p_usina and c.estado = 'PENDENTE'
      and uc.empresa_id = p_empresa and uc.usina_id = p_usina and uc.cliente_id = c.cliente_id
      and u.empresa_id = p_empresa and u.titularidade_ucs_recebedoras = 'GERADOR'
      and uc.status = 'ATIVA' and uc.tipo <> 'GERADORA' and uc.distribuidora ilike '%CEMIG%'
    order by c.criado_em, c.id
    limit 1
    for update of c skip locked
  ) proximo
  cross join lateral public.reservar_chamado_falta_energia(p_empresa, p_usina, proximo.id) reservado;
$$;

revoke all on function public.reservar_proximo_chamado_falta_energia(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.reservar_proximo_chamado_falta_energia(uuid, uuid) to service_role;
