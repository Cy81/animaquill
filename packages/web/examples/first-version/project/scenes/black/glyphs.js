// 把字变成水银一样鼓起来的高度图：在笔画里面解泊松方程（∇²φ = −1，边上是 0），√(2φ) 正好是圆润的鼓面，笔画交叉的地方自然更高。
import { clamp } from "../../code/motion.js";
import { CENTER } from "./camera.js";
import { layout } from "../../code/ink/layout.js";

/** 高度图盖住液面的哪一块（按从正上方往下看的画面算）。 */
export const MAP = { x: 0, y: 350, w: 1080, h: 1020 };
/** 笔画最高鼓到多少。笔画粗的字超过了，就把顶压平。 */
export const TOP = 52;
/** 笔画边上糊开多少：角变圆，像液体自己收住的。字小于 SMALL 时跟着少糊。 */
const [ROUND, SMALL] = [2.4, 190];

/** 字排在画面的这一块里（按正上方往下看算）。镜头斜着看会压扁一点，所以比画面上看到的高。 */
const ROOM = { x: 92, y: 432, w: 847, h: 856 };

/** 每个像素被字盖住多少，0 到 1。 */
function drawWords(cells) {
  const canvas = new OffscreenCanvas(MAP.w, MAP.h),
    g = canvas.getContext("2d", { willReadFrequently: true });
  for (const { text, font, left, top, w, h, cell } of cells) {
    g.font = font;
    g.setTransform(cell.w / w, 0, 0, cell.h / h, cell.x - MAP.x, cell.y - MAP.y);
    g.fillText(text, left, top);
  }
  const rgba = g.getImageData(0, 0, MAP.w, MAP.h).data,
    mask = new Float32Array(MAP.w * MAP.h);
  for (let i = 0; i < mask.length; i++) mask[i] = rgba[i * 4 + 3] / 255;
  return mask;
}

/** 缩成一半大。 */
const halve = (src, w, h) => {
  const W = w >> 1,
    H = h >> 1,
    out = new Float32Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * 2 * w + x * 2;
      out[y * W + x] = (src[i] + src[i + 1] + src[i + w] + src[i + w + 1]) / 4;
    }
  return out;
};
/** 从粗到细解，每一层拿上一层的结果起步，几十遍就收敛。 */
function solve(mask, w, h, depth) {
  const phi = new Float32Array(w * h);
  if (depth > 0) {
    const W = w >> 1,
      H = h >> 1,
      coarse = solve(halve(mask, w, h), W, H, depth - 1);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const u = Math.min(Math.max(x / 2 - 0.25, 0), W - 1.001),
          v = Math.min(Math.max(y / 2 - 0.25, 0), H - 1.001),
          a = u | 0,
          b = v | 0,
          p = u - a,
          q = v - b,
          i = b * W + a;
        phi[y * w + x] =
          4 *
          ((coarse[i] * (1 - p) + coarse[i + 1] * p) * (1 - q) +
            (coarse[i + W] * (1 - p) + coarse[i + W + 1] * p) * q);
      }
  }
  const omega = depth > 0 ? 1.5 : 1.85;
  for (let n = depth > 0 ? 14 : 160; n--;)
    for (let y = 1; y < h - 1; y++)
      for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
        // 边上的像素按盖住多少算，轮廓就没有锯齿
        const inside = clamp((mask[i] - 0.3) / 0.4);
        if (!inside) phi[i] = 0;
        else
          phi[i] +=
            omega *
            ((inside * (phi[i - 1] + phi[i + 1] + phi[i - w] + phi[i + w] + 1)) / 4 - phi[i]);
      }
  return phi;
}
/** 三遍方框模糊，约等于高斯。 */
function blur(src, w, h, sigma) {
  const r = Math.max(1, Math.round(Math.sqrt(4 * sigma * sigma + 1) / 2 - 0.5)),
    k = 1 / (2 * r + 1);
  let a = Float32Array.from(src),
    b = new Float32Array(src.length);
  for (let n = 0; n < 3; n++) {
    for (const [count, length, step, line] of [
      [h, w, 1, w],
      [w, h, w, 1],
    ]) {
      for (let c = 0; c < count; c++) {
        const o = c * line;
        let sum = 0;
        for (let i = -r; i <= r; i++) sum += a[o + Math.min(Math.max(i, 0), length - 1) * step];
        for (let i = 0; i < length; i++) {
          b[o + i * step] = sum * k;
          sum += a[o + Math.min(i + r + 1, length - 1) * step] - a[o + Math.max(i - r, 0) * step];
        }
      }
      [a, b] = [b, a];
    }
  }
  return a;
}

