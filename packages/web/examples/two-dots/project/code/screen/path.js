// 龙走的路：一条从发送按钮出发的长线，绕圈、扑到脸前、冲出屏幕、绕窗口一圈、飞走。整场的身子都在这一条路上，所以怎么跳着看都接得上。
import * as THREE from "three";
import { clamp, lerp } from "../motion.js";

/** 镜头的焦距（像素）和它正对屏幕时离屏幕多远。1 个单位在屏幕那一层上是 600 像素，正好和网页界面对齐。 */
export const FOCAL = 2000;
export const UNIT = 600;
export const AWAY = FOCAL / UNIT;

/** 屏幕上的一点（像素）加一个深浅 z（正的是往外），换成世界里的位置。 */
export const at = (x, y, z = 0) => [
  ((x - 540) / FOCAL) * (AWAY - z),
  ((960 - y) / FOCAL) * (AWAY - z),
  z,
];

/**
 * 把一串点连成顺滑的路。返回：
 *   length        多长；mark[n] 第 n 个点在多远的地方
 *   point(s)      走了 s 远在哪；ahead(s) 往哪走；up(s) 背朝哪（一路平顺地传过去，不会突然翻个）
 */
export function createPath(points) {
  const curve = new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(...p)),
      false,
      "centripetal",
    ),
    COUNT = 2600,
    pos = [],
    dist = [0];
  for (let i = 0; i <= COUNT; i++) {
    pos.push(curve.getPoint(i / COUNT));
    if (i) dist.push(dist[i - 1] + pos[i].distanceTo(pos[i - 1]));
  }
  const length = dist[COUNT],
    mark = points.map((_, n) => dist[Math.round((n / (points.length - 1)) * COUNT)]);
  // 换成一样远一格的表，查起来快
  const STEP = length / COUNT,
    even = new Float32Array((COUNT + 1) * 3),
    ups = new Float32Array((COUNT + 1) * 3);
  for (let i = 0, j = 0; i <= COUNT; i++) {
    const s = i * STEP;
    while (j < COUNT - 1 && dist[j + 1] < s) j++;
    const p = pos[j].clone().lerp(pos[j + 1], clamp((s - dist[j]) / (dist[j + 1] - dist[j] || 1)));
    even.set(p.toArray(), i * 3);
  }
  const read = (table, s) => {
    const k = clamp(s / STEP, 0, COUNT - 1e-4),
      i = Math.floor(k) * 3,
      f = k - Math.floor(k);
    return [0, 1, 2].map((n) => lerp(table[i + n], table[i + 3 + n], f));
  };
  const point = (s) => {
    const p = read(even, s);
    if (s <= length && s >= 0) return p;
    // 走出头了：顺着最后的方向一直去
    const a = ahead(clamp(s, 0, length)),
      more = s < 0 ? s : s - length;
    return p.map((v, n) => v + a[n] * more);
  };
  const ahead = (s) => {
    const c = clamp(s, STEP * 2, length - STEP * 2),
      a = read(even, c - STEP * 2),
      b = read(even, c + STEP * 2),
      d = [0, 1, 2].map((n) => b[n] - a[n]),
      l = Math.hypot(...d);
    return d.map((v) => v / l);
  };
  const sky = new THREE.Vector3(0, 1, 0);
  let up = sky.clone();
  for (let i = 0; i <= COUNT; i++) {
    const way = new THREE.Vector3(...ahead(i * STEP));
    up.addScaledVector(sky, STEP * 0.9)
      .addScaledVector(way, -up.dot(way))
      .normalize();
    ups.set(up.toArray(), i * 3);
  }
  return { length, mark, point, ahead, up: (s) => read(ups, s) };
}

/** 过几个 [时刻, 值] 的顺滑曲线，只往前不回头，速度连着。 */
export function glide(stops) {
  const n = stops.length,
    slope = stops.map((_, i) => {
      if (i === 0 || i === n - 1) return 0;
      const [h0, h1] = [stops[i][0] - stops[i - 1][0], stops[i + 1][0] - stops[i][0]],
        [d0, d1] = [(stops[i][1] - stops[i - 1][1]) / h0, (stops[i + 1][1] - stops[i][1]) / h1];
      if (d0 * d1 <= 0) return 0;
      const [w0, w1] = [2 * h1 + h0, h1 + 2 * h0];
      return (w0 + w1) / (w0 / d0 + w1 / d1);
    });
  // 最后一段一路加速，不减下来
  slope[n - 1] = stops[n - 1][2] ?? 0;
  slope[0] = stops[0][2] ?? 0;
  return (t) => {
    if (t <= stops[0][0]) return stops[0][1];
    if (t >= stops[n - 1][0]) return stops[n - 1][1] + slope[n - 1] * (t - stops[n - 1][0]);
    let i = 0;
    while (t > stops[i + 1][0]) i++;
    const [a, va] = stops[i],
      [b, vb] = stops[i + 1],
      h = b - a,
      p = (t - a) / h,
      q = 1 - p;
    return (
      va * (1 + 2 * p) * q * q +
      slope[i] * h * p * q * q +
      vb * p * p * (3 - 2 * p) -
      slope[i + 1] * h * p * p * q
    );
  };
}

/** 过几个 [时刻, [x, y, z]] 的顺滑曲线，镜头和窗口的位置用它：一路不停顿。 */
export function flow(t, stops) {
  const n = stops.length;
  if (t <= stops[0][0]) return stops[0][1];
  if (t >= stops[n - 1][0]) return stops[n - 1][1];
  let i = 0;
  while (t > stops[i + 1][0]) i++;
  const [a, va] = stops[i],
    [b, vb] = stops[i + 1],
    h = b - a,
    p = (t - a) / h,
    slope = (k, j) =>
      k <= 0 || k >= n - 1
        ? 0
        : (stops[k + 1][1][j] - stops[k - 1][1][j]) / (stops[k + 1][0] - stops[k - 1][0]);
  return va.map(
    (v, j) =>
      v * (1 + 2 * p) * (1 - p) ** 2 +
      slope(i, j) * h * p * (1 - p) ** 2 +
      vb[j] * p * p * (3 - 2 * p) -
      slope(i + 1, j) * h * p * p * (1 - p),
  );
}
