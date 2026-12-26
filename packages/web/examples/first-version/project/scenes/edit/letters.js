// 海报上的字变成着色器能用的东西：四行字各一张距离图（石碑、影子、窗都从它来），小字和标画成地上的一张贴图。
import * as THREE from "three";
import { HEIGHT, WIDTH } from "../../code/things.js";
import { LOGO_SHAPE } from "../../code/logo.js";
import { POSTER } from "../../code/poster.js";
import { CELL, footOf, isDot } from "./plan.js";

/** 距离图里，世界的一个单位画成多少个点。 */
const DOTS = 256;
/** 每一行在图里占多大，世界的单位；字从左边 left、下边 foot 处开始。 */
export const TILE = { w: 5.4, h: 1.5, left: 0.3, foot: 0.25 };
/** 海报的一个像素画成多少个点。 */
const SCALE = DOTS / CELL;

/** 每个点到最近的“里面”有多远的平方（先列后行的抛物线包络）。 */
function distance(inside, w, h) {
  const FAR = 1e9,
    n = Math.max(w, h),
    line = new Float64Array(n), // 这一列（行）原来的值
    lowest = new Int32Array(n), // 包络上每一段是哪条抛物线
    border = new Float64Array(n + 1), // 每一段从哪里开始
    out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = inside(i) ? 0 : FAR;
  const run = (count, start, step) => {
    for (let i = 0; i < count; i++) line[i] = out[start + i * step];
    const meet = (q, p) => (line[q] + q * q - line[p] - p * p) / (2 * q - 2 * p);
    let k = 0;
    lowest[0] = 0;
    border[0] = -FAR;
    border[1] = FAR;
    for (let q = 1; q < count; q++) {
      let at = meet(q, lowest[k]);
      while (at <= border[k]) {
        k--;
        at = meet(q, lowest[k]);
      }
      lowest[++k] = q;
      border[k] = at;
      border[k + 1] = FAR;
    }
    k = 0;
    for (let q = 0; q < count; q++) {
      while (border[k + 1] < q) k++;
      out[start + q * step] = (q - lowest[k]) ** 2 + line[lowest[k]];
    }
  };
  for (let x = 0; x < w; x++) run(h, x, w);
  for (let y = 0; y < h; y++) run(w, y * w, 1);
  return out;
}

/** sheet 是排好的海报（code/poster.js 的 createPoster）。等字体到了再画。 */
export async function drawLetters(sheet) {
  const all = [...sheet.letters.map((l) => l.ch), ...sheet.small.map((s) => s.text)].join("");
  await Promise.all(
    [900, 800, 500].map((weight) => document.fonts.load(`${weight} 100px "Noto Sans SC"`, all)),
  ).catch(() => {});
  return { field: drawField(sheet), ground: drawGround(sheet), columns: columnsOf(sheet) };
}

