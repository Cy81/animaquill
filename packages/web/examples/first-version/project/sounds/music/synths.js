// 乐器。每件都返回一段立体声，音量在混音里再定。
import {
  sr,
  TAU,
  hz,
  clamp,
  mixr,
  smooth,
  pair,
  Svf,
  filt,
  shape,
  adsr,
  drive,
  push,
  tail,
  add,
  noise,
  bell,
  norm,
  SAW,
  SQUARE,
  PULSE,
  SOFT,
  SIZE,
  pick,
} from "./dsp.js";
const { sin, exp, min, max, abs, PI, sqrt, round } = Math;

/** 一叠失谐的振荡器。notes 是音高（半音），bend(t) 是弯音（半音）。 */
export const stack = ({
  len,
  notes,
  uni = 7,
  det = 0.16,
  width = 1,
  wave = SAW,
  bend,
  rand,
  start,
}) => {
  const out = pair(len),
    [L, R] = out,
    n = L.length,
    voices = [],
    TURN = 2 ** 32 / sr,
    FR = 1 / 2 ** 20;
  notes.forEach((note, k) => {
    for (let u = 0; u < uni; u += 1) {
      const off = uni > 1 ? (u / (uni - 1)) * 2 - 1 : 0;
      const f = hz(note + Math.sign(off) * abs(off) ** 1.3 * det + (uni > 1 ? rand() * 0.012 : 0));
      const pan = off * width * (k % 2 ? -1 : 1);
      const a = (0.45 + 0.55 * (1 - abs(off))) / sqrt(uni * notes.length);
      voices.push([
        f,
        a * sqrt((1 - pan) / 2) * 1.414,
        a * sqrt((1 + pan) / 2) * 1.414,
        (start ?? ((rand() + 1) / 2) * SIZE) * 2 ** 20,
      ]);
    }
  });
  if (voices.length % 2) voices.push([100, 0, 0, 0]);
  // 相位是 32 位整数，自己会绕回来；两个振荡器一趟，省一半读写。
  for (let v = 0; v < voices.length; v += 2) {
    const [f1, l1, r1, p1] = voices[v],
      [f2, l2, r2, p2] = voices[v + 1];
    let a = p1 | 0,
      b = p2 | 0;
    // 真乐器、老合成器的音高都站不稳：每个声部自己慢慢晃两三音分。只有一个声部的是定音准的芯，不晃
    const sway = voices.length > 2 && !start ? 0.0016 : 0,
      w1 = 1.9 + (p1 % 977) / 250,
      w2 = 1.7 + (p2 % 911) / 230,
      step = bend ? 64 : sway ? 1024 : n;
    for (let from = 0; from < n; from += step) {
      const at = from / sr,
        g = bend ? 2 ** (bend(at) / 12) : 1,
        g1 = g * (1 + sway * sin(w1 * at + p1)),
        g2 = g * (1 + sway * sin(w2 * at + p2)),
        A = pick(wave, f1 * g),
        B = pick(wave, f2 * g),
        ia = (f1 * g1 * TURN) | 0,
        ib = (f2 * g2 * TURN) | 0,
        to = min(n, from + step);
      for (let i = from; i < to; i += 1) {
        const j = a >>> 20,
          k = b >>> 20,
          u = A[j],
          w = B[k];
        const x = u + (A[j + 1] - u) * (a & 0xfffff) * FR,
          y = w + (B[k + 1] - w) * (b & 0xfffff) * FR;
        L[i] += x * l1 + y * l2;
        R[i] += x * r1 + y * r2;
        a = (a + ia) | 0;
        b = (b + ib) | 0;
      }
    }
  }
  return out;
};

