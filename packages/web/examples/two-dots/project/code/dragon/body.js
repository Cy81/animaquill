// 身子：沿中线的一根管子，外面一片片有厚度的鳞、肚子一节节横甲、背上一排火焰鬃，加四条短腿和一团尾梢。
// 鳞、甲、鬃都是“一片的形状 × 很多份”，每份只记四个数（inst：在中线的哪里、绕到哪边、半长、半宽），弯曲全在着色器里算。
import * as THREE from "three";
import { Clay, ball, hash, lerp, mix3, smooth, track } from "./clay.js";
import { TINT as C } from "./head.js";

/** 身子在 u 处有多粗（半径，头是 1 倍大时）。 */
export const radius = track([
  [0, 0.165],
  [0.08, 0.185],
  [0.25, 0.222],
  [0.5, 0.21],
  [0.8, 0.12],
  [0.97, 0.035],
  [1, 0.02],
]);
export const LEGS = [0.17, 0.56];

const instanced = (geometry, list) => {
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(geometry.index);
  for (const [name, a] of Object.entries(geometry.attributes)) g.setAttribute(name, a);
  g.setAttribute("inst", new THREE.InstancedBufferAttribute(new Float32Array(list), 4));
  g.instanceCount = list.length / 4;
  return g;
};
/** 一排排往后排，越细的地方排得越密。step 是一排占半径的多少。 */
function rows(long, scale, step, from = 0, to = 0.985) {
  const out = [];
  for (let u = from; u < to; u += (Math.max(radius(u), 0.03) * scale * step) / long) out.push(u);
  return out;
}

/** 一片：x 从 -1 到 1，y 从根 0 到尖 1，z 是厚。outline(y) 是这里有多宽。 */
function plate(nx, ny, outline, height, color, edge) {
  const clay = new Clay();
  clay.grid(ny, nx, (yy, xx) => {
    const y = yy,
      w = outline(y),
      x = (xx * 2 - 1) * w;
    return { p: [x, y, height(x, y, w)], ...color(x, y, w), line: edge(x, y, w) };
  });
  const g = clay.geometry();
  return g;
}

export function buildScales(long, scale) {
  const round = (y) =>
    y < 0.55 ? lerp(0.86, 1, y / 0.55) : Math.sqrt(Math.max(0, 1 - ((y - 0.55) / 0.45) ** 2));
  const scaleShape = plate(
    8,
    9,
    round,
    (x, y, w) =>
      0.05 +
      0.5 * y ** 1.2 * 0.62 +
      0.24 * (1 - (x / Math.max(w, 0.05)) ** 2) * Math.sin(Math.min(1, y * 1.05) * Math.PI) -
      0.34 * smooth(0.86, 1, y),
    (x, y) => ({
      c: mix3(
        mix3(C.deep, C.teal, smooth(0.08, 0.4, y)),
        mix3(C.jade, C.mint, smooth(0.7, 1, y) * 0.8),
        smooth(0.36, 0.68, y),
      ),
      ao: lerp(0.35, 1, smooth(0.15, 0.6, y)),
      gloss: 0.45,
      heat: 0.3 + 0.6 * y,
    }),
    (x, y, w) => Math.min(y > 0.35 ? Math.max(0, w - Math.abs(x)) : 9, Math.max(0, 1 - y)) * 0.042,
  );
  const list = [],
    around = 11,
    wide = 4.5; // 一圈 11 片，盖住背和两侧 4.5 弧度
  rows(long, scale, 0.4).forEach((u, i) => {
    const r = radius(u) * scale;
    for (let k = 0; k < around; k++) {
      const a = ((k + (i % 2 ? 0.5 : 0) + 0.25) / around - 0.5) * wide;
      list.push(u, a, r * 0.82, (r * wide * 0.56) / around);
    }
  });
  const belly = plate(
    20,
    6,
    () => 1,
    (x, y) =>
      0.01 + 0.13 * Math.sin(Math.min(1, y * 0.62 + 0.12) * Math.PI) - 0.1 * smooth(0.85, 1, y),
    (x, y) => ({
      c: mix3(
        mix3(C.amber, C.gold, smooth(0, 0.4, y)),
        C.ivory,
        smooth(0.3, 0.8, y) * (1 - 0.6 * Math.abs(x) ** 3),
      ),
      ao: lerp(0.4, 1, smooth(0, 0.4, y)),
      gloss: 0.2,
      heat: 0.9,
    }),
    (x, y) => 0.0025 + (1 - y) * 0.05,
  );
  const plates = [];
  for (const u of rows(long, scale, 0.5)) {
    const r = radius(u) * scale;
    plates.push(u, Math.PI, r * 0.6, r * 0.98);
  }
  return { scales: instanced(scaleShape, list), belly: instanced(belly, plates) };
}

export function buildTube() {
  const clay = new Clay();
  clay.grid(200, 20, (u, v) => ({ p: [u, (v * 2 - 1) * Math.PI, 0], c: C.deep, ao: 0.5 }), {});
  return clay.geometry();
}

