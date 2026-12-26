// 灯光在每一刻的样子：字先是暗的，一道光从左上扫到右下；1.125 秒虹彩从笔画里涌出来，1.5 秒最亮，以后每一拍再亮一下。
import { BEAT } from "../../code/beat.js";
import { clamp, ease, lerp, seg, smooth, spring } from "../../code/motion.js";

/** 每一拍从正中荡开一圈：第几拍、刺跳多高。第 5 拍（1.875 秒）是从左到右的一道浪。 */
const KNOCKS = [
  [2, 1.6],
  [3, 1.5],
  [4, 1.9],
  [5, 2.6],
  [6, 0.9],
];
/** 砸一下：0.02 秒冲到顶，再按 fall 落。 */
export const strike = (t, at, fall) =>
  t <= at ? 0 : (1 - Math.exp(-(t - at) * 90)) * Math.exp(-(t - at) * fall);

/** 最后往字里推近，走到几成。 */
export const diveAt = (t) => clamp((t - 2.2) / 0.8);
/** 虹彩醒了几成。 */
export const wakeAt = (t) => seg(t, 1.112, 1.15);

/** 液面这一刻立起来多少：正中的包多高、字面立起来几成、花还剩几成。 */
export function poolAt(t) {
  const flower = 1 - seg(t, 0.5, 0.72, ease.inOutQuad);
  return {
    mound: 110 * spring(t + 0.01, { freq: 2, damping: 0.6 }) * flower,
    stand: 0.85 * spring(t - 0.6, { freq: 3, damping: 0.55 }),
    flower,
  };
}
/** 每一拍砸过去多久、多强，一对一对排着。 */
export const beatsAt = (t) =>
  new Float32Array(KNOCKS.flatMap(([n, power]) => [t - n * BEAT + 0.012, power]));

/** 一个方向在液面上转一个角（弧度）。 */
const spin = ([x, y], angle) => [
  x * Math.cos(angle) - y * Math.sin(angle),
  x * Math.sin(angle) + y * Math.cos(angle),
];

/** 着色器要的灯。power 是多亮，angle 是灯绕着字转开了多少（弧度，0 在左上）。 */
export function lightAt(t, power, angle) {
  const dive = diveAt(t),
    wake = wakeAt(t);
  // 字面有多亮，三级台阶：先是暗的，只有一道细高光扫过；1.125 秒虹彩涌出来；1.5 秒最亮，以后黑一直占大半
  const bright =
    seg(t, 0.52, 0.72) *
    (lerp(0.08, 1.4, wake) +
      0.6 * seg(t, 1.2, 1.5) +
      0.45 * seg(t, 0.58, 0.68) * (1 - seg(t, 0.95, 1.1)) +
      1.4 * strike(t, 0.735, 22) +
      0.6 * strike(t, 1.115, 6) +
      0.5 * strike(t, 1.49, 6) +
      0.35 * strike(t, 1.865, 6) +
      0.45 * strike(t, 2.24, 5) +
      0.35 * strike(t, 2.615, 5));
  // 笔画里有多少颜色、虹彩从正中往外涌到哪、涌过以后留下多少
  const color = 0.8 * seg(t, 1.108, 1.15, ease.outCubic) + 0.1 * dive,
    front = 2.6 * seg(t, 1.1, 1.24, ease.outQuad),
    stay =
      0.012 +
      0.3 * seg(t, 1.112, 1.16) +
      0.1 * seg(t, 1.2, 1.5) +
      0.16 * strike(t, 1.49, 6) +
      0.12 * strike(t, 1.865, 6) +
      0.16 * strike(t, 2.24, 5) +
      0.12 * strike(t, 2.615, 5);
  // 扫光：0.8 到 1.1 秒从左上走到右下，后面拖一条短尾巴；最强的一拍上 0.2 秒再扫一遍
  const first = t < 1.44,
    [where, strong] = first
      ? [lerp(-770, 1900, seg(t, 0.76, 1.4)), 38]
      : [lerp(-760, 1500, seg(t, 1.48, 1.84, ease.outQuad)), 1.8];
  const rimBefore =
    ((0.22 + 0.5 * strike(t, 0.735, 14)) * seg(t, 0.72, 0.745) * (1 - seg(t, 1.112, 1.16))) /
    Math.max(bright, 0.08);
  const drift = -0.15 + 0.16 * t; // 灯自己也慢慢转
  return {
    uGain: [power * smooth(t / 0.12), first ? 230 : 240],
    uDim: [rimBefore, first ? 5600 : 1400],
    uWord: [power * bright, color, front, stay],
    uSweep: [...spin([0.6, -0.8], angle), where, strong],
    uSheen: [lerp(-820, 860, seg(t, 1.05, 2.95)), seg(t, 1.115, 1.3), ...spin([0.86, 0.5], angle)],
    uTurn: [drift + angle, drift - angle],
    uShift: 0.16 * t + 0.25 * seg(t, 1.47, 1.95, ease.outCubic) + 0.1 * dive,
    uCalm: seg(t, 0.64, 0.745),
    uSplash:
      0.06 * strike(t, 0.74, 14) +
      0.1 * strike(t, 1.115, 6) +
      0.08 * strike(t, 1.49, 5) +
      0.05 * strike(t, 1.865, 6) +
      0.08 * strike(t, 2.24, 6) +
      0.012 * wake * (1 - dive),
  };
}