/** 大和弦：开着的失谐锯齿，滤波先开后收。 */
export const chord = ({
  len,
  notes,
  rand,
  bright = 9000,
  dark = 900,
  close = 0.18,
  hold = len * 0.6,
  rel = 0.25,
  a = 0.002,
  dec = 0.5,
  sus = 0.6,
  q = 0.9,
  det = 0.17,
  dirt = 1.4,
  bend,
  uni = 7,
  low = 130,
}) => {
  // 分成两组人：低的一组暗、收得慢，高的一组亮、收得快，晚三毫秒到。像一个声部叠一个声部，不是一个键
  const cut = Math.ceil(notes.length / 2),
    under = stack({ len, notes: notes.slice(0, cut), rand, det, bend, uni });
  filt(
    under,
    "lp",
    (t) => dark * 0.8 + (bright * 0.5 - dark * 0.8) * exp(-t / (close * 1.3)),
    q,
    2,
  );
  const p = stack({
    len,
    notes: notes.slice(cut).length ? notes.slice(cut) : notes,
    rand,
    det,
    bend,
    uni,
  });
  add(
    p,
    stack({
      len,
      notes: notes.slice(-2).map((x) => x + 12),
      rand,
      det: det * 0.8,
      bend,
      uni: 5,
      wave: PULSE,
    }),
    0.4,
  );
  filt(p, "lp", (t) => dark + (bright - dark) * exp(-t / close), q, 2);
  add(p, under, sqrt(cut / max(1, notes.length - cut)));
  // 琴身的共鸣，和弓咬弦的那一口
  bell(p, 270, 2, 1.2);
  bell(p, 1150, -1.5, 1);
  bell(p, 2700, 2, 1);
  filt(p, "hp", low, 0.7);
  norm(p);
  drive(p, dirt * 0.65, 0.12);
  const bite = noise(min(len, 0.06), rand, 0.5);
  filt(bite, "bp", 2600, 0.8);
  shape(bite, (t) => exp(-t / 0.009), 4);
  add(p, norm(bite), 0.1 * min(1, bright / 9000));
  return tail(shape(p, adsr(a, dec, sus, hold, rel)));
};

/** 铺底：慢慢开的垫子，cut(t) 是滤波。 */
export const pad = ({
  len,
  notes,
  rand,
  cut = () => 1200,
  a = 0.3,
  rel = 0.6,
  bend,
  det = 0.2,
  low = 160,
  q = 0.8,
}) => {
  const p = stack({ len, notes, rand, det, uni: 6, bend });
  add(
    p,
    stack({ len, notes: notes.map((x) => x + 12), rand, det: 0.1, uni: 3, wave: SOFT, bend }),
    0.5,
  );
  filt(p, "lp", cut, q, 2);
  filt(p, "hp", low);
  return tail(shape(chorus(p), adsr(a, 9, 1, len - rel, rel * 1.4)), 20);
};

/** 合唱：两路调制的短延迟。 */
export const chorus = (p, depth = 0.0022, rate = 0.7, wet = 0.45) => {
  for (let c = 0; c < 2; c += 1) {
    const src = p[c].slice();
    for (let i = 0; i < src.length; i += 1) {
      const t = i / sr;
      const d = (0.009 + depth * sin(TAU * rate * t + c * 1.7)) * sr,
        at = i - d;
      if (at < 1) continue;
      const j = at | 0;
      p[c][i] = p[c][i] * (1 - wet * 0.4) + wet * (src[j] + (src[j + 1] - src[j]) * (at - j));
    }
  }
  return p;
};

/** 两段声音有多同相：正数是互相加强。 */
export const alike = ([a, c], [b, d]) => {
  let s = 0;
  const n = min(a.length, b.length);
  for (let i = 0; i < n; i += 2) s += (a[i] + c[i]) * (b[i] + d[i]);
  return s;
};

