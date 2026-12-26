// 每一根尖刺站在哪：先按黄金角一圈一圈排成一朵花，后来全部挤进字的笔画里，贴着笔画的边排成行。
import { random } from "../../code/motion.js";
import { CENTER } from "./camera.js";
import { MAP } from "./glyphs.js";

/** 高度图上的一点，在液面上的坐标。 */
const world = (x, y) => [x + MAP.x - CENTER[0], CENTER[1] - y - MAP.y];

/** 花里第 i 根离花心 PETAL·√i。 */
const PETAL = 33;
/** 离笔画的边多远才长刺：外面一圈留给光滑的斜面。 */
const INSET = 9;
/** 每隔几个点看一眼高度图。 */
const STEP = 2;

/** 笔画里能长刺的点。笔画太细时离边近一点也算，给回用的是多远。 */
function ground({ edge }, enough) {
  const { w, h } = MAP;
  for (let inset = INSET; ; inset *= 0.7) {
    const xs = [],
      ys = [];
    for (let y = 0; y < h; y += STEP)
      for (let x = 0; x < w; x += STEP)
        if (edge[y * w + x] > inset) {
          xs.push(x);
          ys.push(y);
        }
    if (xs.length >= enough || inset < 0.5) return { xs, ys, inset };
  }
}
/** 在笔画里撒 count 个点，再反复挪到各自那块地盘的正中（劳埃德松弛），自然排得又匀又贴边。没有字就没有。 */
function settle(glyphs, count) {
  const { edge } = glyphs,
    { w, h } = MAP,
    { xs, ys, inset } = ground(glyphs, count * 4),
    n = xs.length;
  if (!n) return null;
  const size = Math.sqrt((n * STEP * STEP) / count) * 1.15,
    columns = Math.ceil(w / size) + 1,
    rows = Math.ceil(h / size) + 1;
  const roll = random(12),
    px = new Float32Array(count),
    py = new Float32Array(count),
    owner = new Int32Array(n),
    area = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const k = Math.floor(((i + roll()) / count) * n);
    px[i] = xs[k];
    py[i] = ys[k] + (roll() - 0.5) * size;
  }
  for (let round = 0; round < 26; round++) {
    const head = new Int32Array(columns * rows).fill(-1),
      next = new Int32Array(count);
    for (let i = 0; i < count; i++) {
      const c =
        Math.min(Math.max(Math.floor(py[i] / size), 0), rows - 1) * columns +
        Math.min(Math.max(Math.floor(px[i] / size), 0), columns - 1);
      next[i] = head[c];
      head[c] = i;
    }
    const sx = new Float64Array(count),
      sy = new Float64Array(count);
    area.fill(0);
    for (let k = 0; k < n; k++) {
      const x = xs[k],
        y = ys[k],
        cx = Math.floor(x / size),
        cy = Math.floor(y / size);
      let best = 1e9,
        who = -1;
      for (let reach = 1; who < 0 && reach < 5; reach++)
        for (let v = Math.max(cy - reach, 0); v <= Math.min(cy + reach, rows - 1); v++)
          for (let u = Math.max(cx - reach, 0); u <= Math.min(cx + reach, columns - 1); u++)
            for (let i = head[v * columns + u]; i >= 0; i = next[i]) {
              const d = (px[i] - x) ** 2 + (py[i] - y) ** 2;
              if (d < best) {
                best = d;
                who = i;
              }
            }
      owner[k] = who;
      if (who >= 0) {
        sx[who] += x;
        sy[who] += y;
        area[who]++;
      }
    }
    for (let i = 0; i < count; i++)
      if (area[i]) {
        px[i] = sx[i] / area[i];
        py[i] = sy[i] / area[i];
      } else {
        const k = Math.floor(roll() * n);
        px[i] = xs[k];
        py[i] = ys[k];
      }
  }
  // 地盘跨着两笔的，挪回自己那一笔上
  const near = new Float32Array(count).fill(1e9),
    qx = px.slice(),
    qy = py.slice();
  for (let k = 0; k < n; k++) {
    const i = owner[k];
    if (i < 0) continue;
    const d = (px[i] - xs[k]) ** 2 + (py[i] - ys[k]) ** 2;
    if (d < near[i]) {
      near[i] = d;
      qx[i] = xs[k];
      qy[i] = ys[k];
    }
  }
  return Array.from({ length: count }, (_, i) => {
    const far = near[i] > 9,
      x = far ? qx[i] : px[i],
      y = far ? qy[i] : py[i];
    return {
      at: world(x, y),
      radius: Math.sqrt((Math.max(area[i], 4) * STEP * STEP) / Math.PI),
      deep: (edge[Math.round(y) * w + Math.round(x)] * INSET) / inset,
    };
  });
}

