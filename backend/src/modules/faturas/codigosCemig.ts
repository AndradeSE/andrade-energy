import { PDFiumLibrary } from "@hyzyla/pdfium";
import jsQR from "jsqr";
import ITFReader from "@zxing/library/cjs/core/oned/ITFReader";
import BitArray from "@zxing/library/cjs/core/common/BitArray";

export function verifiedPix(payload: string, cents: number) {
  if (!/^000201/.test(payload) || !/6304[\da-f]{4}$/i.test(payload)) return false;
  const bytes = new TextEncoder().encode(payload);
  let crc = 0xffff;
  for (const byte of bytes.slice(0,-4)) {
    crc ^= byte << 8;
    for (let i=0;i<8;i++) crc = ((crc << 1) ^ (crc & 0x8000 ? 0x1021 : 0)) & 0xffff;
  }
  if (crc !== parseInt(payload.slice(-4),16)) return false;
  let pix = false;
  for (let i=0;i<bytes.length;) {
    const header = new TextDecoder().decode(bytes.slice(i,i+4));
    if (!/^\d{4}$/.test(header)) return false;
    const id = Number(header.slice(0,2)), size = Number(header.slice(2));
    i += 4;
    if (i + size > bytes.length) return false;
    const value = new TextDecoder().decode(bytes.slice(i,i+size));
    if (id >= 26 && id <= 51 && /^0014br\.gov\.bcb\.pix/i.test(value)) pix = true;
    if (id === 54 && Math.round(Number(value)*100) !== cents) return false;
    i += size;
  }
  return pix;
}

export function verifiedBar(code: string, cents: number) {
  if (!/^83[68]\d{41}$/.test(code) || Number(code.slice(4,15)) !== cents) return false;
  return checkDigit(code.slice(0,3)+code.slice(4),code[2] === "6") === Number(code[3]);
}

function checkDigit(digits:string,mod10:boolean) {
  let sum = 0;
  for (const [i,d] of [...digits].reverse().entries()) {
    const n = Number(d)*(mod10 ? 2-i%2 : 2+i%8);
    sum += mod10 && n>9 ? n-9 : n;
  }
  const check = mod10 ? (10-sum%10)%10 : sum%11<2 ? 0 : 11-sum%11;
  return check;
}


// A linha de arrecadação traz quatro blocos de 11 dígitos e um DV por bloco.
function linhasImpressas(text:string, cents:number) {
  const result = new Set<string>();
  for(const match of text.matchAll(/(?<!\d)83(?:[ .-]*\d){46}(?!\d)/g)) {
    const digits = match[0].replace(/\D/g,"");
    const code = [0,12,24,36].map(i=>digits.slice(i,i+11)).join("");
    if (verifiedBar(code,cents) && [0,12,24,36].every(i =>
      checkDigit(digits.slice(i,i+11),code[2]==="6") === Number(digits[i+11]))) result.add(code);
  }
  return result;
}

function scanSlip(image: {width:number;height:number;data:Uint8ClampedArray}, cents:number,text:string) {
  const {width}=image;
  const bars = linhasImpressas(text,cents);
  const reader = new ITFReader();
  for (let y=image.height-1;y>=0;y-=12) {
    for(const [left,right] of [[0,width],[Math.floor(width*.508),Math.floor(width*.914)],[0,Math.floor(width*.76)]]) {
    const row = new BitArray(right-left);
    for (let x=left;x<right;x++) if (image.data[(y*width+x)*4]<128) row.set(x-left);
    try {
      const code = reader.decodeRow(y,row).getText();
      if (verifiedBar(code,cents)) bars.add(code);
    } catch { /* Most rows contain text or whitespace. */ }
    }
  }
  if (bars.size !== 1) return;
  const qr = jsQR(image.data,width,image.height,{inversionAttempts:"dontInvert"});
  if (qr && verifiedPix(qr.data,cents)) return { pix: qr.data, bar: [...bars][0] };
}

export async function lerCodigos(original: Buffer, cents:number, uc:string) {
  if (!Number.isSafeInteger(cents) || cents<=0 || original.length > 12_000_000) return;
  const library = await PDFiumLibrary.init();
  try {
    const doc = await library.loadDocument(original);
    try {
      const page = doc.getPage(0);
      try {
        const text = page.getText();
        const numero = uc.replace(/\D/g,"");
        if (numero.length<8 || !text.replace(/[.\s-]/g,"").includes(numero)) return;
        const {originalWidth:w,originalHeight:h} = page.getOriginalSize();
        if(w<300 || w>1000 || h<w || h>2*w) return;
        const raster = await page.render({scale:2000/w,render:async options=>options.data});
        const start = Math.floor(raster.height*.43);
        const data = new Uint8ClampedArray(raster.data).subarray(start*raster.width*4);
        const codes = scanSlip({data,width:raster.width,height:raster.height-start},cents,text);
        if (!codes) return;
        const due = text.match(/\bvencimento\s*:?\s*(\d{2}\/\d{2}\/\d{4})/i)?.[1];
        return {...codes,due};
      } finally {page.close()}
    } finally {doc.destroy()}
  } finally {library.destroy()}
}
