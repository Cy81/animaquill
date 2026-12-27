// 看着大一圈
import { linear } from "../../code/color.js";
import { label, size } from "../../code/gauges.js";
import { clamp, ease, lerp, seg, spring } from "../../code/motion.js";
import { pose, props } from "../../code/props-small.js";
import { golf as shot } from "../../code/shots.js";
import { HOLE, looks } from "../../code/squeeze.js";
import { stage } from "../../code/stage.js";
import { frame, thing } from "../../code/things.js";

const $ = (selector) => document.querySelector(selector);
const S = await stage($("canvas"), { draws: ["trail"] });
const Q = props(S);
const { BALL } = shot;
const PX = 10.2;
const REAL = (BALL / 2) * PX;
const SEEN = (looks(BALL) / 2) * PX;
const ball = thing("earth", "地球", { round: true });
const white = thing("golf", "高尔夫球", { round: true });
const viewer = thing("eye", "眼睛");

$(".over").innerHTML = `
  <defs>
    <radialGradient id="ball" cx="34%" cy="26%" r="80%">
      <stop offset="0" stop-color="#fffdf6"/><stop offset=".55" stop-color="#d9d8cf"/><stop offset="1" stop-color="#6f7d7a"/>
    </radialGradient>
    <linearGradient id="iris" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0" stop-color="#123a55"/><stop offset=".55" stop-color="#2c7fae"/><stop offset="1" stop-color="#7cc4e2"/>
    </linearGradient>
    <clipPath id="open"><path d="M-112 12C-66 -78 24 -98 78 -56C96 -20 94 24 72 50C22 84 -60 78 -112 12Z"/></clipPath>
  </defs>
  <path class="more" fill="#f3f0e8" fill-rule="evenodd"/>
  <circle class="ghost" fill="#8fe3ff" fill-opacity=".1" stroke="#8fe3ff" stroke-width="6"/>
  <path class="straight" fill="none" stroke="#8fe3ff" stroke-width="6" stroke-dasharray="6 16" stroke-linecap="round"/>
  <path class="behind" fill="none" stroke="#ffe2b0" stroke-width="13" stroke-linecap="round"/>
  <path class="point" fill="none" stroke="#f3f0e8" stroke-width="4"/>
  <circle class="ring" fill="none" stroke="#f3f0e8" stroke-width="5"/>
  <path class="same" fill="none" stroke="#f3f0e8" stroke-width="3" stroke-dasharray="3 13" stroke-linecap="round"/>
  <g class="eye">
    <g clip-path="url(#open)">
      <circle cx="-8" cy="0" r="98" fill="url(#ball)"/>
      <ellipse cx="66" cy="-2" rx="23" ry="50" fill="url(#iris)"/>
      <ellipse cx="75" cy="-2" rx="11" ry="25" fill="#05070b"/>
      <ellipse cx="70" cy="-22" rx="6" ry="9" fill="#fff"/>
      <path d="M-112 12C-66 -78 24 -98 78 -56L84 -30C30 -70 -50 -50 -112 12Z" fill="#05120d" opacity=".42"/>
    </g>
    <path d="M80 -52C104 -24 102 22 76 48" fill="none" stroke="#dff3ff" stroke-width="5" opacity=".8"/>
    <path d="M-122 20C-72 -80 24 -104 84 -58" fill="none" stroke="#f3f0e8" stroke-width="15" stroke-linecap="round"/>
    <path d="M-104 20C-56 76 20 84 74 50" fill="none" stroke="#f3f0e8" stroke-width="8" stroke-linecap="round"/>
  </g>`;
$(".layer").insertAdjacentHTML(
  "beforeend",
  `<div class="tag back" style="font-size: 64px; font-weight: 900"></div>`,
);
const a = label($(".layer"));
const b = label($(".layer"));

