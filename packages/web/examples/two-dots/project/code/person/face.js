// “人”脸上的东西：在它脑袋的坐标里画画（帽子、眼镜、眼泪都用这个），还有脸红。
import { clamp } from "../motion.js";
import { REN_TALL, shape } from "../ren.js";

/** 画好“人”以后，到它脑袋的坐标里画东西：原点是头顶，x 朝右，y 朝脖子，单位是字的千分之一。r 就是给 paintRen 的那一份。 */
export function inHead(ctx, { x, y, h, pose, rot = 0, flip = 1 }, draw) {
  const { top, up } = shape(pose).head,
    k = h / REN_TALL;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.scale(k * flip, -k);
  ctx.transform(up[1], -up[0], -up[0], -up[1], top[0], top[1]);
  draw(ctx);
  ctx.restore();
}
/** 脑袋上的一点在画面的哪里。 */
export function headPoint({ x, y, h, pose, rot = 0, flip = 1 }, a = 0, b = 0) {
  const { top, up } = shape(pose).head,
    k = h / REN_TALL,
    px = (top[0] + up[1] * a - up[0] * b) * k * flip,
    py = -(top[1] - up[0] * a - up[1] * b) * k,
    q = (rot * Math.PI) / 180;
  return [x + px * Math.cos(q) - py * Math.sin(q), y + px * Math.sin(q) + py * Math.cos(q)];
}

/** 脸红：两团，k 是多红。 */
export function blush(ctx, who, k, look = 0) {
  if (k <= 0.01) return;
  inHead(ctx, who, () => {
    for (const s of [-1, 1]) {
      ctx.globalAlpha = 0.85 * clamp(k);
      ctx.fillStyle = "#ff6f91";
      ctx.beginPath();
      ctx.ellipse(s * 50 + look * 18, 150, 21 * k, 13 * k, 0, 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  });
}
