// 片段参数里的颜色，换成着色器要的三个数。
const parts = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
/** 十六进制颜色 → 线性。 */
export const linear = (hex) => parts(hex).map((v) => v ** 2.2);
/** 爆炸和碎光原来的颜色，“松手”“再来一轮”两镜的参数默认就是它。 */
export const BLAST = "#ffb060";
/** base 本来是照 was 这个颜色调的，参数换成 hex 以后跟着换。没换就一点不变。 */
export const dye = (base, hex, was) => {
  const [to, from] = [parts(hex), parts(was)];
  return base.map((v, i) => v * (to[i] / Math.max(from[i], 0.01)));
};
