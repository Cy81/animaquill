// 月亮的答案：回到问“月亮会掉下来吗”的那个机位，拽着它的线松开，它照样走
import { label, size } from "../../code/gauges.js";
import { ease, lerp, seg, spring } from "../../code/motion.js";
import { answer as shot, EARTH } from "../../code/shots.js";
import { HOLE } from "../../code/squeeze.js";
import { stage } from "../../code/stage.js";
import { frame, thing } from "../../code/things.js";

const $ = (selector) => document.querySelector(selector);
$(".layer").innerHTML =
  `<div class="tag note" style="right: 96px; top: 48px; font-size: 52px; color: #e4e9ee; text-shadow: 0 0 14px #000, 0 0 5px #000"></div>`;
const S = await stage($("canvas"), { draws: ["moon", "disc", "orbit", "sun"] }),
  NS = "http://www.w3.org/2000/svg",
  read = label($(".layer"), { big: 76 });
const threads = Array.from({ length: 9 }, () => {
  const e = document.createElementNS(NS, "path");
  for (const [k, v] of Object.entries({
    fill: "none",
    "stroke-linecap": "round",
    pathLength: "100",
    "stroke-dasharray": "1.4 3.6",
  }))
    e.setAttribute(k, v);
  $(".over").append(e);
  return e;
});
const ball = thing("earth", "捏成黑洞的地球", { round: true }),
  orb = thing("moon", "月亮", { round: true });
const { LET, TOP, SAME, CRUSH } = shot;
// 上一镜的黑洞停在哪、多大：镜头从那里一直退，退到它只剩左下一个点
const FROM = [960, 416, 364],
  DOT = [430, 760, 14],
  // 俯视时正中：黑影多大、放回来的地球多大
  CORE = 26,
  GLOBE = 112;
