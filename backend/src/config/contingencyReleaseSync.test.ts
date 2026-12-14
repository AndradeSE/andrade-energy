import assert from 'node:assert/strict';
import test from 'node:test';
import { syncValidatedRelease } from './contingencyReleaseSync';

const commit = 'a'.repeat(40);
const env = { API_RUNTIME: 'serverless', BACKGROUND_JOBS_ENABLED: 'false', CONTINGENCY_ENVIRONMENT: 'production', NETLIFY_PRODUCTION_ENABLED: 'true',
  SUPABASE_URL: 'https://ehnkyrsseisvvtbkwrvu.supabase.co', COMMIT_REF: commit };
function store(validated: string) {
  const calls: any[] = [];
  return { calls, from: () => ({ select() { return this; }, eq() { return this; }, single: async () => ({ data: { commit_validado: validated }, error: null }) }),
    rpc: async (name: string, args: any) => { calls.push({ name, args }); return { data: 'REGISTRADA', error: null }; } };
}
test('a reserve on the production branch head is validated without a manual step', async () => {
  const s = store('b'.repeat(40));
  const result = await syncValidatedRelease(env, s, (async (url: any) => {
    assert.equal(String(url), 'https://api.github.com/repos/AndradeSE/andrade-energy/commits/codex%2Frender-reserva-producao-20261024');
    return new Response(commit);
  }) as typeof fetch);
  assert.equal(result, 'REGISTRADA');
  assert.deepEqual(s.calls[0].args, { p_commit: commit, p_ramo_head: commit, p_ramo: 'codex/render-reserva-producao-20261024' });
});
test('a release outside the branch head, an unreachable GitHub or an up-to-date release changes nothing', async () => {
  for (const fetcher of [async () => new Response('c'.repeat(40)), async () => new Response('', { status: 403 }), async () => { throw new Error('timeout'); }]) {
    const s = store('b'.repeat(40));
    assert.equal(await syncValidatedRelease(env, s, fetcher as typeof fetch), 'FORA_DO_RAMO');
    assert.equal(s.calls.length, 0);
  }
  const s = store(commit);
  assert.equal(await syncValidatedRelease(env, s, (async () => assert.fail('no lookup when current')) as typeof fetch), 'EM_DIA');
});
