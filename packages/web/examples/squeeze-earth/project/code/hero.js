// 第 0 帧的那个画面：钢卡尺夹着地球。开头用它，片尾也用它接回来（t 是离第 0 帧多少秒，可以是负的）。
import { clamp, ease, keys, lerp, quake, seg, smooth } from "./motion.js";
import { pinch } from "./shots.js";
import { glow, looks } from "./squeeze.js";
import { WORLD } from "./world.js";

/** 一毫米画几个像素。 */
const PX = 9.37 / WORLD.mass;
const START = 60 * WORLD.mass;
/** 溅火星：[第几秒, 多猛]，和 shots.js 里捏的那几下对着。 */
const SPARKS = [
  [0.2, 0.5],
  [0.8, 0.6],
  [1.2, 0.8],
  [1.6, 1.5],
  [2.4, 0.5],
  [2.8, 0.55],
];

/**
 * 卡尺跟着球走，自己也能单独挪。at 是球心，size 是钳口半开多大，off 是它离开球心多少。
 * 给回画卡尺要的 { size, dx, dy }：都从挪过以后的球心算起，所以拖地球，卡尺跟着走。
 */
export function grip(tool, [x, y], size, [dx, dy] = [0, 0]) {
  const [cx, cy] = [x + dx, y + dy];
  tool.at([cx - 0.6 * size, cy - 1.9 * size, cx + 1.75 * size, cy + 1.9 * size], [cx, cy]);
  const [px, py, scale] = tool.shift();
  return { size: size * scale, dx: dx + px, dy: dy + py };
}

/** S 是舞台，ball、tool 是两样能挪的东西：地球和卡尺。 */
export const hero =
  (S, ball, tool) =>
  /** close：钳口从多久以前开始合上（片尾用）；light：灯亮了几成；sparks：火星多少，1 是原样。 */
  (t, { close, light = 1, sparks: many = 1 } = {}) => {
    const d = pinch.mm(t);
    // 最后猛地往后一甩，球缩成左下一个点
    const p = seg(t, 2.98, 3.2, ease.inQuint);
    const push = t > 1.7 ? 1 - Math.exp((-((t - 1.7) ** 2) * 3) / (0.25 + t - 1.7)) : 0;
    const near = keys(t, [
      [0, 1],
      [1.48, 1.032, ease.linear],
      [1.58, 1.018, ease.inOutQuad],
      [1.72, 1.018],
    ]);
    const z = (near + 0.27 * push) * lerp(1, 0.035, p);
    const q = pinch.shake(t);
    if (close !== undefined)
      quake(close, 0.4, {
        amount: 9 * (1 - smooth((close - 0.5) / 0.3)),
        freq: 24,
        decay: 11,
      }).forEach((v, i) => (q[i] += v));

    const at = [lerp(1330, 430, p) + q[0], lerp(540, 700, p) + q[1]];
    const size = (looks(d) / 2) * PX * z;
    const jaws = grip(tool, at, 335 * z);
    const [x, y, r] = ball.circle(...at, size);
    const shut = close === undefined ? 0 : 0.5 * (1 - seg(close, 0, 0.4, ease.inQuart));
    const breath = seg(t, 1.5, 1.56, ease.inOutQuad) - seg(t, 1.575, 1.6);
    const loose = ((0.5 * PX * z) / size) * breath;
    const hot = seg(t, 1.6, 1.7);
    const settled = seg(t, 1.6, 2.2);

    S.begin();
    S.earth({
      d,
      x,
      y,
      r,
      lon: 105 - 1.5 * t - 5 * p,
      lat: 22,
      dim: clamp(glow(d, START) ** 0.64, 0, 1),
      rim: 0.62,
      day: light,
      exposure: 1.14 * lerp(0.55, 1, light),
      glow: lerp(1, 1.6, hot) * light,
      sun: [-0.62, 0.48, 0.62],
      milky: lerp(0.24, 0.62, hot),
      stars: lerp(1.4, 3.4, hot),
      galaxy: { turn: 58 + t * 1.6 + 26 * p, tilt: 9 - 6 * p, roll: 28 },
      jaws: {
        ...jaws,
        open: loose + shut,
        angle: -90,
        mm: (2 * 335) / PX,
        slide: 0,
        key: lerp(1.05, 0.75, settled) * light,
        fill: lerp(0.95, 0.55, settled) * light,
        blue: 1.25 * light,
        opacity: 1 - smooth(p * 1.6),
      },
    });
    const sparks = SPARKS.map(([when, gain]) => [t - when, gain, when * 100]);
    if (close !== undefined) sparks.push([close - 0.4, 0.8, 7]);
    for (const [tau, gain, seed] of sparks) {
      if (tau <= 0 || tau >= 0.5) continue;
      for (const side of [-1, 1])
        S.streaks({
          x,
          y: y + side * r,
          tau,
          len: 0.022,
          drag: 7,
          speed: 2600 * Math.sqrt(gain),
          wide: 1.5,
          seed: seed + side,
          life: 0.16,
          gain: gain * 1.5,
          count: Math.round(90 * many),
          aim: Math.PI,
          spread: 1.15,
          fall: 500,
        });
    }
    const punch = t >= 1.6 ? -0.05 * Math.exp(-(t - 1.6) * 26) : 0;
    S.end({ zoom: [x, y, punch], bloom: 0.55, shade: [420, 1120, 0, 0.62 - 0.3 * p] });
  };
