const test=require('node:test')
const assert=require('node:assert/strict')
Object.assign(process.env,{SUPABASE_URL:'https://test.invalid',SUPABASE_SERVICE_KEY:'test',ASAAS_API_KEY:'$aact_hmlg_mock'})
const {chooseOnce,eligibleForChoice,chosenMethod}=require('./src/modules/faturas/paymentChoice.ts')
const invoice={id:'fatura',empresa_id:'empresa',status:'ABERTA',valor_total:187.45,dados_extraidos:{escolha_pagamento_v1:true}}
test('não permite trocar cobrança já emitida nem pagar a Cemig pelo cartão',()=>{
 assert.equal(eligibleForChoice(invoice),true)
 for(const patch of [{status:'PAGO'},{status:'RASCUNHO'},{codigo_pix:'abc'},{linha_digitavel:'001'},{pdf_boleto_url:'a'},{dados_extraidos:{}},{valor_cemig:187.45,valor_usina:0},{cobrancas:[{status:'CONFIRMED'}]},{valor_total:0}]){
  assert.equal(eligibleForChoice({...invoice,...patch}),false)
 }
})
test('Pix e cartão simultâneos reservam apenas uma forma entre instâncias',async t=>{
 let saved,remote=1,local=[]
 t.mock.method(global,'fetch',async(url,init)=>{
   const path=String(url)
   if(path.includes('/rest/v1/asaas_cobrancas'))return Response.json(local)
   if(path.includes('/payments?'))return Response.json({totalCount:remote,data:remote?[{}]:[],hasMore:false})
   if(path.includes('/asaas_eventos')){
     if(init.method==='GET')return Response.json(saved?[saved]:[])
     if(saved)return Response.json({code:'23505'},{status:409})
     saved=JSON.parse(init.body)
     return new Response(null,{status:201})
   }
   throw Error('URL inesperada')
 })
 assert.equal(await chooseOnce(invoice,'CARTAO'),false)
 remote=0;local=[{id:'old'}]
 assert.equal(await chooseOnce(invoice,'CARTAO'),false)
 local=[]
 const result=await Promise.all(['CARTAO','PIX_BOLETO'].map(m=>chooseOnce(invoice,m)))
 assert.equal(result.filter(Boolean).length,1)
 assert.equal(await chosenMethod(invoice.id),result[0]?'CARTAO':'PIX_BOLETO')
 assert.equal(await chooseOnce(invoice,'CARTAO'),false)
})
