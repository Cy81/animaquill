// 引力怎么弯光：一束光从球面出来、掠过去，各走到哪里。画地球和画背景墙都用它。
// 长度用毫米，直径 d 按“周长 ÷ π”算（史瓦西坐标），看上去的大小另用 seen()。

import { WORLD } from "../world.js";

/** 光速，公里每秒，NIST 精确值。 */
export const C = 299792.458;
/** 地球的 GM，米³/秒²（WGS 84 / EGM 用的那个值）。 */
export const GM = 3.986004418e14;
/** 掠过黑洞、刚好没掉进去的那条光线：离中心线 3√3/2 倍黑洞半径。 */
export const EDGE = 1.5 * Math.sqrt(3);
/** 质量是 mass 个地球时，缩到多大（直径，毫米）变成黑洞。地球是 17.74。 */
export const hole = (mass = WORLD.mass) => ((4 * GM * mass) / (C * 1000) ** 2) * 1000;
/** 看上去的大小 ÷ 真的大小。u = 黑洞直径 ÷ 直径。 */
export const seen = (u) => (u < 2 / 3 ? 1 / Math.sqrt(1 - u) : EDGE * u);

// ── 光走的路 ───────────────────────────────────────────────
// 32 点高斯-勒让德
const [GX, GW] = (() => {
  const n = 32,
    x = [],
    w = [];
  for (let i = 0; i < n; i++) {
    let z = Math.cos((Math.PI * (i + 0.75)) / (n + 0.5)),
      p1,
      pp;
    for (let k = 0; k < 40; k++) {
      p1 = 1;
      let p2 = 0;
      for (let j = 0; j < n; j++) {
        const p3 = p2;
        p2 = p1;
        p1 = ((2 * j + 1) * z * p2 - j * p3) / (j + 1);
      }
      pp = (n * (z * p1 - p2)) / (z * z - 1);
      const dz = p1 / pp;
      z -= dz;
      if (Math.abs(dz) < 1e-15) break;
    }
    x.push(z);
    w.push(2 / ((1 - z * z) * pp * pp));
  }
  return [x, w];
})();
const sum = (f, a, b) => {
  let s = 0;
  const c = (a + b) / 2,
    h = (b - a) / 2;
  for (let i = 0; i < 32; i++) s += GW[i] * f(c + h * GX[i]);
  return s * h;
};
/** 从远处平行射来（或射向远处）的光打在球面上，落点离正面中心多少弧度。
 *  beta 是它在看到的圆盘里的位置，0 中心，1 边缘；u 是黑洞直径 ÷ 直径。 */