/** 主音：锯齿加方波，带揉弦和一点滑音。 */
export const lead = ({
  len,
  note,
  rand,
  from = note,
  bright = 7500,
  hold = len * 0.75,
  rel = 0.22,
  bend,
}) => {
  // 三层像三个人：揉弦的快慢、深浅、早晚都不一样
  const by = (rate, deep, wait, turn) => (t) =>
    (from - note) * exp(-t / 0.022) +
    deep * clamp((t - wait) / 0.2) * sin(TAU * rate * t + turn) +
    (bend ? bend(t) : 0);
  const b = by(5.6, 0.11, 0.16, 0),
    up = by(5.1, 0.16, 0.1, 2 + rand()),
    down = by(4.6, 0.09, 0.22, 4 + rand());
  const p = stack({ len, notes: [note], rand, uni: 7, det: 0.13, bend: b });
  add(
    p,
    stack({ len, notes: [note], rand, uni: 2, det: 0.04, width: 0.3, wave: SQUARE, bend: b }),
    0.55,
  );
  add(p, stack({ len, notes: [note + 12], rand, uni: 5, det: 0.16, bend: up }), 0.36, 0.004);
  add(p, stack({ len, notes: [note - 12], rand, uni: 3, det: 0.09, bend: down }), 0.5);
  // 一条不失谐的芯，相位对准上面那一叠：失谐的几条碰巧抵消时，音也不会塌
  const core = (start) =>
    stack({ len, notes: [note], rand, uni: 1, wave: SOFT, bend: b, start: start * SIZE });
  add(p, core((Math.atan2(alike(p, core(0.25)), alike(p, core(0))) / TAU + 1) % 1), 0.95);
  filt(p, "lp", (t) => 1700 + (bright - 1700) * (0.42 + 0.58 * exp(-t / 0.13)), 0.85, 2); // 头亮，长音收圆
  bell(p, 620, 1.5, 1.2);
  bell(p, 2300, -2, 0.9);
  filt(p, "hp", 200);
  norm(p);
  drive(p, 1.1, 0.15);
  return tail(shape(p, adsr(0.003, 0.3, 0.72, hold, rel)));
};

const VOWELS = {
  a: [760, 1220, 2650, 3500],
  o: [470, 860, 2500, 3300],
  e: [480, 1850, 2600, 3600],
  i: [310, 2150, 2950, 3700],
  u: [340, 760, 2300, 3200],
};
/**
 * 一群人一起喊：每个嗓子有自己的音准、揉弦、嗓门大小、开口的早晚和站的位置，元音从 from 变到 to。
 * 第一共振峰永远不低于基音，所以音要放在 C4–A♭4；再高就只剩哨子了，旋律交给主音和铜管。
 */
export const crowd = ({
  len,
  notes,
  rand,
  voices = 5,
  from = "a",
  to = "o",
  hold = len * 0.7,
  a = 0.012,
  rel = 0.14,
  move = 0.14,
  spread = 0.018,
  air = 0.1,
  scoop = 1.2,
  wide = 0.5,
}) => {
  const out = pair(len),
    n = out[0].length,
    gains = [1, 0.62, 0.34, 0.2],
    qs = [5, 8, 10, 11];
  for (const note of notes)
    for (let v = 0; v < voices; v += 1) {
      const late = round((0.004 + (spread * (rand() + 1)) / 2) * sr * (v ? 1 : 0)),
        off = 0.15 * rand(),
        rate = 5.4 + 0.6 * rand(),
        turn = 3 * rand(),
        slide = scoop * (0.7 + 0.4 * rand()),
        deep = 0.13 + 0.06 * rand();
      const size = 1 + 0.07 * rand(),
        pan = voices > 1 ? ((v / (voices - 1)) * 2 - 1) * wide : 0,
        gl = sqrt((1 - pan) / 2),
        gr = sqrt((1 + pan) / 2);
      const [src] = stack({
        len,
        notes: [note],
        rand,
        uni: 1,
        bend: (t) =>
          off -
          slide * exp(-t / 0.035) +
          deep * clamp((t - 0.1) / 0.2) * sin(TAU * rate * t + turn) +
          0.03 * sin(TAU * 11.3 * t + turn * 5),
      });
      // 声带的高频比锯齿收得快，再加一口气
      let soft = 0;
      const k = 1 - exp((-TAU * 1900) / sr);
      for (let i = 0; i < n; i += 1) {
        soft += (src[i] - soft) * k;
        src[i] = 0.75 * soft + 0.25 * src[i] + air * rand() * 0.5;
      }
      const f0 = hz(note) * 1.05;
      for (let f = 0; f < 4; f += 1) {
        const s = new Svf(),
          [L, R] = out,
          dry = f ? 0 : 0.06;
        let s1 = 0,
          s2 = 0;
        for (let at = late; at < n; at += 64) {
          s.set(
            max(mixr(VOWELS[from][f], VOWELS[to][f], 1 - exp(-at / sr / move)) * size, f ? 0 : f0),
            qs[f],
          );
          const { a1, a2, a3 } = s,
            g = s.k * gains[f],
            end = min(n, at + 64);
          for (let i = at; i < end; i += 1) {
            const x = src[i - late],
              v3 = x - s2,
              v1 = a1 * s1 + a2 * v3,
              v2 = s2 + a2 * s1 + a3 * v3,
              y = v1 * g + x * dry;
            s1 = 2 * v1 - s1;
            s2 = 2 * v2 - s2;
            L[i] += y * gl;
            R[i] += y * gr;
          }
        }
      }
    }
  filt(out, "hp", 170);
  bell(norm(out), 2900, 3, 0.8);
  drive(norm(out), 0.9);
  return tail(shape(out, adsr(a, 0.5, 0.8, hold, rel)), 12);
};

