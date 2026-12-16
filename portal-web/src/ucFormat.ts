export const ucDigits=(v:string)=>v.replace(/\D/g,'').slice(0,13);
export function formatUc(v:string){const d=ucDigits(v);if(d.length<12)return d;return d.slice(0,-11)+'.'+d.slice(-11,-8)+'.'+d.slice(-8,-5)+'.'+d.slice(-5,-2)+'-'+d.slice(-2);}
export const currentUc=(v:string)=>/^\d{12,13}$/.test(v.replace(/\D/g,''));
export function formatCpf(v:string){return v.replace(/\D/g,'').slice(0,11).replace(/^(\d{3})(\d)/,'$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/,'$1.$2.$3').replace(/\.(\d{3})(\d)/,'.$1-$2');}