export function fall(beta, u) {
  if (beta <= 0) return 0;
  const B = Math.min(beta, 1 - 1e-9) * seen(u),
    B2 = B * B; // 碰撞参数 ÷ 球半径
  if (u < 2 / 3) {
    // x = 1 - s²，掠射处的尖点用 sinh 摊开
    const end = Math.max(1e-12, 1 - B2 * (1 - u)),
      k = Math.max(1e-3, B2 * (2 - 3 * u)),
      w = Math.sqrt(end / k),
      top = Math.asinh(1 / w);
    const f = (y) => {
      const s = w * Math.sinh(y),
        s2 = s * s,
        g = end + B2 * s2 * (2 - 3 * u + s2 * (3 * u - 1) - u * s2 * s2);
      return (2 * s * B * w * Math.cosh(y)) / Math.sqrt(Math.max(g, 1e-300));
    };
    return sum(f, 0, top / 2) + sum(f, top / 2, top);
  }
  const x0 = 2 / (3 * u),
    low = Math.max(1e-14, 1 - (B / (EDGE * u)) ** 2),
    w = Math.sqrt(low) / B; // 光子球附近绕很多圈
  const f = (y) => {
    const e = w * Math.sinh(y),
      g = low + B2 * e * e * (1 + u * e);
    return (B * w * Math.cosh(y)) / Math.sqrt(Math.max(g, 1e-300));
  };
  const a = Math.asinh(-x0 / w),
    b = Math.asinh((1 - x0) / w);
  return sum(f, a, a / 2) + sum(f, a / 2, 0) + (b > 0 ? sum(f, 0, b) : 0);
}
/** 没碰到球、从旁边掠过的光一共拐了多少弧度。q = 黑圆边缘 ÷ 离中心线的距离，0 到 1。 */
export function turn(q) {
  if (q <= 0) return 0;
  if (q >= 1) return Infinity;
  const b = EDGE / q,
    P = ((2 * b) / Math.sqrt(3)) * Math.cos(Math.acos(-q) / 3),
    v = 1 / P,
    gap = Math.max(1e-15, 2 - 3 * v);
  const w = Math.sqrt(gap),
    top = Math.asinh(1 / w),
    f = (y) => {
      const s = w * Math.sinh(y),
        x = 1 - s * s;
      return (w * Math.cosh(y)) / Math.sqrt(1 + x - v * (1 + x + x * x));
    };
  return 4 * (sum(f, 0, top / 2) + sum(f, top / 2, top)) - Math.PI;
}
/** turn() 去掉对数尖点剩下的平滑部分，查表用。 */
const smoothTurn = (q) =>
  q >= 1 ? Math.log(216 * (7 - 4 * Math.sqrt(3))) - Math.PI : turn(q) + Math.log(1 - q);

/** 着色器用的三行表，每行 N 个：打在哪、太阳照到哪、旁边的光拐多少。 */
export const N = 1024;
let turns;
export function tables(u) {
  const t = new Float32Array(N * 3),
    H = Math.PI / 2;
  if (u >= 1e-6 && u < 1) {
    // 平滑的那一大段隔四个算一个，三次插值；靠边的那段逐个算
    const one = (i) => {
        const k = i / (N - 1),
          th = H * (1 - (1 - k) ** 2);
        return fall(i === N - 1 ? 1 - 1e-9 : Math.sin(th), u) - th;
      },
      E = 912;
    for (let i = 0; i <= E + 4; i += 4) t[i] = one(i);
    for (let i = E + 1; i < N; i++) if (i > E + 4 || i % 4) t[i] = one(i);
    for (let i = 0; i < E; i += 4) {
      const p0 = i ? t[i - 4] : 2 * t[0] - t[4],
        p1 = t[i],
        p2 = t[i + 4],
        p3 = t[i + 8];
      for (let j = 1; j < 4; j++) {
        const x = j / 4;
        t[i + j] =
          p1 +
          0.5 * x * (p2 - p0 + x * (2 * p0 - 5 * p1 + 4 * p2 - p3 + x * (3 * (p1 - p2) + p3 - p0)));
      }
    }
  }
  // 反查：离“正对太阳的点”γ 的地方，阳光斜成什么样
  const at = (k) => H * (1 - (1 - k) ** 2) + t[Math.round(k * (N - 1))],
    last = at(1);
  let j = 0;
  for (let i = 0; i < N; i++) {
    const g = (Math.PI * i) / (N - 1);
    if (u < 1e-6 || u >= 1) {
      t[N + i] = Math.cos(g);
      continue;
    }
    if (g >= last) {
      t[N + i] = -Math.sin(Math.min(H, g - last));
      continue;
    }
    while (j < N - 2 && at((j + 1) / (N - 1)) < g) j++;
    const a = at(j / (N - 1)),
      b = at((j + 1) / (N - 1)),
      k = (j + Math.min(1, Math.max(0, (g - a) / (b - a || 1)))) / (N - 1),
      s = Math.sin(H * (1 - (1 - k) ** 2)) * seen(u) * Math.sqrt(1 - u);
    t[N + i] = Math.sqrt(Math.max(0, 1 - s * s));
  }
  turns ??= Float32Array.from({ length: N }, (_, i) => smoothTurn(i / (N - 1)));
  t.set(turns, N * 2);
  return t;
}