/** 调频的音：index 是亮度，随时间收。 */
export const fm = ({
  len,
  note,
  ratio = 2,
  index = 3,
  fall = 0.08,
  dec = 0.3,
  ratio2 = 0,
  index2 = 0,
  width = 0.0001,
  a = 0.001,
  bend,
}) => {
  const out = pair(len),
    f = hz(note);
  for (let c = 0; c < 2; c += 1) {
    const g = f * (1 + (c ? width : -width) / 2);
    let ph = 0;
    for (let i = 0; i < out[c].length; i += 1) {
      const t = i / sr;
      ph += (TAU * g * (bend ? 2 ** (bend(t) / 12) : 1)) / sr;
      const m =
        0.7 * index * exp(-t / fall) * sin(ph * ratio + c * 0.04) +
        (index2 ? index2 * exp(-t / (fall * 0.35)) * sin(ph * ratio2) : 0);
      out[c][i] = sin(ph + m) * exp(-t / dec) * min(1, t / a);
    }
  }
  return tail(out);
};

/** 拨弦一样的合成短音：锯齿加很快的滤波，加玻璃一样的头。 */
export const pluck = ({
  len = 0.5,
  note,
  rand,
  bright = 6000,
  close = 0.05,
  dec = 0.16,
  glass = 0.35,
}) => {
  const p = stack({ len, notes: [note], rand, uni: 5, det: 0.1 });
  filt(p, "lp", (t) => 350 + bright * exp(-t / close), 1.4, 2);
  norm(p);
  add(p, fm({ len, note: note + 12, ratio: 3.01, index: 1.4, fall: 0.03, dec: 0.14 }), glass * 0.6);
  return tail(shape(filt(p, "hp", 180), adsr(0.001, dec, 0, len, 0.1)));
};

/** 钢琴：带非谐性的泛音，两根弦微微走音，加琴槌的敲击。 */
export const piano = ({ len = 1.4, note, rand, hard = 0.6, hold = len, damp = 0.09 }) => {
  const out = pair(len),
    f0 = hz(note),
    n = out[0].length;
  const B = 0.00028 * 2 ** ((note - 60) / 14),
    life = 1.9 * 2 ** ((60 - note) / 20);
  for (let h = 1; h <= 26; h += 1) {
    const f = f0 * h * sqrt(1 + B * h * h);
    if (f > 11000) break;
    const a =
      (abs(sin(PI * h * 0.121)) + 0.06) * exp(-h * mixr(0.42, 0.13, hard)) * (1 + 0.15 * rand());
    const t1 = life / (1 + 0.32 * h),
      k1 = exp(-1 / (t1 * sr)),
      k2 = exp(-1 / (t1 * 0.28 * sr)),
      [L, R] = out;
    // 两根弦，各自微微走音，先快后慢地衰减
    const str = [-1, 1].map((s) => {
      const w = (TAU * f * 2 ** ((s * (0.45 + 0.2 * rand())) / 1200)) / sr,
        pan = 0.5 + s * 0.22 + 0.1 * rand();
      return [
        2 * Math.cos(w),
        sin(-w + 0.4 * h),
        sin(-2 * w + 0.4 * h),
        Math.cos((pan * PI) / 2),
        sin((pan * PI) / 2),
      ];
    });
    const [[ca, , , la, ra], [cb, , , lb, rb]] = str;
    let [[, a1, a2], [, b1, b2]] = str,
      e1 = 0.45 * a,
      e2 = 0.55 * a;
    const stop = min(n, round(t1 * 9 * sr));
    for (let i = 0; i < stop; i += 1) {
      const x = ca * a1 - a2,
        y = cb * b1 - b2,
        e = e1 + e2;
      a2 = a1;
      a1 = x;
      b2 = b1;
      b1 = y;
      e1 *= k1;
      e2 *= k2;
      L[i] += (x * la + y * lb) * e;
      R[i] += (x * ra + y * rb) * e;
    }
  }
  norm(out);
  // 琴槌：毡子敲弦的“嗒”，键落到底、音板一震的“咚”
  const knock = noise(0.05, rand, 0.3);
  filt(knock, "bp", 1100 + 1900 * hard, 0.8);
  shape(knock, (t) => exp(-t / 0.005), 4);
  add(out, knock, 0.4 * hard);
  const thump = noise(0.12, rand, 0.4);
  filt(thump, "bp", 210, 1.8);
  shape(thump, (t) => exp(-t / 0.03), 8);
  add(out, norm(thump), 0.16 * hard);
  bell(out, 240, 2, 0.9);
  bell(out, 2700, 2.5 * hard, 0.8);
  return tail(
    shape(out, (t) => min(1, t / 0.0012) * (t > hold ? exp(-(t - hold) / damp) : 1), 8),
    15,
  );
};

