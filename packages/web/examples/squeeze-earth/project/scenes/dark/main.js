// 天不亮了
import { hero } from "../../code/hero.js";
import { ease, lerp, seg } from "../../code/motion.js";
import { dark as shot } from "../../code/shots.js";
import { stage } from "../../code/stage.js";
import { frame, thing } from "../../code/things.js";

const $ = (selector) => document.querySelector(selector);
const S = await stage($("canvas"), { draws: ["moon", "tail", "streaks"] }),
  { BACK, END, OFF, LAG, front } = shot;
const ball = thing("earth", "地球", { round: true }),
  orb = thing("moon", "月亮", { round: true }),
  tool = thing("caliper", "卡尺"),
  draw = hero(S, ball, tool);
frame((t) => {
  if (t >= BACK - 1e-6) {
    const on = seg(t, BACK, BACK + 0.12, ease.outQuad) * (0.72 + 0.28 * seg(t, BACK + 0.12, END));
    draw(t - END, { close: t - BACK, light: on });
    return;
  }
  const q = shot.shake(t),
    z = 1 + 0.018 * t,
    // 光一断，亮面一帧里全黑（真的只要 0.02 秒）；城市的灯过一会儿才浮出来；月亮最后灭
    off = t >= OFF - 1e-6 ? 1 : 0,
    city = seg(t, OFF + 0.2, OFF + 1, ease.inOutQuad) * aq.param("city"),
    moon = 1 - seg(t, OFF + LAG - 0.01, OFF + LAG + 0.03),
    sun = [-0.93, 0.16, 0.34],
    sky = {
      milky: lerp(0.42, 0.1, off) + 0.36 * seg(t, OFF + 0.3, OFF + 1.6),
      stars: lerp(0.9, 0.5, off) + 0.6 * seg(t, OFF + 0.3, OFF + 1.6),
      galaxy: { turn: 8 + t, tilt: 9, roll: 28 },
    },
    [mx, my, mr] = orb.circle(1735 + q[0], 172 + q[1], 62 * z),
    [x, y, r] = ball.circle(1330 + q[0], 540 + q[1], 335 * z),
    e = { ...sky, d: 12742e6, x, y, r, lon: 112 - t * 1.5, lat: 24, sun, exposure: 1.12 };
  S.begin();
  S.earth({
    ...e,
    ...(off ? { day: 0, glow: 0, lights: city * 2.3 } : { glow: 1.15, lights: 0.9 }),
  });
  S.tail({ front: front(t), ball: [x, y, r], t, gain: 0.8 * seg(t, 0, 0.3) });
  S.moon({ x: mx, y: my, r: mr, sun, gain: 1.35 * moon, turn: 0, show: moon });
  S.end({ bloom: 0.55, vignette: 0.35, shade: [300, 1000, 0, 0.45] });
});
