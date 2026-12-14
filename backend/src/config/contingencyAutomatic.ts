import { contingencyEnvironment, primaryApiOrigin } from './contingencyRuntime';
import { contingencyCommit, contingencyExecutor, renderReserveEnvironment } from './contingencyExecutor';

type RenderState = 'ATIVO' | 'BILLING' | 'OUTRA_SUSPENSAO' | 'INDETERMINADO';
const services = { preview: 'srv-das0mmfpn0mc73ec00hg', production: 'srv-da0iso5bedkc73asecig' } as const;
let reserveObservation: {state:RenderState;checkedAt:string}|null=null;
export function lastRenderReserveObservation() { return reserveObservation; }

/** Commit the primary was actually serving, read from Render's own deploy history. */
export function primaryServedCommit(deploys: unknown): string | null {
  if (!Array.isArray(deploys)) return null;
  for (const item of deploys) {
    const deploy = (item as any)?.deploy ?? item;
    if (deploy?.status !== 'live' && deploy?.status !== 'deactivated') continue;
    const commit = String(deploy?.commit?.id ?? '');
    return /^[a-f0-9]{40}$/.test(commit) ? commit : null;
  }
  return null;
}
export function classifyRenderService(body: any, environment: 'preview' | 'production'): RenderState {
  if (body?.id !== services[environment] || body?.type !== 'web_service' ||
      body?.serviceDetails?.url !== primaryApiOrigin(environment) || body?.serviceDetails?.plan !== 'free' ||
      !Array.isArray(body?.suspenders)) return 'INDETERMINADO';
  if (body.suspended === 'not_suspended' && body.suspenders.length === 0) return 'ATIVO';
  if (body.suspended !== 'suspended') return 'INDETERMINADO';
  return body.suspenders.length === 1 && body.suspenders[0] === 'billing' ? 'BILLING' : 'OUTRA_SUSPENSAO';
}

/** Independent of Render and of the current executor. No provider mutations or financial retries. */
export async function observeRenderForContingency(env: NodeJS.ProcessEnv, store: any, request: typeof fetch = fetch) {
  const renderReserve=env.CONTINGENCY_EXECUTOR==='RENDER_RESERVA' && contingencyExecutor(env)==='RENDER_RESERVA';
  const environment = renderReserve?renderReserveEnvironment(env):contingencyEnvironment(env);
  if (!environment || (!renderReserve && env.NETLIFY_DURABLE_JOBS_ENABLED !== 'true')) return;
  const { data: configuration, error } = await store.from('contingencia_automacao').select('ativa,render_service_id').eq('id', true).single();
  if (error) throw new Error('Não foi possível consultar a automação do reserva.');
  if (!configuration?.ativa && !renderReserve) return;
  if (configuration?.ativa && configuration.render_service_id !== services[environment]) throw new Error('Serviço de monitoramento não corresponde ao ambiente.');
  let state: RenderState = 'INDETERMINADO';
  let primaryCommit: string | null = null;
  const key = String(env.RENDER_MONITOR_API_KEY ?? '').trim();
  if (key) {
    const headers = { Authorization: `Bearer ${key}`, Accept: 'application/json' };
    try {
      const response = await request(`https://api.render.com/v1/services/${services[environment]}`, {
        headers, redirect: 'error', signal: AbortSignal.timeout(6000),
      });
      if (response.ok) state = classifyRenderService(await response.json(), environment);
    } catch { /* Unavailability is not evidence of billing suspension. */ }
    // On a confirmed billing suspension, learn which release the primary was serving, so a
    // reserve on that same release is accepted without a manual validation step.
    if (state === 'BILLING' && !renderReserve) {
      try {
        const response = await request(`https://api.render.com/v1/services/${services[environment]}/deploys?limit=10`, {
          headers, redirect: 'error', signal: AbortSignal.timeout(6000),
        });
        if (response.ok) primaryCommit = primaryServedCommit(await response.json());
      } catch { /* Without proof of the primary release, keep the manual validation rule. */ }
    }
  }
  // Diagnostics do not enable switching. Even with automation off, verify this key's
  // access to the exact primary for this environment before considering activation.
  if(renderReserve) reserveObservation={state,checkedAt:new Date().toISOString()};
  const args: Record<string, unknown> = { p_servico: services[environment], p_estado: state, p_commit: contingencyCommit(env) };
  if (!renderReserve) args.p_commit_principal = primaryCommit;
  const result = await store.rpc(renderReserve?'observar_render_reserva_contingencia':'observar_render_contingencia_v2', args);
  if (result.error) throw new Error('A observação do reserva não pôde ser registrada.');
  return result.data;
}
