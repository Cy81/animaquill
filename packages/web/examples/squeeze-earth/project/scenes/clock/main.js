// 时间慢一半
import { linear } from "../../code/color.js";
import { GM } from "../../code/earth/world.js";
import { label, size } from "../../code/gauges.js";
import { gilded } from "../../code/gold.js";
import { clamp, ease, lerp, seg, spring } from "../../code/motion.js";
import { props } from "../../code/props-small.js";
import { clock as shot } from "../../code/shots.js";
import { W } from "../../code/squeeze.js";
import { stage } from "../../code/stage.js";
import { frame, thing } from "../../code/things.js";
import { WORLD } from "../../code/world.js";

const $ = (selector) => document.querySelector(selector);
const S = await stage($("canvas"), {
    maps: { land: await gilded() },
    draws: ["moon"],
  }),
  Q = props(S),
  here = label($(".layer")),
  there = label($(".layer"));
const ball = thing("here", "地面的钟", { round: true }),
  orb = thing("there", "月亮上的钟", { round: true });
// 窗里的数字画进贴图前，字要先到
await Q.faces();
const SLOW = W.slow(W.half),
  FAR =
    Math.cbrt((GM * (WORLD.mass + 7.346 / 597.22) * (W.moon * 86400) ** 2) / (4 * Math.PI ** 2)) /
    1e7; // 地面的钟走多快；月亮多远（万公里），由一圈几天反推
const EMBER = linear("#7A1E0C");
// 前半：月亮上的钟每 0.2 秒咔一刻，地面的钟每 0.4 秒才咔一刻。后半：一拍过一天，月亮上就过两天。
const step = (t, every) => {
  const n = Math.floor(t / every + 1e-6);
  return Math.max(0, n + spring(t - n * every + 0.012, { freq: 9, damping: 0.42 }));
};
const DAYS = [2, 2.4, 2.8];
/** 地面过了几天：每拍走满一圈，拍点上翻一张。 */
const days = (t) => DAYS.reduce((v, at) => v + seg(t, at - 0.36, at + 0.02, ease.inQuad), 0);
/** 日历：两边总是一起翻，所以停下来时只有 1 对 2、2 对 4、3 对 6。 */
const flip = (t) =>
  DAYS.reduce((v, at) => v + spring(t - at + 0.04, { freq: 5.5, damping: 0.72 }), 0);
frame((t) => {
  const q = shot.shake(t),
    first = t < 1.6;
  const fly = spring(t - 0.02, { freq: 2.3, damping: 0.74 }),
    come = spring(t - 0.02, { freq: 2.3, damping: 0.7 }),
    end = seg(t, 2.94, 3.2, ease.inOutCubic),
    d = shot.mm(t),
    hits = [0, 1.6, ...DAYS].reduce((v, at) => v + (t >= at ? Math.exp(-(t - at) * 11) : 0), 0),
    size1 = (1 + 0.012 * t) * (1 + 0.045 * hits * (1 - end));
  // 上一镜停在正中的球，金圈变成表圈；最后只剩它，滑到下一镜钳口里的位置
  const [lx, ly, er] = ball.circle(
      lerp(lerp(960, 528, fly), 1330, end) + q[0],
      lerp(lerp(540, 590, fly), 540, end) + q[1],
      lerp(lerp(424, 272, clamp(fly, 0, 1.1)) * lerp(1, size1, clamp(fly)), 240, end),
    ),
    [mx, my, mr] = orb.circle(
      lerp(lerp(2500, 1392, come), 2700, end) + q[0],
      590 + q[1],
      272 * size1,
    );
  const near = first ? step(t, 0.4) / 4 : days(t),
    far = first ? step(t, 0.2) / 4 : days(t) / SLOW,
    ring = seg(t, 0, 0.12, ease.outQuad),
    open = spring(t - 1.6 + 0.012, { freq: 3.6, damping: 0.6 }),
    ding = t >= 2.8 ? Math.exp(-(t - 2.8) * 6) : 0,
    // 月亮上先走满一圈，亮一下
    lap = t >= 0.8 ? Math.exp(-(t - 0.8) * 5) : 0,
    lap2 = t >= 1.6 ? Math.exp(-(t - 1.6) * 5) : 0,
    tone = linear(aq.param("gold")).map(
      (v, i) => lerp(v, EMBER[i], end) * (1 + 0.8 * ding + 0.5 * lap2),
    ),
    cool = linear(aq.param("silver")).map((v) => v * (1 + 0.8 * ding + 0.6 * lap));
  S.begin();
  S.earth({
    d,
    x: lx,
    y: ly,
    r: er,
    lon: 120 - 2 * t,
    lat: 14,
    clouds: 0.16,
    dim: 1 - 0.35 * end,
    rim: 0.3,
    glow: 0.4,
    exposure: 1.25,
    milky: 0.35 + 0.15 * end,
    stars: 1,
    sun: [-0.62, 0.48, 0.62],
    galaxy: { turn: 79.6 - 2 * t, tilt: 10, roll: 30 },
  });
  Q.watch({
    x: lx,
    y: ly,
    r: er / 0.86,
    turn: near,
    fill: clamp(first ? near : 1),
    sweep: ring * (1 - seg(t, 1.66, 1.95)),
    open: Math.max(0, open),
    day: flip(t),
    tone,
    dark: 0.5 * ring,
    show: ring * (1 - seg(end, 0.25, 0.8)),
    t,
  });
  S.moon({
    x: mx,
    y: my,
    r: mr,
    sun: [-0.62, 0.42, 0.66],
    turn: 0.25 - 0.1 * t,
    gain: 0.95,
    shine: 0.35,
  });
  Q.watch({
    x: mx,
    y: my,
    r: mr / 0.86,
    turn: far,
    fill: clamp(first ? far : 1),
    sweep: 1 - seg(t, 1.66, 1.95),
    open: Math.max(0, open),
    day: flip(t) / SLOW,
    tone: cool,
    dark: 0.36,
    t: t + 2,
  });
  S.end({
    bloom: 0.42 + 0.4 * ding + 0.2 * (lap + lap2),
    vignette: 0.5,
    smear: [Math.max(0, 1 - t / 0.14) * 24 + 90 * Math.sin(Math.PI * end), 0],
  });
  const on = seg(t, 0.24, 0.36) * (1 - seg(t, 2.94, 3.0));
  here(size(d), { name: aq.param("here"), at: [lx - 192, 946], move: [0, q[1] * 0.4], alpha: on });
  there([FAR.toFixed(1), "万公里"], {
    name: aq.param("there"),
    at: [mx - 212, 946],
    move: [0, q[1] * 0.4],
    alpha: on,
  });
});
