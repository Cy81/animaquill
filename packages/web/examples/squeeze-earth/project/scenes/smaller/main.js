// 再来一轮
import { BLAST, dye, linear } from "../../code/color.js";
import { clamp, lerp, seg, smooth } from "../../code/motion.js";
import { pose, props } from "../../code/props-small.js";
import { THINGS, smaller as shot } from "../../code/shots.js";
import { stage } from "../../code/stage.js";
import { frame, thing } from "../../code/things.js";

const $ = (selector) => document.querySelector(selector);
const S = await stage($("canvas"), { draws: ["streaks"] }),
  Q = props(S);
const ball = thing("earth", "地球", { round: true }),
  beside = ["蓝鲸", "人", "篮球", "网球"].map((name, i) => thing(`beside${i + 1}`, name));
// 每拍捏到和一样东西一般大；世界跟着放大：镜头里地球不动，别的东西一起往外冲。米。
const COLORS = ["#123A4A", "#163F3C", "#174233", "#12382A"].map(linear);
frame((t) => {
  const D = shot.mm(t),
    q = shot.shake(t);
  const home = shot.go(t, 0),
    [x, y, R] = ball.circle(
      lerp(1330, 960, home) + q[0],
      lerp(540, 480, home) + q[1],
      260 * (1 + 0.012 * t),
    ),
    k = clamp(t / 0.4, 0, 3),
    i = Math.min(2, Math.floor(k)),
    color = dye(
      COLORS[0].map((_, c) => lerp(COLORS[i][c], COLORS[i + 1][c], smooth((k - i - 1) / 0.25 + 1))),
      aq.param("wall"),
      "#123a4a",
    );
  const drawn = THINGS.map(([name, big], n) => {
    const f = big / D,
      r = R * f,
      gone = seg(Math.log(f), 0.35, 1.05);
    return {
      name,
      f,
      r,
      n,
      x: x + R + 62 + (name === "person" ? Math.max(r * 0.34, 14) : r),
      y: y + (R - r) * clamp(1 - f),
      alpha: 1 - gone,
    };
  })
    // 没轮到的先不露面
    .filter((o) => o.alpha > 0 && o.r > 2 && t >= o.n * 0.4 - 1e-6)
    .map((o) => {
      const half = o.name === "person" ? 0.34 : 1;
      beside[o.n].at([
        o.x - o.r * half,
        o.y - o.r * (o.name === "whale" ? 0.35 : 1),
        o.x + o.r * half,
        o.y + o.r * (o.name === "whale" ? 0.35 : 1),
      ]);
      const [px, py, pr] = beside[o.n].put(o.x, o.y, o.r);
      return { ...o, x: px, y: py, r: pr };
    });
  S.begin();
  Q.wall({
    color,
    earth: { x, y, r: R, d: D },
    zoom: 1e6 / D,
    gain: smooth(t / 0.12) * 0.85 + 0.15,
    shadows: [
      [x + 150, y + 120, R * 1.06, 0.62],
      ...drawn
        .filter((o) => o.f > 0.3 && o.f < 2.2)
        .slice(-2)
        // 剪影后面打一团光，轮廓才干净；圆的东西投影子
        .map((o) =>
          o.name === "person" || o.name === "whale"
            ? [o.x, o.y, o.r * 1.15, -2.4 * o.alpha * clamp(o.f)]
            : [o.x + 90 * o.f, o.y + 80 * o.f, o.r * 1.05, 0.5 * o.alpha],
        ),
    ],
  });
  for (const o of drawn.filter((v) => v.f > 1.6)) stand(o, t, color);
  S.earth({
    d: D,
    x,
    y,
    r: R,
    lon: 100 - 46 * t,
    lat: 20,
    alpha: true,
    over: true,
    dim: 1,
    glow: 0.5,
    exposure: 1.15,
    sun: [-0.62, 0.48, 0.62],
  });
  for (const o of drawn.filter((v) => v.f <= 1.6).toReversed()) stand(o, t, color);
  // 炸散的碎光倒着吸回来
  if (t < 0.22)
    S.streaks({
      x,
      y,
      from: R * 0.7,
      tau: 0.42 * (1 - t / 0.2) + 1e-3,
      len: -0.05,
      drag: 2,
      speed: 4300,
      wide: 1.8,
      seed: 2,
      swirl: 0.5,
      life: 3.4,
      gain: 1.3 * (1 - seg(t, 0.14, 0.22)),
      count: 2600,
      tint: dye([1, 1, 1], aq.param("fire"), BLAST),
    });
  const rush = Math.abs(Math.log(shot.mm(t + 1 / 120) / shot.mm(t - 1 / 120)));
  S.end({ bloom: 0.42, vignette: 0.45, zoom: [x, y, Math.min(0.14, rush * 0.16)] });
});
function stand({ name, x, y, r, alpha }, t, wall) {
  if (name === "whale")
    Q.whale({ x: x + 30 * t, y, r: r * 1.07, m: pose(0.32, 0.4, 0.06), wall, alpha, t: t + 0.3 });
  else if (name === "person")
    Q.person({ x, y, r, m: pose(0, -0.72 - 0.35 * (t - 0.4), 0), wall, alpha, t });
  else if (name === "basket")
    Q.basket({ x, y, r, m: pose(0.35, 0.6 - 2.2 * (t - 0.8), 0.35), wall, gain: alpha });
  else Q.tennis({ x, y, r, m: pose(0.4, 0.2 - 2.2 * (t - 1.2), 0.5), wall, gain: alpha });
}
