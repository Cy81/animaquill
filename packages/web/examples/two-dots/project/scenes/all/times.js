// 这一场的时刻表（秒，0 是这一场的第一帧，全片从 65.6 秒开始）。一拍 0.4 秒，改节奏只改这里。
export const LENGTH = 12.8;
/** 唱片刮到哪一刻停住；第一句话什么时候出来。 */
export const SCRATCH = 0.24;

/** 八问八答：从 0.8 秒开始，一样 0.8 秒，前一半问，后一半答。 */
export const ASK = { from: 0.8, long: 0.8, answer: 0.4 };
/** 越来越快：从 7.2 秒开始，一样 0.2 秒，十六样。 */
export const FAST = { from: 7.2, long: 0.2, count: 16 };
/** 左上角的数：八样答完是 8，十六样过完数到 52。编号、大字、旁边那列亮着的名字说的是同一样（fast.js 的 nameList、countUp）。 */
export const COUNT = { to: 52 };
/** 最后一样演到第几秒，大字换成第 52 个“导出”。 */
export const EXPORT = 0.15;

/** 收尾：镜头往后一退，停一下，别的界面轰地飞进来，最后一块嵌进去，灯一片一片灭掉。 */
export const PULL = 10.4,
  BURST = 10.6,
  CLICK = 11.6,
  OFF = 12.56;
