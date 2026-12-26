// 这个镜头的时间表和尺寸：十五个世界各从什么时候开始，最后怎么收成一个点；圆钉在哪里、有多大，镜头怎么推。
import { clamp, ease, lerp, seg, smooth } from "../../code/motion.js";
import { BEAT, S8 as HALF_BEAT, S16 as QUARTER_BEAT, hit } from "../../code/beat.js";
import { WIDTH, HEIGHT } from "../../code/things.js";

/** 圆心在画面上的位置，和圆的半径。 */
export const CENTER_X = 540;
export const CENTER_Y = 860;
export const RADIUS = 250;

/** 前面几个世界各占一拍，每个配一个大字。 */
export const LONG = 4;
/** 前面几个世界至少占半拍，从圆里炸开；后面的各占四分之一拍，直接切。 */
export const OPENING = 8;
/** 每个世界从第几秒开始：四个一拍，四个半拍，七个四分之一拍。都落在 60 帧的整格上，硬切时不会有一格叠着两个世界。 */
export const STARTS = [
  ...[0, 1, 2, 3].map((n) => n * BEAT),
  ...[0, 1, 2, 3].map((n) => 4 * BEAT + n * HALF_BEAT),
  ...[...Array(7).keys()].map((n) => 6 * BEAT + n * QUARTER_BEAT),
].map((at) => Math.round(at * 60) / 60);
/** 最后一个世界是第几个。 */
export const LAST = STARTS.length - 1;
/** 第 i 个世界到第几秒为止。 */
export const until = (i) => STARTS[i + 1] ?? STARTS[LAST] + QUARTER_BEAT;

// 收尾分三步：黑合过来撞上圆；圆成了一整颗荧光绿的球，停三帧让人看清；然后掉进一个点，最后一帧就是那个点。
/** 四周的黑开始合拢。 */
const SHUT = STARTS[LAST] + 0.02;
/** 黑撞上圆，圆亮成一颗球。 */
export const HOLD = 2.89;
/** 球开始往下掉。 */
export const DROP = 2.935;
/** 掉成了一个点。 */
export const POINT = 3 - 1 / 60;

/** 四周的黑合拢了多少，越合越快。这时候世界被往圆里吸。 */
export const closing = (t) => seg(t, SHUT, HOLD, (q) => q ** 1.6);

/** 一直在往前推，越推越快。推的速度跨过切点也连着，每个世界只从自己的开头算推了多远。 */
const cruise = (t) => 0.11 * t + 0.06 * t * t;
/** 第 i 个世界在这一刻的镜头：放大多少、歪多少。切点前先扑上去，下一个世界接着这股劲冲进来再稳住：两边都是最快的时候切，切口就顺了。 */
export function camera(i, t) {
  const inside = Math.max(t - STARTS[i], 0);
  const [punch, lead, lunge] =
    i < LONG ? [0.085, 0.1, 0.17] : i < OPENING ? [0.065, 0.065, 0.12] : [0.045, 0.035, 0.06];
  const dash = i < LAST ? lunge * clamp((t - until(i) + lead) / lead, 0, 1.6) ** 2.6 : 0;
  return {
    zoom:
      (1 - 0.14 * closing(t)) *
      1.055 *
      Math.exp(cruise(t) - cruise(STARTS[i])) *
      (1 + punch * (1 - Math.exp(-20 * inside))) *
      (1 + dash),
    roll: lerp(-0.021, 0.021, t / 3),
  };
}

/** 圆在画面上多大：每个切点弹大 8%，马上收回。 */
export const radiusAt = (i, t) =>
  RADIUS *
  (1 + 0.08 * hit(t, STARTS[i], i < OPENING ? 13 : 20) * (i ? 1 : seg(t, 0, 0.03, smooth)));
/** 收尾那颗球多大：撞上那一下鼓起来再收回，接着越掉越快，掉成一个点。 */
export const ballAt = (t) =>
  radiusAt(LAST, t) *
  (1 + 0.06 * Math.sin(Math.PI * seg(t, HOLD, DROP))) *
  Math.exp(-3.7 * seg(t, DROP, POINT) ** 1.4);

/** 从画面上一点到最远的角，多留一点：以它为圆心画这么大，就盖满了画面。 */
export const reachFrom = (x, y) => Math.hypot(Math.max(x, WIDTH - x), Math.max(y, HEIGHT - y)) + 20;

/** 第 i 个世界从圆里炸开了多少，1 是盖满。切点那一帧就已经炸开了一截，和鼓点同时到；第一个最猛。 */
export function openingAt(i, t) {
  if (!i) return seg(t, -0.021, 0.058, ease.outCubic);
  if (i >= OPENING) return 1;
  return seg(t, STARTS[i] - 0.014, STARTS[i] + (i < LONG ? 0.06 : 0.05), ease.outQuad);
}