export function buildMane(long, scale) {
  const clay = new Clay();
  // 一簇三根，大小错开
  for (const [x, k, z, colors] of [
    [0, 1, 0, [C.deep, C.teal, C.jade, C.neon]],
    [0.13, 0.72, 0.25, [C.amber, C.gold, C.neon]],
    [-0.13, 0.72, 0.42, [C.amber, C.gold, C.neon]],
  ])
    clay.blade({
      path: [
        [x * 0.6, 0, z],
        [x, 0.42 * k, z + 0.16 * k],
        [x * 1.5, 0.78 * k, z + 0.62 * k],
        [x * 1.6, 1.02 * k, z + 1.35 * k],
      ],
      wide: 0.23 * k,
      thick: 0.07,
      face: [1, 0, 0],
      colors,
      root: 0.75,
      belly: 0.3,
      flip: true,
      flow: 0.8,
      nu: 12,
      nv: 10,
      heat: 1.1,
      edge: 0.12,
    });
  const list = [];
  rows(long, scale, 0.72, 0.02, 0.97).forEach((u, i) =>
    list.push(u, 0, scale * (0.09 + 0.17 * smooth(1, 0.4, u) * (0.9 + 0.25 * hash(i))), 1),
  );
  return instanced(clay.geometry(), list);
}

/** 一条腿。x 朝身子外面，y 朝背，z 朝头。左边的用镜像。 */
export function buildLeg() {
  const clay = new Clay();
  const skin = () => ({ gloss: 0.3 });
  clay.tube({
    path: [
      [-0.04, 0.03, 0],
      [0.09, -0.03, -0.05],
      [0.16, -0.15, -0.12],
      [0.17, -0.24, -0.14],
    ],
    radius: (u) => lerp(0.135, 0.062, u ** 0.8),
    colors: [C.teal, C.jade, C.jade],
    nu: 22,
    nv: 18,
    flip: true,
    paint: skin,
  });
  clay.tube({
    path: [
      [0.17, -0.215, -0.15],
      [0.175, -0.3, -0.07],
      [0.18, -0.37, 0.02],
      [0.18, -0.4, 0.08],
    ],
    radius: (u) => lerp(0.066, 0.046, u),
    colors: [C.jade, C.jade, C.mint],
    nu: 18,
    nv: 16,
    flip: true,
    paint: skin,
  });
  clay.blob([0.18, -0.405, 0.095], (p) => ball(p, [0.18, -0.405, 0.095], [0.075, 0.045, 0.075]), {
    nu: 16,
    nv: 22,
    color: C.jade,
  });
  for (const [x, z, a] of [
    [-0.05, 0.05, -0.5],
    [0, 0.07, 0],
    [0.05, 0.05, 0.5],
    [0.02, -0.05, 2.9],
  ]) {
    const s = Math.sin(a),
      c = Math.cos(a),
      at = (d, y) => [0.18 + x + s * d, -0.405 + y, 0.095 + z + c * d];
    clay.tube({
      path: [at(-0.02, 0), at(0.05, 0.025), at(0.1, 0.0)],
      radius: (u) => lerp(0.034, 0.03, u),
      colors: [C.jade, C.mint],
      nu: 10,
      nv: 12,
      flip: true,
    });
    clay.tube({
      path: [at(0.085, 0.004), at(0.14, 0.006), at(0.18, -0.03), at(0.195, -0.08)],
      radius: (u) => 0.027 * (1 - u) ** 0.7 + 0.001,
      colors: [C.gold, C.ivory, C.tooth],
      nu: 14,
      nv: 10,
      flip: true,
      gloss: 0.8,
      heat: 1.2,
    });
  }
  // 肘后一撮火
  for (const [y, L, w] of [
    [-0.2, 0.34, 0.05],
    [-0.15, 0.27, 0.042],
    [-0.25, 0.25, 0.04],
  ])
    clay.blade({
      path: [
        [0.17, y, -0.15],
        [0.2, y + 0.02, -0.15 - L * 0.4],
        [0.21, y + 0.08, -0.15 - L * 0.8],
        [0.2, y + 0.16, -0.15 - L],
      ],
      wide: w,
      thick: 0.022,
      face: [1, 0, 0],
      colors: [C.jade, C.neon, C.gold],
      flow: 0.7,
      phase: y * 20,
      flip: true,
      heat: 1.1,
      nu: 14,
      nv: 10,
    });
  return clay.geometry();
}

/** 尾梢：一大团往后烧的火。z 朝尾巴后面，y 朝背。 */
export function buildTail() {
  const clay = new Clay();
  const tufts = [
    [0, 0.95, 0.1, 0],
    [0.34, 0.8, 0.085, 1],
    [-0.34, 0.8, 0.085, 2],
    [0.75, 0.6, 0.07, 3],
    [-0.75, 0.6, 0.07, 4],
    [1.2, 0.4, 0.055, 5],
    [-1.2, 0.4, 0.055, 6],
  ];
  for (const [a, L, w, i] of tufts)
    for (const turn of [0, 1]) {
      const k = turn ? 0.7 : 1,
        s = Math.sin(a) * L * k,
        c = Math.cos(a) * L * k,
        flat = (y, z) => (turn ? [y, 0, z] : [0, y, z]);
      clay.blade({
        path: [flat(0, -0.12), flat(s * 0.45, c * 0.3), flat(s * 0.85, c * 0.65), flat(s * 0.8, c)],
        wide: w * k,
        thick: 0.03,
        face: turn ? [0, 1, 0] : [1, 0, 0],
        colors: turn ? [C.amber, C.gold, C.neon] : [C.jade, C.neon, C.gold],
        flow: 1,
        phase: i * 0.9 + turn,
        flip: true,
        heat: 1.2,
        nu: 18,
        nv: 10,
      });
    }
  return clay.geometry();
}
