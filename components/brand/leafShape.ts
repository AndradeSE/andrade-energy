// Gera a folha da marca a partir de uma nervura central curva. Cada pose muda só a
// curvatura (bend), a ondulação (wave) e quanto a folha enrola (curl); como todas as
// poses têm a mesma estrutura de comandos, a animação interpola os caminhos entre elas.
export type LeafPose = { bend: number; wave: number; curl: number };
export type LeafPaths = { top: string; bottom: string; rib: string; veins: string; stem: string; outline: string };

const BASE = { x: 27, y: 184 };
const ANGLE = (-7.6 * Math.PI) / 180;
const LENGTH = 252;
const WIDTH = 23;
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
    const perfil = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 0.85) * (1 - 0.12 * t);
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
  const veinTs = [0.16, 0.3, 0.44, 0.58, 0.72, 0.85];
  const veins = [1, -1].flatMap(side => veinTs.map(t => {
    const a = fr.rib(t);
    const b = fr.point(Math.min(0.97, t + 0.085), side * 0.84);
    const m = fr.point(t + 0.03, side * 0.3);
    return `M${f(a.x)} ${f(a.y)} Q${f(m.x)} ${f(m.y)} ${f(b.x)} ${f(b.y)}`;
  })).join(" ");
  const s0 = fr.world(fr.local(0));
  const stem = `M${f(s0.x - 15)} ${f(s0.y + 7)} Q${f(s0.x - 7)} ${f(s0.y + 1)} ${f(s0.x + 2)} ${f(s0.y)}`;
  return {
    top: smooth(top) + smooth(ribBack, false).replace(/^/, "") + " Z",
    bottom: smooth(rib) + smooth([...bottom].reverse(), false) + " Z",
    rib: smooth(rib),
    veins,
    stem,
    outline: smooth(top) + smooth([...bottom].reverse(), false) + " Z",
  };
}

// Pose final (folha parada) e as poses da entrada, uma para cada quadro da animação.
export const LEAF_REST: LeafPose = { bend: 13, wave: 3, curl: 0.08 };
export const LEAF_FRAMES = [0, 0.12, 0.26, 0.4, 0.54, 0.68, 0.8, 0.9, 1];
export const LEAF_POSES: LeafPose[] = [
  { bend: -6, wave: -5, curl: 0.6 },
  { bend: 22, wave: 7, curl: -0.35 },
  { bend: -4, wave: -8, curl: 0.5 },
  { bend: 24, wave: 6, curl: -0.25 },
  { bend: 4, wave: -6, curl: 0.4 },
  { bend: 22, wave: 5, curl: -0.1 },
  { bend: 8, wave: -2, curl: 0.22 },
  { bend: 14, wave: 3.5, curl: 0.04 },
  LEAF_REST,
];
// Trajetória: nasce pequena lá no fundo, vem em curvas como numa estrada, passa pela
// lateral, sobe no ar e pousa no lugar. Os valores estão no espaço do logo (790x220).
export const LEAF_PATH = {
  x: [250, 110, 250, 60, -120, -50, 30, 6, 0],
  y: [-74, -44, -14, 16, 30, -66, -34, 4, 0],
  scale: [0.14, 0.26, 0.4, 0.58, 0.82, 1.05, 1.02, 1, 1],
  squash: [0.45, 1, 0.55, 1, 0.72, 1, 0.9, 1, 1],
  rotate: ["22deg", "-26deg", "22deg", "-20deg", "-8deg", "14deg", "-6deg", "2deg", "0deg"],
};

// Pose num ponto da entrada (0 a 1), interpolando entre os quadros.
export function leafPoseAt(value: number): LeafPose {
  const v = Math.max(0, Math.min(1, value));
  let i = 0;
  while (i < LEAF_FRAMES.length - 2 && v > LEAF_FRAMES[i + 1]) i++;
  const a = LEAF_POSES[i], b = LEAF_POSES[i + 1];
  const k = (v - LEAF_FRAMES[i]) / (LEAF_FRAMES[i + 1] - LEAF_FRAMES[i] || 1);
  return { bend: a.bend + (b.bend - a.bend) * k, wave: a.wave + (b.wave - a.wave) * k, curl: a.curl + (b.curl - a.curl) * k };
}
