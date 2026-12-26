// 混音：每条轨自己的均衡和让位，混响、回声，段落的自动化，母带。
import { sr, db, clamp, ramp, add, filt, bell, shelf, clip, shape } from "./dsp.js";
import { reverb, echo, early, ducking, times as mul, glue, monoLow, widen } from "./space.js";
import { S16 } from "../../code/beat.js";

/** 段落的推子：[秒, 分贝]，两点之间走直线。 */
const fader = (points) => (t) => {
  let i = 0;
  while (i < points.length - 1 && points[i + 1][0] <= t) i += 1;
  const [a, x] = points[i],
    [b, y] = points[i + 1] ?? points[i];
  return db(b > a ? x + (y - x) * clamp((t - a) / (b - a)) : x);
};
export const LEVEL = [
  [0, 0],
  [1.49, 0],
  [1.5, -4],
  [2.79, -1.7],
  [3, 0.6],
  [5.6, 0.8],
  [5.99, -0.8],
  [6, -0.4],
  [8.99, -0.4],
  [9, -0.2],
  [10.45, -1.5],
  [10.874, -4.8],
  [10.875, 0.8],
  [11.99, 0.6],
  [12, 0.6],
  [12.6, 0],
  [14.9, 0.3],
  [15, 0.6],
  [16.49, 0.6],
  [16.5, 0.9],
  [17.2, 0.6],
  [17.9, 0.6],
  [18, 0.3],
  [22.49, 0],
  [22.51, -6.6],
  [23.25, -4.3],
  [23.79, -3],
  [24, 1],
  [24.7, -0.7],
  [26.7, -1.1],
  [26.99, -1.4],
  [27, 2.6],
  [27.7, 1.6],
  [28.49, 0],
  [28.5, -1.6],
  [29.24, -1.6],
  [29.25, 0],
  [30, 0],
];
const WIDTH = [
  [0, 1],
  [11.99, 1],
  [12, 0.6],
  [14.99, 0.7],
  [15, 1],
  [17.99, 1],
  [18, 0.8],
  [23.79, 0.8],
  [24, 1.15],
  [30, 1.1],
];
const AIR = [
  [0, 0],
  [1.49, 0],
  [1.5, -2],
  [2.99, -2],
  [3, -1],
  [8.99, -1],
  [9, -2.5],
  [14.99, -2.5],
  [15, 0],
  [17.99, 0],
  [18, -1.5],
  [23.79, -1],
  [24, -1],
  [30, -0.7],
];
const air = (t) => 20 * Math.log10(fader(AIR)(t)) - 2;
/** 重音、鼓、和弦额外送进大厅的量 */
const FAR = [
  [0, -60],
  [2.9, -60],
  [3, 0],
  [6, -2],
  [8.9, -2],
  [9, 5],
  [11.9, 5],
  [12, -60],
  [16.4, -60],
  [16.5, -4],
  [17, -4],
  [17.1, -60],
  [23.9, -60],
  [24, 6],
  [29.1, 6],
  [29.25, 8],
];
/** 全空的地方：[从, 到, 剩下多少倍的干声, 剩下多少倍的混响] */
const HOLES = [
  [2.795, 3, 0, 0.9],
  [4.1, 4.125, 0, 0.4],
  [8.9, 9, 0, 0],
  [9.66, 9.75, 0, 0.5],
  [10.843, 10.875, 0.1, 0.6],
  [11.955, 12, 0.08, 0.4],
  [14.96, 15, 0, 0.3],
  [15.345, 15.375, 0.25, 1],
  [17.22, 17.25, 0.25, 1],
  [17.595, 17.625, 0.2, 1],
  [17.965, 18, 0.15, 0.6],
  [23.79, 24, 0, 0.6],
  [26.94, 27, 0.03, 0.4],
  [27.343, 27.375, 0.25, 0.8],
  [9.345, 9.375, 0.25, 1],
  [10.095, 10.125, 0.25, 1],
  // 重音前面抽掉三十毫秒，砸下来才有分量
  ...[3.375, 3.75, 4.5, 5.25, 6, 7.5, 13.5, 24.75, 25.5, 26.25].map((at) => [
    at - 0.032,
    at,
    0.16,
    1,
  ]),
  [29.21, 29.25, 0.08, 0.3],
  // 连珠炮：每一发前面都抽一口气
  ...[
    6.375, 6.75, 7.125, 7.6875, 7.875, 8.0625, 8.25, 8.34375, 8.4375, 8.53125, 8.625, 8.71875,
    8.8125,
  ].map((at) => [at - 0.03, at, 0.05, 0.6]),
];
/** 干声：6 毫秒收掉，到点前半毫秒放开。混响：继续往下掉，过了点用 50 毫秒慢慢回来，不会突然冒出旧的尾巴。 */
const holes = (p, wet) => {
  for (const [from, to, dry, left] of HOLES) {
    const a = Math.round(from * sr),
      b = Math.round(to * sr),
      fade = 0.006 * sr,
      back = 0.05 * sr;
    if (wet) {
      if (left >= 1) continue;
      const g = (i) => 1 - (1 - left) * Math.min(1, (i - a) / fade),
        at = (i) => g(i) * Math.exp(-(i - a) / sr / 0.2),
        end = at(b);
      for (const x of p)
        for (let i = a; i < b + back; i += 1)
          x[i] *= i < b ? at(i) : end + ((1 - end) * (i - b)) / back;
    } else
      for (const x of p)
        for (let i = a; i < b; i += 1) x[i] *= Math.max(dry, 1 - (i - a) / fade, 1 - (b - i) / 24);
  }
  return p;
};