const log = (a, b, p) => Math.exp(lerp(Math.log(a), Math.log(b), p));
frame((t) => {
  const q = shot.shake(t),
    back = seg(t, 0, 0.46, (p) => 1 - (1 - p ** 1.6) ** 4),
    up = seg(t, TOP - 0.1, TOP + 0.42, ease.inOutCubic),
    s = Math.max(0, t - TOP + 0.1),
    // 起步柔，之后一直匀速：1.5 秒走满一圈。中间换成什么，它都不停
    ph = 0.16 + 4.19 * (s - 0.16 * (1 - Math.exp(-s / 0.16))),
    A = 640 * (1 + 0.03 * (t - TOP)),
    B = A * 0.46;
  // 正中那颗：0 是黑洞，1 是原来的地球。放回去、捏没，都只要两三帧
  const put = spring(t - SAME + 0.012, { freq: 8, damping: 0.72 }),
    crush = seg(t, CRUSH - 0.05, CRUSH, ease.inCubic),
    whole = t < SAME || t >= CRUSH ? 0 : put * (1 - crush),
    // 弯光是跟着它一起没、一起回来的：回来时晃一下
    snap = t < CRUSH ? 0 : Math.exp(-(t - CRUSH) * 7) * Math.cos((t - CRUSH) * 26);
  const [x, y, core] = ball.circle(
      lerp(lerp(FROM[0], DOT[0], back), 960, up) + q[0],
      lerp(lerp(FROM[1], DOT[1], back), 410, up) + q[1],
      lerp(lerp(log(FROM[2], DOT[2], back), CORE * (1 + 0.7 * snap), up), GLOBE, whole),
    ),
    // 轨道的正中不震，月亮才走得稳；震的只有正中那颗
    [cx, cy] = [x - q[0], y - q[1]];
  // 月亮：先占满右边，线松开以后稳稳往上走；镜头升起来，它走在自己的轨道上
  const go = seg(t, LET, TOP + 0.4, ease.inOutQuad),
    [X, Y, R] = orb.circle(
      lerp(lerp(2700, 1480, back) - 14 * t - 60 * go, cx + Math.cos(ph) * A, up) +
        q[0] * 0.5 * (1 - up),
      lerp(540 - 90 * go, cy - Math.sin(ph) * B, up) + q[1] * 0.5 * (1 - up),
      log(446 + 14 * go, 66 * (1 - 0.26 * Math.sin(ph)), up),
    );
  const glad = seg(t, LET, LET + 0.5, ease.outCubic),
    same = t >= CRUSH ? Math.exp(-(t - CRUSH) * 5) : 0,
    lens = lerp(0.62, 1.6, back * (1 - up));
  S.begin();
  S.earth({
    // 放回原来那么大，光就不弯了，后面的星星是正的
    d: whole > 0 ? log(HOLE, EARTH, Math.min(1, whole)) : HOLE * 0.9999,
    x,
    y,
    r: core,
    focus: lens,
    lon: 100 + 40 * (t - SAME),
    lat: 22,
    sun: [-0.62, 0.48, 0.62],
    glow: 0.6,
    milky: lerp(lerp(1.3, 0.55, back), 0.85, up),
    stars: 1.2,
    exposure: 1.25,
    galaxy: {
      turn: lerp(-6.4, 43, back) + 3 * t - 30 * up,
      tilt: lerp(-0.4, 4, back),
      roll: lerp(48, 22, back) + 5 * up + 2 * t,
    },
  });
  if (whole <= 0) S.disc({ x, y, r: core, gain: 0.9 * back + 2 * same, solid: 1 });
  if (up > 0.02)
    S.orbit({
      x: cx,
      y: cy,
      a: A,
      b: B,
      phase: Math.atan2(Math.sin(ph), Math.cos(ph)),
      gain: 1.5 * seg(up, 0.45, 1),
      wide: 3 + 2 * same,
      dir: 1,
      color: [1, 0.9, 0.74],
    });
  S.moon({
    x: X,
    y: Y,
    r: R,
    sun: [lerp(-0.42, -0.6, up), 0.42, 0.52 + 0.16 * glad],
    turn: 0.05 - 0.16 * t,
    gain: 1.2 + 0.08 * glad,
    shine: 0.12 * glad,
  });
  // 右边漏进来一片火光：下一镜的太阳
  const dawn = seg(t, 2.92, 3.2, ease.inQuad);
  if (dawn > 0) S.sun({ x: lerp(3000, 2232, dawn), y: 540, r: 418, t: 0, gain: dawn });
  S.end({
    bloom: 0.42 + 0.08 * glad * (1 - up) + 0.5 * same,
    vignette: 0.4,
    zoom: [x, y, 0.14 * (1 - back) * seg(t, 0, 0.03) + 0.05 * Math.sin(Math.PI * up)],
    shade: [500, 1050, 0, 0.35 * (1 - up)],
  });
  // 拽着月亮的线：绷紧，然后从地球那头松开，荡着缩回去
  const a = Math.atan2(Y - y, X - x),
    on = seg(t, 0.2, 0.42, ease.outCubic),
    pull = seg(t, 0.35, LET, ease.inQuad),
    slack = Math.max(0, t - LET);
  threads.forEach((e, i) => {
    const k = (i - 4) / 4,
      w = a + Math.PI + k * 0.86,
      [ex, ey] = [X + Math.cos(w) * R * 0.99, Y + Math.sin(w) * R * 0.99],
      b = a + k * 0.3,
      free = seg(slack, 0.02 * Math.abs(i - 4), 0.62, ease.outCubic),
      sway = Math.sin(slack * 13 + i * 1.3) * 130 * free * (1 - free) * 2,
      sx = lerp(x + Math.cos(b) * core * 2, ex, free * 0.94) + sway * 0.4,
      sy = lerp(y + Math.sin(b) * core * 2, ey, free * 0.94) + 150 * free * (1 - free) * 2,
      mx = lerp(sx, ex, 0.55) + Math.cos(b) * 20 - sway,
      my = lerp(sy, ey, 0.42) + k * 10 + 420 * free * (1 - free);
    e.setAttribute(
      "d",
      `M${sx.toFixed(2)} ${sy.toFixed(2)}Q${mx.toFixed(2)} ${my.toFixed(2)} ${ex.toFixed(2)} ${ey.toFixed(2)}`,
    );
    e.setAttribute("stroke", aq.param("thread"));
    e.setAttribute("stroke-dashoffset", (t * 26 + i * 1.7).toFixed(3));
    e.setAttribute("stroke-width", (2.4 + 2.4 * pull * (1 - free)).toFixed(2));
    e.setAttribute("opacity", (on * (0.45 + 0.5 * pull) * (1 - seg(free, 0.5, 1))).toFixed(3));
  });
  // 正中那颗有多大：和它同一帧换
  const real = t >= SAME && t < CRUSH,
    hit = Math.max(...[SAME, CRUSH].map((at) => (t >= at ? Math.exp(-(t - at) * 12) : 0)));
  read(size(real ? EARTH : HOLE), {
    // 俯视时放在左边：月亮从正下方经过，不能压着它
    at: up < 0.5 ? [cx - 190, cy + 60] : [cx - (real ? 545 : 475) - 10 * hit, cy - 38],
    alpha: seg(t, 0.3, 0.42) * (1 - seg(up, 0, 0.1)) + seg(up, 0.9, 1) * (1 - dawn),
    move: [up < 0.5 ? 20 : 0, 0],
  });
  $(".note").textContent = aq.param("note");
  $(".note").style.opacity = 0.85 * seg(up, 0.8, 1) * (1 - dawn);
});