/** 拨奏：一根弦（延迟环）加琴身的共鸣。 */
export const pizz = ({ len = 0.7, note, rand, ring = 0.985, soft = 0.5 }) => {
  const out = pair(len),
    n = out[0].length; // 两边是同一根弦，宽度交给声像和混响：各算各的话，高音飘在两耳没有定位
  {
    const period = sr / hz(note) - 0.5;
    const whole = Math.floor(period),
      frac = period - whole;
    const line = new Float32Array(whole + 2);
    let s = 0;
    for (let i = 0; i < line.length; i += 1) {
      s += (0.8 * rand() + 0.35 * rand() - s) * (1 - soft * 0.8);
      line[i] = s * sin((PI * i) / line.length);
    }
    let last = 0,
      at = 0;
    const size = line.length;
    for (let i = 0; i < n; i += 1) {
      const a = line[(at + size - whole) % size],
        b = line[(at + size - whole - 1 + size) % size];
      const x = a + (b - a) * frac,
        y = (x + last) * 0.5 * ring;
      last = x;
      line[at] = y;
      at = (at + 1) % size;
      out[0][i] = x;
    }
  }
  out[1].set(out[0]);
  bell(bell(bell(out, 290, 6, 3), 520, 4, 3), 1400, 3, 2);
  filt(out, "hp", 90);
  norm(out);
  return tail(shape(out, (t) => min(1, t / 0.001) * exp(-t / (len * 0.3)), 8));
};

/** 低音里的最低一层：正弦加一点二、三次泛音。低过 F1（43 Hz）的音，基音自动让给高八度，小喇叭也推得动。start 是开头的相位（圈）。 */
export const sub = ({
  len,
  note,
  bend,
  a = 0.004,
  hold = len - 0.03,
  rel = 0.05,
  rich = 0.25,
  start = 0,
}) => {
  const p = pair(len),
    f = hz(note);
  let ph = start * TAU,
    g1 = 1,
    g2 = 0,
    w = 0;
  for (let i = 0; i < p[0].length; i += 1) {
    if ((i & 31) === 0) {
      const now = f * (bend ? 2 ** (bend(i / sr) / 12) : 1),
        k = clamp((now - 37) / 6);
      w = (TAU * now) / sr;
      g1 = mixr(0.36, 1, k);
      g2 = mixr(1, 0.3 + rich * 0.6, k);
    }
    ph += w;
    p[0][i] = g1 * sin(ph) + g2 * sin(2 * ph) + rich * 0.4 * sin(3 * ph);
  }
  p[1].set(p[0]);
  return tail(shape(p, adsr(a, 2, 0.85, hold, rel)));
};

