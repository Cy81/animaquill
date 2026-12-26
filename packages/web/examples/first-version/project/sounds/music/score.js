// 谱子：每一件乐器在第几秒响、多响、进哪条轨。时间都是全片的秒。
import { BEAT, BAR, S8, S16, END } from "../../code/beat.js";
import {
  rng,
  sr,
  db,
  ramp,
  smooth,
  pair,
  add,
  peak,
  filt,
  shape,
  noise,
  norm,
  drive,
  tail,
  bell,
} from "./dsp.js";
import { widen } from "./space.js";
import * as S from "./synths.js";
import * as D from "./drums.js";
import * as X from "./extra.js";
const { exp, sin, PI, min, max, round, sqrt } = Math;

export const BUSES = [
  "impact",
  "wide",
  "kick",
  "drum",
  "top",
  "sub",
  "bass",
  "harm",
  "lead",
  "keys",
  "fx",
  "breath",
  "hall",
  "room",
  "echo",
];
/** 动机：[第几个十六分音符, 音高]。问句落到 E♭，答句翻上 C 再落到 B♭。 */
export const ASK = [
  [0, 72],
  [3, 77],
  [6, 79],
  [8, 80],
  [12, 75],
];
export const ANSWER = [
  [0, 72],
  [3, 77],
  [6, 79],
  [8, 84],
  [12, 82],
];
const FM = [53, 60, 65, 68, 72],
  DB = [49, 56, 60, 65, 68],
  AB = [56, 60, 63, 70, 72],
  EB = [51, 58, 63, 67, 70],
  SUS = [51, 58, 63, 68, 70],
  C7 = [48, 58, 60, 64, 67];

