import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import JsBarcode from "jsbarcode";
import { scanSlip } from "./cemigCodes";
import logo from "./assets/andrade-energy-logo-clara.png";

GlobalWorkerOptions.workerSrc = worker;

async function readOriginal(url: string, cents: number) {
  const response = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer" });
  if (!response.ok) throw Error("PDF");
  const task = getDocument({ data: await response.arrayBuffer() });
  try {
    const original = await task.promise;
    const page = await original.getPage(1);
    const viewport = page.getViewport({scale: 2000 / page.getViewport({scale:1}).width});
    if (viewport.height > 4500) throw Error("Formato");
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext("2d",{willReadFrequently:true})!;
    await page.render({canvas,canvasContext:ctx,viewport}).promise;
    const codes = scanSlip(ctx,cents);
    if (!codes) throw Error("Códigos");
    const text = (await page.getTextContent()).items.map(t=>"str" in t?t.str:"").join(" ");
    const due = text.match(/\bvencimento\s*:?\s*(\d{2}\/\d{2}\/\d{4})/i)?.[1];
    return {...codes,due};
  } finally {
    await task.destroy();
  }
}

export async function makeBill(url: string, bill: Record<string,unknown>, paid: boolean) {
  const cents = Math.round(Number(bill.valor_cemig ?? bill.valor_total_unificado ?? bill.valor_total)*100);
  if (!Number.isSafeInteger(cents) || cents<=0) throw Error("Valor");
  const slip = await readOriginal(url,cents);
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595,842]);
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(.04,.19,.21), white = rgb(1,1,1), green = rgb(.02,.39,.31);
  const line = (text:string,x:number,y:number,size=12,font=normal,color=ink) =>
    page.drawText(text,{x,y,size,font,color});
  page.drawRectangle({x:0,y:720,width:595,height:122,color:ink});
  const brand = await pdf.embedPng(await (await fetch(logo)).arrayBuffer());
  page.drawImage(brand,{x:36,y:753,...brand.scaleToFit(175,58)});
  line("Fatura Andrade Energy",342,780,18,bold,white);
  line("Pagamento direto à Cemig",342,755,12,normal,white);
  const unit = String(bill.numero_instalacao ?? bill.numero_uc ?? "").replace(/[^\d-]/g,"").slice(0,24);
  line("Unidade consumidora",40,682,11);
  line(unit || "Consulte o portal",40,657,15,bold);
  line("Referência",342,682,11);
  line(String(bill.referencia ?? bill.competencia ?? "-").slice(0,16),342,657,15,bold);
  page.drawRectangle({x:36,y:531,width:523,height:95,color:rgb(.92,.97,.95)});
  line(paid?"Valor pago":"Total a pagar à Cemig",54,598,12,bold,green);
  line((cents/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"}).replace(/\s/g," "),54,558,26,bold);
  line("Vencimento Cemig",342,598,12,bold,green);
  line(slip.due ?? "Consulte a Cemig",342,560,16,bold);
  line("Sem cobrança da Andrade Energy neste mês.",40,498,13,bold);
  line("Este resumo não substitui o documento fiscal da distribuidora.",40,477,11);
  if (paid) {
    line("Pagamento confirmado. Não pague novamente.",40,405,16,bold,green);
  } else {
    const qr = await pdf.embedPng(await QRCode.toDataURL(slip.pix,{margin:4,width:512}));
    page.drawImage(qr,{x:36,y:272,width:170,height:170});
    line("Pix da Cemig",230,393,17,bold,green);
    line("Escaneie o QR Code ou use o código de barras.",230,365);
    line("Confira o valor e o beneficiário no seu banco",230,341);
    line("antes de confirmar. Pague uma única vez.",230,322);
    line("Código de barras da Cemig",40,225,14,bold);
    const canvas = document.createElement("canvas");
    JsBarcode(canvas,slip.bar,{format:"ITF",width:4,height:180,margin:50,displayValue:false});
    const bars = await pdf.embedPng(canvas.toDataURL());
    page.drawImage(bars,{x:36,y:106,width:523,height:98});
    line(slip.bar,132,92,13);
  }
  line("Andrade Energy  /  Resumo de pagamento",40,38,10,normal,green);
  return new Blob([new Uint8Array(await pdf.save())],{type:"application/pdf"});
}
