// 三样走路的办法：穿过几个点的顺滑的线，光标从一处赶到另一处，手指按下去。
import { clamp, lerp, smoother } from "../../code/motion.js";

/** 一条穿过几个点的顺滑的线：[[时刻, x, y], …]，速度处处连着。头尾停住。 */
export function glide(t, points) {
  const n = points.length;
  if (t <= points[0][0]) return points[0].slice(1);
  if (t >= points[n - 1][0]) return points[n - 1].slice(1);
  const i = points.findIndex((p) => t < p[0]) - 1,
    from = points[i],
    to = points[i + 1],
    span = to[0] - from[0],
    u = (t - from[0]) / span;
  /** 第 j 个点上走多快：两边的坡度按时间加权，转弯不会甩出去。 */
  const slope = (j, k) => {
    if (j === 0 || j === n - 1) return 0;
    const [before, at, after] = [points[j - 1], points[j], points[j + 1]],
      h0 = at[0] - before[0],
      h1 = after[0] - at[0];
    return (
      ((at[k] - before[k]) / h0) * (h1 / (h0 + h1)) + ((after[k] - at[k]) / h1) * (h0 / (h0 + h1))
    );
  };
  return from.slice(1).map((_, axis) => {
    const k = axis + 1,
      m0 = slope(i, k) * span,
      m1 = slope(i + 1, k) * span,
      u2 = u * u,
      u3 = u2 * u;
    return (
      (2 * u3 - 3 * u2 + 1) * from[k] +
      (u3 - 2 * u2 + u) * m0 +
      (3 * u2 - 2 * u3) * to[k] +
      (u3 - u2) * m1
    );
  });
}

/**
 * 光标走的路，一站一站写：[[出发, 到达, (t) => [x, y], 往旁边弯多少], …]，第一站是它一开始在哪。
 * 起势慢、中间快、到的时候冲过头一点点再回来；到了就粘在那一站上。
 */
export function travel(t, stops) {
  let [x, y] = stops[0][2](t);
  for (const [from, to, where, bow = 0] of stops.slice(1)) {
    if (t <= from) break;
    const raw = (t - from) / (to - from),
      p =
        smoother(raw) +
        0.035 * Math.sin(clamp((raw - 0.72) / 0.56) * Math.PI) ** 2 * (raw > 0.72 ? 1 : 0),
      [tx, ty] = where(t),
      k = 16 * (clamp(p) * (1 - clamp(p))) ** 2 * bow;
    const [dx, dy] = [tx - x, ty - y];
    x = lerp(x, tx, p) - dy * k;
    y = lerp(y, ty, p) + dx * k;
  }
  return [x, y];
}

/** 按着没有：[[按下, 松开], …] → 0 到 1。 */
export const held = (t, spans) =>
  Math.max(
    0,
    ...spans.map(([down, up]) =>
      Math.min(smoother((t - down + 0.03) / 0.045), 1 - smoother((t - up) / 0.08)),
    ),
  );
