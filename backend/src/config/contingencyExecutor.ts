export type ContingencyExecutor = 'RENDER' | 'NETLIFY' | 'RENDER_RESERVA' | 'RENDER_RESERVA_2';

export function renderReserveEnvironment(env: NodeJS.ProcessEnv): 'preview' | 'production' {
  const environment = env.CONTINGENCY_ENVIRONMENT;
  const databases = {
    preview: 'https://qqhcjieymypowunkixmk.supabase.co',
    production: 'https://ehnkyrsseisvvtbkwrvu.supabase.co',
  };
  if ((environment !== 'preview' && environment !== 'production') ||
      String(env.SUPABASE_URL ?? '').replace(/\/$/, '') !== databases[environment] ||
      (environment === 'production' && env.RENDER_RESERVE_PRODUCTION_ENABLED !== 'true')) {
    throw new Error('Ambiente e banco do reserva não correspondem à configuração autorizada.');
  }
  return environment;
}

/** Hosting runtime and ownership are separate: a second Render is never the primary. */
export function contingencyExecutor(env: NodeJS.ProcessEnv): ContingencyExecutor {
  const explicit = env.CONTINGENCY_EXECUTOR;
  if (explicit === undefined) return env.API_RUNTIME === 'serverless' ? 'NETLIFY' : 'RENDER';
  if (explicit !== 'RENDER_RESERVA' && explicit !== 'RENDER_RESERVA_2') throw new Error('Identidade de contingência inválida.');
  renderReserveEnvironment(env);
  if (env.API_RUNTIME === 'serverless' ||
      env.CONTINGENCY_ROUTING_ENABLED !== 'true' ||
      !(env.BACKGROUND_JOBS_ENABLED === 'false' ||
        (env.BACKGROUND_JOBS_ENABLED === 'true' && env.DURABLE_SCHEDULER_ENABLED === 'true')) ||
      env.CEMIG_CLOUD_ENABLED === 'true') {
    throw new Error('Reserva Render exige controle de execução e filas desativadas ou duráveis.');
  }
  if (explicit === 'RENDER_RESERVA_2' && (
    env.CONTINGENCY_ENVIRONMENT !== 'production' ||
    env.RENDER_SERVICE_ID !== 'srv-dch630utlv9c7384i46g' ||
    env.RESERVE2_CONFIGURED !== 'true'
  )) throw new Error('Reserva 2 sem identidade de produção validada.');
  return explicit;
}

export function contingencyCommit(env: NodeJS.ProcessEnv): string | null {
  return env.RENDER_GIT_COMMIT ?? env.COMMIT_REF ?? null;
}
