// 月亮会掉吗
import { clamp, ease, lerp, seg, smooth, spring } from "../../code/motion.js";
import { moon as shot } from "../../code/shots.js";
import { stage } from "../../code/stage.js";
import { frame, thing } from "../../code/things.js";

const $ = (selector) => document.querySelector(selector);
$(".layer").insertAdjacentHTML(
  "beforeend",
  `<div class="tag dot"><span></span> <b>${shot.mm().toFixed(1)}</b> 毫米</div>`,
);
const S = await stage($("canvas"), { draws: ["moon", "disc"] }),
  NS = "http://www.w3.org/2000/svg",
  pull = [];
for (let i = 0; i < 9; i++) {
  const e = document.createElementNS(NS, "path");
  e.setAttribute("fill", "none");
  e.setAttribute("stroke-linecap", "round");
  $(".over").append(e);
  pull.push(e);
}
const ball = thing("earth", "地球", { round: true }),
  orb = thing("moon", "月亮", { round: true });
const DOT = [430, 760];
const dive = (t) => seg(t, 1.24, 1.6, (p) => p ** 5),
  mx = (t) => lerp(2420, 1484, spring(t + 0.05, { freq: 3.6, damping: 0.72 })) - t * 14;
frame((t) => {
  const p = dive(t),
    z = 1 + 75 * p + 0.03 * t,
    q = shot.shake(t);
  const cam = (x, y) => [
    lerp(DOT[0], 960, smooth(p)) + (x - DOT[0]) * z + q[0],
    lerp(DOT[1], 400, smooth(p)) + (y - DOT[1]) * z + q[1],
  ];
  const seen = cam(mx(t), 540),
    [X, Y, R] = seen[0] - 432 * z < 1920 ? orb.circle(...seen, 432 * z) : [...seen, 432 * z],
    [x, y, dot] = ball.circle(...cam(...DOT), 13 * z);
  S.begin();
  S.earth({
    d: shot.mm(),
    x,
    y,
    r: dot,
    lon: 100,
    dim: 0.42,
    milky: 0.5,
    stars: 1.1,
    exposure: 1.25,
    rim: 0.6,
    galaxy: { turn: 40 + t * 3, tilt: 4, roll: 22 },
  });
  S.disc({ x, y, r: dot, gain: 0.9 * (1 - seg(p, 0.02, 0.3)), solid: 0 });
  if (X - R < 1920)
    S.moon({
      x: X,
      y: Y,
      r: R,
      sun: [-0.72 + 0.3 * t, 0.42, 0.52],
      turn: 0.1 - t * 0.05,
      gain: 1.2,
    });
  S.end({ zoom: [x, y, clamp(p * 0.12, 0, 0.08)], bloom: 0.35, shade: [500, 1050, 0, 0.35] });
  // 拽着月亮的力：从月亮收拢到那个点的细线，光点顺着线往里走
  const a = Math.atan2(Y - y, X - x),
    on = seg(t, 0.4, 0.75, ease.outCubic),
    hit = t >= 0.8 ? Math.exp(-(t - 0.8) * 5) : 0;
  pull.forEach((e, i) => {
    const k = (i - 4) / 4,
      w = a + Math.PI + k * 0.86,
      ex = X + Math.cos(w) * R * 0.99,
      ey = Y + Math.sin(w) * R * 0.99,
      b = a + k * 0.3,
      sx = x + Math.cos(b) * dot * 2,
      sy = y + Math.sin(b) * dot * 2,
      mx1 = lerp(sx, ex, 0.55) + Math.cos(b) * 20,
      my1 = lerp(sy, ey, 0.42) + k * 10;
    e.setAttribute(
      "d",
      `M${sx.toFixed(2)} ${sy.toFixed(2)}Q${mx1.toFixed(2)} ${my1.toFixed(2)} ${ex.toFixed(2)} ${ey.toFixed(2)}`,
    );
    e.setAttribute("stroke", aq.param("thread"));
    e.setAttribute("pathLength", "100");
    e.setAttribute("stroke-dasharray", "1.4 3.6");
    e.setAttribute("stroke-dashoffset", (t * 26 + i * 1.7).toFixed(3));
    e.setAttribute("stroke-width", (2.2 + 1.8 * hit).toFixed(2));
    e.setAttribute("opacity", (on * (0.42 + 0.5 * hit) * (1 - seg(p, 0, 0.004))).toFixed(3));
  });
  const l = $(".dot");
  l.firstChild.textContent = aq.param("name");
  l.style.opacity = seg(t, 0.12, 0.3) * (1 - seg(t, 1.24, 1.34));
  l.style.transform = `translate(${x - 150}px,${y + 62}px)`;
});
