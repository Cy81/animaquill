// 捏泥的工具：把放样、火焰片、管子、团块攒成一张网格。龙的每一“件”都从这里出来。
// 每个顶点除了位置、法线、颜色，还带着：
//   line  离这一件上的亮线有多远（头长的单位），着色器在它小于线宽的地方画荧光绿线，放多大都是利的
//   misc  [jaw 跟着下巴转多少, flow 飘多少, phase 飘的相位, ao 遮暗（1 全亮）]
//   kind  [bone 骨头编号, seed 这一件的随机数, gloss 湿亮, heat 着火时多亮]
import * as THREE from "three";

export const lerp = (a, b, k) => a + (b - a) * k;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => {
  const k = clamp((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a) => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
/** 颜色都在线性空间里算。 */
export const rgb = (hex) => new THREE.Color(hex).toArray();
/** 固定的“随机数”。 */
export const hash = (n) => {
  const x = Math.sin(n * 127.1 + 3.7) * 43758.5453;
  return x - Math.floor(x);
};
/** 过几个点的一条滑顺的线，u 从 0 到 1。 */
export function curve(points) {
  const n = points.length - 1;
  return (u) => {
    const x = clamp(u) * n,
      i = Math.min(n - 1, Math.floor(x)),
      f = x - i,
      p = (k) => points[clamp(k, 0, n)];
    const [a, b, c, d] = [
      i === 0 ? add(p(0), sub(p(0), p(1))) : p(i - 1),
      p(i),
      p(i + 1),
      i === n - 1 ? add(p(n), sub(p(n), p(n - 1))) : p(i + 2),
    ];
    return [0, 1, 2].map(
      (k) =>
        0.5 *
        (2 * b[k] +
          (c[k] - a[k]) * f +
          (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f +
          (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f),
    );
  };
}
/** 几个 [x, 值] 之间滑过去。 */
export const track = (keys) => (x) => {
  if (x <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++)
    if (x <= keys[i][0])
      return lerp(keys[i - 1][1], keys[i][1], smooth(keys[i - 1][0], keys[i][0], x));
  return keys.at(-1)[1];
};

/* ---------- 距离函数，只用来把大块的形状捏在一起 ---------- */
export const ball = (p, c, r) => {
  const q = [(p[0] - c[0]) / r[0], (p[1] - c[1]) / r[1], (p[2] - c[2]) / r[2]],
    k0 = len(q),
    k1 = Math.hypot(q[0] / r[0], q[1] / r[1], q[2] / r[2]);
  return k1 < 1e-6 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
};
export const box = (p, c, h, r) => {
  const q = [
    Math.abs(p[0] - c[0]) - h[0] + r,
    Math.abs(p[1] - c[1]) - h[1] + r,
    Math.abs(p[2] - c[2]) - h[2] + r,
  ];
  return (
    Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0), Math.max(q[2], 0)) +
    Math.min(Math.max(...q), 0) -
    r
  );
};
export const stick = (p, a, b, ra, rb = ra) => {
  const pa = sub(p, a),
    ba = sub(b, a),
    h = clamp(dot(pa, ba) / dot(ba, ba));
  return len(sub(pa, [ba[0] * h, ba[1] * h, ba[2] * h])) - lerp(ra, rb, h);
};
/** 圆滑地并在一起；挖掉用 -join(-a, b, k)。 */
export const join = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
/** 从里面的一点往外走，走到表面停下，还你走了多远。 */
export function reach(sdf, from, dir, far = 1.2) {
  let t = 0;
  for (let i = 0; i < 40; i++) {
    const d = -sdf([from[0] + dir[0] * t, from[1] + dir[1] * t, from[2] + dir[2] * t]);
    if (d < 0.0006) break;
    t += d * 0.95;
    if (t > far) return far;
  }
  return t;
}

export class Clay {
  constructor() {
    Object.assign(this, {
      pos: [],
      nor: [],
      col: [],
      line: [],
      misc: [],
      kind: [],
      index: [],
      parts: 0,
    });
  }
  /**
   * 一张 nu × nv 的网：at(u, v) 还 { p, c, line, jaw, flow, phase, ao, gloss }，v 方向首尾相接就写 loop。
   * more 是整件都一样的那几样。flip 翻面。
   */
  grid(
    nu,
    nv,
    at,
    {
      loop = false,
      flip = false,
      bone = 0,
      jaw = 0,
      flow = 0,
      phase = 0,
      ao = 1,
      gloss = 0,
      heat = 0.5,
      color = [1, 1, 1],
      seed = hash(++this.parts),
    } = {},
  ) {
    const start = this.pos.length / 3,
      wide = nv + 1,
      n = new Float64Array((nu + 1) * wide * 3),
      P = [];
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv; j++) {
        const a = at(i / nu, j / nv);
        P.push(a.p);
        this.pos.push(...a.p);
        this.col.push(...(a.c ?? color));
        this.line.push(a.line ?? 9);
        this.misc.push(a.jaw ?? jaw, a.flow ?? flow, a.phase ?? phase, a.ao ?? ao);
        this.kind.push(bone, seed, a.gloss ?? gloss, a.heat ?? heat);
      }
    const face = (a, b, c) => {
      const [pa, pb, pc] = [P[a], P[b], P[c]],
        m = cross(sub(pb, pa), sub(pc, pa));
      if (len(m) < 1e-12) return;
      for (const k of [a, b, c]) for (let x = 0; x < 3; x++) n[k * 3 + x] += m[x];
      this.index.push(start + a, start + b, start + c);
    };
    for (let i = 0; i < nu; i++)
      for (let j = 0; j < nv; j++) {
        const a = i * wide + j,
          b = a + 1,
          c = a + wide,
          d = c + 1;
        if (flip) {
          face(a, b, c);
          face(b, d, c);
        } else {
          face(a, c, b);
          face(b, c, d);
        }
      }
    // 接缝和收口的地方，法线合成一个
    const weld = (list) => {
      const s = [0, 0, 0];
      for (const k of list) for (let x = 0; x < 3; x++) s[x] += n[k * 3 + x];
      for (const k of list) for (let x = 0; x < 3; x++) n[k * 3 + x] = s[x];
    };
    if (loop) for (let i = 0; i <= nu; i++) weld([i * wide, i * wide + nv]);
    for (const i of [0, nu]) {
      const row = Array.from({ length: wide }, (_, j) => i * wide + j);
      if (row.every((k) => len(sub(P[k], P[row[0]])) < 1e-5)) weld(row);
    }
    for (let k = 0; k < n.length; k += 3) this.nor.push(...unit([n[k], n[k + 1], n[k + 2]]));
    return this;
  }
  /**
   * 一片火焰：沿 path 走，扁的，中间鼓，尖收成一个尖。face 是它大面朝哪边（会自动和走向垂直）。
   * 鬃、眉、胡须、耳朵、尾梢都是它。colors 从根到尖。line 画两条勾边。
   */
  blade({
    path,
    wide,
    thick = wide * 0.35,
    face = [0, 0, 1],
    colors,
    root = 0.6,
    belly = 0.32,
    sharp = 1,
    nu = 18,
    nv = 12,
    edge = 0.16,
    rootShade = 0.35,
    flow = 1,
    flowFrom = 0,
    ...more
  }) {
    const at = typeof path === "function" ? path : curve(path);
    return this.grid(
      nu,
      nv,
      (uu, v) => {
        const u = 1 - (1 - uu) ** 1.15,
          c = at(u),
          t = unit(sub(at(Math.min(1, u + 0.02)), at(Math.max(0, u - 0.02))));
        const side = unit(cross(face, t)),
          up = unit(cross(t, side));
        const w =
            wide *
            (u < belly
              ? lerp(root, 1, Math.sin(((u / belly) * Math.PI) / 2))
              : Math.max(0, 1 - ((u - belly) / (1 - belly)) ** (1.25 * sharp)) ** 0.85),
          a = v * Math.PI * 2,
          x = Math.cos(a),
          y = Math.sin(a),
          h = thick * (w / wide) ** 0.8 * Math.sign(y) * Math.abs(y) ** 1.2;
        const k = u * (colors.length - 1),
          i = Math.min(colors.length - 2, Math.floor(k));
        return {
          p: add(add(c, side, w * x), up, h),
          c: colors.length === 1 ? colors[0] : mix3(colors[i], colors[i + 1], k - i),
          line: edge
            ? Math.abs(Math.abs(x) * w - w * (1 - edge * 2.2)) +
              (y < 0 ? 9 : 0) +
              (u > 0.93 ? (u - 0.93) * 0.4 : 0)
            : 9,
          flow: flow * Math.max(0, u - flowFrom) ** 1.4,
          ao: lerp(rootShade, 1, smooth(0, 0.45, u)),
        };
      },
      { loop: true, ...more },
    );
  }
  /** 一根管子，粗细随 u 变。ring 给年轮：每隔多少一圈暗线。 */
  tube({
    path,
    radius,
    colors,
    nu = 28,
    nv = 12,
    squash = 1,
    face = [0, 0, 1],
    paint,
    flow = 0,
    ...more
  }) {
    const at = typeof path === "function" ? path : curve(path);
    return this.grid(
      nu,
      nv,
      (u, v) => {
        const c = at(u),
          t = unit(sub(at(Math.min(1, u + 0.01)), at(Math.max(0, u - 0.01)))),
          side = unit(cross(face, t)),
          up = unit(cross(t, side)),
          r = typeof radius === "function" ? radius(u) : radius,
          a = v * Math.PI * 2;
        const k = u * (colors.length - 1),
          i = Math.min(colors.length - 2, Math.floor(k));
        return {
          p: add(add(c, side, Math.cos(a) * r), up, Math.sin(a) * r * squash),
          c: colors.length === 1 ? colors[0] : mix3(colors[i], colors[i + 1], k - i),
          flow: flow * u ** 1.3,
          ...paint?.(u, a),
        };
      },
      { loop: true, ...more },
    );
  }
  /** 一团：从 center 往四面八方量距离函数的表面。pole 是两极朝哪。 */
  blob(center, sdf, { nu = 28, nv = 40, pole = [0, 1, 0], paint, ...more }) {
    const z = unit(pole),
      x = unit(cross(Math.abs(z[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], z)),
      y = cross(z, x);
    return this.grid(
      nu,
      nv,
      (u, v) => {
        const a = u * Math.PI,
          b = v * Math.PI * 2,
          s = Math.sin(a),
          d = add(
            add([z[0] * Math.cos(a), z[1] * Math.cos(a), z[2] * Math.cos(a)], x, s * Math.cos(b)),
            y,
            s * Math.sin(b),
          ),
          p = add(center, d, reach(sdf, center, d));
        return { p, ...paint?.(p, d) };
      },
      { loop: true, ...more },
    );
  }
  /** 左右各来一份：make(s, bone) 里 s 是 -1（画面里的左）和 1。 */
  both(make) {
    for (const s of [-1, 1]) make(s, s < 0 ? 0 : 1);
    return this;
  }
  /** 离这些球近的地方压暗一点：件和件挨着的缝里才有分量。balls 是 [[圆心, 半径], …]。 */
  shade(balls, k = 0.55) {
    for (let i = 0; i < this.pos.length / 3; i++) {
      const p = [this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]],
        n = [this.nor[i * 3], this.nor[i * 3 + 1], this.nor[i * 3 + 2]];
      let open = 1;
      for (const [c, r] of balls) {
        const d = sub(c, p),
          l = len(d);
        if (l < r * 0.9 || l > r * 3) continue;
        open *= 1 - k * Math.max(0, dot(n, d) / l) * ((r * r) / (l * l));
      }
      this.misc[i * 4 + 3] *= open;
    }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry(),
      put = (name, list, size) =>
        g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
    put("position", this.pos, 3);
    put("normal", this.nor, 3);
    put("tint", this.col, 3);
    put("line", this.line, 1);
    put("misc", this.misc, 4);
    put("kind", this.kind, 4);
    g.setIndex(this.index);
    return g;
  }
}
