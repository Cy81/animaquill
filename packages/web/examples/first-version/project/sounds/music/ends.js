// 母带之后的事：30 秒整拔掉电源，倒带，和首尾相接的那条低音。
import {
  sr,
  TAU,
  db,
  clamp,
  ramp,
  smooth,
  pair,
  filt,
  shape,
  add,
  noise,
  norm,
  drive,
  tail,
  bell,
} from "./dsp.js";
import { kick, tick } from "./drums.js";
import { limit } from "./space.js";
const { sin, exp, round, min, PI } = Math;
const OFF = 30,
  BACK = 31.45,
  STOP = 32.75,
  LOOP = 33;

export const finish = (out, rand) => {
  const n = out[0].length,
    at30 = round(OFF * sr);
  // 29.86 起磁带被人按住：越读越慢，音高跟着掉，30 秒整什么都没有了
  const grab = round(29.86 * sr),
    L0 = at30 - grab,
    fade = round(0.006 * sr);
  for (const b of out) {
    const src = b.slice(grab - 2, at30);
    let pos = 2;
    for (let i = 0; i < L0; i += 1) {
      const j = pos | 0,
        f = pos - j;
      b[grab + i] = (src[j] + (src[j + 1] - src[j]) * f) * min(1, (L0 - i) / fade);
      pos += 1 - 0.85 * (i / L0) ** 0.8;
    }
    b.fill(0, at30);
  }
  const film = out.map((b) => b.slice(0, at30));

  // 倒带：从最后往前，一个重音一个重音地倒着读，越读越快，最后刹住。
  const GAP = 0.04,
    L = STOP - GAP - BACK,
    re = pair(L); // 急停前空出 40 毫秒，停那一下才听得见
  const marks = [27, 24, 18, 15.75, 12, 10.875, 9, 6, 3]; // 九个一听就认得的地方
  const speed = (t) => (0.9 + 2.7 * smooth(t / 0.5)) * (1 - 0.93 * ramp(t, L - 0.2, L, 1.4));
  const src = filt(
    film.map((b) => b.slice()),
    "lp",
    6000,
    0.7,
    2,
  );
  // 第一片最长，一片比一片短；每一片的结尾正好是那个重音的头，抬高 4 分贝，听得出是什么倒着闪过去
  const sizes = marks.map(
      (_, k) => 0.07 / 0.22 + (1 - 0.07 / 0.22) * (1 - k / (marks.length - 1)) ** 1.1,
    ),
    scale = L / sizes.reduce((x, y) => x + y, 0);
  let from = 0;
  marks.forEach((mark, k) => {
    const step = sizes[k] * scale,
      over = 0.012,
      len = step + over;
    let run = 0;
    for (let u = from; u < from + step; u += 0.0005) run += speed(u) * 0.0005;
    let pos = (mark + run) * sr;
    const first = round(from * sr);
    for (let i = 0; i < len * sr; i += 1) {
      const t = from + i / sr,
        at = first + i;
      if (at >= re[0].length || pos < 1) break;
      const g =
        min(1, i / (0.006 * sr)) *
        clamp((len - i / sr) / over) *
        db(4 * smooth((i / sr - step + 0.06) / 0.04));
      const j = pos | 0,
        f = pos - j;
      for (let c = 0; c < 2; c += 1)
        re[c][at] += ((src[c][j] ?? 0) * (1 - f) + (src[c][j + 1] ?? 0) * f) * g;
      pos -= speed(t);
    }
    from += step;
  });
  filt(re, "hp", (t) => 90 + 260 * sin((PI * t) / L), 0.7);
  // 磁带贴着磁头跑的尖叫
  const squeal = pair(L);
  let a = 0,
    b = 0;
  for (let i = 0; i < squeal[0].length; i += 1) {
    const t = i / sr,
      f = 420 * speed(t) * (1 + 0.02 * sin(TAU * 23 * t));
    a += (TAU * f) / sr;
    b += (TAU * f * 1.503) / sr;
    squeal[0][i] = sin(a + 1.2 * sin(b));
    squeal[1][i] = sin(a + 0.4 + 1.2 * sin(b + 0.5));
  }
  const hiss = noise(L, rand, 1);
  filt(hiss, "bp", (t) => 1500 * speed(t), 1.4);
  shape(re, (t) => clamp(t / 0.004) * (0.8 + (0.2 * t) / L));
  norm(re);
  add(re, norm(squeal), 0.035);
  add(re, norm(hiss), 0.05);
  bell(re, 3800, -4, 0.8);
  drive(norm(re), 1.1);
  filt(re, "lp", 5000);
  tail(re, 8);
  add(out, re, db(-3), BACK);
  // 急停：闷的一记、一声木头、一粒咔哒，60 毫秒里全部收完
  const shut = (p) =>
    tail(
      shape(norm(p), (t) => 1 - smooth((t - 0.03) / 0.035), 8),
      5,
    );
  add(
    out,
    shut(
      kick({
        rand,
        len: 0.09,
        tone: 62,
        top: 260,
        fall: 0.016,
        dec: 0.03,
        hold: 0.015,
        click: 0.5,
      }),
    ),
    db(-6),
    STOP,
  );
  add(out, shut(tick({ rand, len: 0.07, tone: 1150 })), db(-10.5), STOP);
  const snapOff = noise(0.012, rand, 0.5);
  filt(snapOff, "hp", 2600);
  shape(snapOff, (t) => exp(-t / 0.0022), 2);
  add(out, tail(norm(snapOff), 3), db(-10), STOP);

  // 低音线：每个频率在 33 秒里正好转整数圈，所以第 33 秒和第 0 秒是同一个点。
  const part = (cycles, amp, pan, wave, depth) => {
    const w = (TAU * cycles) / LOOP,
      m = (TAU * wave) / LOOP;
    const gl = 0.72 * amp * (1 - pan),
      gr = 0.72 * amp * (1 + pan),
      stopAt = 3 * sr,
      startAt = round(STOP * sr);
    const run = (i) => {
      const t = i / sr;
      const level =
        t < 3
          ? 1 - 0.55 * smooth((t - 1.45) / 0.3) - 0.45 * smooth((t - 2.6) / 0.19)
          : smooth((t - STOP - 0.02) / 0.2);
      const x = sin(w * t) * (1 + depth * sin(m * t)) * level;
      out[0][i] += x * gl;
      out[1][i] += x * gr;
    };
    for (let i = 0; i < stopAt; i += 1) run(i);
    for (let i = startAt; i < n; i += 1) run(i);
  };
  // F1 = 43.65 Hz，33 秒里 1441 圈；上面几个泛音各差一两圈，慢慢地拍。
  part(1441, 0.07, 0, 3, 0.1);
  part(2882, 0.1, 0, 22, 0.35);
  part(2895, 0.05, 0.3, 5, 0.3);
  part(4323, 0.05, -0.35, 7, 0.4);
  part(4341, 0.035, 0.35, 11, 0.4);
  part(5764, 0.045, 0.4, 13, 0.5);
  part(5787, 0.03, -0.4, 9, 0.5);
  part(8646, 0.022, 0.2, 22, 0.7);
  part(8679, 0.014, -0.3, 13, 0.6);
  limit(out, db(-1.4)); // 最后的限幅：真峰值不过 -1 dB
  return out;
};
