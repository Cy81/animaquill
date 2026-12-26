// 这个镜头里每一下的时刻，都在拍子上；还有砸、弹共用的几条曲线。
import { spring } from "../../code/motion.js";
import { S16 } from "../../code/beat.js";

/** 松开手指以后，整页用多久撞回原位。 */
const SNAP = 0.036;
export const AT = {
  top: 0, // 第一行砸下来
  bottom: 0.375, // 第二行砸下来
  touch: 0.712, // 手指开始推
  jam: 0.75, // 页面顶死
  let: 0.836, // 手指松开
  home: 0.836 + SNAP, // 整页弹回原位
  back: 0.9375, // “划不走”砸下来
  tick: 12 * S16, // 盖上勾
  dive: 1.42, // 往字和勾中间的缝里钻
  through: 1.55, // 钻过去了，后面全是代码
  real: [1.5, 1.53, 1.56], // “没有一帧是拍的”一行一行顶上来
  surge: 20 * S16, // 代码整屏亮一下，猛地往上走
  scan: 2.25, // 一道光扫过，代码变成画面，“全是AI写的”砸下来
  gather: 2.8, // 画面卷起来
  land: 2.8125, // 卷成的那一点落在正中
  end: 3,
};
/** 扫描光从什么时候扫到什么时候。 */
export const SCAN = [AT.scan - 0.012, AT.scan + 0.37];

/** 砸：还差多少到位。1 是还没来，0 是到位，会冲过头变成负的。提前 lead 秒起步，所以拍点上已经到了八成。 */
export function short(t, at, { lead = 0.07, freq = 4.4, damping = 0.52 } = {}) {
  return 1 - spring(t - at + lead, { freq, damping });
}
/** 挨了一下：往一个方向弹出去再回来，1 是最远。 */
export function knock(t, at, { freq = 5, decay = 10 } = {}) {
  if (t < at) return 0;
  const swing = Math.sin((t - at) * freq * 2 * Math.PI);
  return Math.exp(-(t - at) * decay) * swing * 1.5;
}
/** 一行里后一个字比前一个字晚多少：字多了就挨得紧一点，整行还是一起到。 */
export const stagger = (step, count) => Math.min(step, 0.12 / Math.max(count, 1));
