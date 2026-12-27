// 把太阳也捏了
import { dye } from "../../code/color.js";
import { grip } from "../../code/hero.js";
import { ease, seg, smooth, spring } from "../../code/motion.js";
import { sun as shot } from "../../code/shots.js";
import { HOLE, snap } from "../../code/squeeze.js";
import { stage } from "../../code/stage.js";
import { frame, thing } from "../../code/things.js";

const $ = (selector) => document.querySelector(selector);
const S = await stage($("canvas"), { draws: ["sun", "streaks", "disc", "orbit"] });
const ball = thing("earth", "地球", { round: true }),
  star = thing("sun", "太阳", { round: true }),
  dot = thing("hole", "黑洞", { round: true }),
  tool = thing("caliper", "卡尺");
const look = (t) => 418 + (300 - 418) * snap(t, 0.8) + (170 - 300) * snap(t, 1.2);
frame((t) => {
  const hole = t >= shot.HOLE - 1e-6,
    q = shot.shake(t);
  S.begin();
  if (t < shot.TOP - 1e-6) {
    const come = 1 - spring(t + 0.03, { freq: 2.0, damping: 0.85 }),
      squash = hole ? 0 : seg(t, 1.42, 1.6, ease.inQuint),
      at = [1370 + 900 * come + q[0], 540 + q[1]],
      held = hole ? null : grip(tool, at, 418),
      s = t - shot.HOLE,
      [x, y, r] = hole
        ? dot.circle(...at, 150 * (1 + 0.8 * Math.exp(-s * 9)) * (1 - 0.05 * s))
        : star.circle(...at, look(t) * (1 + 0.01 * t) * (1 - 0.9 * squash));
    if (hole) {
      S.earth({
        d: HOLE * 0.9999,
        x,
        y,
        r,
        focus: 0.62,
        milky: 1.1,
        stars: 1.2,
        exposure: 1.2,
        galaxy: { turn: 6 - s * 4, tilt: 2.4, roll: -22 + s * 9 },
      });
    } else {
      S.earth({
        d: 12742e6,
        dim: 0,
        glow: 0,
        x,
        y,
        r,
        milky: 0.25,
        stars: 0.6,
        jaws: {
          ...held,
          angle: -90,
          open: 0.32 * (1 - seg(t, 0.35, 0.8, ease.inQuart)) * (t < 0.8 ? 1 : 0) + 0.002,
          mm: 60,
          slide: 0,
          blue: 0,
          fill: 0.95,
          key: 1.2,
        },
      });
      S.sun({
        x,
        y,
        r,
        t: t * 1.6,
        hot: (0.95 + 0.22 * snap(t, 0.8) + 0.45 * snap(t, 1.2)) * aq.param("hot"),
      });
      for (const when of [0.8, 1.2])
        S.streaks({
          x,
          y,
          from: r,
          tau: t - when,
          len: 0.05,
          drag: 4,
          speed: 2300,
          wide: 2.2,
          seed: when * 10,
          life: 0.3,
          gain: 1.1,
          count: 900,
        });
    }
    const boom = hole ? Math.exp(-(t - 1.6) * 9) : 0;
    S.end({
      bloom: hole ? 0.55 + boom : 0.42,
      vignette: 0.35,
      zoom: [x, y, 0.12 * boom - 0.1 * squash],
      shade: hole ? [420, 1100, 0, 0.74] : [500, 1000, 0, 0.55],
    });
  } else {
    // 俯视：地球绕着一个看不见多大的黑点走完一圈
    const s = t - 3.2,
      a = 760 * (1 + 0.5 * Math.exp(-s * 9)) * (1 - 0.02 * s),
      b = a * 0.42,
      ph = 2.7 - Math.PI * 2 * smooth(s / 1.5),
      near = 1 - 0.34 * Math.sin(ph),
      [x, y, core] = dot.circle(960 + q[0], 450 + q[1], 26),
      [X, Y, R] = ball.circle(x + Math.cos(ph) * a, y - Math.sin(ph) * b, 62 * near);
    S.earth({
      d: HOLE * 0.9999,
      x,
      y,
      r: core,
      focus: 0.62,
      milky: 0.8,
      stars: 1.2,
      exposure: 1.15,
      galaxy: { turn: 8 - s * 3, tilt: 3, roll: 16 + s * 4 },
    });
    S.disc({ x, y, r: core, gain: 1.1 });
    S.orbit({
      x,
      y,
      a,
      b,
      phase: Math.atan2(Math.sin(ph), Math.cos(ph)),
      gain: 1.4,
      wide: 3,
      color: dye([0.62, 0.82, 1], aq.param("orbit"), "#9ed1ff"),
    });
    S.ball({ x: X, y: Y, r: R, lon: 105 + s * 200, sun: [x - X, Y - y, 260] });
    S.end({ bloom: 0.55, vignette: 0.4, zoom: [x, y, 0.06 * Math.exp(-s * 18)] });
  }
});
