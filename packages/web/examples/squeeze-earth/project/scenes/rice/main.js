// 丢一粒米
import { ease, lerp, noise, seg, smooth, spring } from "../../code/motion.js";
import { pose, props } from "../../code/props-small.js";
import { rice as shot } from "../../code/shots.js";
import { looks } from "../../code/squeeze.js";
import { stage } from "../../code/stage.js";
import { frame, thing } from "../../code/things.js";

const $ = (selector) => document.querySelector(selector);
const S = await stage($("canvas"), { draws: ["streaks", "trail"] }),
  Q = props(S),
  BALL = shot.mm(),
  { HIT } = shot;
const ball = thing("earth", "地球", { round: true }),
  pick = thing("tweezers", "镊子和米");
frame((t) => {
  const q = shot.shake(t);
  const f = shot.drop(t),
    T = t - HIT,
    live = T < 0,
    T1 = Math.max(0, T),
    rush = f * (1 - f) * 4 * (live ? 1 : 0);
  // 地球：先是脚下一团失焦的蓝光，镜头跟着米栽下去，它涨上来；爆完推到边缘，最后让到下一镜的位置
  const push = seg(t, 2.36, 2.96, ease.inOutCubic),
    last = seg(t, 2.92, 3.2, ease.inOutCubic),
    k = 1 / lerp(1 / 0.62, 1, f ** 0.8),
    wide = (312 * looks(BALL)) / looks(24);
  const x0 = lerp(lerp(lerp(1390 - 60 * Math.min(t, 0.8), 1330, f), 2050, push), 1440, last) + q[0],
    y0 = lerp(lerp(lerp(1095 - 50 * Math.min(t, 0.8), 640, f), 930, push), 556, last) + q[1],
    r0 = lerp(lerp(330 * k + 6 * T1, 1120, push), wide, last),
    soft = live ? 26 * (1 - smooth(f * 2.2)) : 0,
    [x, y, r] = ball.circle(x0, y0, r0);
  const fire = live ? 0 : Math.exp(-T * 4.2),
    lonAt = 50 + 2.2 * (3.2 - t) + 26 * (1 - f);
  S.begin();
  S.earth({
    d: BALL,
    x,
    y,
    r,
    lon: lonAt,
    lat: 2,
    clouds: lerp(0.8, 0.35, push),
    exposure: 1.2,
    glow: 0.5 + 0.8 * (1 - f),
    dim: 1,
    stars: 1.1,
    milky: 0.35,
    sun: [-0.62, 0.48, 0.62],
    galaxy: { turn: 70 - 4 * (3.2 - t), tilt: 10 - 24 * (1 - f), roll: 30 },
  });
  Q.soft(soft);
  const hit = [0.1, 0.93, 0.34],
    hx = x + r * hit[0],
    hy = y - r * 0.955;
  if (live) {
    const free = t - 0.8,
      wob = 4 * noise(t * 1.3, 2),
      hold = [1330 + wob, 440 + 5 * noise(t * 1.1, 6)],
      tilt = 0.66;
    pick.at([1040, 0, 1920, 640], hold);
    const [gx, gy, near] = pick.put(...hold);
    if (free < 0)
      Q.grip({
        x: gx + q[0],
        y: gy + q[1],
        r:
          near * 520 * lerp(0.9, 1, spring(t + 0.05, { freq: 1.6, damping: 0.8 })) * (1 + 0.06 * t),
        m: pose(0.62 + 0.34 * t, -0.18, tilt - 0.1 + 0.125 * t),
        open: -0.01 * (spring(t - 0.4, { freq: 5, damping: 0.4 }) * 0.5 + 0.5 * seg(t, 0.6, 0.78)),
        t,
      });
    else {
      const up = seg(free, 0.05, 0.42, ease.inCubic);
      if (up < 1)
        Q.grip({
          x: gx + 900 * up + q[0],
          y: gy - 1500 * up + q[1],
          r: near * 545,
          m: pose(0.89, -0.18, tilt + 0.25 * up),
          open: 0.16 * spring(free + 0.012, { freq: 6, damping: 0.45 }),
          grain: false,
          t,
        });
      // 米：先还是米，越掉越快，拉成一道光
      const melt = seg(free, 0.16, 0.5),
        px = lerp(gx, hx, f),
        py = lerp(gy + 70 * seg(free, 0, 0.3), hy, f ** 1.4),
        size = near * 545 * lerp(1, 0.1, seg(free, 0.05, 0.66, ease.inOutQuad));
      if (melt < 1)
        Q.grip({
          x: px + q[0],
          y: py + q[1],
          r: size,
          m: pose(0.89 + free * 5, -0.18, tilt + free * 2.6),
          steel: false,
          alpha: 1 - melt,
          t,
        });
      if (melt > 0) {
        const L = lerp(80, 560, seg(free, 0.16, 0.7, ease.inQuad)),
          pts = Array.from({ length: 8 }, (_, i) => [px + q[0], py + q[1] - L * (1 - i / 7)]);
        S.trail({ points: pts, wide: lerp(26, 9, f), gain: melt, head: 0.5, fade: 1 });
      }
      // 往上掠过去的光丝：掉得有多快
      const v = rush;
      if (v > 0.02)
        for (let i = 0; i < 22; i++) {
          const u = (t * (2.2 + (i % 5) * 0.5) + i * 0.379) % 1,
            X = 720 + ((i * 397) % 1180),
            Y = lerp(1200, -300, u),
            l = 60 + 260 * v;
          S.trail({
            points: [
              [X, Y + l],
              [X, Y],
            ],
            wide: 1.4 + (i % 3) * 0.5,
            gain: 0.3 * v,
            color: [0.6, 0.8, 1],
            fade: 1,
          });
        }
    }
  } else if (t < 2.75) {
    const front = 3.5 * (1 - Math.exp(-T * 2.3)),
      fade = 1 - seg(t, 2.2, 2.7);
    Q.blast({
      ball: { x, y, r, d: BALL },
      hit,
      front,
      tau: T,
      gain: fade,
      pillar: Math.exp(-T * 3.0) + 0.12 * fade,
    });
    S.streaks({
      x: hx,
      y: hy,
      tau: T + 0.01,
      len: 0.05,
      drag: 2.6,
      speed: 3400,
      wide: 2.0,
      seed: 5,
      life: 1.5,
      gain: 1.25 * fade,
      count: Math.round(1100 * aq.param("sparks")),
      aim: -Math.PI / 2 + 0.05,
      spread: 0.85,
      fall: 260,
    });
    S.streaks({
      x: hx,
      y: hy,
      tau: T + 0.01,
      len: 0.07,
      drag: 4.0,
      speed: 5200,
      wide: 2.6,
      seed: 9,
      life: 0.7,
      gain: 1.1 * fade,
      count: Math.round(260 * aq.param("sparks")),
      aim: -Math.PI / 2,
      spread: 0.1,
      fall: 0,
    });
  }
  S.end({
    bloom: 0.55 + 0.45 * fire,
    vignette: 0.5,
    zoom: [hx, hy, 0.1 * Math.exp(-T1 * 14) * (live ? 0 : 1)],
    smear: [0, 46 * rush],
    shade: [560, 1150, 0, live ? 0.45 : 0.55],
  });
});