/** 中间一层低音：失谐的锯齿，推过一次、滤一次再推一次，有喉音。 */
export const growl = ({
  len,
  note,
  rand,
  cut = (t) => 300 + 2600 * exp(-t / 0.09),
  q = 1.6,
  dirt = 3,
  hold = len - 0.05,
  rel = 0.07,
  bend,
  vowel = 0,
  uni = 3,
  det = 0.14,
}) => {
  const p = stack({ len, notes: [note, note + 12], rand, uni, det, width: 0.7, bend });
  add(p, stack({ len, notes: [note + 12], rand, uni: 1, wave: SQUARE, bend }), 0.4);
  norm(p);
  drive(p, dirt * 0.65, 0.2);
  filt(p, "lp", cut, min(q, 1.9), 2);
  if (vowel) {
    const wet = [p[0].slice(), p[1].slice()];
    filt(wet, "bp", (t) => 450 + cut(t) * 0.45, 2.2);
    add(p, wet, vowel * 0.7);
  }
  filt(p, "hp", 95, 0.7);
  bell(p, 2400, -3, 0.8);
  filt(p, "lp", 5200, 0.6);
  norm(p);
  drive(p, 1); // 像从音箱里放出来再收进去：五千赫以上没有毛刺
  return tail(shape(p, adsr(0.003, 0.6, 0.8, hold, rel)));
};

/**
 * 铜管：吹开时从暗到亮，再收回来。滤波、推多狠都跟着同一条“气”走；起音慢，敲的那一下交给同时的鼓。
 * a 是吹到最亮要多久，open 是最亮时的截止频率，breath 是气声。
 */
export const brass = ({
  len,
  notes,
  rand,
  open = 2600,
  a = 0.06,
  soft = 0.03,
  hold = len * 0.55,
  rel = 0.7,
  fall = 0.3,
  bend,
  uni = 7,
}) => {
  const b = (t) => -0.7 * exp(-t / 0.03) + (bend ? bend(t) : 0);
  const blow = (t) => (t < a ? smooth(t / a) : 0.4 + 0.6 * exp(-(t - a) / fall));
  // 圆号一组：暗、厚、吹开得慢，站得宽；小号一组：亮、快、靠中间，晚几毫秒
  const few = max(2, uni >> 1),
    p = stack({ len, notes, rand, uni: uni - few + 1, det: 0.22, bend: b });
  const tr = stack({
    len,
    notes,
    rand,
    uni: few,
    det: 0.09,
    width: 0.55,
    bend: (t) => b(t) - 0.35 * exp(-t / 0.05),
  });
  norm(p);
  drive(p, 1.8, 0.2);
  filt(p, "lp", (t) => 230 * ((open * 0.6) / 230) ** blow(t * 0.8), 1.1, 2);
  bell(p, 460, 3, 1.3);
  norm(tr);
  drive(tr, 1.6, 0.25);
  filt(tr, "lp", (t) => 300 * ((open * 1.15) / 300) ** blow(t), 1.3, 2);
  bell(tr, 1250, 4, 1.4);
  bell(tr, 2500, 2, 1.2);
  // 嘴唇刚震起来时站不稳，抖几下才稳住
  shape(tr, (t) => 1 + 0.16 * sin(TAU * 31 * t) * exp(-t / 0.09), 8);
  norm(p);
  add(p, norm(tr), 0.62, 0.003);
  norm(p);
  push(p, (t) => 0.8 + (notes.length > 2 ? 0.7 : 1.3) * blow(t));
  const air = noise(len, rand, 0.6);
  filt(air, "bp", 1900, 0.8);
  shape(air, (t) => blow(t) * (0.55 + 1.1 * exp(-t / 0.05)));
  add(p, norm(air), 0.075);
  filt(p, "hp", 60);
  norm(p);
  return tail(shape(p, adsr(soft, 1.2, 0.75, hold, rel)), 30);
};

/** 往上扬（或往下坠）的噪声，两边各走各的。 */
export const sweep = ({
  len,
  rand,
  from = 300,
  to = 9000,
  pow = 1.6,
  q = 1.2,
  vol = (k) => k ** 1.8,
  flutter = 0,
}) => {
  const p = noise(len, rand, 0.6);
  const cut = (t) => from * (to / from) ** ((t / len) ** pow);
  const air = [p[0].slice(), p[1].slice()];
  filt(p, "bp", cut, q);
  filt(air, "hp", (t) => min(cut(t) * 1.5, 15000), 0.7);
  add(p, air, 0.22);
  return tail(
    shape(
      p,
      (t) => vol(min(1, t / len)) * (flutter ? 1 - 0.55 * (0.5 + 0.5 * sin(TAU * flutter(t))) : 1),
    ),
    4,
  );
};
