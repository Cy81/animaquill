// 黑洞
import { clamp, ease, lerp, random, seg, spring } from "../../code/motion.js";
import { hole as shot } from "../../code/shots.js";
import { HOLE } from "../../code/squeeze.js";
import { stage } from "../../code/stage.js";
import { frame, thing } from "../../code/things.js";

const $ = (selector) => document.querySelector(selector);
const S = await stage($("canvas"), { draws: ["marble", "trail"] });
$(".over").innerHTML =
  `<circle class="ring" fill="none" stroke="#F3F0E8" stroke-width="4" pathLength="120" stroke-dasharray="1.2 .8"/><path class="same" fill="none" stroke="#F3F0E8" stroke-width="3" stroke-dasharray="4 12"/>`;
const ball = thing("hole", "黑洞", { round: true }),
  marble = thing("marble", "弹珠", { round: true });
// 虚线里面朝各个方向扔的光：真的零测地线。过了虚线，朝哪扔都只会离中心更近。长度以黑洞半径为 1。
const falls = (b) => {
  const pts = [],
    h = 0.004;
  let u = 1 / 0.97,
    f = 0;
  while (u < 14 && pts.length < 4000) {
    pts.push([f, 1 / u]);
    u += h * Math.sqrt(1 / (b * b) - u * u * (1 - u));
    f += h;
  }
  pts.push([f, 0]);
  return pts;
};
const luck = random(11),
  // 先备好最多能有的；参数写几束，就用头几束
  RAYS = Array.from({ length: 120 }, (_, i) => {
    const b = 0.3 + 2.25 * Math.sqrt(luck());
    return {
      where: i + luck() * 1.6,
      side: luck() < 0.5 ? 1 : -1,
      late: luck() * 0.16,
      pts: falls(b),
    };
  });
frame((t) => {
  const q = shot.shake(t);
  const side = spring(t - 2.0 + 0.012, { freq: 2.2, damping: 0.8 }),
    near = spring(t - 2.8 + 0.012, { freq: 1.8, damping: 0.85 }),
    open = Math.exp(-t * 6.5);
  const spot = [
      lerp(lerp(960, 1330, side), 960, near) + q[0],
      lerp(520, 416, Math.max(side, near)) + q[1],
      (lerp(lerp(405, 330, side), 352, near) + 1500 * open) * (1 + 0.012 * (t - 1)),
    ],
    [x, y, r] = ball.circle(...spot),
    real = r / 2.598,
    rolling = t >= 2 && near < 0.98,
    beside = [lerp(lerp(-300, 520, side), -400, near) + q[0], spot[1], spot[2] / 2.598],
    [bx, by, br] = rolling ? marble.circle(...beside) : beside;
  S.begin();
  S.earth({
    d: HOLE * 0.9999,
    x,
    y,
    r,
    focus: 0.62,
    milky: 1.3 * (1 - open) * aq.param("sky"),
    stars: 1.2,
    exposure: 1.25,
    galaxy: { turn: 4 - t * 2.6, tilt: 2.0 - t * 0.6, roll: 24 + t * 6 },
  });
  if (rolling) S.marble({ x: bx, y: by, r: br, turn: t * 1.6 });
  const rays = RAYS.slice(0, aq.param("rays"));
  for (const go of [2.8, 3.4])
    for (const { where, side: sg, late, pts } of rays) {
      const s = t - go - 0.06 - late;
      if (s <= 0 || s > 0.62) continue;
      const n = pts.length - 1,
        head = clamp(s / 0.42),
        tail = clamp((s - 0.24) / 0.36),
        line = [];
      for (let i = 0; i <= 40; i++) {
        const rr = lerp(0.97 * (1 - tail) + 0.0, 0.97 * (1 - head), i / 40);
        let a = 0,
          b = n;
        while (b - a > 1) {
          const m = (a + b) >> 1;
          if (pts[m][1] > rr) a = m;
          else b = m;
        }
        const f = (where / rays.length) * Math.PI * 2 + go + sg * pts[a][0];
        line.push([x + Math.cos(f) * rr * real, y + Math.sin(f) * rr * real]);
      }
      S.trail({
        points: line,
        wide: 2.1,
        gain: 0.95 * (1 - seg(s, 0.5, 0.62)),
        head: 0.16 * (1 - seg(s, 0.3, 0.42)),
        fade: 1,
      });
    }
  S.end({
    bloom: 0.55 + 0.5 * open,
    vignette: 0.5,
    zoom: [x, y, 0.06 * open],
    shade: [2400, 2500, 860, t >= 2 ? 0.55 : 0],
  });
  const ring = $(".ring"),
    lit = spring(t - 2.0 + 0.012, { freq: 5, damping: 0.6 });
  ring.style.visibility = t >= 2 ? "visible" : "hidden";
  ring.setAttribute("cx", x);
  ring.setAttribute("cy", y);
  ring.setAttribute("r", Math.max(1, lerp(r, real, lit)));
  ring.setAttribute("stroke-dashoffset", t * 3);
  const link = seg(t, 2.12, 2.4, ease.outCubic) * (1 - seg(t, 2.76, 2.82));
  $(".same").style.opacity = link;
  $(".same").setAttribute(
    "d",
    [-1, 1]
      .map(
        (k) =>
          `M${bx} ${by + k * br}L${lerp(bx, x, link)} ${lerp(by + k * br, y + k * real, link)}`,
      )
      .join(""),
  );
});