export const write = (rand) => {
  const n = round(END * sr);
  const bus = Object.fromEntries(
    BUSES.map((name) => [name, [new Float32Array(n), new Float32Array(n)]]),
  );
  bus.hits = []; // 底鼓的时刻，别的声音给它让位
  /** 放一件声音：峰值先归一，gain 是分贝；hall、room、echo 是送进混响和回声的量（倍数）。 */
  const put = (to, p, at, gain, { hall = 0, room = 0, echo = 0, pan = 0 } = {}) => {
    const g = db(gain) / peak(p);
    if (pan)
      for (let i = 0; i < p[0].length; i += 1) {
        p[0][i] *= sqrt(1 - pan);
        p[1][i] *= sqrt(1 + pan);
      }
    add(bus[to], p, g, at);
    if (hall) add(bus.hall, p, g * hall, at + (to === "lead" ? 0.02 : 0)); // 主旋律的混响晚一点来，人站在前面
    if (room) add(bus.room, p, g * room, at);
    if (echo) add(bus.echo, p, g * echo, at);
  };
  /** 每一段的随机数自成一路：改了这一段，别的段一个采样都不变。数字是挑过的，失谐的几把琴不会碰巧互相抵消。 */
  const PICK = { 3: 3, 6: 3, 9: 5, 12: 8, 15: 4, 18: 2, 21: 6, 24: 1, 27: 2 };
  const own = (at) => {
    rand = rng(at * 100 + PICK[at]);
  };
  const copy = (p) => p.map((b) => b.slice());

  // 鼓先各做几份，用的时候抄。
  const kit = {
    kick: D.kick({ rand }),
    big: D.kick({
      rand,
      len: 0.75,
      tone: 43.65,
      top: 240,
      hold: 0.08,
      dec: 0.17,
      click: 0.55,
      push: 2.4,
    }),
    heart: (() => {
      // 心跳：胸口的一闷，加一层 F3 的短音，手机上听见的是这一层
      const p = filt(
          D.kick({
            rand,
            len: 0.5,
            tone: 44,
            top: 180,
            fall: 0.03,
            hold: 0.03,
            dec: 0.12,
            click: 0,
            push: 3,
          }),
          "lp",
          1400,
        ),
        skin = pair(0.16);
      for (let i = 0; i < skin[0].length; i += 1) {
        const t = i / sr;
        skin[0][i] = skin[1][i] =
          sin(2 * PI * 175 * t + 1.2 * exp(-t / 0.004)) * exp(-t / 0.035) * min(1, t / 0.0008) +
          0.25 * sin(2 * PI * 350 * t) * exp(-t / 0.018);
      }
      return add(norm(p), norm(tail(skin)), db(-6));
    })(),
    soft: D.kick({ rand, len: 0.3, tone: 50, top: 150, dec: 0.07, click: 0.2, push: 1.4 }),
    snare: D.snare({ rand }),
    fat: D.snare({ rand, len: 0.5, tone: 172, wires: 0.17, body: 1, clap: 0.7, push: 2.3 }),
    tight: D.snare({ rand, len: 0.2, tone: 235, wires: 0.055, body: 0.7, clap: 0.15 }),
    clap: D.clapping({ rand }),
    roll: filt(
      D.snare({ rand, len: 0.13, tone: 260, wires: 0.04, body: 0.35, clap: 0.3 }),
      "hp",
      420,
    ),
    taiko: D.taiko({ rand }),
    low: D.taiko({ rand, tone: 47, dec: 0.4, len: 1.4 }),
    tom: D.taiko({ rand, tone: 96, dec: 0.2, len: 0.5 }),
    crash: [0, 1, 2].map(() => D.crash({ rand, len: 1.6 })),
    long: [0, 1].map(() => D.crash({ rand, len: 2.4, dec: 0.8 })),
    snap: D.snap({ rand }),
    tick: D.tick({ rand }),
    wood: D.tick({ rand, tone: 1150 }),
    boom: D.boom({ rand }),
    wall: D.wall({ rand }),
    huge: D.wall({ rand, hold: 0.27 }),
    hats: [0, 1, 2].map(() => D.hat({ rand })),
    open: D.hat({ rand, len: 0.3, dec: 0.085 }),
    shake: [0, 1].map(() => D.shaker({ rand })),
  };
  /** 和大底鼓同时起的最低音：八个起始相位里挑一个和底鼓最同相的，两边才是加起来，不是互相抵消。 */
  const low8 = filt(copy(kit.big), "lp", 80)[0];
  const deep = (at, gain, o) => {
    let best = -1e9,
      start = 0;
    for (let k = 0; k < 8; k += 1) {
      const p = S.sub({
        ...o,
        len: min(o.len, 0.4),
        hold: min(o.hold ?? 9, 0.37),
        start: k / 8,
      })[0];
      let dot = 0;
      for (let i = round(0.01 * sr); i < min(p.length, 0.3 * sr); i += 4)
        dot += p[i] * low8[i] * (0.15 + 0.85 * smooth(i / sr / 0.13));
      if (dot > best) {
        best = dot;
        start = k / 8;
      }
    }
    put("sub", S.sub({ ...o, start }), at, gain);
  };
  const kick = (at, gain = -3, which = "kick", force = 1) => {
    put("kick", copy(kit[which]), at, gain);
    bus.hits.push([at, force]);
  };
  const hitDrum = (name, at, gain, sends) => put("drum", copy(kit[name]), at, gain, sends);
  const snare = (at, gain = -5, which = "snare") =>
    hitDrum(which, at, gain, { room: 0.3, hall: 0.05 });
  let hatN = 0;
  const hat = (at, gain = -20, pan = 0) =>
    put("top", copy(kit.hats[(hatN += 1) % 3]), at, gain + rand() * 1.2, { pan, room: 0.08 });
  const openHat = (at, gain = -19) => put("top", copy(kit.open), at, gain, { room: 0.1 });
  let crashN = 0; // 几份镲轮着敲，不会听出是同一个录音
  const crash = (at, gain = -13, which = "crash") =>
    put("top", copy(kit[which][(crashN += 1) % kit[which].length]), at, gain, { hall: 0.12 });
  const boom = (at, gain = -6) => {
    put("fx", copy(kit.boom), at, gain, { hall: 0.18 });
  };
  const wall = (at, gain = -8, which = "wall") =>
    put("impact", copy(kit[which]), at, gain, { hall: 0.15 });
  const riser = (at, len, gain, o = {}) =>
    put("fx", S.sweep({ len, rand, ...o }), at, gain, { hall: 0.12 });
  /** 倒着的镲：吸进下一拍。 */
  const suck = (to, len, gain, where = "fx") => {
    const p = D.crash({ rand, len, dec: len * 0.28 }).map((side) => side.toReversed());
    tail(p, 2);
    put(where, p, to - len, gain, where === "fx" ? { hall: 0.1 } : {});
  };
  const tune = (at, notes, play) =>
    notes.forEach(([s, note], i) =>
      play(at + s * S16, note, i, ((notes[i + 1]?.[0] ?? 16) - s) * S16),
    );
  /** 重音的和弦：走 impact 轨，不给底鼓让位，和鼓同一刻到。 */
  const stab = (at, notes, len, gain, o = {}, to = "impact") =>
    put(
      to,
      S.chord({ len: len + 0.25, hold: len, rel: 0.2, notes, rand, uni: 5, ...o }),
      at,
      gain,
      { hall: 0.16, room: 0.12 },
    );
  /** 记号：全片每次唱动机都带着的同一声短短的“嗒”，嗓子加玻璃拨弦，音色不变，耳朵才记得住是同一句。 */
  const said = new Map();
  const sign = (at, note, gain, sends = { room: 0.25, hall: 0.12 }) => {
    if (!said.has(note)) {
      const p = S.crowd({
        len: 0.17,
        hold: 0.07,
        rel: 0.09,
        notes: [note > 80 ? note - 24 : note - 12],
        rand,
        voices: 3,
        spread: 0.002,
        a: 0.002,
        from: "i",
        to: "a",
        move: 0.03,
        scoop: 0.6,
        wide: 0.25,
      });
      said.set(
        note,
        add(
          norm(p),
          norm(
            S.pluck({ len: 0.17, note, rand, bright: 5000, close: 0.03, dec: 0.07, glass: 0.6 }),
          ),
          0.6,
        ),
      );
    }
    put("lead", copy(said.get(note)), at, gain, sends);
  };
  /** 重音前的真空里留的一口气：to 那一刻的人声和弦倒着放，越来越近，到点断掉。 */
  const inhale = (to, notes, len, gain) => {
    const p = shape(
      S.crowd({
        len,
        hold: len,
        rel: 0.01,
        notes,
        rand,
        voices: 3,
        wide: 0.9,
        from: "a",
        to: "u",
        move: 0.06,
        a: 0.004,
        spread: 0,
        scoop: 0,
      }),
      (t) => exp(-t / 0.055),
    );
    const inward = p.map((side) => side.toReversed());
    put("breath", tail(inward, 3), to - len, gain);
  };
  /** 藏在人堆里的一个人：大家突然停了，只剩他还唱着那个没解决的音。 */
  const alone = (from, to, note, gain) =>
    put(
      "breath",
      shape(
        S.crowd({
          len: to - from,
          hold: to - from,
          rel: 0.01,
          notes: [note],
          rand,
          voices: 1,
          from: "o",
          to: "a",
          move: 0.35,
          a: 0.1,
          scoop: 0,
          air: 0.16,
        }),
        (t) => 0.45 + 0.55 * ramp(t, 0, to - from),
      ),
      from,
      gain,
    );
  const bass = (at, len, note, gain, o = {}, under = -7) => {
    (o.lock ? deep : (t, g, x) => put("sub", S.sub(x), t, g))(at, under, {
      len,
      note,
      bend: o.bend,
    });
    put("bass", S.growl({ len, note, rand, ...o }), at, gain + 3.5, { room: 0.05 });
  };

  // ———— 0–1.5 打字：低音线、心跳、滤过的动机 ————（持续的低音在 ends.js，首尾要接上）
  put("kick", copy(kit.heart), 0, -5.5);
  put("kick", copy(kit.heart), BEAT * 2, -4);
  put("kick", copy(kit.heart), S8 * 1.35, -13);
  put("kick", copy(kit.heart), BEAT * 2 + S8 * 1.35, -11);
  // 第 0 帧就有一下：响指加 F 小调的短拨弦，最高音是动机的 C
  put("keys", copy(kit.snap), 0, -13, { room: 0.4, hall: 0.15 });
  [60, 65, 68].forEach((note, i) =>
    put("keys", S.pluck({ len: 0.4, note, rand, bright: 3200, dec: 0.11, glass: 0.2 }), 0, -15, {
      hall: 0.3,
      pan: (i - 1) * 0.3,
    }),
  );
  tune(0, ASK, (at, note, i) => {
    // 和键音同一个音、同一刻，叠成一条线
    const p = S.pluck({
      len: i < 4 ? 0.6 : 0.42,
      note,
      rand,
      bright: 3800,
      glass: 0.2,
      dec: i < 4 ? 0.2 : 0.26,
    });
    put("keys", filt(p, "lp", 4000, 0.7), at, i < 4 ? -9 + i * 0.7 : -7, { hall: 0.4, echo: 0.22 });
    put(
      "keys",
      filt(
        S.crowd({ len: 0.36, notes: [note - 12], rand, voices: 2, from: "u", to: "o" }),
        "lp",
        1800,
        0.7,
      ),
      at,
      i < 4 ? -20 + i : -13,
      { hall: 0.6 },
    ); // 全片那群人，先哼一遍
  });
  // 问句的最后一个音 E♭ 落下时，底下从 F 让到 E♭，一直连到发送键
  put(
    "harm",
    shape(
      S.pad({
        len: 0.375,
        notes: [51, 58, 63],
        rand,
        a: 0.03,
        rel: 0.02,
        cut: (t) => 500 + 3200 * t,
      }),
      (t) => 0.6 + 0.4 * ramp(t, 0, 0.375),
    ),
    1.125,
    -13,
    { hall: 0.2 },
  );
  put(
    "bass",
    S.growl({ len: 0.375, note: 39, rand, cut: (t) => 260 + 900 * t, hold: 0.34, rel: 0.03 }),
    1.125,
    -13,
  );
  put("kick", copy(kit.heart), 1.125, -12);
  put("kick", copy(kit.heart), 1.3125, -9);
  suck(1.5, 0.55, -21);

  // ———— 1.5–2.8 上升 ————
  kick(1.5, -7, "kick");
  snare(1.5, -14, "fat"); // 大东西全留给 3.0
  stab(1.5, FM, 0.2, -13, { bright: 6000, close: 0.12 });
  const up = 1.3;
  put(
    "harm",
    (() => {
      const p = S.stack({
        len: up,
        notes: [53, 60, 65, 72],
        rand,
        uni: 7,
        det: 0.18,
        bend: (t) => 12 * ramp(t, 0.35, up, 2.2),
      });
      filt(p, "lp", (t) => 260 * 45 ** ramp(t, 0, up, 1.2), 1.6, 2);
      filt(p, "hp", (t) => 120 + 500 * ramp(t, 0.6, up, 2));
      norm(p);
      drive(p, 1.5);
      return tail(
        shape(
          p,
          (t) =>
            (0.1 + 0.9 * ramp(t, 0, up, 1.3)) *
            (1 - 0.6 * exp(-(((t + 1.5) / S16) % 1) * 3.2) * ramp(t, 0.2, 0.8)),
        ),
        4,
      );
    })(),
    1.5,
    -5,
    { hall: 0.15 },
  );
  put(
    "harm",
    shape(
      S.crowd({
        len: up,
        notes: [60, 65, 68],
        rand,
        voices: 4,
        from: "u",
        to: "a",
        move: 0.7,
        a: 0.5,
        hold: up,
        rel: 0.02,
        scoop: 0,
      }),
      (t) => ramp(t, 0.1, up, 1.6),
    ),
    1.5,
    -9,
    { hall: 0.5 },
  ); // 人群越唱越开
  riser(1.5, up, -9, { from: 350, to: 9500, flutter: (t) => t * 5 + 6 * t * t });
  for (let s = 16; s < 30;) {
    // 军鼓：八分、十六分、三十二分
    const at = s * S16,
      k = ramp(at, 1.5, 2.8);
    if (s > 16) {
      const p = D.snare({
        rand,
        len: 0.16,
        tone: 180 + 130 * k,
        wires: 0.05,
        body: 0.8,
        clap: 0.2,
      });
      filt(p, "hp", 90 + 350 * k);
      put("drum", p, at, -17 + 12 * k, { room: 0.25, hall: 0.08 * k });
    }
    s += s < 20 ? 2 : s < 26 ? 1 : 0.5;
  }
  [20, 24, 26, 28].forEach((s, i) => kick(s * S16, -9 + i, "soft", 0.6));
  for (let s = 18; s < 29.5; s += 1) {
    // 动机压缩成十六分音符，一路往上翻
    const [, note] = ASK[(s - 18) % 5];
    put(
      "lead",
      S.pluck({
        len: 0.22,
        note: note + 12 * Math.floor((s - 18) / 5) - 12,
        rand,
        bright: 1500 + 6000 * ramp(s, 18, 29),
        dec: 0.08,
      }),
      s * S16,
      -19 + 9 * ramp(s, 18, 29),
      { echo: 0.2, hall: 0.15 },
    );
  }
  suck(3, 0.19, -24, "breath");
  inhale(3, [53, 60, 65, 68], 0.2, -17);
  alone(2.3, 2.985, 64, -21);

  own(3);
  // ———— 3–6 第一次高潮：四个大重音就是动机的头四个音 C F G A♭ ————
  const slam = (at, notes, top, root, len, gain = -5) => {
    kick(at, -2, "big");
    snare(at, -6, "fat");
    stab(at, [...notes, top], len - 0.05, gain, {
      bright: 9000,
      dark: 2400,
      close: 0.2,
      rel: 0.08,
    });
    put(
      "impact",
      S.lead({ len: len + 0.1, hold: len - 0.05, note: top, rand, bright: 9000, rel: 0.08 }),
      at,
      gain - 1.5,
      { hall: 0.2 },
    );
    // 人群喊动机，铜管在高八度跟着吹
    put(
      "impact",
      S.crowd({ len: len + 0.14, hold: len - 0.02, notes: [top - 12], rand, from: "a", to: "o" }),
      at,
      gain - 2.5,
      { hall: 0.35, echo: 0.1 },
    );
    put(
      "impact",
      S.brass({
        len: len + 0.12,
        hold: len - 0.05,
        rel: 0.1,
        notes: [top, top - 12],
        rand,
        open: 6500,
        a: 0.03,
        soft: 0.005,
        uni: 5,
      }),
      at,
      gain - 4.5,
      { hall: 0.25 },
    );
    bass(at, len + 0.03, root, -8, { cut: (t) => 380 + 3800 * exp(-t / 0.11), lock: true }, -5);
  };
  /** 两次高潮的头一下独有：一大片人声的和弦突然打开，和一条从高八度掉到底的最低音。 */
  const heaven = (at, notes, len, gain, fall) => {
    if (fall)
      put(
        "bass",
        S.growl({
          len: 0.34,
          note: 29,
          rand,
          bend: (t) => 31 * exp(-t / 0.07),
          cut: (t) => 500 + 5000 * exp(-t / 0.09),
          hold: 0.24,
          rel: 0.09,
        }),
        at,
        fall,
        { hall: 0.12 },
      );
    put(
      "harm",
      S.crowd({
        len: len + 0.2,
        hold: len,
        rel: 0.2,
        notes,
        rand,
        voices: 5,
        wide: 1,
        spread: 0.01,
        a: 0.006,
        scoop: 0.4,
      }),
      at,
      gain,
      { hall: 0.9 },
    );
  };
  boom(3, -7);
  crash(3, -9, "long");
  hitDrum("low", 3, -11, { hall: 0.2 });
  // 两记之间的空档里，嗓子切一小口，把下一记勾出来
  [
    [3.28125, 72],
    [4.40625, 80],
  ].forEach(([at, note]) =>
    put(
      "lead",
      S.crowd({
        len: 0.085,
        hold: 0.06,
        notes: [note - 12],
        rand,
        voices: 3,
        spread: 0.002,
        from: "i",
        to: "a",
        a: 0.003,
        scoop: 0,
        rel: 0.02,
      }),
      at,
      -11,
      { room: 0.2 },
    ),
  );
  slam(3, FM, 72, 29, 0.33, -4);
  slam(3.375, DB, 77, 25, 0.33);
  wall(3, -8, "huge");
  wall(3.375, -11);
  heaven(3, [53, 60, 65, 68], 0.72, -6, -9);
  slam(3.75, EB, 79, 27, 0.19);
  wall(3.75, -11); // 第三个音先完整地给，手指已经在动，声音晚一步才发现被划走
  // 3.9375–4.1 被划走：先把“本来要接着响的那一段”做出来，再像磁带被往上拽一样越读越快。
  {
    const src = pair(1.6);
    const lay = (p, at, g) => add(src, p, db(g) / peak(p), at);
    lay(copy(kit.big), 0, -3);
    lay(copy(kit.fat), 0, -6);
    lay(
      S.chord({
        len: 1.6,
        hold: 1.5,
        notes: [...EB, 79],
        rand,
        bright: 11000,
        dark: 4500,
        close: 0.5,
        dec: 3,
        sus: 0.8,
      }),
      0,
      -5,
    );
    lay(S.growl({ len: 1.6, note: 39, rand, cut: () => 1800 }), 0, -10);
    lay(S.lead({ len: 1.6, hold: 1.5, note: 79, rand, bright: 9000 }), 0, -7);
    lay(S.crowd({ len: 1.6, hold: 1.5, notes: [67], rand, move: 0.5 }), 0, -8);
    for (let s = 1; s < 16; s += 1)
      lay(copy(s % 4 ? kit.hats[s % 3] : kit.snare), s * S16, s % 4 ? -16 : -9);
    const L = 0.1625,
      p = pair(L),
      FROM = 0.1875;
    for (let c = 0; c < 2; c += 1)
      for (let i = 0; i < p[c].length; i += 1) {
        const t = i / sr,
          k = t / L,
          pos = (FROM + t + L * 2.4 * k ** 2.4) * sr,
          j = pos | 0;
        p[c][i] = src[c][j] + (src[c][j + 1] - src[c][j]) * (pos - j);
      }
    filt(p, "hp", (t) => 60 * 25 ** ramp(t, 0.02, L, 1.3), 1.1, 2);
    shape(p, (t) => min(1, t / 0.004));
    put("fx", tail(p, 5), 3.9375, -2.5, { echo: 0.12 });
    riser(3.9, 0.2, -17, { from: 900, to: 12000, pow: 1 });
  }
  slam(4.125, FM, 80, 32, 0.34, -4);
  wall(4.125, -7);
  crash(4.125, -12);
  boom(4.125, -9);
  kick(4.5, -2.5, "big");
  snare(4.5, -9);
  stab(4.5, DB, 0.6, -5.5, { bright: 9000, dark: 1500, close: 0.3 });
  kick(5.25, -1.5, "big");
  snare(5.25, -5, "fat");
  boom(5.25, -7);
  wall(5.25, -7, "huge");
  hitDrum("low", 5.25, -7, { hall: 0.2 });
  put(
    "impact",
    S.brass({
      len: 0.36,
      hold: 0.27,
      rel: 0.09,
      notes: [39, 51, 63],
      rand,
      open: 5200,
      a: 0.03,
      soft: 0.004,
      uni: 5,
    }),
    5.25,
    -6.5,
    { hall: 0.3 },
  );
  heaven(5.25, [56, 63, 68], 0.3, -8);
  suck(5.25, 0.32, -17);
  stab(5.25, SUS, 0.32, -4, { bright: 9000, dark: 1700, close: 0.3 });
  stab(5.625, EB, 0.2, -7, { bright: 8500, dark: 1700, close: 0.2 }); // 挂着的 A♭ 到 5.625 才落到 G
  crash(5.25, -9, "long");
  tune(4.5, ASK, (at, note, i, len) => {
    put(
      "lead",
      S.lead({ len: len + 0.18, hold: len * 0.85, note, rand, bright: 7500 }),
      at,
      i === 3 ? -5.5 : -7.5,
      { hall: 0.22, echo: 0.22 },
    );
    put(
      "lead",
      S.crowd({ len: len + 0.12, hold: len * 0.85, notes: [note - 12], rand }),
      at,
      -9.5,
      { hall: 0.3 },
    );
    sign(at, note, -10);
  });
  [
    [4.5, 2, 25],
    [4.78125, 1, 25],
    [4.96875, 1.5, 37],
    [5.25, 2, 27],
    [5.53125, 1, 27],
    [5.71875, 1, 39],
    [5.8125, 2, 27],
  ].forEach(([at, s, note]) =>
    bass(at, s * S16 + 0.06, note, -10, { lock: s === 2 && note < 30 && at < 5.5 }, -6.5),
  );
  kick(4.78125, -7, "kick", 0.7);
  kick(5.0625, -5, "kick", 0.8);
  kick(5.53125, -5, "kick", 0.8);
  kick(5.8125, -6, "kick", 0.8);
  snare(4.875, -6);
  snare(5.625, -6);
  for (let s = 44; s < 64; s += 1)
    if (s < 62) hat(s * S16, s % 4 === 2 ? -17 : -22, s % 2 ? 0.25 : -0.2);
  [60, 61, 62, 62.5, 63, 63.5].forEach((s, i) => snare(s * S16, -12 + i * 1.3, "roll"));
  riser(5.25, 0.75, -17, { from: 500, to: 8000 });

  own(6);
  // ———— 6–9 连珠炮：动机越说越急，四个四分音、四个八分音、七个十六分音，一组一种音色 ————
  // 和弦 Fm D♭ E♭ A♭ 每拍（每半拍）换一个，最后七个压在属音 C 上，掉进 9.0
  const shots = [0, 1, 2, 3]
    .map((k) => 6 + k * BEAT)
    .concat(
      [0, 1, 2, 3].map((k) => 7.5 + k * S8),
      [0, 1, 2, 3, 4, 5, 6].map((k) => 8.25 + k * S16),
    );
  const HOOK = [60, 65, 67, 68, 72, 77, 79, 80, 72, 77, 79, 80, 84, 89, 91],
    ROOT = [29, 25, 27, 32],
    UNDER = [
      [60, 65, 68],
      [61, 65, 68],
      [58, 63, 67],
      [60, 63, 68],
    ];
  shots.forEach((at, i) => {
    const l = i < 4 ? 0.3 : i < 8 ? 0.15 : 0.066,
      m = HOOK[i],
      louder = i < 8 ? 0 : (i - 8) * 0.5,
      side = i < 8 ? 0 : i % 2 ? 0.22 : -0.22;
    if (i < 4) {
      // 弦乐一样的刺音，低中高三个八度
      stab(at, [UNDER[i][0] - 12, ...UNDER[i], m, m + 12], l - 0.06, -5, {
        bright: 9000,
        dark: 1600,
        close: 0.12,
        rel: 0.1,
        uni: 5,
      });
      put(
        "lead",
        S.lead({ len: l + 0.1, hold: l - 0.05, note: m + 12, rand, bright: 7000, rel: 0.1 }),
        at,
        -9,
        { hall: 0.12, echo: 0.15 },
      );
    } else if (i < 8) {
      // 人群喊，铜管高八度
      put(
        "impact",
        S.crowd({
          len: l + 0.1,
          hold: l,
          notes: [m - 12],
          rand,
          spread: 0.006,
          a: 0.004,
          from: "a",
          to: "e",
          rel: 0.06,
        }),
        at,
        -5,
        { hall: 0.15, room: 0.2 },
      );
      put(
        "impact",
        S.brass({
          len: l + 0.08,
          hold: l - 0.02,
          rel: 0.07,
          notes: [m, m - 12],
          rand,
          open: 7000,
          a: 0.025,
          soft: 0.003,
          uni: 5,
        }),
        at,
        -5.5,
        { hall: 0.1, room: 0.2 },
      );
      stab(at, UNDER[i - 4], 0.08, -11, { bright: 7000, dark: 1500, close: 0.06, rel: 0.05 });
    } else {
      // 拨奏，叠一根硬的拨弦
      put("impact", S.pizz({ len: 0.3, note: m, rand, ring: 0.99, soft: 0.1 }), at, -4 + louder, {
        room: 0.25,
        pan: side,
      });
      put(
        "impact",
        S.pluck({ len: 0.14, note: m, rand, bright: 8000, close: 0.04, dec: 0.06 }),
        at,
        -6 + louder,
        { room: 0.2, hall: 0.08, pan: -side },
      );
      // 每一发都有一记越调越高的小鼓钉着，数得清
      put(
        "drum",
        D.snare({
          rand,
          len: 0.09,
          tone: 210 + 30 * (i - 8),
          wires: 0.025,
          body: 0.9,
          clap: 0.3,
          push: 2.2,
        }),
        at,
        -7 + louder,
        { room: 0.2 },
      );
    }
    if (i < 8)
      hitDrum(["fat", "clap", "tom", "taiko"][i % 4], at, i < 4 ? -9 : -11, { room: 0.35 });
    put("impact", copy(i % 2 ? kit.tick : kit.wood), at, -15 + louder, {
      room: 0.2,
      pan: i % 2 ? 0.4 : -0.4,
    });
  });
  crash(6, -12);
  boom(6, -10);
  crash(7.5, -15);
  for (let bar = 0; bar < 2; bar += 1) {
    const at = 6 + bar * BAR;
    (bar ? [0, 2, 4, 6, 8, 9, 10, 11, 12, 13, 14] : [0, 3, 6, 8, 10, 11, 14]).forEach((s) =>
      kick(
        at + s * S16,
        (s % 4 && !(bar && s < 8) ? -5.5 : -3) - (bar && s >= 8 ? 1.5 : 0),
        "kick",
        s % 4 ? 0.7 : 1,
      ),
    );
    (bar ? [4] : [4, 12]).forEach((s) => snare(at + s * S16, -5));
    (bar ? [3, 5, 7] : [2, 7, 9, 13, 15]).forEach((s) => snare(at + s * S16, -16, "tight"));
    for (let s = 0; s < (bar ? 15 : 16); s += 0.5)
      if (s % 1 === 0 || rand() > 0.35)
        hat(at + s * S16, s % 1 ? -26 : s % 4 === 2 ? -17 : -21, (s % 3) * 0.25 - 0.25);
    if (!bar) [2, 6, 10, 14].forEach((s) => openHat(at + s * S16, -20));
  }
  // 低音只在底鼓的位置出声，军鼓那格空着；第二小节后半才铺满十六分，像油门踩到底
  [
    [0, 0, 0],
    [3, 0, 12],
    [6, 1, 0],
    [8, 2, 0],
    [10, 2, 0],
    [11, 2, 12],
    [14, 3, 0],
    [16, 0, 0],
    [18, 1, 0],
    [19, 1, 12],
    [22, 3, 0],
  ].forEach(([s, k, oct]) =>
    bass(
      6 + s * S16,
      S16 * 1.5,
      ROOT[k] + oct,
      -11.5,
      {
        cut: (t) => 300 + (1900 + s * 60) * exp(-t / 0.06),
        hold: 0.12,
        rel: 0.04,
        lock: !oct && s % 16 === 0,
      },
      -7,
    ),
  );
  for (let s = 24; s < 31; s += 1)
    bass(
      6 + s * S16,
      S16 * 0.95,
      24 + (s % 2 ? 12 : 0),
      -12.5,
      { cut: (t) => 300 + (2600 + (s - 24) * 300) * exp(-t / 0.04), hold: 0.075, rel: 0.03 },
      -9,
    );
  riser(7.5, 1.4, -17, { from: 400, to: 11000, pow: 1.4 });

  own(9);
  // ———— 9–12 巨大：两记轰鸣，中间挖空，冲天，打开 ————
  // 9.0 “震” Fm，9.75 “撼” D♭；9.375 和 10.125 只剩一记低鼓，像地还在抖
  [
    [9, [29, 41, 48], [56, 60], 65, 0.55, 29],
    [9.75, [25, 37, 44], [56, 61, 65], 68, 0.32, 25],
  ].forEach(([at, low, mid, top, l, root], i) => {
    const sag = undefined,
      o = { rel: 0.1, bend: sag };
    kick(at, -1.5, "big");
    snare(at, -8, "fat");
    hitDrum("low", at, -4, { hall: 0.25 });
    hitDrum("taiko", at, -8, { hall: 0.3, room: 0.2 });
    put(
      "bass",
      S.brass({ len: l + 0.12, hold: l, notes: low, rand, open: 2600 + i * 700, a: 0.065, ...o }),
      at,
      -3,
      { hall: 0.16 },
    );
    // 手机放得出来的那一层“轰”：150–600 赫兹
    put(
      "impact",
      bell(
        filt(
          S.brass({
            len: l + 0.12,
            hold: l,
            notes: [low[1] + 12, low[2] + 12],
            rand,
            open: 2400,
            a: 0.06,
            ...o,
          }),
          "hp",
          140,
        ),
        300,
        3,
        0.8,
      ),
      at,
      -3,
      { hall: 0.15 },
    );
    put(
      "impact",
      S.brass({
        len: l + 0.12,
        hold: l,
        notes: [...mid, top],
        rand,
        open: 5200 + i * 900,
        a: 0.055,
        ...o,
      }),
      at,
      -3.5,
      { hall: 0.35 },
    );
    put(
      "impact",
      S.brass({
        len: l + 0.12,
        hold: l,
        notes: [top, top + (i ? 12 : 0)],
        rand,
        open: 6500,
        a: 0.05,
        soft: 0.015,
        ...o,
      }),
      at,
      -7,
      { hall: 0.35 },
    );
    put(
      "impact",
      S.crowd({
        len: l + 0.12,
        hold: l,
        notes: [top > 70 ? 60 : 56, i ? 68 : 65],
        rand,
        from: "o",
        to: "a",
        rel: 0.1,
      }),
      at,
      -9,
      { hall: 0.6 },
    );
    deep(at, -4, { len: l + 0.05, note: root, rich: 0.4, bend: sag });
    crash(at, i ? -12 : -10, "long");
    wall(at, i ? -8 : -7, "huge");
    hitDrum("low", at + BEAT, -3, { hall: 0.4 });
  });
  // 楼一层一层往上冒：余震上各顶一记铜管，最高的音 F A♭ B♭ 一路爬，正好爬进 10.875 的大和弦
  [
    [9.375, [53, 60, 65, 68], -9],
    [10.125, [51, 58, 63, 67, 70], -6],
  ].forEach(([at, notes, g], i) => {
    put(
      "impact",
      S.brass({
        len: 0.38 + 0.02 * i,
        hold: 0.24,
        rel: 0.1,
        notes,
        rand,
        open: 4200 + 1600 * i,
        a: 0.04,
        soft: 0.005,
        uni: 5,
      }),
      at,
      g,
      { hall: 0.35 },
    );
    put(
      "impact",
      S.crowd({
        len: 0.36,
        hold: 0.24,
        rel: 0.1,
        notes: [i ? 63 : 60, i ? 67 : 65],
        rand,
        voices: 4,
        from: "o",
        to: "a",
      }),
      at,
      g - 3,
      { hall: 0.6 },
    );
    if (i) {
      bass(at, 0.36, 27, -9, { cut: (t) => 350 + 2600 * exp(-t / 0.12), lock: true }, -6);
      kick(at, -4, "big");
    }
  });
  boom(9, -5);
  boom(9.75, -7);
  // 冲天：噪声、滑音、军鼓一起从 -12 分贝爬到顶
  const climb = (k) => db(-12 + 12 * min(1, k) ** 1.2);
  riser(10.45, 0.4, -4.5, { from: 250, to: 9000, pow: 1.1, vol: climb });
  put(
    "harm",
    (() => {
      const L = 0.42, // 从 D♭ 往上滑 19 个半音，正好落进打开的 A♭
        p = S.stack({
          len: L,
          notes: [49, 56, 61, 68],
          rand,
          uni: 7,
          det: 0.22,
          bend: (t) => 19 * ramp(t, 0, L, 1.5),
        });
      filt(p, "lp", (t) => 700 * 14 ** (t / L), 1.4, 2);
      filt(p, "hp", 220);
      return tail(
        shape(p, (t) => climb(t / L)),
        4,
      );
    })(),
    10.45,
    -2.5,
    { hall: 0.25 },
  );
  [10.5, 10.59375, 10.6875, 10.734375, 10.78125, 10.8125].forEach((at, i) => {
    snare(at, -18 + i * 1.4, i < 2 ? "tight" : "roll");
    if (i > 3) hitDrum("tom", at, -17 + (i - 4) * 2, { room: 0.2 });
  });
  // 打开：A♭ 大和弦，最亮的一刻；11.8 起所有东西一起往下坠。
  const fallAway = (from) => (t) => -14 * ramp(t + from, 11.78, 12, 1.7);
  kick(10.875, -1.5, "big");
  snare(10.875, -7, "fat");
  boom(10.875, -6);
  crash(10.875, -7, "long");
  hitDrum("low", 10.875, -6, { hall: 0.25 });
  stab(10.875, [44, 56, 63, 68, 72], 1.1, -3.5, {
    bright: 9000,
    dark: 3800,
    close: 0.5,
    dec: 2,
    sus: 0.8,
    bend: fallAway(10.875),
  });
  put(
    "harm",
    S.pad({
      len: 1.125,
      notes: [56, 60, 63, 68],
      rand,
      a: 0.05,
      rel: 0.05,
      cut: (t) => 1500 + 4500 * sin((PI * t) / 1.125),
      bend: fallAway(10.875),
    }),
    10.875,
    -11,
    { hall: 0.4 },
  );
  // 动机的头三个音 C F G 一拍一个，悬在那儿，第四个音 A♭ 掉到 12.0 的黑里才给
  // 坠的是伴奏，旋律不坠：G 一直撑到黑下来，再往上半音落定
  [
    [10.875, 72],
    [11.25, 77],
    [11.625, 79],
  ].forEach(([at, note], i) => {
    const l = i < 2 ? 0.36 : 0.375;
    sign(at, note, -10);
    put(
      "lead",
      S.lead({ len: l + 0.01, hold: l - 0.03, rel: 0.04, note: note + 12, rand, bright: 8000 }),
      at,
      -7.5,
      { hall: 0.35, echo: 0.15 },
    );
    put(
      "lead",
      S.crowd({ len: l + 0.01, hold: l - 0.03, rel: 0.04, notes: [note - 12], rand }),
      at,
      i < 2 ? -8.5 : -6.5,
      { hall: 0.4 },
    );
    if (i) stab(at, [60, 63, 68, note], 0.12, -9, { bright: 8000, dark: 2000 });
  });
  bass(10.875, 1.12, 32, -10, { cut: () => 1300, bend: fallAway(10.875), lock: true }, -6);
  kick(11.25, -5);
  snare(11.4375, -7, "fat");
  kick(11.625, -5);
  hitDrum("taiko", 11.71875, -11, { hall: 0.3 });
  for (let s = 0; s < 9; s += 1) hat(10.96875 + s * S16, -22, s % 2 ? 0.3 : -0.3);
  put(
    "fx",
    S.sweep({ len: 0.33, rand, from: 7000, to: 120, pow: 0.8, vol: (k) => sin(PI * min(1, k)) }),
    11.62,
    -12,
    { hall: 0.2 },
  );

  own(12);
  // ———— 12–15 黑：半速，液体一样的低音，稀疏的拨奏 ————
  kick(12, -1.5, "big");
  boom(12, -7);
  [
    [68, -7],
    [80, -8],
    [56, -13],
  ].forEach(([note, g]) =>
    put("keys", S.piano({ len: 1.6, note, rand, hard: 0.7 }), 12, g, { hall: 0.7 }),
  );
  put("lead", S.lead({ len: 1.2, hold: 0.5, rel: 0.5, note: 80, rand, bright: 4000 }), 12, -7, {
    hall: 0.7,
  });
  put(
    "lead",
    S.crowd({ len: 1.2, hold: 0.55, rel: 0.5, notes: [68], rand, from: "a", to: "u", move: 0.5 }),
    12,
    -8,
    { hall: 0.7 },
  ); // 第四个音
  put("keys", S.fm({ len: 1.6, note: 80, ratio: 3.5, index: 1.1, fall: 0.12, dec: 0.5 }), 12, -14, {
    hall: 0.9,
    echo: 0.3,
  });
  hitDrum("clap", 12, -12, { hall: 0.5 });
  hitDrum("low", 12, -8, { hall: 0.25 });
  const spin = (t) => {
    // 滤波摆动的相位：14.25 以后越转越快
    const g = t + 12;
    return g < 13.5
      ? (g - 12) / BEAT
      : g < 14.25
        ? 4 + (g - 13.5) / S8
        : 8 + (g - 14.25) / S8 + 9.5 * (g - 14.25) ** 2.4;
  };
  const glide = [
    [12, 29],
    [12.5625, 32],
    [12.75, 27],
    [13.3125, 24],
    [13.5, 25],
    [14.0625, 29],
    [14.25, 27],
    [14.625, 32],
    [14.8125, 36],
  ];
  const pitchAt = (t) => {
    let v = glide[0][1];
    for (let i = 1; i < glide.length; i += 1)
      v += (glide[i][1] - glide[i - 1][1]) * smooth((t + 12 - glide[i][0] + 0.05) / 0.13);
    return v - 29;
  };
  {
    const cut = (t) =>
      170 * 2 ** (4.3 * (0.5 - 0.5 * Math.cos(2 * PI * spin(t))) * (0.72 + 0.28 * ramp(t, 1.5, 3)));
    const L = 2.98;
    const wet = S.growl({
      len: L,
      note: 29,
      rand,
      cut,
      q: 3.2,
      dirt: 2.6,
      vowel: 1.3,
      bend: pitchAt,
      uni: 5,
      det: 0.2,
      hold: 2.93,
    });
    widen(S.chorus(wet, 0.003, 0.4, 0.5), 0.45); // 这一段收窄，24 秒打开时才显得宽
    put("bass", wet, 12, -5, { hall: 0.07 });
    put("sub", S.sub({ len: L, note: 29, bend: pitchAt, rich: 0.4 }), 12, -7.5);
  }
  put(
    "harm",
    S.pad({
      len: 3,
      notes: [56, 60, 67, 72, 75],
      rand,
      a: 0.8,
      rel: 0.12,
      low: 300,
      cut: (t) => 900 + 1100 * sin((PI * t) / 1.5) ** 2 + 4200 * ramp(t, 1.4, 3, 2),
    }),
    12,
    -10.5,
    { hall: 0.45 },
  );
  [
    [2, 72],
    [7, 77],
    [11, 79],
    [16, 80],
    [21, 87],
    [23, 84],
    [26, 75],
  ].forEach(([s, note], i) => {
    const at = 12 + s * S16,
      side = i % 2 ? 0.28 : -0.28;
    put("keys", S.pizz({ len: 1.1, note, rand, ring: 0.996, soft: 0.3 }), at, -7, {
      hall: 0.75,
      echo: 0.35,
      pan: side,
    });
    put(
      "keys",
      S.fm({ len: 1.2, note: note + 12, ratio: 3.5, index: 1.1, fall: 0.12, dec: 0.4 }),
      at,
      -16.5,
      { hall: 0.8, echo: 0.3, pan: -side },
    );
  });
  snare(12.75, -5, "fat");
  snare(14.25, -5, "fat");
  hitDrum("clap", 12.75, -11, { hall: 0.35 });
  hitDrum("clap", 14.25, -11, { hall: 0.3 });
  kick(12.65625, -8, "kick", 0.6);
  kick(13.21875, -6, "kick", 0.8);
  kick(14.0625, -7, "kick", 0.7);
  kick(13.5, -2.5, "big");
  boom(13.5, -7);
  crash(13.5, -14, "long");
  suck(13.5, 0.7, -17);
  stab(13.5, [49, 56, 60, 65, 72], 0.7, -9, { bright: 6500, dark: 700, close: 0.35 });
  for (let s = 0; s < 24; s += 1)
    if (s % 2 === 0 || s === 11 || s === 19)
      hat(12 + s * S16, s % 4 === 2 ? -20 : -24, s % 4 ? 0.3 : -0.3);
  {
    let at = 14.25,
      step = S16;
    while (at < 14.96) {
      const k = ramp(at, 14.25, 15);
      hat(at, -23 + 8 * k, sin(at * 40) * 0.6);
      if (k > 0.3) snare(at, -19 + 10 * k, "roll");
      step = max(0.026, step * 0.9);
      at += step;
    }
  }
  riser(14.1, 0.88, -13, { from: 300, to: 10000, flutter: (t) => t * 6 + 9 * t * t });
  suck(15, 0.4, -17);

  own(15);
  // ———— 15–18 白色海报：钢琴、拨弦、响指，一本正经的滑稽 ————
  const played = new Map(); // 同一个键、同样的力度只算一次
  const p1 = (at, note, gain = -9, len = 0.3, { hard = 0.62 } = {}) => {
    const key = `${note} ${len} ${hard}`;
    if (!played.has(key))
      played.set(key, S.piano({ len: len + 0.25, hold: len, note, rand, hard }));
    put("keys", played.get(key), at, gain, { room: 0.2, hall: 0.1 });
  };
  const z1 = (at, note, gain = -9) =>
    put("keys", S.pizz({ note, rand, len: 0.7 }), at, gain, { room: 0.25, hall: 0.12, pan: 0.15 });
  p1(15, 84, -6, 0.3);
  p1(15, 80, -11, 0.3);
  p1(15, 68, -11, 0.3);
  z1(15, 44, -7);
  const OOM = [
    [0, 44],
    [4, 51],
    [8, 41],
    [16, 49],
    [20, 44],
    [24, 51],
  ];
  const PAH = [
    [2, [60, 63, 68]],
    [22, [60, 63, 68]],
    [26, [58, 63, 67]],
  ];
  OOM.forEach(([s, m]) => {
    if (s) z1(15 + s * S16, m, -8);
  });
  PAH.forEach(([s, ms]) => {
    // 16.125–16.5 全停，等“再大！”
    ms.forEach((m) => p1(15 + s * S16, m, -16, 0.07, { hard: 0.5 }));
    put("top", copy(kit.snap), 15 + s * S16, -13, { room: 0.35, hall: 0.06 });
  });
  p1(15 + 3 * S16, 89, -8, 0.1);
  z1(15 + 3 * S16, 77, -14); // 动机的头两个音归钢琴，后三个音归那粒应答的拨弦
  tune(
    16.5,
    [
      [6, 80],
      [7, 79],
      [10, 79],
      [11, 75],
      [14, 72],
    ],
    (at, note) => {
      p1(at, note, -10, 0.1);
    },
  );
  for (let s = 1; s < 28; s += 1)
    if (s % 4 !== 0 && (s < 4 || s > 19))
      put("top", copy(kit.shake[s % 2]), 15 + s * S16, s % 2 ? -31 : -27, { pan: 0.25 });
  // 标每大一次：前三下是大号，一本正经地“噗”，句尾往下出溜，后面一粒很高的拨弦应一声，周围什么都没有：噗、空、叮、空；17.25 起才真的砸。
  [
    [15.375, 27, -7, 91],
    [15.75, 29, -5.5, 92],
    [16.5, 25, -3, 87],
  ].forEach(([at, root, g, answer], i) => {
    put(
      "bass",
      S.brass({
        len: 0.24,
        hold: 0.12,
        rel: 0.09,
        notes: [root + 12, root + 24],
        rand,
        open: 1500 + 500 * i,
        a: 0.03,
        soft: 0.004,
        bend: (t) => -5 * ramp(t, 0.06, 0.2, 1.2),
      }),
      at,
      g,
      { room: 0.3, hall: 0.06 },
    );
    put(
      "impact",
      filt(
        S.brass({
          len: 0.22,
          hold: 0.12,
          rel: 0.07,
          notes: [root + 24],
          rand,
          open: 2200,
          a: 0.03,
          soft: 0.004,
          uni: 3,
          bend: (t) => -5 * ramp(t, 0.06, 0.2, 1.2),
        }),
        "hp",
        160,
      ),
      at,
      g - 2,
      { room: 0.3 },
    );
    hitDrum("tom", at, g - 9, { room: 0.3 });
    put(
      "keys",
      S.pizz({ len: 0.6, note: answer, rand, ring: 0.992, soft: 0.1 }),
      at + 2 * S16,
      -5.5,
      { room: 0.35, hall: 0.25, pan: -0.15 },
    );
    put(
      "keys",
      S.pizz({ len: 0.5, note: answer - 12, rand, ring: 0.985, soft: 0.2 }),
      at + 2 * S16,
      -12,
      { room: 0.3, pan: -0.15 },
    ); // 手机上听见的是低八度这一层
    put(
      "keys",
      S.fm({ len: 0.4, note: answer, ratio: 2.76, index: 0.7, fall: 0.03, dec: 0.11 }),
      at + 2 * S16,
      -15,
      { room: 0.3, hall: 0.3 },
    ); // 叮
  });
  // “再大！”：前面空了四拍，这一下整支乐队都上，这一段就数它大；后面那粒小小的“叮”照旧
  kick(16.5, -2, "big");
  snare(16.5, -6, "fat");
  boom(16.5, -6);
  wall(16.5, -8, "huge");
  crash(16.5, -10, "long");
  hitDrum("low", 16.5, -4, { hall: 0.3 });
  deep(16.5, -4, { len: 0.34, note: 25, rich: 0.4 });
  put(
    "impact",
    S.brass({
      len: 0.3,
      hold: 0.15,
      rel: 0.12,
      notes: [37, 49, 56, 61, 65],
      rand,
      open: 5200,
      a: 0.03,
      soft: 0.004,
    }),
    16.5,
    -4,
    { hall: 0.4 },
  );
  stab(16.5, [49, 56, 61, 65, 68, 73], 0.14, -6, {
    bright: 9000,
    dark: 2200,
    close: 0.1,
    rel: 0.12,
  });
  put(
    "impact",
    S.crowd({
      len: 0.32,
      hold: 0.16,
      rel: 0.12,
      notes: [61, 65, 68],
      rand,
      from: "a",
      to: "o",
      a: 0.004,
      spread: 0.006,
    }),
    16.5,
    -7,
    { hall: 0.6 },
  );
  [
    [16.875, 32, -5],
    [17.25, 27, -2],
    [17.625, 24, -1],
  ].forEach(([at, root, g], i) => {
    kick(at, g - 1, i ? "big" : "kick");
    hitDrum(i ? "low" : "tom", at, g - 4, { hall: 0.12, room: 0.2 });
    const l = 0.3 + 0.03 * i;
    deep(at, g - 4, { len: l + 0.05, note: root, rich: 0.4 });
    put(
      "bass",
      S.brass({
        len: l + 0.25,
        hold: l,
        rel: 0.2,
        notes: [root, root + 12, root + 19],
        rand,
        open: 1800 + 600 * i,
        a: 0.05,
        soft: 0.01,
      }),
      at,
      g - 4,
      { hall: 0.12 },
    );
    put(
      "impact",
      S.brass({
        len: l + 0.2,
        hold: l,
        rel: 0.15,
        notes: [root + 24, root + 31],
        rand,
        open: 2600 + 700 * i,
        a: 0.05,
        soft: 0.01,
      }),
      at,
      g - 6,
      { hall: 0.12 },
    );
    put("bass", S.piano({ len: 0.7, note: root + 12, rand, hard: 1 }), at, g - 7, { hall: 0.2 });
    hitDrum("fat", at, g - 8, { room: 0.3 });
  });
  put(
    "bass",
    (() => {
      // 17.4–18 低频把一切吞掉
      const p = S.growl({
        len: 0.6,
        note: 36,
        rand,
        uni: 7,
        det: 0.35,
        q: 0.9,
        hold: 0.58,
        rel: 0.02,
        cut: (t) => 1500 * 0.1 ** ramp(t, 0.1, 0.6),
        bend: (t) => -14 * ramp(t, 0, 0.6, 1.3),
      });
      return shape(p, (t) => ramp(t, 0, 0.25, 1.5));
    })(),
    17.4,
    -6,
  );
  put(
    "sub",
    S.sub({ len: 0.36, note: 36, bend: (t) => -9 * ramp(t, 0, 0.36), rich: 0.5 }),
    17.63,
    -3.5,
  );

  own(18);
  // ———— 18–24 分解：四个小节 D♭ E♭ Fm A♭→C，每 1.5 秒加一层 ————
  kick(18, -2.5, "big");
  boom(18, -8);
  hitDrum("fat", 18, -10, { hall: 0.3 });
  hitDrum("clap", 18, -10, { hall: 0.4, room: 0.3 });
  put(
    "fx",
    S.sweep({ len: 0.7, rand, from: 5000, to: 300, pow: 0.6, vol: (k) => (1 - k) ** 1.5 }),
    18,
    -19,
    { hall: 0.3 },
  );
  const PROG = [
    [18, 1.5, DB, 25],
    [19.5, 1.5, EB, 27],
    [21, 1.5, FM, 29],
    [22.5, 0.75, AB, 32],
    [23.25, 0.55, C7, 24],
  ];
  PROG.forEach(([at, len, notes, root], i) => {
    put(
      "harm",
      S.pad({
        len: len + 0.12,
        notes,
        rand,
        a: 0.04,
        rel: 0.12,
        cut: (t) => 650 * 2 ** (i * 0.75) * (1 + (0.8 * t) / len),
      }),
      at,
      -13.5,
      { hall: 0.3 },
    );
    // 切分的和弦短音
    [0, 3, 6, 10, 13]
      .filter((s) => s * S16 < len - 0.02)
      .forEach((s) =>
        put(
          "harm",
          S.chord({
            len: 0.3,
            hold: 0.07,
            rel: 0.16,
            notes,
            rand,
            bright: 1700 * 1.5 ** i,
            dark: 400,
            close: 0.07,
            uni: 5,
          }),
          at + s * S16,
          -12.5 + i * 0.6,
          { hall: 0.2, echo: 0.25 },
        ),
      );
    if (i === 0) put("sub", S.sub({ len: 1.45, note: root, a: 0.02 }), at, -10);
    else
      for (let s = 0; s * S16 < len - 0.02; s += 1)
        if ([0, 3, 6, 8, 11, 14].includes(s))
          bass(
            at + s * S16,
            S16 * 1.7,
            root + (s === 11 || s === 14 ? 12 : 0),
            -15 + i,
            { cut: (t) => 220 + (500 + i * 500) * exp(-t / 0.06) },
            -8.5,
          );
  });
  tune(18, ASK, (at, note, i, len) => {
    put("keys", S.piano({ len: 1.2, hold: 0.8, note, rand, hard: 0.6 }), at, -3.5, {
      hall: 0.4,
      echo: 0.3,
    });
    put(
      "lead",
      S.crowd({
        len: len + 0.12,
        notes: [note - 12],
        rand,
        voices: 3,
        from: "u",
        to: "o",
        a: 0.03,
      }),
      at,
      -14,
      { hall: 0.5 },
    );
    sign(at, note, -17, { hall: 0.4 });
  });
  tune(19.5, ANSWER, (at, note, i, len) => {
    put("keys", S.piano({ len: 1.2, hold: 0.8, note, rand, hard: 0.66 }), at, -3.5, {
      hall: 0.35,
      echo: 0.3,
    });
    put("lead", S.lead({ len: len + 0.12, hold: len * 0.7, note, rand, bright: 2600 }), at, -13, {
      hall: 0.3,
    });
    put("lead", S.pluck({ note: note + 12, rand, bright: 4500 }), at, -15, {
      hall: 0.3,
      echo: 0.3,
    });
    put(
      "lead",
      S.crowd({
        len: len + 0.12,
        notes: [note - 12],
        rand,
        voices: 4,
        from: "o",
        to: "a",
        a: 0.02,
      }),
      at,
      -12,
      { hall: 0.45 },
    );
    sign(at, note, -14, { hall: 0.3 });
  });
  own(21);
  tune(21, ASK, (at, note, i, len) => {
    put("lead", S.lead({ len: len + 0.15, hold: len * 0.8, note, rand, bright: 4200 }), at, -10, {
      hall: 0.3,
      echo: 0.25,
    });
    put("lead", S.crowd({ len: len + 0.12, notes: [note - 12], rand }), at, -12, { hall: 0.4 });
    sign(at, note, -11, { hall: 0.25 });
  });
  for (let s = 0; s < 64; s += 1) {
    const at = 18 + s * S16;
    if (at > 23.78) break;
    if (s < 16) {
      if (s % 8 === 4) put("top", copy(kit.snap), at, -14, { room: 0.3, hall: 0.15 });
      if ([3, 6, 11, 14].includes(s))
        put("top", copy(kit.wood), at, -21, { hall: 0.3, pan: s % 2 ? 0.4 : -0.4 });
    } else {
      put("top", copy(kit.shake[s % 2]), at, s % 2 ? -27 : -23, { pan: 0.2 });
      if (s % 4 === 2) hat(at, -20, -0.25);
      if (s % 16 === 11) put("top", copy(kit.wood), at, -20, { hall: 0.3, pan: 0.4 });
    }
    if (s >= 16 && s < 32) {
      if (s % 8 === 4) {
        hitDrum("clap", at, -11, { room: 0.25, hall: 0.12 });
      }
      if ([0, 6, 10].includes(s % 16)) kick(at, -7, "soft", 0.6);
    }
    if (s >= 32 && s < 48) {
      if (s % 4 === 0) kick(at, -5, "kick", 0.9);
      if (s % 8 === 4) snare(at, -8);
      if (s % 4 === 2) openHat(at, -21);
    }
    if (s >= 32 && s < 62) {
      const up2 = [65, 72, 77, 80, 84, 80, 77, 72][s % 8];
      put(
        "keys",
        S.pluck({
          len: 0.25,
          note: up2 + (s >= 48 ? 12 : 0) + (s >= 56 && (up2 % 12 === 8 || up2 % 12 === 5) ? -1 : 0),
          rand,
          bright: 1500 + 5000 * ramp(s, 32, 62),
          dec: 0.07,
        }),
        at,
        s < 48 ? -19 + 2 * ramp(s, 32, 48) : -21 + 9 * ramp(s, 48, 62),
        { hall: 0.2, echo: 0.2, pan: s % 2 ? 0.5 : -0.5 },
      );
    }
  }
  crash(19.5, -21);
  crash(21, -15);
  boom(21, -12);
  crash(22.5, -14);
  boom(22.5, -10);
  // 圣咏一样的人声从 22.5 开始涨，C7 里那个 E 还原把心提起来，23.79 突然没了，24.0 全部打开
  [
    [22.5, 0.76, [56, 60, 63, 68], "u", "o"],
    [23.25, 0.54, [55, 58, 60, 64, 67], "o", "a"],
  ].forEach(([at, len, notes, from, to], i) =>
    put(
      "harm",
      shape(
        S.crowd({
          len,
          hold: len,
          rel: 0.02,
          notes,
          rand,
          voices: 4,
          wide: 0.8,
          from,
          to,
          move: 0.4,
          a: i ? 0.02 : 0.15,
          scoop: 0,
        }),
        (t) => (i ? 0.42 + 0.58 * ramp(t, 0, 0.5) : 0.08 + 0.34 * ramp(t, 0, 0.75)),
      ),
      at,
      -6,
      { hall: 0.7 },
    ),
  );
  // 第二次上扬，比第一次更大
  const up3 = 1.3;
  put(
    "harm",
    (() => {
      const p = S.stack({
        len: up3,
        notes: [53, 60, 65, 72, 77],
        rand,
        uni: 7,
        det: 0.2,
        bend: (t) => 19 * ramp(t, 0.3, up3, 2.4),
      });
      filt(p, "lp", (t) => 350 * 38 ** ramp(t, 0, up3), 1.6, 2);
      filt(p, "hp", (t) => 150 + 700 * ramp(t, 0.5, up3, 2));
      norm(p);
      drive(p, 1.8);
      return tail(
        shape(
          p,
          (t) => (0.15 + 0.85 * ramp(t, 0, up3, 1.5)) * (1 - 0.65 * exp(-((t / S16) % 1) * 3)),
        ),
        4,
      );
    })(),
    22.5,
    -7,
    { hall: 0.2 },
  );
  riser(21.75, 2.05, -9, { from: 250, to: 11500, pow: 1.7, flutter: (t) => t * 4 + 4 * t * t });
  for (let s = 0; s < 13.8;) {
    const at = 22.5 + s * S16,
      k = ramp(at, 22.5, 23.8);
    const p = D.snare({ rand, len: 0.18, tone: 175 + 190 * k, wires: 0.06, body: 0.9, clap: 0.35 });
    filt(p, "hp", 80 + 450 * k);
    put("drum", p, at, -18 + 13 * k, { room: 0.3, hall: 0.12 * k });
    s += s < 4 ? 2 : s < 8 ? 1 : s < 12 ? 0.5 : 0.25;
  }
  for (let s = 0; s < 12; s += s < 8 ? 2 : 1) kick(22.5 + s * S16, -6, "kick", 0.8);
  // 真空里只剩一个人还唱着 E，下一刻所有人在 F 上接住他
  suck(24, 0.2, -23, "breath");
  inhale(24, [53, 60, 65, 68], 0.2, -17);
  alone(23.25, 23.985, 64, -12);

  own(24);
  // ———— 24–30 第二次高潮：全部都在，动机唱出来 ————
  const PUSH = [
    [24, FM, 29, 72],
    [24.75, DB, 25, 68],
    [25.5, AB, 32, 75],
    [26.25, EB, 27, 70],
  ];
  PUSH.forEach(([at, notes, root], i) => {
    kick(at, -1.5, "big");
    boom(at, i ? -9 : -6);
    wall(at, i ? -11 : -7, i ? "wall" : "huge");
    crash(at, i ? -13 : -9, i ? "crash" : "long");
    hitDrum("low", at, -12, { hall: 0.15 });
    // 砸：短，不让位，和底鼓同一刻到
    stab(at, [...notes, notes[1] + 12, notes[2] + 12], 0.2, -4.5, {
      bright: 9000,
      dark: 2600,
      close: 0.14,
      rel: 0.12,
      uni: 7,
    });
    heaven(
      at,
      i === 1
        ? [53, 56, 61, 65]
        : i === 2
          ? [56, 60, 63, 68]
          : i === 3
            ? [55, 58, 63, 67]
            : [53, 60, 65, 68],
      0.52,
      i ? -8.5 : -5,
      i ? 0 : -8,
    ); // 在 G 进来以前收掉，不和它撞半音
    // 往外推：砸完有一口气，越开越大，跟着底鼓呼吸
    const swell = (t) => min(1, t / 0.002) * (0.62 + 0.3 * smooth((t - 0.08) / 0.55));
    const body = S.stack({ len: 0.735, notes: notes.slice(0, 4), rand, uni: 7, det: 0.19 });
    filt(body, "lp", (t) => 2400 + 6000 * exp(-t / 0.12) + 5000 * smooth(t / 0.65), 0.8, 2);
    filt(body, "hp", 160);
    norm(body);
    drive(body, 1.7);
    put("harm", tail(shape(body, swell), 14), at, -5.5, { hall: 0.16, room: 0.08 });
    // 两耳各一份高八度的，互不相干，所以特别宽
    const [l, r] = [0, 1].map(
      () =>
        S.stack({
          len: 0.735,
          notes: notes.slice(1).map((x) => x + 12),
          rand,
          uni: 3,
          det: 0.15,
          width: 0,
        })[0],
    );
    const halo = [l.map((x, j) => x + 0.35 * r[j]), r.map((x, j) => x + 0.35 * l[j])];
    filt(halo, "hp", 900);
    filt(halo, "lp", 8000);
    norm(halo);
    drive(halo, 1.3);
    put("wide", tail(shape(halo, swell), 14), at, -11, { hall: 0.12 });
    [
      [0, 3, 0],
      [3, 2, 0],
      [5, 1, 12],
      [6, i < 3 ? 1 : 2, 0],
      ...(i < 3 ? [[7, 1, [-2, 6, -3][i]]] : []),
    ].forEach(([s, steps, oct]) =>
      bass(
        at + s * S16,
        steps * S16 - 0.01,
        root + oct,
        -8.5,
        { cut: (t) => 420 + 3600 * exp(-t / 0.1), vowel: 0.5, lock: s === 0 },
        -5,
      ),
    );
    kick(at + 3 * S16, -5, "kick", 0.7);
    kick(at + 4 * S16, -4, "kick", 0.9);
    snare(at + 4 * S16, -4, "fat");
    if (i % 2) kick(at + 6 * S16, -5, "kick", 0.8);
    if (i)
      put("fx", S.sweep({ len: 0.36, rand, from: 600, to: 8000, pow: 1 }), at - 0.37, -16, {
        hall: 0.1,
      });
  });
  const sing = (at, line, g, under) =>
    tune(at, line, (t, note, i, len) => {
      // 每个旋律音都有一记短和弦跟着打：整支乐队一起敲 3+3+2 的节奏，动机想漏听都难
      const root = PUSH[Math.floor((t - 24 + 0.001) / 0.75)][1];
      if ((t - 24) % 0.75 > 0.01)
        stab(
          t,
          [
            ...root
              .slice(2)
              .filter((x) => Math.abs(x - note) % 12 !== 1 && Math.abs(x - note) % 12 !== 11),
            note,
          ],
          0.09,
          -8,
          { bright: 8000, dark: 1800, close: 0.07, rel: 0.07 },
        );
      // 整句都在人唱得到的高度：主音、铜管、人群齐唱，C6 是全片最高的一个音；高八度只在句子前半亮一层
      const low = note > 80,
        part = note + (low ? 0 : 12) - under[i];
      [0, 1].forEach((c) => {
        const p = S.lead({ len: len + 0.16, hold: len * 0.9, note: part, rand, bright: 5500 });
        p[1 - c].forEach((_, j) => {
          p[1 - c][j] = 0.4 * p[c][j];
        });
        put("wide", p, t + 0.004 * c, g - 7, { hall: 0.2 });
      }); // 和声左右各一把，主旋律在正中间
      const voice = S.lead({
          len: len + 0.2,
          hold: len * 0.92,
          note,
          from: i ? line[i - 1][1] : note,
          rand,
          bright: 6500,
        }),
        horn = S.brass({
          len: len + 0.14,
          hold: len * 0.9,
          rel: 0.12,
          notes: [note],
          rand,
          open: 4500,
          a: 0.04,
          soft: 0.006,
          uni: 5,
        });
      if (S.alike(voice, horn) < 0)
        horn.forEach((x) => {
          for (let j = 0; j < x.length; j += 1) x[j] = -x[j];
        }); // 两把唱同一个音，别互相抵消
      put("lead", voice, t, g + [1, 2.5, 1.5, 2.5, 1.5][i], { hall: 0.22, echo: 0.06 });
      if (!low)
        put(
          "lead",
          S.lead({ len: len + 0.16, hold: len * 0.88, note: note + 12, rand, bright: 6500 }),
          t,
          g - 4,
          { hall: 0.25 },
        );
      put(
        "lead",
        S.crowd({
          len: len + 0.14,
          hold: len * 0.92,
          notes: [low ? note - 24 : note - 12],
          rand,
          voices: 6,
        }),
        t,
        g - 1,
        { hall: 0.35 },
      );
      put("lead", horn, t, g + 1.5, { hall: 0.25 });
      sign(t, note, g - 1);
      if (!i)
        put(
          "keys",
          S.fm({ len: 0.7, note: note + 12, ratio: 2, index: 1.5, fall: 0.06, dec: 0.24 }),
          t,
          g - 9,
          { hall: 0.3, echo: 0.2 },
        );
      [0, 1, 2, 3].forEach((k) => {
        const s = Math.round((t - 24) / S16) + k;
        if (k < Math.round(len / S16))
          put(
            "keys",
            S.pluck({ len: 0.2, note: ASK[s % 5][1] + 12, rand, bright: 5000, dec: 0.07 }),
            t + k * S16,
            g - 14,
            { hall: 0.2, echo: 0.2, pan: s % 2 ? 0.45 : -0.45 },
          );
      }); // 动机里面还有一个缩小四倍的动机在转
    });
  sing(24, ASK, -6, [4, 5, 4, 3, 3]);
  sing(25.5, ANSWER, -6, [4, 5, 4, 5, 3]);
  // 只在两边的空气，跟着拍子一口一口喘
  put(
    "wide",
    (() => {
      const p = noise(3, rand, 0);
      p[1] = p[0].map((x) => -x);
      filt(p, "hp", 8000, 0.7, 2);
      return tail(
        shape(p, (t) => 0.35 + 0.65 * smooth(((t / (2 * BEAT)) % 1) * 1.3)),
        10,
      );
    })(),
    24,
    -31,
  );
  // 最后两个十六分把和弦切碎，然后全空，27.0 才砸得下来
  [26.8125, 26.859, 26.906].forEach((at, i) => {
    snare(at, -9 + i, "tight");
    stab(at, [63, 67, 70, [75, 79, 82][i]], 0.028, -8 + i, { rel: 0.01, bright: 9000, dark: 6000 });
  });
  for (let s = 0; s < 32; s += 1) {
    hat(24 + s * S16, s % 4 === 2 ? -17 : -21, s % 2 ? 0.3 : -0.25);
    if (s % 4 === 2) openHat(24 + s * S16, -17);
    if ([7, 15, 23, 27, 31].includes(s)) snare(24 + s * S16, -15, "tight");
  }
  [28, 29].forEach((s, i) => snare(24 + s * S16, -11 + i, "roll"));
  suck(27, 0.5, -15);

  own(27);
  // 27 标落定：E♭ → A♭，到家。28.5 轻轻离开到 D♭，29.25 再回来，这是最后一下，之后只让它响着。
  kick(27, -1, "big");
  boom(27, -5.5);
  wall(27, -7, "huge");
  crash(27, -8, "long");
  snare(27, -5, "fat");
  hitDrum("low", 27, -6, { hall: 0.25 });
  put(
    "bass",
    S.brass({ len: 1.4, hold: 0.9, rel: 0.45, notes: [32, 44, 51], rand, open: 2600 }),
    27,
    -8,
    { hall: 0.15 },
  );
  put(
    "impact",
    S.brass({
      len: 0.7,
      hold: 0.42,
      rel: 0.25,
      notes: [56, 63, 68, 72, 75],
      rand,
      open: 6500,
      a: 0.035,
      soft: 0.004,
    }),
    27,
    -6,
    { hall: 0.4 },
  ); // 品牌落定：铜管全员的大和弦，别处都没有这么宽
  stab(27, [44, 56, 60, 63, 68, 72], 1.3, -5, {
    bright: 9000,
    dark: 2600,
    close: 0.35,
    dec: 0.35,
    sus: 0.45,
    rel: 0.15,
  });
  heaven(27, [56, 60, 63, 68], 0.9, -9);
  stab(28.5, [49, 56, 60, 65, 68], 0.55, -11, { bright: 5000, dark: 1500, close: 0.3, rel: 0.2 });
  put(
    "harm",
    S.pad({
      len: 1.45,
      notes: [56, 60, 63, 72],
      rand,
      a: 0.1,
      rel: 0.1,
      cut: (t) => 2200 + 900 * t,
    }),
    27,
    -13,
    { hall: 0.3 },
  );
  put(
    "harm",
    S.pad({ len: 0.58, notes: [56, 60, 65, 72], rand, a: 0.05, rel: 0.05, cut: () => 2600 }),
    28.5,
    -13,
    { hall: 0.3 },
  );
  stab(29.0625, [51, 58, 63, 67, 70], 0.1, -9, { bright: 7000, dark: 2000, close: 0.1, rel: 0.05 }); // 降二度、属、主：一步一步回家
  bass(27, 0.74, 32, -11, { cut: (t) => 260 + 2200 * exp(-t / 0.3), lock: true }, -5.5);
  bass(27.75, 0.36, 32, -11.5, {}, -7.5);
  bass(28.125, 0.18, 31, -11.5, {}, -7.5);
  bass(28.3125, 0.17, 29, -11.5, {}, -7.5);
  bass(28.5, 0.54, 25, -13, { cut: (t) => 260 + 1400 * exp(-t / 0.2) }, -8);
  bass(29.0625, 0.13, 27, -12, {}, -8);
  tune(27, ASK, (at, note, i, len) => {
    p1(at, note + 12, -7, 0.6, { hard: 0.75 });
    p1(at, note, -9, 0.6);
    put("lead", S.lead({ len: len + 0.2, hold: len * 0.9, note, rand, bright: 6500 }), at, -6.5, {
      hall: 0.35,
      echo: 0.2,
    });
    put("lead", S.crowd({ len: len + 0.14, hold: len * 0.92, notes: [note - 12], rand }), at, -9, {
      hall: 0.4,
    });
    sign(at, note, -11);
  });
  // 再说一遍，这一遍的 A♭ 正好是最后一下：问了一路，到家
  tune(
    28.5,
    [
      [0, 72],
      [3, 77],
      [6, 79],
    ],
    (at, note, i) => {
      const len = i < 2 ? 3 * S16 : 2 * S16;
      p1(at, note + 12, -8.5, len, { hard: 0.62 });
      p1(at, note, -10, len);
      sign(at, note, -14);
      put(
        "lead",
        S.lead({ len: len + 0.1, hold: len * 0.9, rel: 0.1, note, rand, bright: 5000 }),
        at,
        -10.5,
        { hall: 0.35, echo: 0.2 },
      );
      put(
        "lead",
        S.crowd({ len: len + 0.1, hold: len * 0.9, rel: 0.1, notes: [note - 12], rand, voices: 4 }),
        at,
        -10,
        { hall: 0.4 },
      );
    },
  );
  // 最后一下：底鼓、镲、最低音、旋律的 A♭ 一起落，钢琴高处留一个 C
  kick(29.25, -1.5, "big");
  boom(29.25, -8);
  crash(29.25, -10, "long");
  snare(29.25, -7, "fat");
  wall(29.25, -11);
  stab(29.25, [44, 56, 60, 63, 68, 72], 0.78, -5, {
    bright: 9000,
    dark: 3000,
    close: 0.4,
    dec: 2,
    sus: 0.75,
  });
  heaven(29.25, [56, 60, 63, 68], 0.78, -8);
  bass(29.25, 0.8, 32, -12, { cut: (t) => 260 + 1500 * exp(-t / 0.3), lock: true }, -6);
  p1(29.25, 80, -5, 0.8, { hard: 0.8 });
  p1(29.25, 68, -7, 0.8, { hard: 0.8 });
  p1(29.25, 92, -9, 0.8, { hard: 0.8 });
  p1(29.25, 96, -15, 0.8, { hard: 0.8 });
  put("lead", S.lead({ len: 0.8, hold: 0.78, note: 80, rand, bright: 6500 }), 29.25, -5, {
    hall: 0.35,
  });
  put("lead", S.crowd({ len: 0.8, hold: 0.78, notes: [68], rand, voices: 6 }), 29.25, -6, {
    hall: 0.4,
  });
  sign(29.25, 80, -9);
  // 正要再来一遍：军鼓起步，气往上冲，然后在 ends.js 里被人掐住
  [29.625, 29.71875, 29.8125, 29.859375, 29.90625, 29.953125].forEach((at, i) => {
    snare(at, -9 + i * 1.1, i < 3 ? "snare" : "roll");
    if (i < 3) hitDrum("tom", at, -11 + i, { room: 0.3 });
  });
  riser(29.6, 0.42, -9, { from: 400, to: 9000, pow: 1.1 });
  kick(28.21875, -6, "kick", 0.7);
  snare(27.75, -7);
  hitDrum("clap", 27.75, -11, { hall: 0.25 });
  for (let s = 2; s < 23; s += 2) {
    hat(27 + s * S16, s % 4 === 2 ? -20 : -24, 0.2);
    if (s < 15) put("top", copy(kit.shake[0]), 27 + (s + 1) * S16, -28, { pan: -0.3 });
  }
  arrange({ put, hitDrum });
  // 冲过来的最后一口气：底先抽走，声音越来越薄，27.0 砸下来才重
  for (const name of ["sub", "bass", "kick", "wide", "harm", "keys"])
    for (const b of bus[name])
      for (let i = round(26.7 * sr); i < 26.999 * sr; i += 1)
        b[i] *= db(-13 * smooth((i / sr - 26.7) / 0.2));
  // 唱的、铜管、鼓和它们的回响晚一步也往下沉：27.0 前先让开，那一下才是全片最大
  for (const name of ["lead", "impact", "drum", "top", "hall", "room", "echo"])
    for (const b of bus[name])
      for (let i = round(26.76 * sr); i < 26.999 * sr; i += 1)
        b[i] *= db(-9 * smooth((i / sr - 26.76) / 0.14));
  // 5.25 前面也收一口
  for (const name of ["sub", "bass", "keys", "lead", "harm", "drum"])
    for (const b of bus[name])
      for (let i = round(5.14 * sr); i < 5.2495 * sr; i += 1)
        b[i] *= db(-9 * smooth((i / sr - 5.14) / 0.06));
  // 加了几个声部，全体退半分贝，响度和原来一样，总线也少压一点
  for (const name of BUSES)
    for (const b of bus[name]) for (let i = 0; i < b.length; i += 1) b[i] *= 0.94;
  return bus;
};

