// 收尾：四周的黑往圆上合拢，圆亮成一整颗荧光绿的球，掉成一个点，光横着拉开，交给下一个镜头。
import { ease, lerp, seg, smooth } from "../../code/motion.js";
import { hit } from "../../code/beat.js";
import { HEIGHT, WIDTH } from "../../code/things.js";
import { TAU } from "./kit.js";
import { ARC, GREEN, WHITE, mix } from "./arcs.js";
import { HOLD, LAST, POINT, RADIUS, ballAt, closing, radiusAt, reachFrom } from "./timing.js";

/** 从里到外的一圈渐变色：stops 是 [位置, 颜色, 多实]。 */
function rings(ctx, [x, y], inner, outer, stops) {
  const paint = ctx.createRadialGradient(x, y, inner, x, y, outer);
  for (const [at, color, alpha] of stops) paint.addColorStop(at, `rgba(${color},${alpha})`);
  return paint;
}
/** 一个圆的路径。 */
function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
}

/** 画这一刻的收尾。hub 是圆在画面上的位置和大小（被挪过也算上），黑往它那里合。 */
export function drawFinish(ctx, t, hub) {
  // 四周的黑合到哪儿：正好停在绕着圆转的那一圈上，合过来的光就成了那一圈
  const iris =
    t < HOLD
      ? lerp(reachFrom(hub.x, hub.y), radiusAt(LAST, t) * ARC * hub.size, closing(t))
      : ballAt(t) * ARC * hub.size;
  const near = closing(t);
  const ball = seg(t, HOLD - 0.005, HOLD + 0.004, smooth);
  /** 合过来的那圈光有多亮：越收越亮，撞上圆就没了。 */
  const rim = smooth(near / 0.12) * (1 - ball);
  if (rim > 0) shineInside(ctx, hub, iris, near, rim);
  ctx.beginPath();
  ctx.rect(0, 0, WIDTH, HEIGHT);
  ctx.arc(hub.x, hub.y, iris, 0, TAU, true);
  ctx.fillStyle = "#000";
  ctx.fill();
  if (rim > 0) drawRim(ctx, hub, iris, near, rim);
  if (ball > 0) drawBall(ctx, t, hub, iris, ball);
  drawPoint(ctx, t, hub);
}

/** 圈里面的世界跟着被照绿。 */
function shineInside(ctx, { x, y }, iris, near, rim) {
  ctx.save();
  circle(ctx, x, y, iris);
  ctx.clip();
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = rings(ctx, [x, y], iris * 0.5, iris, [
    [0, GREEN, 0.34 * near ** 2 * rim],
    [0.55, GREEN, (0.08 + 0.24 * near ** 2) * rim],
    [1, GREEN, 0.42 * rim],
  ]);
  ctx.fillRect(x - iris, y - iris, iris * 2, iris * 2);
  ctx.restore();
}

/** 往里合拢的那圈光：芯是白的，两边化开，落在黑上有一圈晕。 */
function drawRim(ctx, { x, y }, iris, near, rim) {
  const reach = lerp(10, 40, near) * 2.4;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  circle(ctx, x, y, iris);
  ctx.lineWidth = reach * 2;
  // 圈小的时候里面那头不能到圆心后面去
  ctx.strokeStyle = rings(
    ctx,
    [x, y],
    Math.max(iris - reach, 0),
    iris + reach,
    [
      [0, GREEN, 0],
      [0.3, GREEN, 0.16],
      [0.42, GREEN, 0.85],
      [0.47, WHITE, 1],
      [0.53, WHITE, 1],
      [0.58, GREEN, 0.85],
      [0.7, GREEN, 0.2],
      [1, GREEN, 0],
    ].map(([at, color, alpha]) => [at, color, alpha * rim]),
  );
  ctx.stroke();
  ctx.restore();
}

/** 球上的三层圆，从大到小：[是球的几倍, 离球心多远, 颜色]。小的偏向高光那边。 */
const LAYERS = [
  [1, 0, GREEN],
  [0.81, 0.135, [211, 238, 159]],
  [0.59, 0.27, [222, 246, 178]],
];
/** 光撞上轮子，整个圆亮成一颗球：和这个镜头开头接过来的那颗一模一样，头尾是同一个圆。 */
function drawBall(ctx, t, { x, y, size }, iris, alpha) {
  const r = ballAt(t) * size;
  ctx.save();
  ctx.globalAlpha = alpha;
  circle(ctx, x, y, iris);
  ctx.fillStyle = "#000";
  ctx.fill();
  ctx.globalCompositeOperation = "lighter";
  const blaze = 0.3 + 0.45 * hit(t, HOLD, 26);
  circle(ctx, x, y, r * 2.5);
  ctx.fillStyle = rings(ctx, [x, y], r * 0.96, r * 2.5, [
    [0, GREEN, blaze],
    [0.12, GREEN, 0.52 * blaze],
    [0.35, GREEN, 0.2 * blaze],
    [0.65, GREEN, 0.05 * blaze],
    [1, GREEN, 0],
  ]);
  ctx.fill();
  ctx.globalCompositeOperation = "source-over";
  const flash = Math.max(0.7 * hit(t, HOLD, 45), litAt(t) ** 2);
  const turn = Math.PI * 1.19 + 9 * (t - HOLD); // 高光绕着球心转，收成点时也没停
  for (const [big, off, color] of LAYERS) {
    circle(ctx, x + off * r * Math.cos(turn), y + off * r * Math.sin(turn), big * r);
    ctx.fillStyle = `rgb(${mix(color, WHITE, flash)})`;
    ctx.fill();
  }
  ctx.restore();
}

/** 球缩小了多少：越小越亮。 */
const litAt = (t) => smooth((RADIUS * 0.75 - ballAt(t)) / (RADIUS * 0.75));
/** 光留在点上，横着拉出一道，交给下一个镜头街道尽头的那束光。 */
function drawPoint(ctx, t, { x, y, size }) {
  const lit = litAt(t);
  if (!lit) return;
  const r = ballAt(t) * size;
  const edge = Math.max(r, 6);
  const flare = seg(t, POINT - 0.035, 3, ease.inQuad);
  const halo = edge * 1.4 + 150 + 130 * flare;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = rings(ctx, [x, y], edge * 0.98, halo, [
    [0, GREEN, 0.7 * lit],
    [0.16, "190,222,150", 0.42 * lit],
    [0.45, "150,185,125", 0.16 * lit],
    [1, "120,150,110", 0],
  ]);
  circle(ctx, x, y, halo);
  ctx.arc(x, y, edge, 0, TAU, true);
  ctx.fill();
  if (r < 6) {
    circle(ctx, x, y, edge);
    ctx.fillStyle = "#fff";
    ctx.fill();
  }
  const long = lerp(40, 540, seg(t, POINT - 0.035, 3, ease.outQuad));
  const beam = seg(t, POINT - 0.028, POINT);
  if (beam > 0) {
    ctx.translate(x, y);
    // 三条叠起来，越细越亮
    for (const [tall, alpha] of [
      [26, 0.22],
      [8, 0.6],
      [3, 1],
    ]) {
      ctx.fillStyle = rings(ctx, [0, 0], 0, long, [
        [0, "226,244,206", alpha * beam],
        [0.35, "200,225,180", alpha * 0.5 * beam],
        [1, "180,210,160", 0],
      ]);
      ctx.fillRect(-long, -tall / 2, long * 2, tall);
    }
    circle(ctx, 0, 0, edge + 4 * beam + 9 * flare);
    ctx.fillStyle = `rgba(255,255,255,${beam})`;
    ctx.fill();
  }
  ctx.restore();
}
