const test=require('node:test')
const assert=require('node:assert/strict')
Object.assign(process.env,{SUPABASE_URL:'https://qqhcjieymypowunkixmk.supabase.co',SUPABASE_SERVICE_KEY:'fake',ASAAS_API_KEY:'$aact_hmlg_mock',ASAAS_TEST_CUSTOMER:'mock',ASAAS_TEST_INVOICE:'invoice'})
const {payTestCard,pendingFirst}=require('./src/modules/faturas/embeddedCard.ts')
const ref='sandbox-card-invoice:3', offer={total:19471,base:18745,count:3}
const rows=[3,1,2].map(n=>({id:'pay_'+n,installmentNumber:n,installment:'group',status:'PENDING',billingType:'CREDIT_CARD',customer:'mock',externalReference:ref,value:n===3?64.91:64.90,netValue:n===3?62.49:62.48}))
test('identifica primeira parcela e rejeita grupo divergente',()=>{
 const check=r=>pendingFirst(r,offer,'mock',ref)
 assert.equal(check(rows),'pay_1')
 for(const patch of [{customer:'other'},{installment:'other'},{externalReference:'other'},{value:64.9},{status:'CONFIRMED'},{deleted:true},{id:'pay_1'},{installmentNumber:1}])assert.equal(check([{...rows[0],...patch},...rows.slice(1)]),undefined)
})
test('uma autorização para dois pedidos simultâneos, sem expor o cartão ao cliente',async t=>{
 let locked=false,submitted=0,paid=false,completed=false
 t.mock.method(global,'fetch',async(url,init)=>{
 const path=String(url),update=init?.method==='PATCH'
 if(path.includes('/rest/v1/asaas_cobrancas')){
 if(update&&path.includes('status=eq.PENDING')){
 const result=locked?[]:[{id:'test'}];locked=true;return Response.json(result)
 }
 if(update)completed=true
 return Response.json(update?[]:[{id:'test',empresa_id:'company',asaas_customer_id:'mock',asaas_payment_id:ref,valor:194.71,valor_liquido:187.45}])
 }
 if(path.includes('/rest/v1/faturas')){
 if(update)paid=true
 return Response.json(update?[{id:'invoice'}]:{id:'invoice',valor_total:187.45,status:'ABERTA'})
 }
 if(path.startsWith('https://api-sandbox.asaas.com/v3/payments?'))return Response.json({totalCount:3,data:rows.map(p=>({...p,status:submitted?'CONFIRMED':'PENDING'}))})
 if(path==='https://api-sandbox.asaas.com/v3/payments/pay_1/payWithCreditCard'){submitted++;return Response.json({})}
 throw Error('unexpected call')
 })
 await assert.rejects(payTestCard('other',offer,'visa'))
 await assert.rejects(payTestCard('invoice',offer,'other'))
 await Promise.all([1,2].map(()=>payTestCard('invoice',offer,'visa')))
 assert.equal(submitted,1);assert.ok(paid&&completed)
})
const {checkSettlement}=require('./src/modules/faturas/cardPreflight.ts')
test('simulação de antecipação não presume custos nem aprovação',()=>{
 const p=[{value:110,netValue:105}], s={value:105,totalValue:110,fee:4,netValue:101,isDocumentationRequired:false}
 const f={transfer:{pix:{consideredInMonthlyTransfersWithoutFee:false,feeValue:1}}}
 assert.equal(checkSettlement(p,s,f,10000),'matched')
 assert.equal(checkSettlement(p,s,f,10100),'requote')
 assert.equal(checkSettlement(p,s,{},10000),'variable-transfer')
 assert.equal(checkSettlement(p,{...s,netValue:105},f,10000),'inconsistent')
 assert.equal(checkSettlement(p,{...s,isDocumentationRequired:true},f,10000),'documentation')
 assert.throws(()=>checkSettlement(p,{...s,fee:null},f,10000))
})
