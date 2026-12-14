// Gera a folha da marca a partir de uma nervura central curva. Cada pose muda só a
// curvatura (bend), a ondulação (wave) e quanto a folha enrola (curl); como todas as
// poses têm a mesma estrutura de comandos, a animação interpola os caminhos entre elas.
export type LeafPose = { bend: number; wave: number; curl: number };
export type LeafPaths = { top: string; bottom: string; rib: string; veins: string; stem: string; outline: string };

const BASE = { x: 27, y: 184 };
const ANGLE = (-7.6 * Math.PI) / 180;
const LENGTH = 252;
const WIDTH = 28;
const N = 10;

const f = (n: number) => (Math.abs(n) < 0.005 ? "0" : n.toFixed(2));

function frame(pose: LeafPose) {
  const c = Math.cos(ANGLE), s = Math.sin(ANGLE);
  const local = (t: number) => ({
    x: LENGTH * t,
    y: -pose.bend * 4 * t * (1 - t) - pose.wave * Math.sin(2 * Math.PI * t) * t,
  });
  const world = (p: { x: number; y: number }) => ({ x: BASE.x + p.x * c - p.y * s, y: BASE.y + p.x * s + p.y * c });
  const point = (t: number, side: number) => {
    const h = 0.002;
    const a = local(Math.max(0, t - h)), b = local(Math.min(1, t + h));
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = (b.y - a.y) / len, ny = -(b.x - a.x) / len; // normal apontando para cima
    const m = local(t);
    // Base arredondada, barriga perto de 40% e ponta fina.
    const perfil = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 0.78) * (1 - 0.14 * t);
    const lado = side > 0 ? (pose.curl >= 0 ? 1 - pose.curl : 1 - 0.35 * pose.curl) : (pose.curl >= 0 ? 1 + 0.35 * pose.curl : 1 + pose.curl);
    const w = WIDTH * perfil * lado * side;
    return world({ x: m.x + nx * w, y: m.y + ny * w });
  };
  return { point, rib: (t: number) => world(local(t)), local, world };
}

// Catmull-Rom → Bézier cúbica, sempre com o mesmo número de segmentos.
function smooth(pts: { x: number; y: number }[], move = true) {
  let d = move ? `M${f(pts[0].x)} ${f(pts[0].y)}` : "";
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C${f(c1.x)} ${f(c1.y)} ${f(c2.x)} ${f(c2.y)} ${f(p2.x)} ${f(p2.y)}`;
  }
  return d;
}

export function leafPaths(pose: LeafPose): LeafPaths {
  const fr = frame(pose);
  const ts = Array.from({ length: N + 1 }, (_, i) => i / N);
  const top = ts.map(t => fr.point(t, 1));
  const bottom = ts.map(t => fr.point(t, -1));
  const rib = ts.map(t => fr.rib(t));
  const ribBack = [...rib].reverse();
  const veinTs = [0.12, 0.22, 0.32, 0.42, 0.52, 0.62, 0.72, 0.81, 0.89];
  const veins = [1, -1].flatMap(side => veinTs.map(t => {
    const a = fr.rib(t);
    const b = fr.point(Math.min(0.97, t + 0.11), side * 0.9);
    const m = fr.point(t + 0.025, side * 0.45);
    return `M${f(a.x)} ${f(a.y)} Q${f(m.x)} ${f(m.y)} ${f(b.x)} ${f(b.y)}`;
  })).join(" ");
  const s0 = fr.world(fr.local(0));
  const stem = `M${f(s0.x - 22)} ${f(s0.y + 11)} Q${f(s0.x - 9)} ${f(s0.y + 2)} ${f(s0.x + 3)} ${f(s0.y)}`;
  return {
    top: smooth(top) + smooth(ribBack, false).replace(/^/, "") + " Z",
    bottom: smooth(rib) + smooth([...bottom].reverse(), false) + " Z",
    rib: smooth(rib),
    veins,
    stem,
    outline: smooth(top) + smooth([...bottom].reverse(), false) + " Z",
  };
}

// Pose final (folha parada).
export const LEAF_REST: LeafPose = { bend: 12, wave: 0, curl: 0.06 };

// Movimento contínuo de folha caindo ao vento: nasce pequenina lá longe (atrás das
// montanhas do fundo), balança como pêndulo com amplitude cada vez menor enquanto se
// aproxima e cresce, e entra pela esquerda do A. Tudo sai de funções suaves de p (0 a 1).
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
const fase = (p: number) => 2 * Math.PI * 2.25 * p;
const resto = (p: number) => Math.pow(1 - p, 1.4);

export function leafMotionAt(p: number) {
  const u = easeInOut(p);
  // Curva de Bézier quadrática: lá do fundo, abre pela esquerda e chega no lugar.
  const S = { x: 170, y: -430 }, C = { x: -380, y: -90 }, E = { x: 0, y: 0 };
  const bx = (1 - u) * (1 - u) * S.x + 2 * (1 - u) * u * C.x + u * u * E.x;
  const by = (1 - u) * (1 - u) * S.y + 2 * (1 - u) * u * C.y + u * u * E.y;
  const amp = 95 * resto(p);
  const phi = fase(p);
  return {
    x: bx + amp * Math.sin(phi),
    y: by - amp * 0.32 * (1 - Math.cos(2 * phi)) / 2,
    rotate: 26 * resto(p) * Math.cos(phi),
    scale: 0.05 + 0.95 * easeOut(p),
    squash: 1 - 0.45 * resto(p) * Math.pow(Math.sin(phi), 2),
    opacity: Math.min(1, p / 0.07),
  };
}

export function leafPoseAt(p: number): LeafPose {
  const r = resto(Math.max(0, Math.min(1, p)));
  const phi = fase(p);
  return {
    // Folha não ondula como peixe: só curva um pouco e vira a face ao balançar.
    bend: LEAF_REST.bend + 7 * r * Math.sin(phi + 0.9),
    wave: 0,
    curl: LEAF_REST.curl + 0.3 * r * Math.cos(phi),
  };
}

// Amostras densas para o driver nativo interpolar sem quinas.
export const LEAF_FRAMES = Array.from({ length: 49 }, (_, i) => i / 48);
const amostras = LEAF_FRAMES.map(leafMotionAt);
export const LEAF_PATH = {
  x: amostras.map(m => m.x),
  y: amostras.map(m => m.y),
  rotate: amostras.map(m => `${m.rotate.toFixed(2)}deg`),
  scale: amostras.map(m => m.scale),
  squash: amostras.map(m => m.squash),
  opacity: amostras.map(m => m.opacity),
};
