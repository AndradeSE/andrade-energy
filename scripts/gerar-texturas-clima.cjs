// Gera as texturas transparentes usadas nas animações de clima dos cards (assets/images/weather).
// Uso: node scripts/gerar-texturas-clima.cjs
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const destino = path.resolve(__dirname, "../assets/images/weather");

let semente = 7;
const aleatorio = () => { semente = (semente * 1664525 + 1013904223) >>> 0; return semente / 4294967296; };
const limitar = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const suave = (a, b, v) => { const t = limitar((v - a) / (b - a)); return t * t * (3 - 2 * t); };

const tabelaCrc = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function bloco(tipo, dados) {
  const corpo = Buffer.concat([Buffer.from(tipo), dados]);
  let c = 0xffffffff;
  for (const b of corpo) c = tabelaCrc[(c ^ b) & 255] ^ (c >>> 8);
  const tam = Buffer.alloc(4); tam.writeUInt32BE(dados.length);
  const crc = Buffer.alloc(4); crc.writeUInt32BE((c ^ 0xffffffff) >>> 0);
  return Buffer.concat([tam, corpo, crc]);
}
// PNG em tons de cinza com transparência; pixel(x, y) devolve [luz, opacidade] entre 0 e 1.
function salvar(nome, w, h, pixel) {
  const linha = w * 2 + 1, bruto = Buffer.alloc(linha * h);
  for (let y = 0; y < h; y++) {
    bruto[y * linha] = 1;
    let luzAnt = 0, alfaAnt = 0;
    for (let x = 0; x < w; x++) {
      const [l, a] = pixel(x, y), i = y * linha + 1 + x * 2;
      const alfa = Math.round(limitar(a) * 255), luz = alfa ? Math.round(limitar(l) * 255) : luzAnt;
      bruto[i] = (luz - luzAnt) & 255; bruto[i + 1] = (alfa - alfaAnt) & 255;
      luzAnt = luz; alfaAnt = alfa;
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 4;
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco("IHDR", ihdr), bloco("IDAT", zlib.deflateSync(bruto, { level: 9 })), bloco("IEND", Buffer.alloc(0))]);
  fs.writeFileSync(path.join(destino, nome), png);
  console.log(nome, `${w}x${h}`, `${Math.round(png.length / 1024)} KB`);
}

// Ruído fractal que se repete na horizontal, para a nuvem passar sem emenda.
function ruido(celulasX, celulasY, oitavas) {
  const camadas = Array.from({ length: oitavas }, (_, o) => {
    const cx = celulasX << o, cy = (celulasY << o) + 2;
    return { cx, v: Float32Array.from({ length: cx * cy }, aleatorio) };
  });
  return (u, v) => camadas.reduce((soma, c, o) => {
    const x = u * c.cx, y = v * (celulasY << o), xi = Math.floor(x), yi = Math.floor(y);
    const fx = suave(0, 1, x - xi), fy = suave(0, 1, y - yi);
    const p = (i, j) => c.v[(yi + j) * c.cx + ((xi + i) % c.cx)];
    const a = p(0, 0) + (p(1, 0) - p(0, 0)) * fx, b = p(0, 1) + (p(1, 1) - p(0, 1)) * fx;
    return soma + (a + (b - a) * fy) * 0.5 ** (o + 1);
  }, 0);
}
function nuvens(nome, w, h, cx, cy, corteMin, corteMax) {
  const n = ruido(cx, cy, 6);
  const densidade = (x, y) => {
    const v = limitar(y / (h - 1)) * 0.999;
    return suave(corteMin, corteMax, n((((x % w) + w) % w) / w, v) * (1 - 0.35 * suave(0.45, 1, v)));
  };
  salvar(nome, w, h, (x, y) => {
    const d = densidade(x, y);
    // Claro em cima e sombreado embaixo, como nuvem iluminada pelo céu.
    const luz = 0.86 + (d - densidade(x, y - 9)) * 0.5 - d * 0.12;
    return [luz, d * suave(0, 0.3, y / h) * (1 - suave(0.6, 1, y / h))];
  });
}
nuvens("nuvens-densas.png", 1024, 384, 6, 3, 0.3, 0.74);
nuvens("nuvens-esparsas.png", 1024, 320, 5, 3, 0.5, 0.74);

// Riscos verticais com cauda que some, repetidos na vertical; o app inclina a camada inteira.
function chuva(nome, w, h, quantidade, comprimento, largura, forca) {
  const alfa = new Float32Array(w * h);
  for (let i = 0; i < quantidade; i++) {
    const x0 = aleatorio() * w, y0 = aleatorio() * h, perto = aleatorio();
    const len = comprimento * (0.55 + perto * 0.9), r = largura * (0.7 + perto * 0.7), f = forca * (0.35 + perto * 0.65);
    for (let k = 0; k < len; k++) {
      const t = k / len, brilho = f * t ** 1.5 * (1 - suave(0.93, 1, t));
      for (let dx = -Math.ceil(r * 2); dx <= Math.ceil(r * 2); dx++) {
        const px = Math.floor(x0) + dx; if (px < 0 || px >= w) continue;
        const dist = (px + 0.5 - x0) / r, i2 = (Math.floor(y0 + k) % h) * w + px;
        alfa[i2] = Math.min(1, alfa[i2] + brilho * Math.exp(-dist * dist));
      }
    }
  }
  salvar(nome, w, h, (x, y) => [0.94, alfa[y * w + x]]);
}
chuva("chuva-fundo.png", 640, 1024, 420, 46, 0.55, 0.5);
chuva("chuva-frente.png", 640, 1024, 46, 120, 1.15, 0.55);

salvar("brilho.png", 256, 256, (x, y) => {
  const d = Math.hypot(x - 127.5, y - 127.5) / 127.5;
  return [1, d >= 1 ? 0 : 0.55 * (1 - d) ** 2.2 + 0.45 * Math.exp(-((d / 0.16) ** 2))];
});
const raio = ruido(26, 1, 3);
salvar("raios.png", 512, 512, (x, y) => {
  const dx = x - 255.5, dy = y - 255.5, d = Math.hypot(dx, dy) / 255.5;
  if (d >= 1) return [1, 0];
  const volta = (Math.atan2(dy, dx) / (2 * Math.PI) + 1) % 1;
  return [1, suave(0.3, 0.75, raio(volta, 0.4)) * 0.75 * (1 - d) ** 1.3 * suave(0.04, 0.2, d)];
});
