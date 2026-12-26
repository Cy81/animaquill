// 大撞击的底子：一下很短的接触 → 空气被推开（一团往下沉的宽噪声）→ 几十个不成倍数的低共鸣（很大的东西在晃）→ 中频撕裂 → 沉下去的尾巴。
// 不用一条往下掉的正弦：那是底鼓，听着就是鼓点。九十赫兹以下让给配乐。
import { glide, smooth } from "./dsp.js";
const { exp, pow, tanh, abs, max } = Math;

/** 直接压到饱和：里面全是噪声和不成调的低频，不用过采样，快。 */
export const press = (x, d) => {
  const g = 1 / tanh(max(1, d));
  for (let i = 0; i < x.length; i++) x[i] = tanh(x[i] * d) * g;
  return x;
};
/** 峰值归一。 */
export const even = (x) => {
  let top = 1e-9;
  for (const v of x) top = max(top, abs(v));
  for (let i = 0; i < x.length; i++) x[i] /= top;
  return x;
};

/** 各项的数：听音模型当耳朵，在物理上说得通的范围里搜的。long 是整体长短，deep 是整体多低（1 是原样，小于 1 更低）。 */
export const BOOM = {
  attack: 0.0014,
  top: 1000,
  floor: 250,
  fall: 0.032,
  d1: 0.03,
  d2: 0.58,
  keep: 0.58,
  drive: 4.2,
  ring: 0.5,
  modes: 0.6,
  base: 69,
  spread: 9.7,
  tear: 0.56,
  tearf: 360,
  teard: 0.17,
  crack: 1.2,
  sub: 0.7,
  verb: 0.56,
  vtime: 2.45,
  damp: 2900,
};

export function boom(k, S, at, { size = 1, long = 1, deep = 1, bright = 1, V = BOOM } = {}) {
  const L = Math.min(S.sec - at, max(0.12, (V.d2 * 4.5 + 0.1) * long));
  // 一、接触：几毫秒的宽噪声
  S.add(
    k.env(k.lp(k.noise(0.05), 5200 * bright), (t) => smooth(t / 0.0004) * exp(-t / 0.0045)),
    at,
    V.crack * size,
  );
  // 二、空气：左右各一团，盖子很快合下来，先猛后沉
  S.duo(
    (s) => {
      const x = k.lp(
        k.noise(L),
        (t) => (V.floor + V.top * bright * exp(-t / (V.fall * long))) * deep * (1 + 0.04 * s),
        0.8,
      );
      for (let i = 0; i < x.length; i++) {
        const t = i / k.rate,
          open = pow((V.floor + 300) / (V.floor + 300 + V.top * exp(-t / (V.fall * long))), 0.5);
        x[i] *=
          open *
          5 *
          smooth(t / V.attack) *
          ((1 - V.keep) * exp(-t / (V.d1 * long)) + V.keep * exp(-t / (V.d2 * long)));
      }
      return k.hp(press(x, V.drive), 70 * deep);
    },
    at,
    0.9 * size,
    0.6,
  );
  // 三、身体：很大的东西在晃，一堆谁和谁都不成倍数的低共鸣
  const list = [];
  for (let i = 0; i < 22; i++) {
    const r = pow(V.spread, (i + k.rnd() * 0.8) / 22);
    list.push([r, pow(r, -0.35) * k.range(0.6, 1), V.ring * long * pow(r, -0.7)]);
  }
  S.add(
    k.hp(
      press(
        even(
          k.strike(Math.min(L, V.ring * long * 4 + 0.05), V.base * deep, list, {
            contact: 1.6,
            grit: 0.8,
          }),
        ),
        2.2,
      ),
      60,
    ),
    at,
    0.75 * V.modes * size,
  );
  // 四、撕裂：中频，一顿一顿的
  S.duo(
    () => {
      const T = Math.min(L, V.teard * long * 5),
        rough = k.lp(k.noise(T), 75),
        x = k.bp(
          k.noise(T),
          (t) => glide(V.tearf * 1.7, V.tearf * 0.6, t / (V.teard * long * 3)) * deep,
          0.8,
        );
      for (let i = 0; i < x.length; i++) {
        const t = i / k.rate;
        x[i] *= smooth(t / 0.003) * exp(-t / (V.teard * long)) * (0.25 + 11 * abs(rough[i])) * 1.6;
      }
      return press(x, 2.5);
    },
    at,
    V.tear * size,
    0.9,
  );
  // 五、往下沉的一点低音，很轻，给大喇叭
  S.add(
    k.thump(Math.min(L, 1.2 * long), 104 * deep, 50 * deep, 0.12, 0.2 * long, 0.004),
    at,
    V.sub * size,
  );
}
/** 大地方的回声：撞击打出去的回声本来就是一片越来越暗的噪声，直接算，比绕圈的混响快二十倍。 */
export function hall(k, S, at, { V = BOOM, long = 1, gain = 1, bright = 1, deep = 1 } = {}) {
  const L = Math.min(S.sec - at, V.vtime * long * 0.8),
    d = (V.vtime * long) / 6.9;
  S.duo(
    (s) => {
      const x = k.hp(
        k.lp(
          k.noise(L),
          (t) => (V.floor + V.damp * bright * exp(-t / (d * 0.9))) * deep * (1 + 0.05 * s),
          0.7,
        ),
        95,
      );
      for (let i = 0; i < x.length; i++) {
        const t = i / k.rate;
        x[i] *= smooth((t - 0.012) / 0.05) * exp(-t / d) * (1 + 0.9 * smooth(t / (d * 2)));
      }
      return x;
    },
    at,
    V.verb * gain,
    1,
  );
}
