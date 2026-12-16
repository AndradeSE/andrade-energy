import {primaryApiOrigin,type ContingencyEnvironment} from './contingencyRuntime';

const paths=new Set(['/api/webhooks/asaas','/api/webhooks/asaas/saques','/api/webhooks/resend/inbound','/api/webhooks/mercado-pago']);
const ORIGINS={
  production:{RENDER_RESERVA_2:'https://andrade-energy-api-reserva2-producao.onrender.com',RENDER:'https://andrade-energy-api-vda.onrender.com',NETLIFY:'https://andrade-energy-api-reserva.netlify.app',
    RENDER_RESERVA:'https://andrade-energy-api-reserva-producao.onrender.com'},
  preview:{RENDER_RESERVA_2:null,RENDER:'https://andrade-energy-api-homologacao.onrender.com',NETLIFY:'https://andrade-energy-fallback-probe.netlify.app',
    RENDER_RESERVA:'https://andrade-energy-api-reserva-preview.onrender.com'},
} as const;
export type IngressOwner=keyof typeof ORIGINS['production'];
/** Fixed destination for each owner; never derived from caller input. */
export function ingressOrigin(owner:IngressOwner,environment:ContingencyEnvironment) {
  const origin=ORIGINS[environment]?.[owner];
  if(!origin) throw new Error('Destino de callback inválido.');
  return origin;
}
/** Set on relayed callbacks: a server that receives one never relays it again (one hop, no loops). */
export const INGRESS_RELAY_HEADER='x-andrade-ingress-relay';
export function isRelayedIngress(headers:Record<string,unknown>|undefined) {
  return Object.entries(headers??{}).some(([key,value])=>key.toLowerCase()===INGRESS_RELAY_HEADER&&value==='1');
}
export function isProviderIngress(method:unknown,path:string) {
  return method==='POST' && paths.has(path.replace(/\/$/,''));
}
export function isOAuthIngress(method: unknown, path: string) {
  return method === 'GET' && /^\/api\/oauth\/email\/callback(?:\/(?:gmail|outlook))?\/?$/.test(path);
}
/** The code is passed only to the fixed primary; never follow its redirect server-side. */
export async function forwardOAuthIngress(event: any, environment: ContingencyEnvironment, request: typeof fetch = fetch) {
  if (!isOAuthIngress(event.httpMethod, event.path)) throw new Error('Callback inválido.');
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(event.queryStringParameters ?? {})) if (typeof value === 'string') query.set(key, value);
  const response = await request(`${primaryApiOrigin(environment)}${event.path}?${query}`, {
    method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(40_000),
  });
  const headers: Record<string, string> = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
    'Content-Type': response.headers.get('content-type') ?? 'text/plain' };
  const location = response.headers.get('location');
  if (location) headers.Location = location;
  return { statusCode: response.status, headers, body: await response.text() };
}
/** Forward the original signed bytes once; the primary validates provider identity. */
export async function forwardProviderIngress(event:any,environment:ContingencyEnvironment,request:typeof fetch=fetch,owner:IngressOwner='RENDER') {
  if(!isProviderIngress(event.httpMethod,event.path))throw new Error('Rota de provedor inválida.');
  const allowed=new Set(['content-type','asaas-access-token','x-request-id','x-signature','svix-id','svix-signature','svix-timestamp']);
  const headers:Record<string,string>={};
  for(const [key,value] of Object.entries(event.headers??{}))if(allowed.has(key.toLowerCase())&&typeof value==='string')headers[key.toLowerCase()]=value;
  const query=new URLSearchParams();
  for(const [key,value] of Object.entries(event.queryStringParameters??{}))if(typeof value==='string')query.set(key,value);
  const suffix=query.size?`?${query.toString()}`:'';
  headers[INGRESS_RELAY_HEADER]='1';
  const bytes=Buffer.from(event.body??'',event.isBase64Encoded?'base64':'utf8');
  const response=await request(`${ingressOrigin(owner,environment)}${event.path}${suffix}`,{
    method:'POST',headers,body:bytes,redirect:'error',signal:AbortSignal.timeout(40_000),
  });
  return {statusCode:response.status,headers:{'Content-Type':response.headers.get('content-type')??'application/json','Cache-Control':'no-store'},body:await response.text()};
}
