const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const ts=require('typescript');
const moduleValue={exports:{}};new Function('exports','module',ts.transpileModule(fs.readFileSync(require.resolve('./reading-automation-summary.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(moduleValue.exports,moduleValue);const {summarizeReadingAutomation:summary}=moduleValue.exports;
const unit=(id,extra={})=>({id,numero:id,usina_id:'plant',zona_localizacao:'RURAL',status:'ATIVA',autoleitura_rural_ativa:true,...extra});
test('counts only active rural receiving UCs of the requested plant',()=>{const s=summary([unit('1'),unit('2',{usina_id:'other'}),unit('3',{zona_localizacao:'URBANA'}),unit('4',{tipo:'GERADORA'}),unit('5',{status:'INATIVA'}),unit('6',{status:'PENDENTE_CONTRATO'})],'plant',true);assert.equal(s.ativadas,1);assert.equal(s.itens.length,1)});
test('individual opt out remains disabled while general automation is enabled',()=>{const s=summary([unit('1'),unit('2',{autoleitura_rural_ativa:false})],'plant',true);assert.equal(s.ativadas,1);assert.equal(s.desativadas,1);assert.equal(s.itens[1].motivo,'Desativada nesta UC')});
test('general pause disables effective sending without mutating individual flags',()=>{const units=[unit('1'),unit('2',{autoleitura_rural_ativa:false})];assert.equal(summary(units,'plant',false).ativadas,0);assert.equal(summary(units,'plant',false).desativadas,2);assert.equal(units[0].autoleitura_rural_ativa,true);assert.equal(summary(units,'plant',true).ativadas,1)});
test('inactive or unconfirmed flags never count as activated',()=>{assert.equal(summary([unit('1',{status:'PENDENTE_CONTRATO'}),unit('2',{autoleitura_rural_ativa:undefined}),unit('3',{autoleitura_rural_ativa:'true'})],'plant',true).ativadas,0)});
test('unknown general state is explicitly marked instead of claiming active dispatch',()=>{assert.equal(summary([unit('1')],'plant',undefined).itens[0].motivo,'Habilitada; envio geral não confirmado')});
test('invalid input does not invent UCs',()=>{assert.deepEqual(summary(null,'plant',true),{itens:[],ativadas:0,desativadas:0})});

test('protocolos preservam cliente cadastrado e apelido da UC sem usar titular da fatura',()=>{
 const result=summary([unit('1',{clientes:{nome:'Cliente Exemplo'},apelido:'Curral',titular:'Titular diferente'})],'plant',true).itens[0];
 assert.equal(result.cliente,'Cliente Exemplo');assert.equal(result.apelido,'Curral');
 assert.equal(summary([unit('2')],'plant',true).itens[0].cliente,'Cliente não informado');
});
