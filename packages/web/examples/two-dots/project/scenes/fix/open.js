// 头一秒：从上一场（sky）的最后一帧接过来。龙、人、镜头、天和云都从它的数起步，再慢慢变成这一场自己的。
import { clamp, lerp, smoother } from "../../code/motion.js";
import { STAND } from "../../code/ren.js";

/** 它的镜头：脖根落在画面的 728,660（shift 是离画面正中多远），level 是平视的那条线；now 是它放到了第几秒。 */
export const OPEN = { shift: [188, -300], level: 655.6, eye: [0.35, 0.04, 6.8], now: 7.2 };
/** 变过来多少：0 还是它的最后一帧，1 全是这一场的了。 */
export const opened = (t, long = 1.1) => smoother(clamp(t / long));

/** 它的龙最后那一刻的身子，画法照 scenes/sky/fly.js；给回镜头里的坐标。way 是头朝哪。 */
export function oldBody(t, length = 14) {
  const JOINTS = 72,
    RAD = Math.PI / 180,
    p = 32.5 + 3.4 * t,
    [ex, ey, ez] = OPEN.eye,
    now = [0.06 * Math.sin(p * 0.5) - ex, 0.12 * Math.sin(p) - ey, -ez],
    list = [[...now]];
  let way;
  for (let i = 0; i < JOINTS; i++) {
    const u = i / JOINTS,
      loose = Math.min(1, 0.25 + u * 3),
      a = (2 + 17 * loose * Math.sin(u * 7.4 - p + 0.6)) * RAD,
      b = 10 * loose * Math.sin(u * 5.6 - p * 0.8 + 1.4) * RAD,
      to = [Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)];
    way ??= to;
    now.forEach((v, n) => (now[n] = v - (to[n] * length) / JOINTS));
    list.push([...now]);
  }
  const at = (u) => {
    const x = clamp(u) * JOINTS,
      i = Math.min(JOINTS - 1, Math.floor(x));
    return list[i].map((v, n) => lerp(v, list[i + 1][n], x - i));
  };
  return { at, way };
}

/** 头朝下扎在背上，两条腿朝天叉开（画的时候整个转半圈），和 scenes/sky/rider.js 的 legsUp 一样。a 是左腿蹬到多少，0 到 1。 */
export const legsUp = (a = 0) => ({
  ...STAND,
  fl: [-330 - 40 * a, 250 * a],
  bl: 0.5 - 0.5 * a,
  flatl: 1 - a,
});
/** 扎着的时候多高、比龙的中线高多少、离它多近，也和上一场一样。 */
export const DIVE = { tall: 1.22, lift: 0.3, near: 0.12 };
