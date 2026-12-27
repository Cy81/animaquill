// 画布景要用的小工具：一张能放进页面的 SVG、颜色混合、每次都一样的随机。
import { clamp, lerp, random } from "../../code/motion.js";

const NS = "http://www.w3.org/2000/svg";
/**
 * 一张布景。markup 是 SVG 的内容，坐标就是画面的坐标（1080 × 1130，可以画到外面）；
 * 里面带 data-k="名字" 的东西，从 sheet.k.名字 拿出来，用 set(sheet.k.名字, { 属性: 值 }) 改。
 */
export function sheet(markup) {
  const el = document.createElementNS(NS, "svg");
  el.setAttribute("width", 1080);
  el.setAttribute("height", 1130);
  el.style.cssText = "position:absolute;left:0;top:0;overflow:visible;pointer-events:none";
  el.innerHTML = markup;
  const k = {};
  for (const each of el.querySelectorAll("[data-k]")) k[each.dataset.k] = each;
  return { el, k };
}
export function set(node, attributes) {
  for (const [name, value] of Object.entries(attributes)) {
    const text = typeof value === "number" ? String(+value.toFixed(3)) : value;
    if (node.getAttribute(name) !== text) node.setAttribute(name, text);
  }
}
export const show = (node, on) => {
  const want = on ? "" : "none";
  if (node.style.display !== want) node.style.display = want;
};

const parts = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** 两个颜色（#rrggbb）之间，k 是 0 到 1。 */
export const blend = (a, b, k) => {
  const p = parts(a),
    q = parts(b);
  return `#${p
    .map((v, i) =>
      Math.round(lerp(v, q[i], clamp(k)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
};
/** 冷、平常、热三个颜色之间，c 从 -1 到 1。 */
export const heat = ([cold, mid, warm], c) => (c < 0 ? blend(mid, cold, -c) : blend(mid, warm, c));

/** 一大块底色，左右画出去很多，镜头甩的时候不露底。 */
export const wall = (color, more = "") =>
  `<rect x="-1100" y="-1010" width="3280" height="2300" fill="${color}" ${more}/>`;
/** 地面。 */
export const ground = (y, color, more = "") =>
  `<rect x="-1100" y="${y}" width="3280" height="600" fill="${color}" ${more}/>`;

/** 从中心放射出去的条，n 条，一条占一半。 */
export function rays(cx, cy, n, far = 2200, share = 0.5) {
  let d = "";
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.28319,
      b = a + (6.28319 / n) * share;
    d += `M${cx} ${cy}L${(cx + Math.cos(a) * far).toFixed(1)} ${(cy + Math.sin(a) * far).toFixed(1)}L${(cx + Math.cos(b) * far).toFixed(1)} ${(cy + Math.sin(b) * far).toFixed(1)}Z`;
  }
  return d;
}
export const circle = (x, y, r) =>
  `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r.toFixed(1)} ${r.toFixed(1)} 0 1 0 ${(2 * r).toFixed(1)} 0a${r.toFixed(1)} ${r.toFixed(1)} 0 1 0 ${(-2 * r).toFixed(1)} 0Z`;
/** 一片颗粒做成一张图，铺开用。每次打开都一样。 */
export function noiseTile(size = 256, seed = 5, soft = 0.5) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d"),
    image = ctx.createImageData(size, size),
    r = random(seed);
  for (let i = 0; i < size * size; i++) {
    const v = r(),
      dark = r() < 0.5 ? 0 : 255;
    image.data.set([dark, dark, dark, v ** (1 / soft) * 255], i * 4);
  }
  ctx.putImageData(image, 0, 0);
  return `url(${canvas.toDataURL()})`;
}
