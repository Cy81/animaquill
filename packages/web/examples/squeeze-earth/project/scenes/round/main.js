// 世界在变大
import { dye } from "../../code/color.js";
import { clamp, lerp, seg, smooth, speedOf, spring } from "../../code/motion.js";
import { props } from "../../code/props-big.js";
import { round as shot } from "../../code/shots.js";
import { stage } from "../../code/stage.js";
import { frame, thing } from "../../code/things.js";

const $ = (selector) => document.querySelector(selector);
const S = await stage($("canvas"), { draws: ["moon"] }),
  A = await props(S, ["wall", "rocks", "peak"]);
const ball = thing("earth", "地球", { round: true }),
  beside = ["谷神星", "火卫一", "珠峰"].map((name, i) => thing(`beside${i + 1}`, name));
// 球在画面里一直这么大；捏一下，是整个世界往外长一截。旁边的东西按真的大小算，所以自己会冲过镜头、换成下一个
const R = 260;
const C = [
  [0.157, 0.263, 0.369],
  [0.122, 0.208, 0.314],
  [0.09, 0.165, 0.259],
  [0.022, 0.034, 0.052],
]; // #28435E #1F3550 #172A42 近黑
const sun = [-0.62, 0.48, 0.62];
frame((t) => {
  const q = shot.shake(t);
  const d = shot.mm(t),
    rush = Math.min(1, Math.abs(speedOf(shot.log, t)) / 40),
    dive = seg(t, 1.3, 1.6, (p) => p ** 3),
    z = 1 + 0.02 * t + 15 * dive,
    [X, Y, r] = ball.circle(
      960 + q[0],
      lerp(540, 480, spring(t - 0.02, { freq: 2.2, damping: 0.9 })) * (1 - dive) +
        540 * dive +
        q[1],
      R * z,
    );
  const i = Math.min(shot.steps - 1, Math.floor(t / 0.4 + 1e-6)),
    color = dye(
      C[i].map((v, c) => lerp(i ? C[i - 1][c] : C[0][c] * 0.8, v, smooth((t - i * 0.4) / 0.1))),
      aq.param("wall"),
      "#28435e",
    );
  S.begin();
  A.wall({ color, x: X, y: Y, r, shadow: 1 - dive, t, ray: rush * 0.9, from: [X, Y] });
  // 每样东西离球心多远，也跟着世界一起长
  const big = (mm) => (2 * r * mm) / d,
    put = (mm, ox, oy, draw, who) => {
      const s = big(mm) / 2;
      if (s < 1.2 || s > 5200) return;
      const far = Math.max(1, s / r) ** 0.9,
        // 到点前一刻就往外冲，不和下一样东西叠在一起
        off = who ? 1700 * seg(t, who.until - 0.05, who.until + 0.02, (p) => p * p) : 0,
        px = X + ox * s * far + off,
        py = Y + oy * s * far;
      if (px - s * 1.5 > 1920 || px + s * 1.5 < 0 || py - s * 1.5 > 1080) return;
      draw(...(who ? who.thing.circle(px, py, s) : [px, py, s]));
    };
  put(
    3474.8e6,
    2.6,
    -0.4,
    (a, b, s) => s < 1500 && S.moon({ x: a, y: b, r: s, sun, turn: 0.1, gain: 0.9, shine: 0.3 }),
  );
  put(
    952e6,
    2.12,
    0.14,
    (a, b, s) =>
      A.rock("ceres", {
        x: a,
        y: b,
        r: s,
        turn: -0.35 - t * 0.5,
        tilt: 0.1,
        sun,
        gain: 1.45,
        shine: 0.34,
        tint: [0.8, 0.8, 0.82],
      }),
    { thing: beside[0], until: 0.4 },
  );
  put(
    22e6,
    2.1,
    0.1,
    (a, b, s) =>
      A.rock("phobos", {
        x: a,
        y: b,
        r: s,
        turn: 0.25 - t * 0.7,
        tilt: 0.42,
        sun,
        gain: 1.5,
        shine: 0.3,
        tint: [0.7, 0.635, 0.585],
      }),
    { thing: beside[1], until: 0.8 },
  );
  const m = big(8848.86e3);
  if (t > 0.79 && m > 6 && m < 5200) {
    const px = X + m * 1.06 * Math.max(1, m / (2 * r)) ** 0.5;
    beside[2].at([px - m * 0.6, Y - m / 2, px + m * 0.6, Y + m / 2], [px, Y + m / 2]);
    const [mx, my, mr] = beside[2].put(px, Y + m / 2, m);
    A.peak({
      x: mx,
      y: my,
      r: mr,
      yaw: 0.22 + 0.18 * (t - 0.8),
      color,
      show: 1 - smooth((m / (2 * r) - 1.25) / 3),
    });
  }
  const bare = smooth((t - 0.3) / 0.7);
  S.earth({
    d: 12742e6,
    x: X,
    y: Y,
    r,
    lon: 96 - 34 * t,
    lat: 18,
    clouds: 0.75 * (1 - bare),
    lights: 0,
    glow: lerp(0.8, 0.25, bare),
    exposure: lerp(1.1, 0.86, bare),
    sun,
    alpha: true,
    over: true,
  });
  S.end({
    bloom: 0.4,
    vignette: 0.45,
    zoom: [X, Y, clamp(rush * 0.045 + dive * 0.1, 0, 0.12)],
    shade: [300, 1000, 380, 0.42],
  });
});
