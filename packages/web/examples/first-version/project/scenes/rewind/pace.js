// 倒带走到哪了：时间码和播放头都按这一条曲线走，慢慢起，越来越快，最后急停。
import { clamp } from "../../code/motion.js";

/** 从全片的第几秒倒起。 */
export const FROM = 30;
/** 倒到头、急停的时刻。 */
export const STOP = 1.25;
/**
 * [这个镜头的秒, 那一刻底下的画面是全片的第几秒]，照时间轴上那几个“倒带：…”片段排的。
 * 时间码穿过这些点，才和画面对得上：挪了那些片段，这里跟着改；反过来只改这里，数字就和画面不是同一刻了。
 */
const MARKS = [
  [0, FROM],
  [0.35, 24],
  [0.6, 18],
  [0.75, 15],
  [0.8667, 12],
  [0.9667, 9],
  [1.05, 6],
  [1.1333, 3],
  [STOP, 0],
].map(([at, film]) => [at, 1 - film / FROM]);

/** 每一段平均走多快，每个点上走多快：单调的三次曲线，处处连续，不回头。 */
const rise = MARKS.slice(1).map(([at, v], i) => (v - MARKS[i][1]) / (at - MARKS[i][0]));
const slope = MARKS.map((_, i) => {
  if (i === 0) return 0.12;
  if (i === MARKS.length - 1) return 0.35;
  return 2 / (1 / rise[i - 1] + 1 / rise[i]);
});
/** 倒了几成：0 是 0:30/00，1 是 0:00/00。 */
export function wound(t) {
  if (t <= 0) return 0;
  if (t >= STOP) return 1;
  const i = MARKS.findIndex(([at]) => t < at) - 1,
    [from, a] = MARKS[i],
    [to, b] = MARKS[i + 1],
    h = to - from,
    u = (t - from) / h;
  return (
    (2 * u ** 3 - 3 * u * u + 1) * a +
    (u ** 3 - 2 * u * u + u) * h * slope[i] +
    (3 * u * u - 2 * u ** 3) * b +
    (u ** 3 - u * u) * h * slope[i + 1]
  );
}
const FASTEST = Math.max(...rise);
/** 这一刻有多快，0 到 1；停住就是 0。 */
export const speedAt = (t) =>
  t >= STOP || t <= 0 ? 0 : clamp((wound(t + 1e-3) - wound(t - 1e-3)) / 2e-3 / FASTEST);