/** 两堆一样多的点一一配对，谁都不用走远：先按 x 切成竖条，每条里再按 y 排。 */
function pair(from, to) {
  const strips = Math.round(Math.sqrt(from.length)),
    out = [];
  const cut = (all) => {
    const s = all.toSorted((a, b) => a.at[0] - b.at[0]),
      per = Math.ceil(s.length / strips);
    return Array.from({ length: strips }, (_, i) =>
      s.slice(i * per, (i + 1) * per).toSorted((a, b) => a.at[1] - b.at[1]),
    );
  };
  const a = cut(from),
    b = cut(to);
  a.forEach((strip, i) => strip.forEach((p, k) => out.push([p, b[i][k]])));
  return out;
}

/** 平常六个字的一整块：正中 x、y，半宽，半高。着色器里按它分哪根刺在外圈。 */
export const USUAL = [-24, 0, 424, 428];

/** 每根刺几个数。 */
export const NUMBERS = 9;
/**
 * 每根刺：花里的位置、字里的位置、字里的半径、那里离笔画的边多远、随机数、
 * 要挪多少才是平常那么大的一整块字里的位置。
 * 没有字的时候，刺在原地沉下去。
 */
export function spikes(glyphs, count) {
  const roll = random(5),
    golden = Math.PI * (3 - Math.sqrt(5)),
    flower = [];
  for (let i = 0; i < count; i++) {
    const r = PETAL * Math.sqrt(i + 0.35),
      a = i * golden;
    flower.push({ at: [r * Math.cos(a), r * Math.sin(a)] });
  }
  const words = settle(glyphs, count),
    block = glyphs.block ?? USUAL,
    pairs = words
      ? pair(flower, words)
      : flower.map((each) => [each, { at: each.at, radius: 0, deep: 0 }]);
  const shift = (at) =>
    at.map((v, k) => (v - block[k]) * (USUAL[k + 2] / block[k + 2]) + USUAL[k] - v);
  const rows = pairs.map(([a, b]) => [...a.at, ...b.at, b.radius, b.deep, roll(), ...shift(b.at)]);
  // 离镜头近的先画：多半挡在后面的前头，省得重复算光
  rows.sort((a, b) => a[1] - b[1]);
  return new Float32Array(rows.flat());
}

/** 一根刺的网格：一圈一圈，越靠近尖越密。每个顶点是离轴的平面位置（长度 0 到 1）。 */
export function cone(rings, sides) {
  const points = [],
    faces = [];
  for (let k = 0; k <= rings; k++)
    for (let s = 0; s < sides; s++) {
      const a = ((s + (k & 1) / 2) / sides) * Math.PI * 2,
        r = (k / rings) ** 1.7;
      points.push(Math.cos(a) * r, Math.sin(a) * r);
    }
  for (let k = 0; k < rings; k++)
    for (let s = 0; s < sides; s++) {
      const a = k * sides + s,
        b = k * sides + ((s + 1) % sides);
      faces.push(a, a + sides, b + sides, a, b + sides, b);
    }
  return { points: new Float32Array(points), faces: new Uint16Array(faces) };
}
