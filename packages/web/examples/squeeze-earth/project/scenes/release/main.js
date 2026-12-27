// 松手
import { BLAST, dye } from "../../code/color.js";
import { grip } from "../../code/hero.js";
import { ease, seg, spring } from "../../code/motion.js";
import { release as shot } from "../../code/shots.js";
import { stage } from "../../code/stage.js";
import { frame, thing } from "../../code/things.js";

const $ = (selector) => document.querySelector(selector);
const S = await stage($("canvas"), { draws: ["crack", "fire", "streaks"] });
const ball = thing("earth", "地球", { round: true }),
  tool = thing("caliper", "卡尺");
$(".over").innerHTML = `<circle class="line" fill="#05070b" fill-opacity=".8" stroke="#f3f0e8"/>`;
const R = 236,
  { BOOM } = shot,
  D = shot.mm();
frame((t) => {
  const T = t < BOOM ? 0 : shot.past(t),
    live = t < BOOM,
    grow = shot.grow(t),
    tint = dye([1, 1, 1], aq.param("fire"), BLAST);
  const q = shot.shake(t);
  const z = live ? 1.02 + 0.05 * t + 0.06 * grow : 1.12 - 0.16 * (1 - Math.exp(-T * 5)) + 0.05 * T,
    swell = 1 + 0.035 * grow * grow,
    at = [1330 + q[0], 540 + q[1]];
  // 钳口先松开，再被掀飞
  const flung = 1 - Math.exp(-T * 7),
    open = 0.42 * spring(t - 0.4 + 0.012, { freq: 3.4, damping: 0.5 });
  const held = grip(tool, at, 335, [900 * flung, -160 * flung]),
    [x, y, r] = ball.circle(...at, R * z * swell);
  S.begin();
  S.earth({
    d: D,
    x,
    y,
    r: live ? r : 1,
    lon: 100 + t * 9,
    lat: 18,
    clouds: 0,
    lights: 0,
    glow: 0.25,
    exposure: 0.72,
    dim: live ? 1 : 0,
    milky: 0.5,
    stars: 1.5,
    sun: [-0.62, 0.48, 0.62],
    galaxy: { turn: 60 + t * 2, tilt: 14, roll: 30 },
    jaws: {
      ...held,
      open: live ? (1 + open) / swell - 1 : R * (1.42 + 1.2 * flung) - 1,
      angle: -90 + 24 * flung,
      mm: 71.5,
      slide: -open,
      blue: 0.4,
      key: 1.3 + 1.8 * Math.exp(-T * 6) * (T > 0 ? 1 : 0),
      fill: 1.1,
      opacity: 1,
    },
  });
  if (live) S.crack({ x, y, r, grow, gain: 1.35, turn: -t * 0.157, t, tint });
  if (T > 0) {
    S.fire({ x, y, r: r / swell, tau: T, gain: 1, shock: 1, tint });
    const len = 0.05 + 0.1 * Math.exp(-T * 3);
    S.streaks({
      x,
      y,
      from: R * 0.8,
      tau: T,
      len,
      drag: 2.0,
      speed: 4300,
      wide: 1.7,
      seed: 2,
      swirl: 0.5,
      life: 3.4,
      gain: 1.35,
      count: Math.round(5200 * aq.param("sparks")),
      tint,
    });
    S.streaks({
      x,
      y,
      from: R * 0.5,
      tau: T,
      len: len * 1.5,
      drag: 2.8,
      speed: 3300,
      wide: 4.5,
      seed: 7,
      swirl: 0.3,
      life: 1.6,
      gain: 0.6,
      count: Math.round(420 * aq.param("sparks")),
      tint,
    });
  }
  // 那条线：碎光全停在它外面，要进到里面才会往里塌
  const line = $(".line"),
    drawn = spring(t - shot.LINE + 0.012, { freq: 3.4, damping: 0.7 }),
    wait = seg(t, 1.9, 2.4, ease.inCubic);
  line.style.visibility = t >= shot.LINE ? "visible" : "hidden";
  line.setAttribute("cx", x);
  line.setAttribute("cy", y);
  line.setAttribute("r", Math.max(0, 150 * drawn * (1 - 0.35 * wait) + 5 * Math.sin(t * 9)));
  line.setAttribute("stroke-width", 6 + 10 * Math.exp(-(t - shot.LINE) * 9));
  const blast = live ? 0 : Math.exp(-(t - BOOM) * 13);
  S.end({
    bloom: 0.75 + 0.5 * blast,
    vignette: 0.6,
    zoom: [x, y, 0.1 * blast],
    shade: live ? [500, 1100, 0, 0.3] : [560, 1200, 0, 0.7],
  });
});