/** 和音效的重砸同一刻落的重音：[秒, 头 30 毫秒让几成] */
const YIELD = [
  [6, 0.25],
  [8.625, 0.3],
  [8.71875, 0.3],
  [9.75, 0.12],
  [11.625, 0.45],
  [15, 0.3],
  [19.5, 0.5],
  [24, 0.52],
  [24.75, 0.25],
  [25.5, 0.25],
  [26.25, 0.3],
  [27, 0.48],
];
/** probe 只给 rig/music-stems.mjs 用：每条轨进总线之前叫它一次。 */
export const mixdown = (bus, probe) => {
  const all = [new Float32Array(bus.kick[0].length), new Float32Array(bus.kick[0].length)],
    n = Math.round(30.05 * sr); // 30 秒就拔电源，后面不用算
  for (const name of Object.keys(bus))
    if (name !== "hits") bus[name] = bus[name].map((b) => b.subarray(0, n));
  const duck = (depth, back) => ducking(n, bus.hits, depth, back);
  const soft = duck(0.55, 0.17),
    firm = duck(0.85, 0.13),
    wetDuck = duck(0.45, 0.24);
  mul(bus.sub, firm);
  mul(bus.bass, duck(0.7, 0.13));
  mul(bus.harm, soft);
  mul(bus.wide, duck(0.35, 0.17));
  mul(bus.lead, duck(0.25, 0.12));
  filt(bus.impact, "hp", 120, 0.7);
  filt(bus.bass, "hp", 85, 0.7);
  filt(bus.sub, "lp", 190, 0.7);
  // 低音推出来的泛音（90–250 赫兹）混回去：小喇叭放不出基音，靠这一层听见低音线
  const grit = clip(
    bus.sub.map((b) => b.slice()),
    3,
  );
  filt(grit, "hp", 95, 0.7, 2);
  filt(grit, "lp", 260, 0.7);
  add(bus.sub, grit, db(-7));
  bell(bus.harm, 330, -1, 1.2);
  bell(bus.harm, 1500, -2.5, 0.6);
  filt(bus.harm, "hp", 120); // 1.5 千赫兹让给主旋律
  bell(bus.lead, 3200, -2, 0.8);
  bell(bus.lead, 2000, -2.5, 0.7);
  bell(bus.lead, 400, -2.5, 1.4);
  bell(bus.lead, 1050, -2, 1.4);
  bell(bus.impact, 400, -2.5, 1.4);
  filt(bus.lead, "hp", 200);
  bell(bus.keys, 2500, -2.5, 0.8); // 18 秒起只有钢琴挑大梁，这里容易扎
  // 重音叠了很多层：先在自己的轨里收住尖峰，母带就不用去压底鼓
  clip(bus.impact, 1, 0.35);
  clip(bus.drum, 1.15);
  shape(
    bus.lead,
    fader([
      [0, 0],
      [25.49, 0],
      [25.5, 2.5],
      [25.74, 2.5],
      [25.78, 0],
      [30, 0],
    ]),
    64,
  ); // 答句的头一个 C 别被和弦里的 E♭ 盖住
  shape(
    bus.top,
    fader([
      [0, 0],
      [17.99, 0],
      [18, 3],
      [23.79, 3],
      [24, 0],
      [30, 0],
    ]),
    64,
  ); // 这一段空，镲和响指要点得清拍子
  shape(
    bus.keys,
    fader([
      [0, 0],
      [11.9, 0],
      [12, -2.5],
      [13.12, -2.5],
      [13.125, -0.5],
      [14.9, -1.5],
      [15, 0],
      [23.9, 0],
      [24, -2],
      [26.9, -2],
      [27, -1.5],
      [30, -1.5],
    ]),
    64,
  ); // 这几处的玻璃短音往后退，别抢
  const width = fader(WIDTH.map(([t, x]) => [t, 20 * Math.log10(x)]));
  widen(bus.harm, width);
  widen(bus.impact, width);
  widen(bus.keys, 1.1);
  // 17.2 起，明亮的东西被低频盖住，18 秒整再放开
  const swallow = (t) => 18000 * 0.012 ** ramp(t + 17.1, 17.1, 17.9, 0.8);
  const dim = (p) =>
    filt(
      p.map((b) => b.subarray(Math.round(17.1 * sr), Math.round(18 * sr))),
      "lp",
      swallow,
      0.6,
    );
  for (const name of ["keys", "top", "harm", "impact", "lead"]) dim(bus[name]);

  // 并行压缩：鼓另抄一份压扁，混在原来的底下。头还是原来的头，身子和屋子厚了
  const crush = bus.drum.map((b) => b.slice());
  glue(crush, { over: -30, ratio: 5, attack: 0.004, release: 0.09 });
  filt(crush, "hp", 150, 0.7);
  // 大段落多送一点进大厅，远近才分得开
  const far = fader(FAR);
  for (let c = 0; c < 2; c += 1) {
    const h = bus.hall[c],
      a = bus.impact[c],
      b = bus.drum[c],
      d = bus.harm[c],
      e = bus.lead[c];
    for (let i = 0; i < n; i += 64) {
      const g = far(i / sr);
      if (g > 0.002)
        for (let j = i, to = Math.min(n, i + 64); j < to; j += 1)
          h[j] += g * (0.1 * (a[j] + d[j]) + 0.12 * b[j] + 0.06 * e[j]);
    }
  }
  const hall = reverb(bus.hall, {
    time: 2.6,
    size: 1.12,
    damp: 5200,
    low: 220,
    pre: 0.02,
    half: true,
  });
  widen(
    hall,
    fader([
      [0, 0],
      [11.99, 0],
      [12, -4],
      [14.99, -4],
      [15, 0],
      [17.99, 0],
      [18, -2.5],
      [23.8, -2.5],
      [24, 0],
      [30, 0],
    ]),
  );
  const room = reverb(bus.room, {
    time: 0.55,
    size: 0.42,
    damp: 7500,
    low: 260,
    pre: 0.004,
    wobble: 4,
    count: 8,
  });
  const near = early(
    [0, 1].map((c) => bus.drum[c].map((x, i) => x + bus.keys[c][i] * db(2) + bus.lead[c][i])),
  );
  const rep = echo(bus.echo, { time: 3 * S16 });
  mul(hall, wetDuck);
  for (const p of [crush]) {
    dim(p);
    holes(p, false);
  }
  for (const p of [hall, room, near, rep]) {
    dim(p);
    holes(p, true);
  }
  const out = all.map((b) => b.subarray(0, n));
  const TRIM = {
    kick: -1.5,
    drum: 1,
    top: -3,
    sub: -5.5,
    bass: -1,
    harm: 2.5,
    impact: 3,
    wide: -0.5,
    lead: 1.9,
    keys: 2,
    fx: 0,
    breath: 0,
  };
  for (const [name, g] of Object.entries(TRIM)) {
    if (name !== "breath") holes(bus[name], false);
    add(out, bus[name], db(g));
    probe?.(name, bus[name], g);
  }
  add(out, hall, db(3));
  add(out, room, db(7));
  add(out, near, 1);
  add(out, crush, db(3));
  add(out, rep, db(-3));
  probe?.("hall", hall, 3);
  probe?.("room", room, 7);
  probe?.("near", near, 0);
  probe?.("echo", rep, -3);

  // 母带：最低的收干净，低频收成单声道，轻压缩，提一点空气，两倍过采样的软削波，最后在 ends.js 限幅
  filt(out, "hp", 36, 0.7, 2);
  bell(out, 42, -8, 1.2);
  bell(out, 66, 4, 1.4);
  bell(out, 125, -1.5, 1.2);
  bell(out, 155, -2, 2);
  bell(out, 225, 2.5, 1.1);
  bell(out, 410, -4, 1.2);
  bell(out, 850, -2.7, 1.4);
  bell(out, 1550, -4, 0.9);
  bell(out, 5400, -4, 1.5);
  monoLow(out, 120);
  bell(out, 260, -0.8, 0.8);
  bell(out, 3300, -1, 0.8);
  const most = glue(out, { over: -10.5, ratio: 2 });
  probe?.("压缩最多", most);
  // 两次大上扬的末尾把低音越抽越薄，砸下来时底才显得重
  for (const [from, to, top] of [
    [2.1, 3, 190],
    [22.9, 24, 230],
  ])
    filt(
      out.map((b) => b.subarray(Math.round(from * sr), Math.round(to * sr))),
      "hp",
      (t) => 8 * (top / 8) ** ramp(t, 0, to - from - 0.2),
      0.7,
    );
  shape(out, fader(LEVEL), 48);
  shelf(out, 9000, (t) => air(t));
  for (const b of out) for (let i = 0; i < n; i += 1) b[i] *= 0.725;
  probe?.("削波前", out, 0);
  clip(out, 1.55);
  // 给音效的重砸让一口，编辑器的总限幅就不用一把压下去再慢慢放
  for (const [at, less] of YIELD) {
    const from = Math.round((at - 0.001) * sr);
    for (const b of out)
      for (let i = 0; i < 0.03 * sr; i += 1)
        b[from + i] *= 1 - less * Math.min(1, i / (0.001 * sr)) * clamp((0.03 - i / sr) / 0.018);
  }
  return all;
};
