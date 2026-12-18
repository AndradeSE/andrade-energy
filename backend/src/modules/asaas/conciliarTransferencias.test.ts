import test from "node:test";
import assert from "node:assert/strict";
import { consultarEstado } from "./conciliarTransferencias";
test("Consulta Pix por ID sem emitir pagamentos ou aceitar divergências",async()=>{
 const old=global.fetch;
 const key=process.env.ASAAS_API_KEY;
 process.env.ASAAS_API_KEY="$aact_hmlg_fixture";
 const row={id:"local",asaas_transfer_id:"abc-123",valor:"156.10",status:"PENDING"};
 let calls=0;
 const response={id:"abc-123",status:"DONE",value:156.1};
 try{
  global.fetch=async(url,init)=>{
   calls++;
   assert.equal(init?.method,"GET");
   assert.equal(String(url),"https://api-sandbox.asaas.com/v3/transfers/abc-123");
   return Response.json(response);
  };
  for(const status of ["DONE","REFUSED","CANCELLED","FAILED"])await consultarEstado({...row,status});
  await consultarEstado({...row,asaas_transfer_id:"intent:abc"});
  assert.equal(calls,0);
  for(const status of ["DONE","PENDING","FAILED","CANCELLED","BLOCKED","IN_BANK_PROCESSING"]){
    response.status=status;
    assert.equal(await consultarEstado(row),status);
  }
  response.status="APPROVED";
  await assert.rejects(consultarEstado(row),/desconhecido/);
  response.status="DONE";
  await assert.rejects(consultarEstado({...row,valor:100}),/divergente/);
  response.id="outro";
  await assert.rejects(consultarEstado(row),/divergente/);
 }finally{
  global.fetch=old;
  if(key===undefined) delete process.env.ASAAS_API_KEY; else process.env.ASAAS_API_KEY=key;
 }
});
