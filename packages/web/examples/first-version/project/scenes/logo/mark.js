// 标的形状：从 code/logo.js 的一笔算出轮廓、距离场（影子、日冕、光柱都查它）、挤出来的立体。
import * as THREE from "three";
import { LOGO } from "../../code/logo.js";

/** 轮廓的点，24 格，原点在正中，y 朝上，逆时针。 */
export const OUTLINE = (() => {
  const words = LOGO.match(/[MCLZ]|-?[\d.]+/g),
    pts = [];
  let at = [0, 0],
    cmd = "",
    i = 0;
  while (i < words.length) {
    if (/[MCLZ]/.test(words[i])) {
      cmd = words[i++];
      if (cmd === "Z") break;
    }
    const take = (k) => words.slice(i, (i += k)).map(Number);
    if (cmd === "C") {
      const [a, b, c, d, e, f] = take(6),
        [p, q] = at;
      for (let k = 1; k <= 28; k++) {
        const u = k / 28,
          v = 1 - u;
        pts.push([
          v ** 3 * p + 3 * v * v * u * a + 3 * v * u * u * c + u ** 3 * e,
          v ** 3 * q + 3 * v * v * u * b + 3 * v * u * u * d + u ** 3 * f,
        ]);
      }
      at = [e, f];
    } else {
      at = take(2);
      pts.push(at);
    }
  }
  const out = pts
    .map(([x, y]) => [x - 12, 12 - y])
    .filter((p, k, all) => {
      const q = all[(k + 1) % all.length];
      return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-4;
    });
  const area = out.reduce((s, p, k) => {
    const q = out[(k + 1) % out.length];
    return s + p[0] * q[1] - q[0] * p[1];
  }, 0);
  return area < 0 ? out.toReversed() : out;
})();

/** 有正负的距离场，单位是格，盖住 -24…24。给回贴图，和在脚本里查它的函数。 */
export function createField(size = 256) {
  const data = new Float32Array(size * size),
    P = OUTLINE,
    n = P.length;
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = ((i + 0.5) / size) * 48 - 24,
        y = ((j + 0.5) / size) * 48 - 24;
      let best = 1e9,
        inside = false;
      for (let k = 0, m = n - 1; k < n; m = k++) {
        const [ax, ay] = P[m],
          [bx, by] = P[k],
          ex = bx - ax,
          ey = by - ay,
          wx = x - ax,
          wy = y - ay;
        const h = Math.min(1, Math.max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey))),
          dx = wx - ex * h,
          dy = wy - ey * h;
        best = Math.min(best, dx * dx + dy * dy);
        if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
      }
      data[j * size + i] = Math.sqrt(best) * (inside ? -1 : 1);
    }
  const half = new Uint16Array(data.length);
  for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(data[i]);
  const map = new THREE.DataTexture(half, size, size, THREE.RedFormat, THREE.HalfFloatType);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const cell = (v) => Math.min(Math.max(Math.round(((v + 24) / 48) * size - 0.5), 0), size - 1);
  return { map, at: (x, y) => data[cell(y) * size + cell(x)] };
}

/**
 * 挤出来的立体。边上倒了圆角：bevel 是圆角多大（格），steps 是分几段。
 * position 的 xy 是格子里的位置，z 是 ±1（前后面）。own 的 xy 是轮廓往外的方向，z 是朝正面还是朝侧面
 * （0 到 π/2），w 是比正面低多少格；法线在着色器里从它们算，圆角才是真圆的。
 */
export function createSolid(bevel = 0.34, steps = 5) {
  const P = OUTLINE,
    n = P.length;
  const N = P.map((p, i) => {
    const a = P[(i + n - 1) % n],
      b = P[(i + 1) % n];
    const one = [p[1] - a[1], a[0] - p[0]],
      two = [b[1] - p[1], p[0] - b[0]],
      l1 = Math.hypot(...one),
      l2 = Math.hypot(...two);
    const m = [one[0] / l1 + two[0] / l2, one[1] / l1 + two[1] / l2],
      l = Math.hypot(...m) || 1,
      unit = [m[0] / l, m[1] / l];
    const cos = (unit[0] * one[0] + unit[1] * one[1]) / l1;
    return { unit, reach: Math.min(1 / Math.max(cos, 0.3), 1.6) };
  });
  const pos = [],
    own = [],
    index = [];
  const rings = [];
  for (const side of [1, -1])
    for (let k = 0; k <= steps; k++) {
      const a = (((side > 0 ? k : steps - k) / steps) * Math.PI) / 2,
        inset = bevel * (1 - Math.sin(a)),
        drop = bevel * (1 - Math.cos(a));
      rings.push(pos.length / 3);
      P.forEach((p, i) => {
        const { unit, reach } = N[i];
        pos.push(p[0] - unit[0] * inset * reach, p[1] - unit[1] * inset * reach, side);
        own.push(unit[0], unit[1], a, drop);
      });
    }
  for (let r = 0; r + 1 < rings.length; r++)
    for (let i = 0; i < n; i++) {
      const a = rings[r] + i,
        b = rings[r] + ((i + 1) % n),
        c = rings[r + 1] + i,
        d = rings[r + 1] + ((i + 1) % n);
      index.push(a, c, b, b, c, d);
    }
  // 前后两个面
  for (const [side, ring] of [
    [1, rings[0]],
    [-1, rings.at(-1)],
  ]) {
    const flat = P.map((_, i) => new THREE.Vector2(pos[(ring + i) * 3], pos[(ring + i) * 3 + 1])),
      base = pos.length / 3;
    flat.forEach((p) => {
      pos.push(p.x, p.y, side);
      own.push(0, 0, 0, 0);
    });
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(flat, []))
      index.push(base + a, ...(side > 0 ? [base + b, base + c] : [base + c, base + b]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("own", new THREE.Float32BufferAttribute(own, 4));
  g.setIndex(index);
  return g;
}
