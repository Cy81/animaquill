// 把大字变成水银一样鼓起来的高度图：在笔画里面解泊松方程（∇²φ = −1，边上是 0），√(2φ) 就是圆润的鼓面，笔画交叉的地方自然更高。
// 再加一个 BEVEL，边上就不是直上直下的墙，而是一道看得见的斜面。
import { clamp } from "../../code/motion.js";
import { layout, loadFaces } from "../../code/ink/layout.js";

/** 边上的斜面有多宽。 */
const BEVEL = 18;
/** 顶面最高多高。越小顶面越平：平的面才能照出一整道灯，圆的面只会顺着轮廓一圈圈亮。 */
const PLATEAU = 27;
/** 高度图盖住画面的哪一块。 */
export const MAP = { x: 0, y: 432, w: 1080, h: 1184 };
/** 换成别的字时，排在画面的这一块里。 */
const ROOM = { x: 56, y: 526, w: 968, h: 1044 };
/** 自己画的那个“黑”占画面的哪里：[左, 上, 右, 下]。 */
const HEI_BOX = [46, 530, 1034, 1568];
/** 是不是只有一个“黑”：用自己画的，不用字体。 */
const isHei = (text) => text.trim() === "黑";
/** 等大字的字体到齐。 */
export const loadGlyphs = async (text) => {
  if (!isHei(text)) await loadFaces(text);
};

/** 自己画的“黑”，照粗黑体的骨架，横细竖粗。直的几笔是一圈点（[x, y] 直边，[cx, cy, x, y] 弧边），横画的两头收成略尖的水滴头。
 *  六个点是水滴：一个圆沿着弯线扫过去，从尖头长到圆重的尾巴。框里左边是点，细的头挂在上框，像正要滴下来；右边是短撇，头重，细的尾巴甩进中竖。一低一高，都连着框，不成一双眼睛。 */
const HEI = {
  frame: [
    [136, 530],
    [944, 530],
    [926, 986],
    [154, 986],
  ],
  holes: [
    [
      [264, 624],
      [472, 624],
      [472, 890],
      [270, 890],
    ],
    [
      [608, 624],
      [816, 624],
      [810, 890],
      [608, 890],
    ],
  ],
  bars: [
    [
      [474, 940],
      [606, 940],
      [606, 1240],
      [474, 1240],
    ],
    [
      [176, 1020],
      [904, 1020],
      [952, 1032, 962, 1073],
      [952, 1114, 904, 1126],
      [176, 1126],
      [128, 1114, 118, 1073],
      [128, 1032, 176, 1020],
    ],
    [
      [112, 1164],
      [968, 1164],
      [1022, 1178, 1034, 1225],
      [1022, 1272, 968, 1286],
      [112, 1286],
      [58, 1272, 46, 1225],
      [58, 1178, 112, 1164],
    ],
  ],
  // 六个点：[头 x, y], [拐 x, y], [尾 x, y], 头的半径, 尾的半径
  drops: [
    [[326, 616], [322, 716], [386, 796], 17, 60],
    [[614, 876], [710, 838], [736, 728], 17, 60],
    [[268, 1340], [246, 1440], [150, 1494], 20, 70],
    [[392, 1346], [400, 1404], [424, 1452], 20, 68],
    [[614, 1344], [628, 1404], [660, 1458], 20, 69],
    [[794, 1336], [840, 1430], [936, 1508], 20, 74],
  ],
};
/** 画自己的“黑”。drops 是要不要那六个点。 */
function drawHei(g, drops) {
  const trace = (points) => {
    g.beginPath();
    points.forEach((p) => (p.length > 2 ? g.quadraticCurveTo(...p) : g.lineTo(...p)));
    g.closePath();
    g.fill();
  };
  const drop = ([a, b, c, r0, r1]) => {
    for (let i = 0; i <= 160; i++) {
      const k = i / 160,
        l = 1 - k,
        r = r0 + (r1 - r0) * k ** 1.25;
      g.beginPath();
      g.arc(
        l * l * a[0] + 2 * l * k * b[0] + k * k * c[0],
        l * l * a[1] + 2 * l * k * b[1] + k * k * c[1],
        r,
        0,
        7,
      );
      g.fill();
    }
  };
  trace(HEI.frame);
  g.globalCompositeOperation = "destination-out";
  HEI.holes.forEach(trace);
  g.globalCompositeOperation = "source-over";
  HEI.bars.forEach(trace);
  if (drops) HEI.drops.forEach(drop);
}
/** 每个像素被字盖住多少，0 到 1。“黑”用自己画的，别的字用思源黑体，照排好的格子画。 */
function drawMask(cells, drops = true) {
  const canvas = new OffscreenCanvas(MAP.w, MAP.h),
    g = canvas.getContext("2d", { willReadFrequently: true });
  if (!cells) {
    g.translate(-MAP.x, -MAP.y);
    drawHei(g, drops);
  } else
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
/** 从粗到细解，每一层拿上一层的结果起步。 */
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
  const omega = depth > 0 ? 1.6 : 1.85;
  for (let n = depth > 0 ? 24 : 240; n--;)
    for (let y = 1; y < h - 1; y++)
      for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
        const inside = clamp((mask[i] - 0.3) / 0.4); // 边上的像素按盖住多少算，轮廓没有锯齿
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
  for (let n = 0; n < 3; n++)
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
  return a;
}

/**
 * 给回交错的四路（data）：高度（像素）、往右和往下的坡度、字周围很宽的模糊（0 到 1）。
 * top 是最高多高，box 是字占画面的哪里（没有字就没有）。字体要先到齐。
 */
export function glyphMap(text) {
  const { w, h } = MAP,
    own = isHei(text),
    { cells, block } = own ? {} : layout(text, ROOM),
    // 最矮的字有多高，和占满时比
    small = own ? 1 : clamp(Math.min(...cells.map(({ cell }) => cell.h)) / 1000, 0.15),
    // 字体的笔画比自己画的密，字又小，少糊一点才不粘在一起；斜面也收窄，细的笔画才鼓得起来
    fine = own ? 1 : 0.55 * Math.max(small, 0.4),
    bevel = own ? BEVEL : BEVEL * Math.max(small - 0.1, 0.05),
    sharp = drawMask(cells),
    wet = blur(drawMask(cells, false), w, h, 18 * fine);
  // 笔画夹角里补上一点（糊开以后还过半的地方），像液体自己填满了角（六个点不算，它们要看得清）；再糊一次按一半切开，外面的角也圆了
  const mask = blur(
      sharp.map((v, i) => Math.max(v, clamp((wet[i] - 0.5) * 24 + 0.5))),
      w,
      h,
      5 * fine,
    ),
    phi = solve(mask, w, h, 3),
    dome = blur(
      phi.map(
        (v) =>
          PLATEAU *
          (1 - Math.exp((bevel - Math.sqrt(2 * Math.max(v, 0) + bevel * bevel)) / PLATEAU)),
      ),
      w,
      h,
      own ? 2.4 : 2.4 * Math.max(small, 0.4),
    ),
    near = blur(mask, w, h, 46);
  const data = new Float32Array(w * h * 4);
  let top = 0;
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      const l = x ? i - 1 : i,
        r = x < w - 1 ? i + 1 : i,
        u = y ? i - w : i,
        d = y < h - 1 ? i + w : i;
      data.set([dome[i], (dome[r] - dome[l]) / 2, (dome[d] - dome[u]) / 2, near[i]], i * 4);
      top = Math.max(top, dome[i]);
    }
  const box = own ? HEI_BOX : block && [block.x, block.y, block.x + block.w, block.y + block.h];
  return { data, top, box };
}