// ── 光怎么进的眼睛 ──
/** 眼睛离地球多远（像素），地球的真半径是 1 时是几倍。 */
const APART = 1040;
const FAR = APART / REAL;
const U = HOLE / BALL;
/** 眼睛看见的一条光：从眼睛倒着算回地球表面，真的零测地线。aim 是偏出中心几成，1 正好擦着边。给回 [[x, y], …]，从地球到眼睛，按走过的长度均匀。 */
function sight(aim) {
  const B = Math.max(1e-3, Math.abs(aim) * 0.9995) / Math.sqrt(1 - U);
  const up = Math.sign(aim);
  const raw = [];
  let [w, f] = [1 / FAR, 0];
  const h = 0.0015;
  const slope = (v) => Math.sqrt(Math.max(1e-7, 1 / (B * B) - v * v * (1 - U * v)));
  while (w < 1 && raw.length < 6000) {
    raw.push([-Math.cos(f) / w, (up * Math.sin(f)) / w]);
    w += slope(w + slope(w) * h * 0.5) * h;
    f += h;
  }
  raw.reverse();
  const long = [0];
  for (let i = 1; i < raw.length; i++)
    long.push(long[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const points = [];
  for (let i = 0, j = 0; i < 120; i++) {
    const at = (i / 119) * long.at(-1);
    while (j < long.length - 2 && long[j + 1] < at) j++;
    const p = (at - long[j]) / (long[j + 1] - long[j]);
    points.push([lerp(raw[j][0], raw[j + 1][0], p), lerp(raw[j][1], raw[j + 1][1], p)]);
  }
  return { points, back: f > Math.PI / 2, aim };
}
const RAYS = [1, 0.965, 0.9, 0.72, 0.45, 0.15].flatMap((k) => [sight(k), sight(-k)]);
/** 眼睛以为光是直着来的：顺着进眼睛的方向往回看，看见的球有多大（真半径是 1）。 */
const APPARENT = (() => {
  const [[x0, y0], [x1, y1]] = RAYS[0].points.slice(-2);
  return FAR * Math.sin(Math.atan2(Math.abs(y0 - y1), Math.abs(x0 - x1)));
})();
/** 一条折线上从 from 到 to（0 到 1）那一段，取 n 个点。 */
const part = (points, from, to, n) =>
  Array.from({ length: n }, (_, j) => {
    const u = clamp(lerp(from, to, j / (n - 1))) * (points.length - 1);
    const m = Math.min(points.length - 2, Math.floor(u));
    return [0, 1].map((i) => lerp(points[m][i], points[m + 1][i], u - m));
  });

const show = (element, alpha) => {
  element.style.visibility = alpha > 0 ? "visible" : "hidden";
  element.style.opacity = alpha;
};
const circle = (element, x, y, r) =>
  Object.entries({ cx: x, cy: y, r }).forEach(([k, v]) => element.setAttribute(k, v));

frame((t) => {
  const q = shot.shake(t);
  const wall = linear(aq.param("wall"));
  const apart = spring(t + 0.012, { freq: 2.6, damping: 0.72 });
  const turn = spring(t - 1.6 + 0.012, { freq: 1.9, damping: 0.86 });
  const away = shot.away(t);
  const drift = 1 + 0.01 * t;
  // 撞上来，两边各退一步；转到侧面时高尔夫球滚出去，眼睛从左边进来
  const d = shot.mm(t);
  const y0 = lerp(480, 600, spring(t + 0.012, { freq: 4.6, damping: 0.8 }));
  const rolled = seg(t, 1.5, 1.84, ease.inCubic);
  const [gx, gy, gr] = white.circle(
    lerp(960 - 260 - REAL, 560, apart) - 1000 * rolled + q[0],
    y0 + q[1],
    REAL * drift,
  );
  const [ex, ey, er] = ball.circle(
    lerp(lerp(960, 1290, apart), 1380, turn) + lerp(0, 10, away) + q[0],
    y0 + 493 * away + q[1],
    lerp(lerp(260, SEEN, apart) * drift, REAL * drift, turn) * lerp(1, 0.93, away),
  );
  const bigger = ball.shift()[2];
  const ring = spring(t - 1.2 + 0.012, { freq: 4.4, damping: 0.78 });
  const draw = seg(t, 0.8, 1.06, ease.inOutCubic);
  const dark = seg(t, 2.98, 3.2, ease.inQuad);
  const real = REAL * drift * bigger * lerp(1, 0.93, away);
  const thin = turn > 0.001 ? Math.exp(lerp(Math.log(d), Math.log(4000), clamp(turn * 1.05))) : d;

  S.begin();
  Q.wall({
    color: wall,
    earth: { x: ex, y: ey, r: er, d: thin },
    zoom: 1.5,
    grid: 1.5,
    layer: 460,
    gain: 1 - dark,
    shadows: [
      [ex + 130, ey + 120, er * 1.05, 0.66],
      [gx + 120, gy + 110, gr * 1.05, 0.62],
    ],
  });
  // 眼睛
  const come = spring(t - 1.74, { freq: 2.8, damping: 0.72 });
  const eye0 = [ex - APART * drift * bigger + 0 - 500 * (1 - come) - 700 * away, ey - 493 * away];
  viewer.at([eye0[0] - 200, eye0[1] - 120, eye0[0] + 20, eye0[1] + 100], eye0);
  const [ix, iy, big] = viewer.put(...eye0);
  // 光：从背面出发，拐过球边，进眼睛
  const back = seg(t, 2.78, 2.98, ease.inCubic);
  const toScreen = ([px, py]) => {
    // 眼睛那头跟着眼睛走
    const k = clamp((-px - 1) / (FAR - 1));
    const [x, y] = [ex + px * er, ey - py * er];
    return [x + (ix - (ex - FAR * er)) * k, y + (iy - ey) * k];
  };
  if (t > 1.8 && back < 1)
    RAYS.forEach(({ points, back: far, aim }, i) => {
      const late = 1.8 + (far ? 0 : 0.2) + 0.03 * (1 - Math.abs(aim));
      const go = seg(t, late, late + 0.4, ease.inOutQuad);
      if (go <= 0) return;
      const gain = far ? 1 : 0.22;
      S.trail({
        points: part(points, back, Math.max(back + 0.01, go), 40).map(toScreen),
        wide: far ? 3.8 : 2,
        gain,
        head: go < 1 ? 0.45 * gain : 0,
        fade: 0,
      });
      // 沿着光一直有一段亮的在跑，跑进眼睛
      if (go >= 1 && back <= 0) {
        const u = (t * 1.6 + i * 0.137) % 1;
        S.trail({
          points: part(points, u - 0.12, u, 12).map(toScreen),
          wide: 5,
          gain: gain * Math.sin(Math.PI * u),
          head: 0.16,
          fade: 1,
        });
      }
    });
  S.earth({
    d: thin,
    x: ex,
    y: ey,
    r: er,
    lon: 38 - 14 * t + 90 * turn,
    lat: 14,
    alpha: true,
    over: true,
    dim: 1,
    exposure: 1.18,
    glow: 0.5 + 0.9 * Math.exp(-Math.max(0, t - 1.2) * 5) * (t >= 1.2 ? 1 : 0),
    sun: [lerp(-0.62, -0.35, turn), 0.48, lerp(0.62, 0.8, turn)],
  });
  if (rolled < 1)
    Q.golf({
      x: gx,
      y: gy,
      r: gr,
      wall,
      m: pose(0.5 + 0.35 * t, 2.2 - 5.5 * Math.exp(-t * 4) - 0.5 * t, 0.2 + 4.6 * rolled),
    });
  // 弯过来的光收拢成一粒，升到下一镜镊子夹着米的地方
  if (t > 2.94) {
    const p = (s) => {
      const k = seg(s, 2.94, 3.2, ease.inOutCubic);
      return [
        lerp(ex - er * 0.5, 1240, k),
        lerp(ey - er * 0.6, 532, k) - 60 * Math.sin(Math.PI * k),
      ];
    };
    const points = Array.from({ length: 10 }, (_, i) => p(t - 0.06 * (1 - i / 9)));
    S.trail({ points, wide: lerp(5, 12, dark), gain: 1, head: 0.5, fade: 1 });
  }
  S.end({ bloom: 0.42, vignette: 0.5, smear: [Math.max(0, 1 - t / 0.05) * 70, 0], gain: 1 });

  // 虚线：真身。先描在高尔夫球上，再原样挪到地球上
  const line = $(".ring");
  show(line, t >= 0.8 ? 1 - seg(t, 2.86, 3.02) : 0);
  circle(
    line,
    lerp(gx, ex, ring),
    lerp(gy, ey, ring) - 90 * Math.sin(Math.PI * clamp(ring)) * (t < 1.7 ? 1 : 0),
    lerp(gr + 3, real, clamp(ring)),
  );
  line.setAttribute("pathLength", draw < 1 ? 1 : 144);
  line.setAttribute("stroke-dasharray", draw < 1 ? `${draw} 2` : "1.25 .75");
  line.setAttribute("stroke-dashoffset", draw < 1 ? 0 : t * 4);
  // 凸出来的那一圈，亮一下
  const more = $(".more");
  const extra = seg(t, 1.24, 1.3) * (1 - seg(t, 1.6, 1.72));
  show(more, extra * (0.2 + 0.4 * Math.exp(-Math.max(0, t - 1.3) * 7)));
  const round = (r) => `M${ex - r} ${ey}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
  more.setAttribute("d", er > real ? `${round(er)}${round(real)}` : "");
  // 眼睛以为光是直着来的：顺着往回画，球就大了一圈
  const guess = seg(t, 2.24, 2.42, ease.outCubic);
  const gone = 1 - seg(t, 2.8, 2.92);
  const swell = spring(t - 2.4 + 0.012, { freq: 4.6, damping: 0.6 });
  const ghost = lerp(1, APPARENT, swell) * er;
  show($(".ghost"), t >= 2.4 ? gone : 0);
  circle($(".ghost"), ex, ey, ghost);
  show($(".straight"), guess > 0 ? 0.9 * gone : 0);
  const tilt = Math.asin(clamp((APPARENT * er) / (ex - ix), 0, 0.9));
  const reach = (ex - ix) * Math.cos(tilt) * guess;
  $(".straight").setAttribute(
    "d",
    [-1, 1]
      .map((s) => `M${ix} ${iy}L${ix + reach * Math.cos(tilt)} ${iy + s * reach * Math.sin(tilt)}`)
      .join(""),
  );
  show($(".eye"), t >= 1.74 ? 1 : 0);
  // 光收在瞳孔上
  $(".eye").setAttribute(
    "transform",
    `translate(${ix} ${iy}) scale(${1.15 * big}) translate(-75 2)`,
  );
  const tag = $(".back");
  tag.textContent = aq.param("name");
  show(tag, seg(t, 1.8, 1.9) * gone);
  // 本来该被挡住的那一截背面：从正上方一直到光出发的地方
  const [lx, ly] = RAYS[0].points[0];
  const most = Math.atan2(lx, ly) * seg(t, 1.8, 1.98, ease.outCubic);
  const edge = (angle, s, r = er) => `${ex + r * Math.sin(angle)} ${ey - s * r * Math.cos(angle)}`;
  show($(".behind"), seg(t, 1.8, 1.86) * gone);
  $(".behind").setAttribute(
    "d",
    [1, -1].map((s) => `M${edge(0, s)}A${er} ${er} 0 0 ${s > 0 ? 1 : 0} ${edge(most, s)}`).join(""),
  );
  const [cx, cy] = [ex + 1.36 * er * Math.sin(0.62), ey - 1.32 * er * Math.cos(0.62)];
  show($(".point"), seg(t, 1.86, 1.94) * gone);
  $(".point").setAttribute("d", `M${edge(most * 0.6, 1, er * 1.05)}L${cx} ${cy}h40`);
  tag.style.left = `${cx + 56}px`;
  tag.style.top = `${cy - 40}px`;

  const link = seg(t, 0.4, 0.62, ease.outCubic) * (1 - seg(t, 0.74, 0.8));
  show($(".same"), link > 0 ? 0.9 : 0);
  $(".same").setAttribute(
    "d",
    [-1, 1].map((s) => `M${gx} ${gy + s * gr}H${lerp(gx, ex, link)}`).join(""),
  );
  const low = 1 - seg(t, 1.6, 1.76, ease.inQuad);
  const at = (x) => [x - 190, 924];
  a(size(BALL), { at: at(gx), alpha: low, move: [0, q[1] * 0.4] });
  b(size(t >= 0.4 ? BALL : d), {
    at: at(ex),
    alpha: low,
    move: [0, q[1] * 0.4 + 130 * (1 - low)],
  });
});