/** 编曲：底下跑的弦乐、第二条旋律、过门。每一段多一样新东西。 */
const arrange = ({ put, hitDrum }) => {
  const rand = rng(20261),
    said = new Map(),
    once = (key, make) => {
      if (!said.has(key)) said.set(key, make());
      return said.get(key).map((b) => b.slice());
    };
  const bow = (at, note, gain, k = 0) =>
    put(
      "keys",
      once(`b${note}${k % 2}`, () => X.bow({ note, rand, up: k % 2 === 1 })),
      at,
      gain + rand() * 0.7,
      { room: 0.16, hall: 0.1, pan: note > 63 ? -0.28 : 0.22 },
    );
  const drop = (at, note, gain, pan = 0) =>
    put(
      "keys",
      once(`d${note}`, () => X.drop({ note, rand })),
      at,
      gain,
      { hall: 0.35, echo: 0.2, pan },
    );
  const line = (from, to, notes, gain, o = {}, to2 = "lead") =>
    put(
      to2,
      X.line({ len: to - from, notes: notes.map(([s, x]) => [s * S16, x]), rand, ...o }),
      from,
      gain,
      { hall: 0.3 },
    );
  /** 弦乐三个一组往上滚，重音正好落在 3+3+2 上，和动机同一副骨头。skip 里的格子空着喘气。 */
  const run = (from, steps, tones, gain, { skip = [], grow = 0, high = 0 } = {}) => {
    for (let s = 0; s < steps; s += 1) {
      if (skip.includes(s)) continue;
      const k = s % 8,
        i = k < 3 ? k : k < 6 ? k - 3 : k - 6,
        hard = i === 0;
      bow(from + s * S16, tones[i], gain + (hard ? 0 : -4.5) + (grow * s) / steps, s);
      if (high)
        bow(
          from + s * S16,
          tones[i] + 12,
          gain + high + (hard ? 0 : -4) + (grow * s) / steps,
          s + 1,
        );
    }
  };
  const Fm = [53, 60, 65],
    Db = [53, 61, 65],
    Eb = [55, 58, 63],
    Ab = [56, 60, 63],
    C = [55, 60, 64];

  // 3–4.5 四记之间的空档：弦乐两三粒，把下一记推出来；一路往高走
  [
    [3.09375, 60],
    [3.1875, 65],
    [3.28125, 68],
    [3.46875, 61],
    [3.5625, 65],
    [3.65625, 68],
    [4.21875, 65],
    [4.3125, 68],
    [4.40625, 72],
  ].forEach(([at, x], k) => {
    bow(at, x, -13 + (k % 3) * 1.5, k);
    bow(at, x - 12, -16 + (k % 3) * 1.5, k + 1);
  });
  // 4.5–6 弦乐一路跑，圆号反着旋律走：旋律往上它往下，旋律停住它接话
  run(4.5, 7, Db, -13, { skip: [7] });
  run(5.25, 4, [56, 63, 70], -12);
  run(5.625, 4, [55, 63, 67], -12, { grow: 3 });
  line(
    4.5,
    5.99,
    [
      [0, 68],
      [4, 65],
      [8, 63],
      [10, 65],
      [12, 67],
      [14, 70],
    ],
    -13,
    { horn: true, bright: 2400 },
  );
  // 6–9 一条长线从头连到尾，把一发一发串起来；到 8.25 落在还原 E 上，非得去 9.0 不可
  [Fm, Db, Eb, Ab].forEach((c, i) =>
    run(6 + i * BEAT, 4, c, -13 + i * 0.5, { high: i > 1 ? -5 : 0 }),
  );
  [Fm, Db, Eb, Ab].forEach((c, i) =>
    run(7.5 + i * S8, 2, c.slice(1).concat(c[0] + 24), -12, { high: -5 }),
  );
  // 每拍的后半拍，高处两粒玻璃应一声；最后七发底下垫上挂着的 C，到末一发才落到还原 E
  [
    [84, 80],
    [85, 80],
    [82, 79],
    [84, 87],
  ].forEach((c, i) =>
    c.forEach((x, k) => drop(6 + i * BEAT + (2 + k) * S16, x, -12, k ? 0.4 : -0.4)),
  );
  for (let k = 0; k < 7; k += 1)
    put(
      "impact",
      once(k < 6 ? "sus" : "home", () =>
        S.chord({
          len: 0.16,
          hold: 0.06,
          rel: 0.05,
          notes: k < 6 ? [55, 60, 65, 67] : [55, 60, 64, 67],
          rand,
          bright: 7000,
          dark: 2000,
          close: 0.07,
          uni: 5,
        }),
      ),
      8.25 + k * S16,
      -11 + k * 0.6,
      { room: 0.15, hall: 0.12 },
    );
  line(
    7.5,
    8.88,
    [
      [0, 68],
      [2, 68],
      [4, 70],
      [6, 72],
      [8, 76],
    ],
    -13,
    { bright: 3200, swell: 0.7 },
  );
  // 9–10.5 地里有东西在拱：低弦半音来回磨，一波比一波高
  [
    [9.1875, [53, 54, 53]],
    [9.46875, [53, 56]],
    [9.84375, [56, 57, 56]],
    [10.21875, [56, 60, 61]],
  ].forEach(([at, notes], w) =>
    notes.forEach((x, k) => {
      bow(at + k * S16, x, -12 + w, k);
      bow(at + k * S16, x - 12, -12 + w, k + 1);
    }),
  );
  // 10.5 冲上去，两只手一路刮到顶
  [56, 60, 63, 65, 68, 72, 75, 77, 80, 84, 87].forEach((x, k) =>
    drop(10.5 + 0.34 * (k / 11) ** 0.85, x, -16 + k * 0.8, (k / 5 - 1) * 0.5),
  );
  // 10.875 俯瞰：圆号的第二条线，和高处的碎光
  line(
    10.875,
    11.95,
    [
      [0, 63],
      [3, 65],
      [4, 68],
      [8, 70],
    ],
    -14.5,
    { horn: true, bright: 2600 },
  );
  [84, 87, 92, 87, 84, 87, 91, 87].forEach((x, k) =>
    drop(11.0625 + k * S16, x, -17, k % 2 ? 0.5 : -0.5),
  );
  // 黑里头有人慢慢唱：一条很软的长线，把散开的拨奏串成一句
  line(
    12.375,
    14.94,
    [
      [0, 60],
      [4, 65],
      [8, 67],
      [12, 68],
      [16, 72],
      [20, 70],
      [24, 67],
    ],
    -10,
    { bright: 1900, a: 0.25, slide: 0.05, swell: 0.4 },
  );
  // 13.125 虹彩涌出来
  [68, 72, 75, 79, 80, 84, 87, 91].forEach((x, k) =>
    drop(13.125 + (k * S16) / 2, x, -15 + k * 0.4, sin(k * 1.9) * 0.6),
  );
  // 19.5 起大提琴在钢琴底下唱第二句；21.0 弦乐开始跑，越跑越高
  line(
    19.5,
    22.46,
    [
      [0, 51],
      [4, 46],
      [8, 51],
      [12, 49],
      [14, 46],
      [16, 44],
      [22, 43],
      [24, 41],
      [28, 48],
    ],
    -14,
    { bright: 1700 },
  );
  [
    [18.75, [72, 80]],
    [20.25, [75, 84, 91]],
  ].forEach(([at, c]) => {
    c.forEach((x, k) => drop(at, x, -11 - k, (k - 1) * 0.3));
    hitDrum("tom", at, -15, { room: 0.3, hall: 0.2 });
  }); // 画面改一处，应一声
  run(21, 16, Fm, -17.5, { grow: 2 });
  run(22.5, 8, Ab, -14, { grow: 2 });
  run(23.25, 5, C, -11, { grow: 3, high: -4 });
  // 24–27 高潮：弦乐十六分音符打底，圆号的对位在齐唱停住的时候往前走
  [Fm, Db, Ab, Eb].forEach((c, i) =>
    run(24 + i * 0.75, i < 3 ? 8 : 5, c, -11, { high: i < 2 ? 0 : -3 }),
  );
  line(
    24,
    26.92,
    [
      [0, 68],
      [4, 67],
      [5, 65],
      [8, 65],
      [10, 68],
      [13, 70],
      [14, 72],
      [16, 72],
      [20, 70],
      [21, 68],
      [24, 67],
      [26, 70],
      [28, 75],
      [30, 77],
    ],
    -10.5,
    { horn: true, bright: 3000 },
  );
  line(
    25.5,
    26.92,
    [
      [0, 84],
      [4, 82],
      [5, 80],
      [8, 79],
      [10, 82],
      [12, 87],
    ],
    -12,
    { bright: 6000, swell: 0.4 },
    "wide",
  ); // 第二遍再高八度，小提琴盖在最上面
  [18, 19, 21, 23, 25, 26].forEach((s, k) =>
    hitDrum(k % 3 ? "tom" : "taiko", 24 + s * S16, -17 + (k % 3 ? 0 : 2), {
      room: 0.3,
      hall: 0.12,
    }),
  ); // 大鼓填在重音中间
  // 26.625 咬合、冲过来：一把弦乐往上抓
  [67, 70, 75].forEach((x, k) => {
    bow(26.71875 + (k * S16) / 1.5, x, -8 + k, k);
    bow(26.71875 + (k * S16) / 1.5, x - 12, -9 + k, k + 1);
  });
  // 27–30 到家：竖琴在上面流，圆号接着唱，27.375 给那一句一声
  [
    [27, [68, 75, 80, 84, 87, 84, 80, 75]],
    [27.75, [72, 75, 80, 84, 87, 84, 82, 79]],
    [28.5, [68, 73, 77, 80, 84, 80]],
    [29.0625, [79, 82]],
  ].forEach(([at, notes]) =>
    notes.forEach((x, k) => drop(at + k * S16, x, k % 8 === 0 ? -12 : -14, k % 2 ? 0.45 : -0.45)),
  );
  [80, 87, 92].forEach((x, k) => drop(27.375, x, -5.5 - k, (k - 1) * 0.4));
  hitDrum("tom", 27.375, -8.5, { room: 0.3, hall: 0.2 });
  line(
    27,
    30,
    [
      [0, 63],
      [4, 68],
      [8, 72],
      [12, 70],
      [14, 68],
      [16, 65],
      [19, 68],
      [22, 70],
      [24, 72],
    ],
    -14,
    { horn: true, bright: 2600 },
  );
};
