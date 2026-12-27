// 缓动：和编辑器里算的一样（弹簧、弹跳、缓入缓出都是照它的公式写的）。s 是这一段走了多少，0 到 1；给回变了多少。
import { spring } from "../../code/motion.js";

export const linear = (s) => Math.min(Math.max(s, 0), 1);
/** 弹簧：晃动和时长就是菜单下面那两格。两颗关键帧隔 1 秒，时长是它的一半。 */
const WOBBLE = 0.55;
export function springy(s) {
  if (s <= 0) return 0;
  if (s >= 1) return 1;
  const w = (2 * Math.PI) / 0.5,
    z = 1 - WOBBLE,
    d = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * s) * (Math.cos(d * s) + ((z * w) / d) * Math.sin(d * s));
}
/**
 * 一路换曲线：list 是 [[时刻, 曲线], …]，换的时候像有弹性的铁丝，过一点再回来。
 * 给回 (s, t) => 变了多少。
 */
export const morph = (list) => (s, t) => {
  let value = list[0][1](s);
  for (let i = 1; i < list.length; i++) {
    const [at, curve] = list[i];
    if (t <= at) break;
    value += (curve(s) - list[i - 1][1](s)) * spring(t - at, { freq: 3.6, damping: 0.34 });
  }
  return value;
};
