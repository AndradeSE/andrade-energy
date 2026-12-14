import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyRenderService, observeRenderForContingency,lastRenderReserveObservation,primaryServedCommit } from './contingencyAutomatic';
const env = { API_RUNTIME: 'serverless', BACKGROUND_JOBS_ENABLED: 'false', CONTINGENCY_ENVIRONMENT: 'preview', NETLIFY_FULL_VALIDATION_ENABLED: 'true', NETLIFY_DURABLE_JOBS_ENABLED: 'true', SUPABASE_URL: 'https://qqhcjieymypowunkixmk.supabase.co', RENDER_MONITOR_API_KEY: 'fixture', COMMIT_REF: 'validated-fixture' };
const service = { id: 'srv-das0mmfpn0mc73ec00hg', type: 'web_service', serviceDetails: { url: 'https://andrade-energy-api-homologacao.onrender.com', plan: 'free' }, suspended: 'suspended', suspenders: ['billing'] };
test('automatic contingency requires the exact free service and billing-only suspension', () => {
  assert.equal(classifyRenderService(service, 'preview'), 'BILLING');
  assert.equal(classifyRenderService(service, 'production'), 'INDETERMINADO');
  for (const suspenders of [['user'], ['admin'], ['billing', 'user'], [], ['unknown']]) assert.notEqual(classifyRenderService({ ...service, suspenders }, 'preview'), 'BILLING');
  for (const change of [{ id: 'other' }, { serviceDetails: { ...service.serviceDetails, plan: 'starter' } }, { serviceDetails: { ...service.serviceDetails, url: 'https://attacker.invalid' } }, { type: 'cron_job' }, { suspended: 'not_suspended' }]) assert.notEqual(classifyRenderService({ ...service, ...change }, 'preview'), 'BILLING');
  assert.equal(classifyRenderService({ ...service, suspended: 'not_suspended', suspenders: [] }, 'preview'), 'ATIVO');
});
test('an unavailable provider, invalid key or missing response is never a suspension signal', async () => {
  const states: string[] = [];
  const store = { from: () => ({ select() { return this; }, eq() { return this; }, single: async () => ({ data: { ativa: true, render_service_id: service.id }, error: null }) }), rpc: async (_name: string, args: any) => { states.push(args.p_estado); return { data: 'OBSERVADO', error: null }; } };
  for (const response of [new Response('{}', { status: 401 }), new Response('{}', { status: 503 }), new Response('not-json', { status: 200 })]) await observeRenderForContingency(env, store, (async () => response) as typeof fetch);
  await observeRenderForContingency(env, store, (async () => { throw new Error('timeout'); }) as typeof fetch);
  await observeRenderForContingency({ ...env, RENDER_MONITOR_API_KEY: '' }, store, (async () => { assert.fail('no request without a key'); }) as typeof fetch);
  assert.deepEqual(states, Array(5).fill('INDETERMINADO'));
  await observeRenderForContingency(env, store, (async (url, options) => {
    assert.equal(options?.redirect, 'error'); assert.equal(options?.method ?? 'GET', 'GET');
    if (String(url).endsWith('/deploys?limit=10')) return new Response('[]', { status: 200 });
    assert.equal(url, `https://api.render.com/v1/services/${service.id}`);
    return new Response(JSON.stringify(service), { status: 200 });
  }) as typeof fetch);
  assert.equal(states.at(-1), 'BILLING');
});

test('Render reserve observes the original Preview service through its own private RPC', async () => {
  const reserve={...env,API_RUNTIME:undefined,CONTINGENCY_EXECUTOR:'RENDER_RESERVA',
    CONTINGENCY_ROUTING_ENABLED:'true',RENDER_GIT_COMMIT:'a'.repeat(40)};
  let calls=0;
  const store={from:()=>({select(){return this;},eq(){return this;},single:async()=>({data:{ativa:true,render_service_id:service.id},error:null})}),
    rpc:async(name:string,args:any)=>{calls++;assert.equal(name,'observar_render_reserva_contingencia');assert.equal(args.p_commit,reserve.RENDER_GIT_COMMIT);assert.equal(args.p_estado,'BILLING');return {data:'CONFIRMANDO_BILLING',error:null};}};
  await observeRenderForContingency(reserve,store,(async()=>new Response(JSON.stringify(service))) as typeof fetch);
  assert.equal(calls,1);
});

