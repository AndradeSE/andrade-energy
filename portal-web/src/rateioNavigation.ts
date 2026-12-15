export function rateioDestination(route: unknown, plantIds: string[]) {
 if(typeof route !== 'string' || !route.startsWith('/operacao/rateio?')) return null;
 try {
  const url=new URL(route,'https://portal.invalid');
  if(url.origin!=='https://portal.invalid'||url.pathname!=='/operacao/rateio'||url.hash) return null;
  if(url.searchParams.getAll('competencia').length!==1||url.searchParams.getAll('usinaId').length!==1)return null;
  const period=url.searchParams.get('competencia')??'',plantId=url.searchParams.get('usinaId')??'';
  return /^20\d{2}-(0[1-9]|1[0-2])$/.test(period)&&plantIds.includes(plantId)?{period,plantId}:null;
 }catch{return null;}
}
