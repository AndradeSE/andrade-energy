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
  const mod10 = code[2] === "6";
  let sum = 0;
  for (const [i,d] of [...(code.slice(0,3)+code.slice(4))].reverse().entries()) {
    const n = Number(d)*(mod10 ? 2-i%2 : 2+i%8);
    sum += mod10 && n>9 ? n-9 : n;
  }
  const check = mod10 ? (10-sum%10)%10 : sum%11<2 ? 0 : 11-sum%11;
  return check === Number(code[3]);
}
