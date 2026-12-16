// Render's metrics API supplies bandwidth, not the billing dashboard's instance
// hours or pipeline minutes. Never infer those balances from service uptime.
const accounts = [
  { id: 'principal', name: 'Principal', owner: 'tea-da0inh49v7es739fb35g', services: ['srv-da0iso5bedkc73asecig', 'srv-das0mmfpn0mc73ec00hg'] },
  { id: 'reserva', name: 'Reserva 1', owner: 'tea-dbdrk3fb9u1s73b9oe6g', services: ['srv-dbejmn5g1s2s73fqn6m0', 'srv-dbee79i9lscs73ase56g'] },
  { id: 'reserva2', name: 'Reserva 2', owner: 'tea-dch5mug473hc738apikg', services: ['srv-dch630utlv9c7384i46g'] },
] as const;

export const RENDER_QUOTA_CATALOG = accounts.flatMap(account => [
  { servico: 'RENDER', metrica: `trafego_${account.id}`, rotulo: `Render ${account.name} · tráfego`, unidade: 'GB', automatico: true },
  ...(['horas', 'build'] as const).map(metric => ({ servico: 'RENDER', metrica: `${metric}_${account.id}`, rotulo: `Render ${account.name} · ${metric === 'horas' ? 'horas de instância' : 'minutos de build'}`, unidade: metric === 'horas' ? 'h' : 'min', automatico: false,
    observacao: 'Leitura confirmada no painel. A API pública de métricas não fornece este saldo de faturamento.' })),
]);

export function bandwidthGB(payload: unknown): number {
  if (!Array.isArray(payload) || payload.length === 0) throw new Error('SEM_DADOS_COMPLETOS');
  let total = 0, count = 0;
  for (const series of payload) {
    const divisor = ({ gb: 1, mb: 1024, kb: 1048576, b: 1073741824, bytes: 1073741824 } as Record<string, number>)[String(series?.unit).toLowerCase()];
    if (!divisor || !Array.isArray(series.values)) throw new Error('SEM_DADOS_COMPLETOS');
    for (const point of series.values) {
      if (typeof point.value !== 'number' || !Number.isFinite(point.value) || point.value < 0) throw new Error('SEM_DADOS_COMPLETOS');
      total += point.value / divisor; count++;
    }
  }
  if (!count) throw new Error('SEM_DADOS_COMPLETOS');
  return total;
}

export async function fetchRenderQuotas(env: NodeJS.ProcessEnv, request: typeof fetch = fetch, now = new Date()) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const reset = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString();
  return Promise.all(accounts.map(async account => {
    const prefix = `RENDER_${account.id.toUpperCase()}`;
    const key = String(env[`${prefix}_API_KEY`] || (account.id === 'principal' ? env.RENDER_MONITOR_API_KEY : '') || '').trim();
    const configuredLimit = Number(env[`${prefix}_BANDWIDTH_LIMIT_GB`]);
    const limit = configuredLimit > 0 && Number.isFinite(configuredLimit) ? configuredLimit : null;
    let status = 'SEM_CHAVE', reading = null;
    if (key) {
      try {
        const values = await Promise.all(account.services.map(async resource => {
          const options = { headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' }, signal: AbortSignal.timeout(8000), redirect: 'error' as const };
          const service = await request(`https://api.render.com/v1/services/${resource}`, options);
          if (!service.ok) throw new Error([401,403].includes(service.status) ? 'SEM_PERMISSAO' : 'PROVEDOR_INDISPONIVEL');
          const body = await service.json() as any;
          if (body.id !== resource || body.ownerId !== account.owner) throw new Error('SEM_PERMISSAO');
          const query = new URLSearchParams({ resource, startTime: start, endTime: now.toISOString() });
          const response = await request(`https://api.render.com/v1/metrics/bandwidth?${query}`, options);
          if (!response.ok) throw new Error([401,403].includes(response.status) ? 'SEM_PERMISSAO' : 'PROVEDOR_INDISPONIVEL');
          return bandwidthGB(await response.json());
        }));
        const used = values.reduce((sum, value) => sum + value, 0);
        reading = { usado: used, limite: limit, restante: limit === null ? null : Math.max(0, limit - used), percentual: limit === null ? null : used / limit * 100,
          origem: 'API_OFICIAL', renova_em: reset, verificado_em: now.toISOString(), desatualizada: false };
        status = 'OK';
      } catch (error: any) { status = ['SEM_PERMISSAO', 'SEM_DADOS_COMPLETOS', 'PROVEDOR_INDISPONIVEL'].includes(error?.message) ? error.message : 'CONSULTA_INDISPONIVEL'; }
    }
    return { servico: 'RENDER', metrica: `trafego_${account.id}`, rotulo: `Render ${account.name} · tráfego dos servidores`, unidade: 'GB', automatico: true,
      painel: `https://dashboard.render.com/w/${account.owner}/billing`,
      observacao: 'Consumo dos servidores monitorados nesta conta desde o início do mês UTC. Horas gratuitas e minutos de build devem ser conferidos no painel de faturamento. A franquia só aparece quando configurada e confirmada.',
      leitura: reading, consulta: { status, consultado_em: now.toISOString() } };
  }));
}

let cached: Awaited<ReturnType<typeof fetchRenderQuotas>> | undefined;
let loadedAt = 0;
let inFlight: Promise<Awaited<ReturnType<typeof fetchRenderQuotas>>> | undefined;
export async function renderQuotaRows(env: NodeJS.ProcessEnv = process.env) {
  if (cached && Date.now() - loadedAt < 5 * 60_000 && cached.every(row => !row.leitura || Date.parse(row.leitura.renova_em) > Date.now())) return cached;
  if (!inFlight) inFlight = fetchRenderQuotas(env).then(rows => { cached = rows; loadedAt = Date.now(); return rows; }).finally(() => { inFlight = undefined; });
  return inFlight;
}
