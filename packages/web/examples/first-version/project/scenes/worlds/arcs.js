// 绕着圆转的两段弧，和圆同一个角速度：世界怎么换，眼睛都跟着它。
// 每个切点各长一截，十五个世界走完正好合成一个整圆，然后跟着圆一起收成点。
import { chase, ease, lerp, seg, smooth } from "../../code/motion.js";
import { CENTER_X, CENTER_Y, HOLD, LAST, RADIUS, STARTS } from "./timing.js";
import { TAU } from "./kit.js";

/** 荧光绿和白，三个数是红绿蓝。 */
export const GREEN = [200, 233, 140];
export const WHITE = [255, 255, 255];
/** 两个颜色之间的一个。 */
export const mix = (a, b, p) => a.map((v, k) => Math.round(lerp(v, b[k], p)));

/** 弧离圆心多远，是圆的几倍。 */
export const ARC = 1.12;
/** 每个切点以后，一段弧有多长。 */
const SPANS = STARTS.map((at, i) => [at, lerp(0.9, Math.PI, i / LAST)]);
/** 弧的头转到哪里。上一个镜头的弧转得更快，从那个速度慢下来，接上圆的角速度 turn（一秒转多少弧度）。 */
const headAt = (t, turn) => 0.7 + t * turn + (11 - turn) * 0.05 * (1 - Math.exp(-t / 0.05));

/**
 * 画两段弧。r 是圆这一刻的半径；turn 是圆一秒转多少弧度；own 是世界自己要的颜色（纸一样浅的世界里白的看不清）；
 * density 是一个单位占几个像素：canvas 的阴影按像素算，不跟着变换走。
 */
export function drawArcs(ctx, { t, r, turn, own, density }) {
  const span = Math.min(chase(t, SPANS, { freq: 7, damping: 0.8 }), Math.PI);
  const full = smooth((span - 2.6) / 0.5);
  const tint =
    own ??
    (t < 1
      ? mix(GREEN, WHITE, seg(t, 0.03, 0.14, smooth))
      : mix(WHITE, GREEN, seg(t, HOLD - 0.03, HOLD, smooth)));
  const far = lerp(1.02, ARC, seg(t, -0.02, 0.06, ease.outCubic)) * r;
  const thin = Math.max(Math.min(1, r / RADIUS), 0.2);
  // 接上一个镜头时一粗一细是 10 和 6，马上长粗
  const grow = seg(t, 0, 0.09, ease.outCubic);
  const wide = [lerp(10, 16, grow), lerp(6, 11, grow)];
  const color = (alpha) => `rgba(${tint},${alpha})`;
  ctx.save();
  ctx.translate(CENTER_X, CENTER_Y);
  ctx.lineCap = "round";
  for (const k of [0, 1]) {
    const head = headAt(t, turn) + k * Math.PI;
    const tail = head - span;
    const part = span / TAU;
    const width = lerp(wide[k], 12, full) * thin;
    const line = () => {
      ctx.beginPath();
      ctx.arc(0, 0, far, tail, head);
      ctx.stroke();
    };
    if (t < 0.16) {
      // 蓝天上也看得见荧光绿：底下垫一圈深的
      ctx.lineWidth = width + 7;
      ctx.strokeStyle = `rgba(0,35,70,${0.4 * (1 - seg(t, 0.09, 0.16))})`;
      line();
    }
    // 头亮尾淡，看得出往哪边转；合成整圈以后一样亮
    const fade = ctx.createConicGradient(tail, 0, 0);
    const join = lerp(0.3, 1, full);
    fade.addColorStop(0, color(join));
    fade.addColorStop(part * 0.7, color(lerp(0.92, 1, full)));
    fade.addColorStop(Math.min(part + 0.02, 0.98), color(1));
    fade.addColorStop(Math.min(part + 0.03, 0.985), color(join));
    fade.addColorStop(1, color(join));
    ctx.lineWidth = width;
    ctx.strokeStyle = fade;
    if (!own && t < HOLD) {
      // 浅底上也要看得见
      ctx.shadowColor = "rgba(0,18,40,.62)";
      ctx.shadowBlur = 20 * density;
    }
    line();
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
  }
  ctx.restore();
}
