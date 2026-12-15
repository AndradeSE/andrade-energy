import jsQR from "jsqr";
import ITFReader from "@zxing/library/esm/core/oned/ITFReader";
import BitArray from "@zxing/library/esm/core/common/BitArray";

import { verifiedPix, verifiedBar } from "./cemigValidation";

export function scanSlip(ctx: CanvasRenderingContext2D, cents: number) {
  const { width, height } = ctx.canvas;
  const start = Math.floor(height * .43);
  const image = ctx.getImageData(0,start,width,height-start);
  const bars = new Set<string>();
  const reader = new ITFReader();
  for (let y=image.height-1;y>=0;y-=12) {
    const row = new BitArray(width);
    for (let x=0;x<width;x++) if (image.data[(y*width+x)*4]<128) row.set(x);
    try {
      const code = reader.decodeRow(y,row).getText();
      if (verifiedBar(code,cents)) bars.add(code);
    } catch { /* Most rows contain text or whitespace. */ }
  }
  if (bars.size !== 1) return;
  const qr = jsQR(image.data,width,image.height,{inversionAttempts:"dontInvert"});
  if (qr && verifiedPix(qr.data,cents)) return { pix: qr.data, bar: [...bars][0] };
}
