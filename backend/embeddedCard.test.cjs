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
 if(path.includes('/rest/v1/asaas_eventos'))return Response.json([])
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
 if(path.endsWith('/anticipations/simulate'))return Response.json({value:187.45,totalValue:194.71,fee:0,netValue:187.45,isDocumentationRequired:false})
 if(path.startsWith('https://api-sandbox.asaas.com/v3/payments?'))return Response.json({totalCount:3,data:rows.map(p=>({...p,status:submitted?'CONFIRMED':'PENDING'}))})
 if(path==='https://api-sandbox.asaas.com/v3/payments/pay_1/payWithCreditCard'){submitted++;return Response.json({})}
 throw Error('unexpected call')
 })
 await assert.rejects(payTestCard('other',offer,'visa'))
 await assert.rejects(payTestCard('invoice',offer,'other'))
 await Promise.all([1,2].map(()=>payTestCard('invoice',offer,'visa')))
 assert.equal(submitted,1);assert.ok(paid&&completed)
})
const {checkSettlement}=require('./src/modules/faturas/cardSettlement.ts')
test('simulação de antecipação não presume custos nem aprovação',()=>{
 const p=[{value:110,netValue:105}], s={value:105,totalValue:110,fee:4,netValue:101,isDocumentationRequired:false}
 assert.equal(checkSettlement(p,s,10100),'matched')
 assert.equal(checkSettlement(p,s,10000),'requote')
 assert.equal(checkSettlement(p,{...s,netValue:105},10000),'inconsistent')
 assert.equal(checkSettlement(p,{...s,isDocumentationRequired:true},10000),'documentation')
 assert.throws(()=>checkSettlement(p,{...s,fee:null},10000))
})
test('diferença na antecipação impede autorizar mesmo com cartão simulado',async t=>{
 const calls=[]
 t.mock.method(global,'fetch',async(url,init)=>{
   calls.push(String(url).split('/v3/')[1]?.split('?')[0])
   if(String(url).includes('/payments?'))return Response.json({data:rows,totalCount:3})
   assert.deepEqual(JSON.parse(init.body),{installment:'group'})
   return Response.json({value:187.45,totalValue:194.71,fee:5,netValue:182.45,isDocumentationRequired:false})
 })
 await assert.rejects(payTestCard('invoice',offer,'visa'),/settlement mismatch/)
 assert.deepEqual(calls,['payments','anticipations/simulate'])
})
test('recotação usa apenas simulador de vendas sem cobrar ou transferir',async t=>{
 const {estimateReplacement}=require('./src/modules/faturas/cardSettlement.ts')
 t.mock.method(global,'fetch',async(url,init)=>{
   assert.equal(String(url),'https://api-sandbox.asaas.com/v3/payments/simulate')
   const body=JSON.parse(init.body)
   assert.equal(body.installmentCount,3)
   return Response.json({creditCard:{netValue:Math.round(body.value*97)/100}})
 })
 const price=await estimateReplacement(18745,3,{value:187.45,fee:5,isDocumentationRequired:false})
 assert.equal(price.total-price.advanceFee-price.cardFee,18745)
 assert.ok(price.total>19471)
})
test('líquido anterior à antecipação só concilia com a cotação correspondente',async t=>{
 const {reconcileTestCard}=require('./src/modules/faturas/cardSandbox.ts')
 let event, paid=0
 t.mock.method(global,'fetch',async(url,init)=>{
   const path=String(url),update=init.method==='PATCH'
   if(path.includes('/rest/v1/asaas_cobrancas'))return Response.json(update?[]:[{id:'test',empresa_id:'company',asaas_customer_id:'mock',asaas_payment_id:ref,valor:202.08,valor_liquido:187.45}])
   if(path.includes('/rest/v1/asaas_eventos'))return Response.json(event?[{payload:event}]:[])
   if(path.includes('/rest/v1/faturas')){
     if(update)paid++
     return Response.json(update?[{id:'invoice'}]:{id:'invoice',valor_total:187.45,status:'ABERTA'})
   }
   if(path.includes('/payments?'))return Response.json({totalCount:3,hasMore:false,data:rows.map(p=>({...p,value:67.36,netValue:64.85,status:'CONFIRMED'}))})
   throw Error('unexpected')
 })
 assert.equal(await reconcileTestCard('invoice'),false)
 event={reference:ref,base:18745,total:20208,advanceFee:709,installment:'group',first:'pay_1'}
 assert.equal(await reconcileTestCard('invoice'),false)
 assert.equal(paid,0)
 event.advanceFee=710
 assert.equal(await reconcileTestCard('invoice'),true)
 assert.equal(paid,1)
})
test('rota de cartão fictício exige ambiente de teste exato',()=>{
 const {testCardInvoice}=require('./src/modules/faturas/cardSandbox.ts')
 const {ASAAS_API_KEY,SUPABASE_URL}=process.env
 try{
   assert.equal(testCardInvoice('invoice'),true)
   process.env.ASAAS_API_KEY='$aact_prod_mock'
   assert.equal(testCardInvoice('invoice'),false)
   process.env.ASAAS_API_KEY=ASAAS_API_KEY
   process.env.SUPABASE_URL=SUPABASE_URL+'.invalid'
   assert.equal(testCardInvoice('invoice'),false)
 }finally{Object.assign(process.env,{ASAAS_API_KEY,SUPABASE_URL})}
})
