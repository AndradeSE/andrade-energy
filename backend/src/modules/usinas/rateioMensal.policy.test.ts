import assert from "node:assert/strict";
import test from "node:test";
import { consumoParaRateio, proporRateioMensal, csvRateioMensal, csvCemigRateio, documentoDaTitularidade, pendenciasCsvCemig } from "./rateioMensal.policy";

test("demanda exata sem 15%, resto somente para âncora e soma 100%", () => {
  const p = proporRateioMensal(10000, [{ numero: "123456789012", consumo_medio_kwh: 1000 }], "987654321012");
  assert.equal(p.linhas[0].percentual, 10);
  assert.equal(p.linhas[1].percentual, 90);
  assert.equal(p.linhas[0].energiaPrevista, 1000);
  assert.equal(p.rascunho, false);
  assert.equal(proporRateioMensal(20000, [{numero:"123456789012",consumo_medio_kwh:1000}]).linhas[0].percentual, 5);
});
test("âncora opcional permanece só na planilha e identifica rascunho", () => {
  const p = proporRateioMensal(3000, [{ numero:"123456789012", nome:"=HYPERLINK(1)", consumo_medio_kwh: 1000 }]);
  assert.equal(p.rascunho, true);
  assert.equal(p.linhas[1].uc, "UC âncora — a definir");
  assert.equal(p.linhas.reduce((s,l) => s + Math.round(l.percentual * 10000),0),1000000);
  assert.match(csvRateioMensal(p,"2026-10","456789123012"), /RASCUNHO/);
  assert.match(csvRateioMensal(p,"2026-10","456789123012"), /'=HYPERLINK/);
});
test("bloqueia média ausente, UC repetida e âncora duplicada", () => {
  const u = [{numero:"123456789012",consumo_medio_kwh:1000}];

  assert.throws(()=>proporRateioMensal(0,u), /produção/);
  assert.throws(()=>proporRateioMensal(3000,[...u,...u]), /duplicada/);
  assert.throws(()=>proporRateioMensal(3000,u,"123456789012"), /já está/);
  assert.throws(()=>proporRateioMensal(3000,[{...u[0],consumo_medio_kwh:0}]), /consumo médio/);
});

test("CSV Cemig usa somente as quatro colunas do guia, sem cabeçalho/BOM/% e preserva zeros",()=>{
  const p=proporRateioMensal(10000,[{numero:"001234567890",documento:"01234567890",consumo_medio_kwh:2005}],"009876543210");
  const csv=csvCemigRateio(p,"456789123012","529.982.247-25",true);
  assert.equal(csv,"001234567890;01234567890;20,05;\r\n009876543210;52998224725;79,95;X");
  for(const linha of csv.split("\r\n"))assert.equal(linha.split(";").length,4);
  assert.doesNotMatch(csv,/[\uFEFF%"\n]{2}/);
  assert.throws(()=>csvCemigRateio(p,"456789123012","",true),/CPF\/CNPJ/);
  assert.doesNotThrow(()=>csvCemigRateio(p,"456789123012","52998224725",false));
});
test("não produz arquivo Cemig com âncora provisória nem cota zero de beneficiária",()=>{
  const u=[{numero:"123456789012",documento:"52998224725",consumo_medio_kwh:1000}];
  assert.throws(()=>csvCemigRateio(proporRateioMensal(10000,u),"456789123012","52998224725",true),/Defina o número/);
  const p=proporRateioMensal(1000,u,"987654321012");
  assert.throws(()=>csvCemigRateio(p,"456789123012","52998224725",true),/cota zero/);
  assert.match(csvCemigRateio(p,"987654321012","52998224725",true),/0;X$/);
});
test("titularidade escolhe documento do gerador ou cliente, sem CPF de ADM nem documento parcial",()=>{
  assert.equal(documentoDaTitularidade("GERADOR","52998224725","01234567890","98765432100"),"52998224725");
  assert.equal(documentoDaTitularidade("CLIENTE","52998224725","01234567890","98765432100"),"01234567890");
  assert.equal(documentoDaTitularidade("GERADOR","5299.***.***-**","01234567890",""),"");
});


test('conferência estrutural dispensa aceite manual e bloqueia geradora inválida',()=>{
 const plano=proporRateioMensal(1000,[{numero:'123456789012',consumo_medio_kwh:100,documento:'12345678901'}],'987654321012');
 assert.deepEqual(pendenciasCsvCemig(plano,'111222333012','12345678901',false),[]);
 assert.ok(pendenciasCsvCemig(plano,'invalida','12345678901',false).some(p=>p.includes('geradora')));
});

test('CSV bloqueia instalação antiga inclusive na âncora',()=>{
 const p=proporRateioMensal(10000,[{numero:'1222790201827',documento:'52998224725',consumo_medio_kwh:1000}],'3006605532');
 assert.throws(()=>csvCemigRateio(p,'1121361801894','52998224725',true),/âncora/);
 const novo=proporRateioMensal(10000,[{numero:'1222790201827',documento:'52998224725',consumo_medio_kwh:1000}],'607081301889');
 assert.match(csvCemigRateio(novo,'1121361801894','52998224725',true),/607081301889;/);
 assert.throws(()=>csvCemigRateio(novo,'3006605532','52998224725',true),/geradora/);
});

test('CSV conserva o número atual de uma UC de 11 dígitos',()=>{
 const plano=proporRateioMensal(10000,[{numero:'12345678901',documento:'52998224725',consumo_medio_kwh:1000}],'607081301889');
 assert.match(csvCemigRateio(plano,'1121361801894','52998224725',true),/^12345678901;/);
});


test('produção insuficiente prioriza maior consumo e limita a soma a 100%, sem cota zero no CSV',()=>{
 const unidades=[{numero:'111111111111',consumo_medio_kwh:1000,documento:'52998224725'},{numero:'222222222222',consumo_medio_kwh:3000,documento:'52998224725'},{numero:'333333333333',consumo_medio_kwh:2000,documento:'52998224725'}];
 const p=proporRateioMensal(4000,unidades,'999999999999');
 assert.equal(p.prioridadeAplicada,true);
 assert.equal(p.linhas[0].uc,'222222222222');assert.equal(p.linhas[0].energiaPrevista,3000);
 assert.equal(p.linhas[1].uc,'333333333333');assert.ok(p.linhas[1].energiaPrevista<=1000);
 assert.equal(p.semAlocacao[0].uc,'111111111111');
 assert.equal(p.linhas.reduce((a,l)=>a+Math.round(l.percentual*10000),0),1000000);
 assert.ok(p.linhas.every(l=>l.percentual>0));
 assert.doesNotThrow(()=>csvCemigRateio(p,'888888888888','52998224725',true));
 assert.deepEqual(unidades.map(u=>u.consumo_medio_kwh),[1000,3000,2000]);
});

test('prioridade por consumo desconta saldo da própria UC sem favorecer acúmulo',()=>{
 const p=proporRateioMensal(2000,[{numero:'111111111111',consumo_medio_kwh:5000,saldo_atual_kwh:4500},{numero:'222222222222',consumo_medio_kwh:2000}], '999999999999');
 assert.equal(p.linhas[0].uc,'111111111111');assert.equal(p.linhas[0].energiaPrevista,500);
 assert.ok(p.linhas[1].energiaPrevista<=1500);assert.ok(p.energiaNaoAtendida>=500);
});

test("saldo suficiente retira recebedora do CSV e destina sobra a ancora", () => {
 const plano = proporRateioMensal(10000, [{numero:"123456789012",consumo_medio_kwh:1000,saldo_atual_kwh:5000,documento:"52998224725"}], "987654321012");
 assert.equal(plano.suspensas[0].uc,"123456789012");
 assert.equal(plano.linhas.length,1);
 assert.equal(plano.linhas[0].percentual,100);
 const csv = csvCemigRateio(plano,"456789123012","52998224725",true);
 assert.doesNotMatch(csv,/123456789012/);
 assert.match(csv,/;100;X$/);
});

test("arredondamento a zero nunca coloca recebedora com cota zero no CSV", () => {
 const plano = proporRateioMensal(10000, [{numero:"123456789012",consumo_medio_kwh:1000,saldo_atual_kwh:999.999,documento:"52998224725"}], "987654321012");
 assert.equal(plano.semAlocacao[0].motivo,"PRECISAO_CSV");
 assert.equal(plano.linhas.length,1);
 assert.equal(plano.linhas[0].percentual,100);
 assert.ok(plano.energiaNaoAtendida>0);
 assert.doesNotMatch(csvCemigRateio(plano,"456789123012","52998224725",true),/123456789012/);
});

test("prioriza o consumo do mês, depois a última fatura válida da UC e por fim o cadastro", () => {
  const unidade = { id: "u1", cliente_id: "c1", numero: "123456", consumo_medio_kwh: 120 };
  const anterior = { cliente_id: "c1", numero_instalacao: "123456", referencia: "OUT/2026", consumo: 180, status: "PAGO" };
  const atual = { ...anterior, unidade_consumidora_id: "u1", referencia: "NOV/2026", consumo_kwh: 210, status: "ABERTA" };
  const futuro = { ...atual, referencia: "DEZ/2026", consumo_kwh: 500 };
  const outraUc = { ...atual, unidade_consumidora_id: "u2", consumo_kwh: 999 };
  const cancelada = { ...atual, status: "CANCELADA", consumo_kwh: 700 };
  assert.equal(consumoParaRateio(unidade, "2026-11", [anterior, futuro, atual, outraUc, cancelada]), 210);
  assert.equal(consumoParaRateio(unidade, "2026-11", [futuro, outraUc, cancelada, anterior]), 180);
  assert.equal(consumoParaRateio(unidade, "2026-11", [futuro, outraUc, cancelada]), 120);
});
