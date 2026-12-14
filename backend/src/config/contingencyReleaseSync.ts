import { contingencyEnvironment } from './contingencyRuntime';
import { contingencyCommit } from './contingencyExecutor';

// Each environment deploys every server from one reviewed branch. A server running
// that branch's current head needs no manual validation step.
export const RELEASE_BRANCHES = {
  preview: 'codex/render-reserva-preview-20261024',
  production: 'codex/render-reserva-producao-20261024',
} as const;
const REPOSITORY = 'AndradeSE/andrade-energy';
const SHA = /^[a-f0-9]{40}$/;

/** Keeps the validated release equal to the branch head this reserve is serving. */
export async function syncValidatedRelease(env: NodeJS.ProcessEnv, store: any, request: typeof fetch = fetch) {
  const environment = contingencyEnvironment(env);
  const commit = contingencyCommit(env);
  if (!environment || !commit || !SHA.test(commit)) return 'SEM_VERSAO';
  const { data, error } = await store.from('contingencia_controle').select('commit_validado').eq('id', true).single();
  if (error) throw new Error('Controle de execução indisponível.');
  if (data?.commit_validado === commit) return 'EM_DIA';
  let head = '';
  try {
    const response = await request(`https://api.github.com/repos/${REPOSITORY}/commits/${encodeURIComponent(RELEASE_BRANCHES[environment])}`, {
      headers: { Accept: 'application/vnd.github.sha', 'User-Agent': 'andrade-energy-reserva' },
      redirect: 'error', signal: AbortSignal.timeout(6000),
    });
    if (response.ok) head = (await response.text()).trim();
  } catch { /* No proof of the branch head: keep the current validation. */ }
  if (head !== commit) return 'FORA_DO_RAMO';
  const result = await store.rpc('registrar_versao_ramo_contingencia', { p_commit: commit, p_ramo_head: head, p_ramo: RELEASE_BRANCHES[environment] });
  if (result.error) throw new Error('Não foi possível registrar a versão do ramo.');
  return result.data;
}
