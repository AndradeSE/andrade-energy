import { PDFiumLibrary } from "@hyzyla/pdfium";
import {test} from "node:test";
import assert from "node:assert/strict";
import {lerCodigos} from "./codigosCemig";
import {gerarPdfFatura} from "./documentosFatura.service";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import bwipjs from "bwip-js";

const pix = "00020126290014br.gov.bcb.pix0107INVALID5204000053039865406358.725802BR5910TESTE FAKE6005TESTE6304ADCD";
const bar = "83680000003587200000000000000000000000000000";


test("Pagamento direto conserva os dois códigos na fatura Andrade e rejeita UC ou valor divergente",async()=>{
  const numero_instalacao="123456789012";
  const doc=new PDFDocument({size:"A4",margin:0});
  const chunks:Buffer[]=[];
  const done=new Promise<Buffer>((resolve,reject)=>{
    doc.on("data",c=>chunks.push(c));doc.on("end",()=>resolve(Buffer.concat(chunks)));doc.on("error",reject);
  });
  doc.text("Simulação UC "+numero_instalacao,35,80);
  doc.text("Vencimento 17/12/2026",35,130);
  doc.image(await QRCode.toBuffer(pix,{width:400}),380,550,{width:120});
  doc.image(await bwipjs.toBuffer({bcid:"interleaved2of5",text:bar,scale:3,height:12}),40,720,{width:475});
  doc.end();
  const original=await done;
  const codes=await lerCodigos(original,35872,numero_instalacao);
  assert.deepEqual(codes,{pix,bar,due:"17/12/2026"});
  assert.equal(await lerCodigos(original,35871,numero_instalacao),undefined);
  assert.equal(await lerCodigos(original,35872,"111111111111"),undefined);
  const pdf=await gerarPdfFatura({numero_instalacao,referencia:"2026-12",valor_cemig:358.72,valor_total:358.72,valor_usina:0,vencimento:"2026-12-14",clientes:{nome:"Simulação",cpf:"00000000000"}},"UNIFICADA",codes);
  const lib = await PDFiumLibrary.init();
  try {
    const document = await lib.loadDocument(pdf);
    try {
      const page = document.getPage(0);
      try {
        const {data,width} = await page.render({scale:1,render:async o=>o.data});
        // O símbolo solar amarelo distingue a marca da antiga substituição por texto.
        let amarelo = 0, soquete = 0;
        for (let y=20; y<93; y++) for (let x=30; x<284; x++) {
          const i = (y*width+x)*4;
          if (data[i]>185 && data[i+1]>120 && data[i+2]<100) amarelo++;
          if (x>=247 && x<=264 && y>=57 && y<=71 && data[i]>100 && Math.abs(data[i]-data[i+2])<45) soquete++;
        }
        assert.ok(soquete > 10, "Soquete metálico da marca dos apps ausente");
        assert.ok(amarelo > 100, "Símbolo da Andrade ausente no cabeçalho");
      } finally { page.close(); }
    } finally { document.destroy(); }
  } finally { lib.destroy(); }
  const result=await lerCodigos(pdf,35872,numero_instalacao);
  assert.equal(result?.pix,pix); assert.equal(result?.bar,bar);
});
