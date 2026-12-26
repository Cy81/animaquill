// 太阳走的路：从纸上拎起来，贴着字的右边绕上去，甩到清晨，拖过正午的顶，落到右边的黄昏；夜里被一把拽到地平线下面。
// 最后摘下的那颗星，甩回句号的位置，也在这里。
import { ease, keys, lerp, seg, smooth } from "../../code/motion.js";
import { hit } from "../../code/beat.js";
import { DAWN, DUSK, GRAB, NIGHT, NOON, PICK, RETURNED, SUNK } from "./plan.js";
import { flat } from "./camera.js";
import { glide } from "./curve.js";

/** 句号在海报上的半径，海报的像素。 */
const DOT_RADIUS = 34;
/** 从纸上到清晨：[时刻, x, y]，屏幕的像素。第一个点是句号在哪，随时算。 */
const RISE = [
  [1.56, 800, 1370],
  [1.64, 922, 1120],
  [1.72, 850, 850],
  [1.79, 540, 778],
  [DAWN, 250, 830],
];
/** 清晨过正午到黄昏：标题和字中间，一条拉满画面的弧。 */
const ARC = [
  [DAWN, 250, 830],
  [NOON, 600, 802],
  [DUSK, 886, 896],
  [2.95, 908, 1050],
  [3.15, 908, 1040],
];
/** 停在黄昏，被抓起来，拽下去。 */
const SETTING = [
  [3.15, 908, 1040],
  [3.45, 908, 1038],
  [4.02, 906, 1034],
  [4.16, 890, 1016],
  [4.44, 790, 902],
  [NIGHT, 786, 890],
  [4.545, 786, 902],
  [4.655, 770, 1270],
  [4.72, 768, 1330],
  [4.8, 768, 1322],
];
/** 最后要摘的那颗星在哪。 */
const STAR = [900, 806];

/** sun 是跟着「太阳」走的，poster 是跟着「海报」走的（见 move.js），stones 说句号在哪。 */
export function createSun(sun, poster, stones) {
  /** 人挪开了太阳，听他多少：从纸上拎起来以后慢慢跟过去，到清晨全听他的。 */
  const own = (t) => smooth((t - GRAB) / (DAWN - GRAB));
  /** 不管挪到哪，最后都要落到地平线下面。 */
  const sinking = (t) => seg(t, NIGHT, SUNK, ease.inQuad);
  const path = (t) => {
    if (t < GRAB) return stones.lying(t);
    if (t < DAWN) return glide(t, [[GRAB, ...stones.lying(GRAB)], ...RISE]);
    return glide(t, t < 3.15 ? ARC : SETTING);
  };
  /** 太阳的正中这一刻在屏幕哪里。 */
  const at = (t) => {
    const [x, y] = path(t);
    if (!sun.moved) return [x, y];
    const sink = sinking(t),
      deeper = Math.max(sun.scale - 1, 0) * 220;
    return [x + sun.x * own(t), y + sun.y * own(t) * (1 - sink) + deeper * sink];
  };
  /** 太阳这一刻的半径。 */
  const size = (t) =>
    keys(t, [
      [1.455, DOT_RADIUS * flat(GRAB).s * poster.scale],
      [1.5, 74, ease.outCubic],
      [1.6, 60, ease.inOutQuad],
      [1.72, 66, ease.inOutQuad],
      [2.0, 80, ease.inOutCubic],
      [NOON, 84],
      [2.95, 78],
      [4.12, 80],
      [4.46, 140, ease.inOutCubic],
    ]) *
    (1 + 0.1 * hit(t, GRAB, 12) + 0.05 * hit(t, NIGHT, 9)) *
    lerp(1, sun.scale, own(t));
  return {
    at,
    size,
    /** 太阳的框，按没挪过时算：编辑器会再加上人挪的。被地平线挡住的不算。 */
    boxAt(t, horizon) {
      const [x, y] = at(t),
        [cx, cy] = [x - sun.x, y - sun.y],
        r = size(t) / sun.scale;
      return {
        box: [cx - r, cy - r, cx + r, Math.min(cy + r, cy + (horizon - y) / sun.scale)],
        center: [cx, cy],
      };
    },
    /** 光标捏在太阳的右下边。 */
    grip(t) {
      const [x, y] = at(t),
        k = seg(t, 1.46, 1.52) * size(t);
      return [x + 0.8 * k, y + 0.74 * k];
    },
    /** 被摘下的星星在哪：先在天上，一甩，落到句号的位置。 */
    starAt(t) {
      const [x, y] = stones.homeAt(t),
        p = keys(t, [
          [PICK + 0.03, 0],
          [RETURNED, 1, (k) => 0.55 * k + 0.45 * k * k * k],
        ]);
      return [
        lerp(STAR[0], x, p) + 40 * Math.sin(p * Math.PI),
        lerp(STAR[1], y, p) + 60 * Math.sin(p * Math.PI),
      ];
    },
  };
}
