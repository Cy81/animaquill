// 整页被划走，又被一下一下砸回来；和来划它、后来又去按发送的那根手指。单位是屏幕上的像素。
import { clamp, ease, seg, smooth, smoother, speedOf, spring } from "../../code/motion.js";
import { PRESS, SWIPE } from "./times.js";
import { pulls } from "./wish.js";

/** 手指按住往上划多久、每秒多少像素、几秒提到全速、松手以后滑多久、最后还往上蹭多少。 */
const HOLD = 0.1,
  SPEED = 8400,
  SPEED_UP = 0.05,
  GLIDE = 0.036,
  CREEP = 46;
/** 一共被划走多远。 */
const AWAY = SPEED * (HOLD - SPEED_UP / 2 + GLIDE) + CREEP;
/** 砸下来的每个字各拽回来几成。三个字时一下比一下重一点。 */
const HAUL = pulls.length === 3 ? [0.32, 0.33, 0.35] : pulls.map(() => 1 / pulls.length);

/** 手指带着这一页走了多远：很快提到全速，松手以后按惯性慢下来，最后还在一点一点往上蹭。 */
function flick(t) {
  const u = t - SWIPE + 0.012,
    p = clamp(u / SPEED_UP);
  if (u <= 0) return 0;
  const up = SPEED * SPEED_UP * (p ** 3 - p ** 4 / 2),
    run = SPEED * clamp(u - SPEED_UP, 0, HOLD - SPEED_UP),
    out = u > HOLD ? SPEED * GLIDE * (1 - Math.exp(-(u - HOLD) / GLIDE)) : 0;
  return up + run + out + CREEP * smoother((u - 0.08) / 0.22);
}

/** 这一页在屏幕上挪了多少，往上是负的。 */
export function pageAt(t) {
  let y = -flick(t);
  // 字砸到底的那一刻才把页面往下拽，冲过头再弹回来
  pulls.forEach((at, i) => {
    const last = i === pulls.length - 1;
    y +=
      AWAY *
      HAUL[i] *
      spring(t - at + 0.006, last ? { freq: 8, damping: 0.48 } : { freq: 9, damping: 0.4 });
  });
  return y * (1 - smooth((t - 1.43) / 0.06));
}

/** 手指这一刻的样子（feed.js 的手指认得）：先是来划走的，后来去按发送的。button 是发送键在屏幕上哪里。 */
export function fingerAt(t, button) {
  if (t > 1.3) {
    const come = seg(t, PRESS - 0.115, PRESS - 0.008, ease.outCubic),
      off = seg(t, PRESS + 0.045, PRESS + 0.09, ease.outQuad),
      down = seg(t, PRESS - 0.025, PRESS + 0.012, smooth);
    return {
      x: button[0] + 170 * (1 - come),
      y: button[1] + 330 * (1 - come),
      size: (1.35 - 0.35 * down) * (1 + 0.25 * off),
      alpha: come * (1 - off) * 0.92,
      tail: 0,
      ring: seg(t, PRESS, PRESS + 0.15),
    };
  }
  const down = seg(t, SWIPE - 0.13, SWIPE - 0.03, ease.outCubic),
    off = seg(t, SWIPE + HOLD - 0.03, SWIPE + HOLD + 0.09, ease.outQuad),
    lift = SWIPE + HOLD - 0.02;
  const y = (u) =>
    1500 +
    90 * (1 - seg(u, SWIPE - 0.13, SWIPE - 0.03, ease.outCubic)) -
    (u < lift ? flick(u) : flick(lift) + 0.5 * (flick(u) - flick(lift)));
  return {
    x: 700 - 46 * smooth(flick(t) / 900),
    y: y(t),
    size:
      1.12 * (1 + 0.6 * (1 - down)) * (1 - 0.12 * seg(t, SWIPE - 0.06, SWIPE, smooth) + 0.4 * off),
    alpha: down * (1 - off),
    tail: -speedOf(y, t) * 0.05,
    ring: seg(t, SWIPE - 0.04, SWIPE + 0.2),
  };
}
