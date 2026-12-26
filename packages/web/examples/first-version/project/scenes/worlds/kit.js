// 画世界用的小工具：圆、渐变、贴图、视差、颗粒。
import { random } from "../../code/motion.js";
/** 一圈的弧度。 */
export const TAU = Math.PI * 2;
/** 离 (cx, cy) 有 r 远、在 a 这个方向的点。 */
export const polar = (cx, cy, r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
/** 一张画好就不再变的贴图：第一次用的时候画，以后直接贴。 */
export function sheet(w, h, paint) {
  let made;
  return () => {
    if (!made) {
      made = document.createElement("canvas");
      made.width = w;
      made.height = h;
      paint(made.getContext("2d", { willReadFrequently: true }), w, h);
    }
    return made;
  };
}
/** 一个圆的路径；给了 fill 就填上。 */
export function disc(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(r, 0), 0, TAU);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
}
/** 直着的渐变，stops 是 [位置, 颜色]。 */
export function linear(ctx, x0, y0, x1, y1, ...stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [at, c] of stops) g.addColorStop(at, c);
  return g;
}
/** 从里到外的渐变，圆心在 (x, y)，从 r0 到 r1。 */
export function radial(ctx, x, y, r0, r1, ...stops) {
  const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
  for (const [at, c] of stops) g.addColorStop(at, c);
  return g;
}
/** 绕圆心放大：视差的每一层各放大各的。 */
export function layer(ctx, s, zoom, paint, dx = 0, dy = 0) {
  ctx.save();
  ctx.translate(s.cx + dx, s.cy + dy);
  ctx.scale(zoom, zoom);
  ctx.translate(-s.cx, -s.cy);
  paint();
  ctx.restore();
}
/** 一小块随机的黑白点，拿来铺。 */
const noiseTile = sheet(320, 320, (g, w, h) => {
  const im = g.createImageData(w, h),
    rnd = random(91);
  for (let k = 0; k < im.data.length; k += 4) {
    const v = rnd() < 0.5 ? 0 : 255;
    im.data[k] = im.data[k + 1] = im.data[k + 2] = v;
    im.data[k + 3] = rnd() * 34;
  }
  g.putImageData(im, 0, 0);
});
/** 铺一层很淡的颗粒，盖住渐变的色带。 */
export function grain(ctx, w, h, alpha = 0.5) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = ctx.createPattern(noiseTile(), "repeat");
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}
export { random };
