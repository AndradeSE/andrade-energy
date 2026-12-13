import { test } from "node:test";
import assert from "node:assert/strict";
import PDFDocument from "pdfkit";
import { PDFiumLibrary } from "@hyzyla/pdfium";
import { gerarDemonstrativoConcessionaria, deveGerarDemonstrativoConcessionaria, referenciaDaContaCemig } from "./demonstrativoConcessionaria";

async function exemplo(comPagamento = true, cabecalhoSelecionavel = true) {
 return new Promise<Buffer>(resolve => {
  const doc = new PDFDocument({ size: "A4", margin: 0 }); const chunks: Buffer[]=[];
  doc.on('data',c=>chunks.push(c));doc.on('end',()=>resolve(Buffer.concat(chunks)));
  doc.fontSize(20).text('CEMIG',30,30);doc.fontSize(12).text('UC 1131082701880 - OUT/2026',30,110);
  doc.text('Consumo 214 kWh - Energia R$ 225,47',30,170);
  doc.rect(200,80,50,50).fill('#000000');
  if(comPagamento){doc.fillColor('#000000').fontSize(11);
   if(cabecalhoSelecionavel) doc.text('Código de Débito Automático',100,740);
   else {doc.text('1131082701880',250,758);doc.text('PIX Pague Aqui',450,818);}
   doc.text('836100000030 608001380022 328405037339 080934003262',100,770);
   for(let x=30;x<550;x+=4)doc.rect(x,795,2,25).fill('#000000');
   doc.rect(30,745,45,45).fill('#000000');}
  doc.end();
 });
}

test("somente consumidor unificado recebe cópia sem pagamento", () => {
 const f={pdf_cemig_url:'privado.pdf',fatura_somente_andrade:false};
 assert.equal(deveGerarDemonstrativoConcessionaria(f,false),false);
 assert.equal(deveGerarDemonstrativoConcessionaria(f,true),true);
 assert.equal(deveGerarDemonstrativoConcessionaria({...f,fatura_somente_andrade:null},true),true);
 assert.equal(deveGerarDemonstrativoConcessionaria({...f,fatura_somente_andrade:true},true),false);
});
for(const cabecalhoSelecionavel of [true,false]) test(`conserva original e remove faixa de pagamento (cabeçalho selecionável=${cabecalhoSelecionavel})`, async () => {
 const original=await exemplo(true,cabecalhoSelecionavel);const antes=Buffer.from(original); const copia=await gerarDemonstrativoConcessionaria({numero_instalacao:'1131082701880'},original);
 assert.deepEqual(original,antes);
 const library=await PDFiumLibrary.init();const a=await library.loadDocument(original),b=await library.loadDocument(copia);
 try {
  assert.equal(b.getPageCount(),a.getPageCount());
  const pageA=a.getPage(0),pageB=b.getPage(0);
  const texto=pageB.getText();assert.match(texto,/NÃO PAGAR/);assert.doesNotMatch(texto,/836100000030/);
  const rawA=await pageA.render({scale:2,render:async o=>o.data}),rawB=await pageB.render({scale:2,render:async o=>o.data});
  // Original invoice image is simply shifted 48 points below the added notice.
  const offset=96*rawB.width*4;
  const limite=rawA.width*4*1300;
  let diferenca=0;
  for(let i=0;i<limite;i++)diferenca+=Math.abs(rawA.data[i]-rawB.data[offset+i]);
  assert.ok(diferenca/limite<12,'a região com os dados originais permanece visualmente igual');
  const footer=rawB.data.slice(offset+rawB.width*4*1480);
  assert.ok(footer.every(v=>v===255),'QR and barcode pixels are really gone, not covered by PDF overlays');
 } finally {a.destroy();b.destroy();library.destroy();}
});
test("não inventa um novo documento se a área de pagamento não for identificada", async () => {
 await assert.rejects(gerarDemonstrativoConcessionaria({},await exemplo(false)),/não localizada/);
});

test("mês de referência da conta CEMIG vem da referência ou de datas da fatura", () => {
 assert.equal(referenciaDaContaCemig({referencia:'NOV/2026'}),'NOV/2026');
 assert.equal(referenciaDaContaCemig({referencia:'2026-11'}),'NOV/2026');
 assert.equal(referenciaDaContaCemig({referencia:'11/2026'}),'NOV/2026');
 assert.equal(referenciaDaContaCemig({referencia:'',data_leitura_atual:'2026-10-28'}),'OUT/2026');
 assert.equal(referenciaDaContaCemig({referencia:null,vencimento:'2026-12-17'}),'DEZ/2026');
 assert.equal(referenciaDaContaCemig({}),null);
});
test("cópia demonstrativa mostra o mês de referência no topo", async () => {
 const copia=await gerarDemonstrativoConcessionaria({numero_instalacao:'1131082701880',referencia:'OUT/2026'},await exemplo(true,true));
 const library=await PDFiumLibrary.init();const b=await library.loadDocument(copia);
 try { const texto=b.getPage(0).getText(); assert.match(texto,/Mês de referência/); assert.match(texto,/OUT\/2026/); assert.match(texto,/NÃO PAGAR/); }
 finally { b.destroy(); library.destroy(); }
});
test("abre conta CEMIG protegida pela senha do CPF", async () => {
 const protegida=await new Promise<Buffer>(resolve=>{const doc=new PDFDocument({size:'A4',margin:0,userPassword:'1234',pdfVersion:'1.7'});const chunks:Buffer[]=[];doc.on('data',c=>chunks.push(c));doc.on('end',()=>resolve(Buffer.concat(chunks)));
  doc.fontSize(12).text('UC 1131082701880 - OUT/2026',30,110);doc.fontSize(11).text('Código de Débito Automático',100,740);for(let x=30;x<550;x+=4)doc.rect(x,795,2,25).fill('#000000');doc.end();});
 await assert.rejects(gerarDemonstrativoConcessionaria({numero_instalacao:'1131082701880'},protegida),/senha/);
 const copia=await gerarDemonstrativoConcessionaria({numero_instalacao:'1131082701880',referencia:'OUT/2026'},protegida,['9999','1234']);
 const library=await PDFiumLibrary.init();const b=await library.loadDocument(copia);
 try { assert.match(b.getPage(0).getText(),/OUT\/2026/); } finally { b.destroy(); library.destroy(); }
});
