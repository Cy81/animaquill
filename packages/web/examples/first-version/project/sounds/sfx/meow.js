// 猫叫：声带（一串谐波，带一点抖和沙）→ 口腔（四个共振峰串起来，嘴从闭到张再收圆）→ 鼻音 → 手机喇叭。
// 数是让几个听音模型当耳朵搜出来的（只在生理上说得通的范围里搜），另一个没参与搜的模型也认它是猫。
import { clamp, smooth } from "./dsp.js";
const { exp, sin, cos, PI, pow, max, log2, abs } = Math;
/** 时变的谐振器，直流增益 1：几个串起来就是一条声道。 */
const tract = (x, rate, F, B) => {
  const y = new Float32Array(x.length);
  let y1 = 0,
    y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const r = exp((-PI * B) / rate),
      c = -r * r,
      b = 2 * r * cos((2 * PI * F(i / rate)) / rate),
      v = (1 - b - c) * x[i] + b * y1 + c * y2;
    y[i] = v;
    y2 = y1;
    y1 = v;
  }
  return y;
};
const CAT = {
  dur: 0.367,
  f0a: 494,
  f0b: 607,
  f0c: 542,
  peak: 0.313,
  fall: 1.256,
  tilt: 6.29,
  F1a: 749,
  F1b: 1882,
  F1c: 847,
  F2a: 3096,
  F2b: 2428,
  F2c: 1327,
  F3: 3681,
  F4: 6041,
  B1: 202,
  B2: 187,
  B3: 263,
  open: 0.058,
  opened: 0.326,
  close: 0.511,
  breath: 0.0575,
  jit: 0.0096,
  vib: 0.0061,
  vibf: 7.92,
  att: 0.0264,
  rel: 0.103,
  mlev: 0.292,
  ulev: 0.398,
  sub: 0.106,
  rough: 0.094,
  nasal: 0.089,
};
/** 数是哪来的：rig/ears-tune 在下面这些生理上说得通的范围里搜出来的第二名（build/ears/meow/best-2.json，取了整）。
 * dur 多长；f0a、f0b、f0c 声带起、最高、收的赫兹，peak 最高在几成处，tilt 谐波每高八度弱几分贝；F1、F2 的 a b c 是嘴闭、张、收圆时的共振峰，B 是它们多宽；
 * open、opened、close 是几成处开始张、张到头、开始收；breath 气声，jit、vib 音高的抖，sub、rough 嗓子的沙，nasal 闭嘴时走鼻子的那部分。 */
export const meow = (k, V = CAT) => {
  const L = V.dur,
    rate = k.rate,
    n = k.len(L),
    rnd = k.rnd ?? (() => k.range(0, 1)),
    gauss = () => {
      let s = 0;
      for (let i = 0; i < 6; i++) s += rnd();
      return (s - 3) * 1.414;
    };
  /** 慢慢晃的随机数，每秒换 hz 个点，中间连直线 */
  const wander = (hz) => {
    const list = Array.from({ length: Math.ceil(L * hz * 2) + 4 }, gauss);
    return (t) => {
      const u = clamp(t / L) * (list.length - 1.001),
        i = u | 0;
      return list[i] + (list[i + 1] - list[i]) * (u - i);
    };
  };
  const jit = wander(90),
    sand = wander(220);
  /** 嘴：a 是闭着，b 是张开，c 是收圆 */
  const pass =
    (a, b, c, o0 = V.open) =>
    (t) => {
      const u = t / L;
      return (
        a +
        (b - a) * smooth((u - o0) / max(V.opened - o0, 0.02)) +
        (c - b) * smooth((u - V.close) / max(1 - V.close, 0.02))
      );
    };
  const pitch = (t) => {
    const u = t / L,
      f =
        u < V.peak
          ? V.f0a * pow(V.f0b / V.f0a, smooth(u / V.peak))
          : V.f0b * pow(V.f0c / V.f0b, smooth(pow(clamp((u - V.peak) / (1 - V.peak)), V.fall)));
    return f * (1 + V.jit * jit(t) + V.vib * sin(2 * PI * V.vibf * t) * smooth((u - 0.3) / 0.3));
  };
  let ph = 0;
  const y0 = new Float32Array(n),
    amp = Array.from({ length: 25 }, (_, h) => pow(10, (-V.tilt * log2(h + 1)) / 20)),
    off = amp.map((_, h) => 0.35 * (h + 1) ** 2);
  for (let i = 0; i < n; i++) {
    const t = i / rate,
      u = t / L,
      f = pitch(t);
    ph += (2 * PI * f) / rate;
    let v = 0;
    for (let h = 0; h < 25; h++) {
      const live = clamp((11000 - (h + 1) * f) / 1500);
      if (live) v += amp[h] * live * sin((h + 1) * ph + off[h]);
    }
    v *= 1 + V.sub * sin(ph / 2);
    v *= 1 + V.rough * sand(t) * smooth((u - 0.2) / 0.15) * smooth((0.75 - u) / 0.2);
    y0[i] = v + V.breath * gauss() * 6 * (0.5 + 0.5 * smooth((u - 0.6) / 0.3));
  }
  let y = tract(y0, rate, pass(V.F1a, V.F1b, V.F1c), V.B1);
  y = tract(y, rate, pass(V.F2a, V.F2b, V.F2c, V.open * 0.7), V.B2);
  y = tract(y, rate, () => V.F3, V.B3);
  y = tract(y, rate, () => V.F4, V.B3 * 1.6);
  const w = pass(0, 1, 0),
    level = pass(V.mlev, 1, V.ulev, V.open * 0.6),
    out = new Float32Array(n);
  let last = 0,
    muf = 0,
    top = 1e-9;
  for (let i = 0; i < n; i++) {
    const t = i / rate,
      m = w(t),
      d = (y[i] - last) * 8;
    last = y[i];
    muf += (1 - exp((-2 * PI * (500 + 9000 * m)) / rate)) * (d - muf);
    out[i] =
      (d * (1 - V.nasal * (1 - m)) + muf * V.nasal * (1 - m)) *
      smooth(t / V.att) *
      smooth((L - t) / V.rel) *
      level(t);
    top = max(top, abs(out[i]));
  }
  for (let i = 0; i < n; i++) out[i] *= 0.7 / top;
  return out;
};