/** 每个像素离最近的 on 有多远（平方）：一行一行、再一列一列求抛物线的下包络。 */
function distance(on, w, h) {
  const FAR = 1e9,
    d = Float64Array.from(on, (v) => (v ? 0 : FAR)),
    most = Math.max(w, h),
    f = new Float64Array(most),
    v = new Int32Array(most),
    z = new Float64Array(most + 1);
  for (const [lines, length, line, step] of [
    [w, h, 1, w],
    [h, w, w, 1],
  ])
    for (let c = 0; c < lines; c++) {
      const o = c * line;
      let k = 0;
      v[0] = 0;
      z[0] = -FAR;
      z[1] = FAR;
      for (let i = 0; i < length; i++) f[i] = d[o + i * step];
      for (let q = 1; q < length; q++) {
        let s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * (q - v[k]));
        while (s <= z[k]) {
          k--;
          s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * (q - v[k]));
        }
        v[++k] = q;
        z[k] = s;
        z[k + 1] = FAR;
      }
      for (let q = 0, i = 0; q < length; q++) {
        while (z[i + 1] < q) i++;
        d[o + q * step] = (q - v[i]) ** 2 + f[v[i]];
      }
    }
  return d;
}

/** 顶高过 TOP 的压平：边上的坡还是原来的，越往里压得越多。 */
function flatten(dome) {
  const top = dome.reduce((a, b) => Math.max(a, b), 0);
  if (top <= TOP) return dome;
  // 找一个弯法，让最高的地方正好是 TOP
  let [low, high] = [TOP, TOP * 1000];
  for (let i = 0; i < 40; i++) {
    const bend = (low + high) / 2;
    if (bend * (1 - Math.exp(-top / bend)) > TOP) high = bend;
    else low = bend;
  }
  return dome.map((v) => low * (1 - Math.exp(-v / low)));
}

/**
 * data 是交错的四路：鼓面的高度（像素）、它往右和往下的坡度、离笔画的边多远（里面是正的，外面是负的）。
 * edge 单给最后一路，block 是整块字在液面上占哪里：正中 x、y，半宽，半高（没有字就没有）。字体要先到齐。
 */
export function glyphMap(text) {
  const { w, h } = MAP,
    { cells, block } = layout(text, ROOM),
    small = cells.reduce((least, { cell }) => Math.min(least, cell.h), SMALL),
    mask = blur(drawWords(cells), w, h, (ROUND * small) / SMALL), // 先糊再按一半切开
    phi = solve(mask, w, h, 2);
  const dome = flatten(
    blur(
      phi.map((v) => Math.sqrt(2 * Math.max(v, 0))),
      w,
      h,
      1.6,
    ),
  );
  const inside = distance(
      mask.map((v) => v < 0.5),
      w,
      h,
    ),
    outside = distance(
      mask.map((v) => v >= 0.5),
      w,
      h,
    );
  const edge = blur(
    inside.map((v, i) => Math.sqrt(v) - Math.sqrt(outside[i])),
    w,
    h,
    1,
  );
  const data = new Float32Array(w * h * 4);
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      const side = !x || !y || x === w - 1 || y === h - 1;
      data[i * 4] = dome[i];
      data[i * 4 + 1] = side ? 0 : (dome[i + 1] - dome[i - 1]) / 2;
      data[i * 4 + 2] = side ? 0 : (dome[i + w] - dome[i - w]) / 2;
      data[i * 4 + 3] = edge[i];
    }
  // 往外让半个像素
  const onPool = block && [
    block.x + block.w / 2 + 0.5 - CENTER[0],
    CENTER[1] - block.y - block.h / 2,
    block.w / 2 + 0.5,
    block.h / 2,
  ];
  return { data, edge, block: onPool };
}
