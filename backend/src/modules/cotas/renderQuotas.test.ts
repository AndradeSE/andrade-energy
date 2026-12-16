import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bandwidthGB, fetchRenderQuotas } from './renderQuotas';

test('sums Render series with case insensitive units without inventing empty usage', () => {
  assert.equal(bandwidthGB([{unit:'mb', values:[{value:1024},{value:512}]}]), 1.5);
  assert.equal(bandwidthGB([{unit:'GB', values:[{value:2}]}]), 2);
  for (const data of [[], [{unit:'mb',values:[]}], [{unit:'other',values:[{value:1}]}], [{unit:'gb',values:[{value:-1}]}]]) assert.throws(() => bandwidthGB(data));
});

test('requires separate account credentials and confirms every resource owner', async () => {
  let calls = 0;
  const rows = await fetchRenderQuotas({}, (async () => {calls++; throw Error();}) as typeof fetch);
  assert.equal(calls, 0);
  assert.ok(rows.every(row => row.leitura === null && row.consulta.status === 'SEM_CHAVE'));
  const wrongOwner = await fetchRenderQuotas({RENDER_MONITOR_API_KEY:'fixture'}, (async () => new Response(JSON.stringify({id:'srv-da0iso5bedkc73asecig',ownerId:'wrong'}))) as typeof fetch);
  assert.equal(wrongOwner[0].leitura, null);
  assert.equal(wrongOwner[0].consulta.status, 'SEM_PERMISSAO');
});

test('current month is queried and one failed server prevents a partial account total', async () => {
  const urls: string[] = [];
  const request = (async (input: any) => {
    const url = new URL(input); urls.push(String(url));
    if (url.pathname.includes('/services/')) return new Response(JSON.stringify({id:url.pathname.split('/').pop(),ownerId:'tea-da0inh49v7es739fb35g'}));
    return new Response(JSON.stringify([{unit:'gb',values:[{value:0.5}]}]));
  }) as typeof fetch;
  const rows = await fetchRenderQuotas({RENDER_MONITOR_API_KEY:'fixture',RENDER_PRINCIPAL_BANDWIDTH_LIMIT_GB:'5'}, request, new Date('2026-12-04T10:00:00Z'));
  assert.equal(rows[0].leitura?.usado, 1);
  assert.equal(rows[0].leitura?.percentual, 20);
  assert.equal(rows[0].leitura?.renova_em, '2027-01-01T00:00:00.000Z');
  assert.ok(urls.filter(url => url.includes('bandwidth?')).every(url => new URL(url).searchParams.get('startTime') === '2026-12-01T00:00:00.000Z'));
  const failed = await fetchRenderQuotas({RENDER_MONITOR_API_KEY:'fixture'}, (async (url: any, options: any) => String(url).includes('bandwidth') ? new Response('',{status:503}) : request(url, options)) as typeof fetch);
  assert.equal(failed[0].leitura, null);
});

test('Reserva 2 consulta somente o serviço da nova conta', async () => {
  const urls: string[] = [];
  const rows = await fetchRenderQuotas({RENDER_RESERVA2_API_KEY:'fixture', RENDER_RESERVA2_BANDWIDTH_LIMIT_GB:'5'}, async url => {
    urls.push(String(url));
    return Response.json(String(url).includes('bandwidth') ? [{unit:'mb',values:[{value:512}]}] : {id:'srv-dch630utlv9c7384i46g',ownerId:'tea-dch5mug473hc738apikg'});
  });
  assert.equal(urls.length,2);
  assert.ok(urls.every(url=>url.includes('srv-dch630utlv9c7384i46g')));
  assert.equal(rows.find(r=>r.metrica==='trafego_reserva2')?.leitura?.percentual,10);
});
