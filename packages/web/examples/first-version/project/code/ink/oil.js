// 油膜的颜色，按光谱算：两层反射的光差了一段路，每个波长各自加强或抵消，再按人眼的三条感光曲线合成一种颜色。

/** 表里光程差从 0 到多少纳米。 */
export const REACH = 1700;
/** 一座两边宽窄可以不一样的钟形。 */
const bell = (x, m, a, b) => Math.exp(-0.5 * ((x - m) / (x < m ? a : b)) ** 2);
/** 人眼的三条感光曲线：这个波长各有多敏感。 */
const eye = (nm) => [
  1.056 * bell(nm, 599.8, 37.9, 31) +
    0.362 * bell(nm, 442, 16, 26.7) -
    0.065 * bell(nm, 501.1, 20.4, 26.2),
  0.821 * bell(nm, 568.8, 46.9, 40.5) + 0.286 * bell(nm, 530.9, 16.3, 31.1),
  1.217 * bell(nm, 437, 11.8, 36) + 0.681 * bell(nm, 459, 26, 13.8),
];
/** 感光的三个数换成屏幕的红绿蓝。 */
const toRgb = ([x, y, z]) => [
  3.2406 * x - 1.5372 * y - 0.4986 * z,
  -0.9689 * x + 1.8758 * y + 0.0415 * z,
  0.0557 * x - 0.204 * y + 1.057 * z,
];

/** 一排颜色，光程差从 0 到 REACH。vivid 是多浓：0 是银的，1 是照实算的。 */
export function filmTable(size, vivid) {
  const out = new Float32Array(size * 4),
    white = [0, 0, 0];
  for (let nm = 380; nm <= 740; nm += 5) eye(nm).forEach((v, k) => (white[k] += v));
  const flat = toRgb(white);
  for (let i = 0; i < size; i++) {
    const path = (i / (size - 1)) * REACH,
      sum = [0, 0, 0];
    for (let nm = 380; nm <= 740; nm += 5) {
      const r = 0.5 - 0.5 * Math.cos((2 * Math.PI * path) / nm);
      eye(nm).forEach((v, k) => (sum[k] += v * r));
    }
    let rgb = toRgb(sum).map((v, k) => v / flat[k]);
    // 颜色推浓一点；纯绿往青里带，黄往金里带，别像霓虹灯。
    const grey = 0.25 * rgb[0] + 0.6 * rgb[1] + 0.15 * rgb[2];
    rgb = rgb.map((v) => Math.max(grey + (v - grey) * vivid, 0));
    const green = Math.max(rgb[1] - Math.max(rgb[0], rgb[2]), 0),
      yellow = Math.max(Math.min(rgb[0], rgb[1]) - rgb[2], 0);
    rgb = [rgb[0] - 0.1 * green, rgb[1] - 0.12 * green - 0.22 * yellow, rgb[2] + 0.55 * green];
    rgb.forEach((v, k) => (out[i * 4 + k] = Math.max(v, 0)));
    out[i * 4 + 3] = 1;
  }
  return out;
}
