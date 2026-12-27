// “捏”这个动作：直径、看上去多大、多暗，全由 world.js 的公式算。长度都是毫米。
import { spring } from "./motion.js";
import { W } from "./world.js";
export { W };

/** 地球捏到这么小，就是黑洞。 */
export const HOLE = W.ds * 1000;
/** 当帧就走掉大半、冲过头一点、弹簧收住。 */
export const snap = (t, at) => spring(t - at + 0.012, { freq: 9.5, damping: 0.66 });
/** 直径：从 from 起，几次捏 [[第几秒, 捏到多大], …]。 */
export const squeeze = (t, from, stops) => {
  let d = from;
  let last = from;
  for (const [at, to] of stops) {
    d += (to - last) * snap(t, at);
    last = to;
  }
  return Math.max(HOLE * 1.0001, d);
};
/** 从远处看上去的直径：引力把边上的光拽弯，越小越显大。 */
export const looks = (mm) => W.looks(mm / 1000) * 1000;
/** 光爬出来要丢能量：比 base 毫米时暗到几成。 */
export const glow = (mm, base) => ((1 - HOLE / mm) / (1 - HOLE / base)) ** 2;
