alter table public.autoleituras_medidor
  add column consumo_kwh integer check (
    consumo_kwh is null or (consumo_kwh between 0 and leitura_kwh and estado = 'ENVIADA' and protocolo_cemig is not null)
  );

create function public.registrar_retorno_autoleitura_com_consumo(
  p_empresa uuid, p_leitura uuid, p_estado text, p_protocolo text,
  p_estimativa numeric, p_leitura_anterior integer
) returns boolean
language plpgsql set search_path = '' as $$
begin
  if p_leitura_anterior is null or p_leitura_anterior not between 0 and 999999999
    or p_estado is distinct from 'ENVIADA' then
    raise exception using errcode = '22023', message = 'Leitura anterior inválida.';
  end if;

  if not public.registrar_retorno_autoleitura(p_empresa, p_leitura, p_estado, p_protocolo, p_estimativa) then
    return false;
  end if;

  update public.autoleituras_medidor
  set consumo_kwh = leitura_kwh - p_leitura_anterior
  where id = p_leitura and leitura_kwh >= p_leitura_anterior;
  return true;
end;
$$;

revoke all on function public.registrar_retorno_autoleitura_com_consumo(uuid, uuid, text, text, numeric, integer) from public, anon, authenticated;
grant execute on function public.registrar_retorno_autoleitura_com_consumo(uuid, uuid, text, text, numeric, integer) to service_role;
grant select (consumo_kwh), update (consumo_kwh) on public.autoleituras_medidor to service_role;