test('a disabled switch can still diagnose the reserve key without activating anything',async()=>{
  const reserve={...env,API_RUNTIME:undefined,CONTINGENCY_EXECUTOR:'RENDER_RESERVA',CONTINGENCY_ROUTING_ENABLED:'true'};
  const store={from:()=>({select(){return this;},eq(){return this;},single:async()=>({data:{ativa:false,render_service_id:null},error:null})}),
    rpc:async(name:string)=>{assert.equal(name,'observar_render_reserva_contingencia');return {data:'DESATIVADA',error:null};}};
  assert.equal(await observeRenderForContingency(reserve,store,(async()=>new Response(JSON.stringify({...service,suspended:'not_suspended',suspenders:[]}))) as typeof fetch),'DESATIVADA');
  assert.equal(lastRenderReserveObservation()?.state,'ATIVO');
});

test('production reserve monitors only the production primary',async()=>{
  const productionService={...service,id:'srv-da0iso5bedkc73asecig',
    serviceDetails:{...service.serviceDetails,url:'https://andrade-energy-api-vda.onrender.com'}};
  const reserve={...env,API_RUNTIME:undefined,CONTINGENCY_EXECUTOR:'RENDER_RESERVA',CONTINGENCY_ROUTING_ENABLED:'true',
    CONTINGENCY_ENVIRONMENT:'production',RENDER_RESERVE_PRODUCTION_ENABLED:'true',SUPABASE_URL:'https://ehnkyrsseisvvtbkwrvu.supabase.co'};
  let calls=0;
  const store={from:()=>({select(){return this;},eq(){return this;},single:async()=>({data:{ativa:true,render_service_id:productionService.id},error:null})}),
    rpc:async(name:string,args:any)=>{calls++;assert.equal(name,'observar_render_reserva_contingencia');assert.equal(args.p_servico,productionService.id);assert.equal(args.p_estado,'BILLING');return {data:'CONFIRMANDO_BILLING',error:null};}};
  await observeRenderForContingency(reserve,store,(async(url)=>{
    assert.equal(url,`https://api.render.com/v1/services/${productionService.id}`);
    return new Response(JSON.stringify(productionService));
  }) as typeof fetch);
  assert.equal(calls,1);
});

test('the release the primary was serving comes from its latest live or deactivated deploy', () => {
  const a='a'.repeat(40), b='b'.repeat(40);
  assert.equal(primaryServedCommit([{deploy:{status:'build_failed',commit:{id:b}}},{deploy:{status:'live',commit:{id:a}}}]),a);
  assert.equal(primaryServedCommit([{deploy:{status:'deactivated',commit:{id:a}}},{deploy:{status:'deactivated',commit:{id:b}}}]),a);
  assert.equal(primaryServedCommit([{deploy:{status:'canceled',commit:{id:a}}}]),null);
  assert.equal(primaryServedCommit([{deploy:{status:'live',commit:{id:'short'}}}]),null);
  assert.equal(primaryServedCommit({}),null);
});

test('on billing, Netlify sends the primary release so the same release is accepted automatically', async () => {
  const commit='c'.repeat(40); const calls:any[]=[];
  const store = { from: () => ({ select() { return this; }, eq() { return this; }, single: async () => ({ data: { ativa: true, render_service_id: service.id }, error: null }) }), rpc: async (name: string, args: any) => { calls.push({name,args}); return { data: 'OBSERVADO', error: null }; } };
  await observeRenderForContingency({...env,COMMIT_REF:commit}, store, (async (url) => String(url).endsWith('/deploys?limit=10')
    ? new Response(JSON.stringify([{deploy:{status:'live',commit:{id:commit}}}]))
    : new Response(JSON.stringify(service))) as typeof fetch);
  assert.equal(calls[0].name,'observar_render_contingencia_v2');
  assert.equal(calls[0].args.p_commit_principal,commit);
  assert.equal(calls[0].args.p_commit,commit);
  // An active primary needs no deploy lookup.
  const active:string[]=[];
  await observeRenderForContingency(env, store, (async (url) => { active.push(String(url)); return new Response(JSON.stringify({...service,suspended:'not_suspended',suspenders:[]})); }) as typeof fetch);
  assert.equal(active.length,1); assert.equal(calls[1].args.p_commit_principal,null);
});