/** 四行字叠成一张距离图：正数在字外面，单位是世界的单位。句号不在里面，它要变成太阳。 */
function drawField(sheet) {
  const w = Math.round(TILE.w * DOTS),
    h = Math.round(TILE.h * DOTS),
    data = new Uint16Array(w * h * 4);
  for (let row = 0; row < 4; row++) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.textBaseline = "alphabetic";
    for (const letter of sheet.letters) {
      if (letter.row !== row || isDot(letter)) continue;
      const size = parseFloat(letter.el.children[0].style.fontSize),
        base = letter.y - letter.h / 2 + letter.top + 1.16 * size,
        latin = /[A-Z]/.test(letter.ch);
      ctx.save();
      ctx.translate(
        (letter.x - letter.w / 2 + letter.left - POSTER.left) * SCALE + TILE.left * DOTS,
        (base - footOf(row)) * SCALE + (TILE.h - TILE.foot) * DOTS,
      );
      if (latin) {
        // 拉丁字母的脚比汉字高，往下拉长一点，立起来才站得住
        ctx.translate(0, (footOf(row) - base) * SCALE);
        ctx.scale(1, (footOf(row) - letter.y + letter.h / 2) / letter.h);
      }
      ctx.font = `900 ${size * SCALE}px "Noto Sans SC"`;
      ctx.fillText(letter.ch, 0, 0);
      ctx.restore();
    }
    const pixels = ctx.getImageData(0, 0, w, h).data,
      ink = new Float32Array(w * h);
    for (let i = 0; i < ink.length; i++) ink[i] = pixels[i * 4 + 3] / 255;
    const outside = distance((i) => ink[i] >= 0.5, w, h),
      inside = distance((i) => ink[i] < 0.5, w, h);
    const raw = ink.map((a, i) =>
        a > 0.02 && a < 0.98 ? 0.5 - a : Math.sqrt(outside[i]) - Math.sqrt(inside[i]),
      ),
      soft = new Float32Array(w * h);
    // 横竖各抹一遍，边上就没有一级一级的牙
    for (let i = 2; i < raw.length - 2; i++)
      soft[i] = (raw[i - 2] + 4 * raw[i - 1] + 6 * raw[i] + 4 * raw[i + 1] + raw[i + 2]) / 16;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const at = (dy) => soft[Math.min(Math.max(y + dy, 0), h - 1) * w + x],
          d = (at(-2) + 4 * at(-1) + 6 * at(0) + 4 * at(1) + at(2)) / 16;
        data[(row * h + (h - 1 - y)) * w + x] = THREE.DataUtils.toHalfFloat(d / DOTS); // 每一行自己的下沿在小的那头
      }
  }
  const map = new THREE.DataTexture(data, w, h * 4, THREE.RedFormat, THREE.HalfFloatType);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

/** 地上留着的：细线、小字、标。只有深浅。 */
function drawGround(sheet) {
  const SHARP = 1.5, // 一个像素画成几个点
    canvas = document.createElement("canvas");
  canvas.width = WIDTH * SHARP;
  canvas.height = HEIGHT * SHARP;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(SHARP, SHARP);
  ctx.fillStyle = "#fff";
  ctx.textBaseline = "alphabetic";
  for (const { el, x, y, w, h, text } of sheet.small) {
    if (y < 1200) continue; // 上面那几条在标题背后，已经收走了
    if (!text) {
      ctx.fillRect(x - w / 2, y - h / 2, w, h);
      continue;
    }
    const size = parseFloat(el.style.fontSize),
      right = el.style.textAlign === "right";
    ctx.font = `${el.style.fontWeight} ${size}px "Noto Sans SC"`;
    ctx.textAlign = right ? "right" : "left";
    ctx.fillText(text, right ? x + w / 2 : x - w / 2, y - h / 2 + 1.086 * size);
  }
  const { x, y, size } = sheet.logo;
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 24, size / 24);
  ctx.fill(LOGO_SHAPE);
  const map = new THREE.CanvasTexture(canvas);
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = 16;
  map.flipY = false;
  return map;
}

/** 每行字底下的几栋楼：[正中, 半宽]，世界的单位，从字的左边量起。一行最多四栋，字多了几个字合一栋。 */
function columnsOf(sheet) {
  return [0, 1, 2, 3].flatMap((row) => {
    const letters = sheet.letters.filter((l) => l.row === row && !isDot(l)),
      each = Math.max(Math.ceil(letters.length / 4), 1);
    return [0, 1, 2, 3].map((n) => {
      const group = letters.slice(n * each, (n + 1) * each),
        [first, last] = [group[0], group.at(-1)];
      if (!first) return new THREE.Vector2(-50, 0.01);
      if (group.length === 1) {
        const half = first.ch === "，" ? 0.045 : first.w / CELL / 2 - 0.03; // 逗号底下只要一根细的
        return new THREE.Vector2((first.x - POSTER.left) / CELL, half);
      }
      const left = first.x - first.w / 2,
        right = last.x + last.w / 2;
      return new THREE.Vector2(
        ((left + right) / 2 - POSTER.left) / CELL,
        (right - left) / CELL / 2 - 0.03,
      );
    });
  });
}
