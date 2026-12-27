// 想飞走
import { ease, lerp, seg } from "../../code/motion.js";
import { away as shot } from "../../code/shots.js";
import { W } from "../../code/squeeze.js";
import { stage } from "../../code/stage.js";
import { frame, thing } from "../../code/things.js";

const $ = (selector) => document.querySelector(selector);
for (let i = 0; i < 3; i++)
  $(".layer").insertAdjacentHTML("beforeend", `<div class="tag">每秒 <b></b> 公里</div>`);
const S = await stage($("canvas"), { draws: ["streaks", "trail"] });
const ball = thing("earth", "地球", { round: true });
const V = W.vesc(12742e3) / 1e3;
const GM = 398600.44,
  top = (v) => {
    const k = (v * v) / ((2 * GM) / 6371);
    return (6371 * k) / (1 - k);
  };
// 三个光球：速度，从第几秒扔，几秒走完，掉在多远（公里）。飞走那个按真的公式：离地心的距离 ∝ (1 + 时间)^(2/3)
const balls = () => [
  { v: aq.param("slow"), at: 0, air: 0.62, far: 150 },
  { v: aq.param("fast"), at: 0.4, air: 1.12, far: 1500 },
  { v: V, at: 1.6 },
];
const high = (b, s) =>
  b.air
    ? top(b.v) * 4 * (s / b.air) * (1 - s / b.air)
    : 6371 * ((1 + 1.5 * 2.6 * s) ** (2 / 3) - 1);
const wide = (b, s) => (b.air ? (s / b.air) * b.far : 0);
frame((t) => {
  const pull = seg(t, 0.16, 0.86, ease.inOutCubic),
    away = seg(t, 1.6, 3.2, ease.outQuad),
    q = shot.shake(t);
  const size =
      Math.exp(lerp(Math.log(2300), Math.log(410), pull)) * (1 - 0.34 * away) * (1 + 0.02 * t),
    level = lerp(690, 770, pull) + 60 * away + q[1];
  const [cx, cy, R] = ball.circle(1330 + q[0], level + size, size),
    ground = cy - R,
    K = R / 6371;
  S.begin();
  const sx = cx - 0.42 * R,
    sy = cy - Math.sqrt(R * R - (sx - cx) ** 2) - 12 - t * 4;
  S.earth({
    d: 12742e6,
    x: cx,
    y: cy,
    r: R,
    lon: 114 - t * 1.2,
    lat: lerp(-28, -8, pull),
    air: lerp(0.0032, 0.006, pull),
    sun: [(sx - 960) / 1728, (540 - sy) / 1728, -1],
    milky: 0.5,
    stars: 1.2,
    galaxy: { turn: 30 + t * 2, tilt: 10, roll: 20 },
  });
  balls().forEach((b, i) => {
    const s = t - b.at,
      el = document.querySelectorAll(".tag")[i];
    if (s < 0) {
      el.style.visibility = "hidden";
      return;
    }
    const a = b.air ? Math.min(s, b.air) : s,
      pt = (k) => {
        const w = wide(b, k) * K,
          th = w / R,
          r = R + high(b, k) * K;
        return [cx + Math.sin(th) * r, cy - Math.cos(th) * r];
      },
      len = b.air ? 0.26 : 0.9,
      pts = [];
    for (let j = 0; j <= 31; j++) pts.push(pt(Math.max(0, a - len + (len * j) / 31)));
    const over = b.air ? Math.max(0, s - b.air) : 0,
      dead = Math.exp(-over * 14);
    S.trail({ points: pts, wide: b.air ? 4.5 : 6.5, gain: 1.25 * dead, head: 1, fade: 1 });
    const g = pt(0);
    S.streaks({
      x: g[0],
      y: g[1],
      tau: s,
      len: 0.03,
      drag: 6,
      speed: b.air ? 1300 : 2300,
      wide: 1.6,
      seed: i * 7 + 3,
      life: 0.2,
      gain: 1.4,
      count: b.air ? 120 : 420,
      aim: -Math.PI / 2,
      spread: 0.9,
      fall: 900,
    });
    if (over > 0) {
      const e = pt(b.air);
      S.streaks({
        x: e[0],
        y: e[1],
        tau: over,
        len: 0.03,
        drag: 7,
        speed: 1000,
        wide: 1.6,
        seed: i + 5,
        life: 0.2,
        gain: 1.4,
        count: 110,
        aim: -Math.PI / 2,
        spread: 1.5,
        fall: 900,
      });
    }
    const h = pt(a);
    el.style.visibility = b.air && over < 0.12 ? "visible" : "hidden";
    el.children[0].textContent = b.v;
    el.style.transform = `translate(${h[0] + 40}px,${h[1] - 30}px)`;
  });
  const flash = t >= 1.6 ? Math.exp(-(t - 1.6) * 10) : 0;
  S.end({
    bloom: 0.5 + 0.6 * flash,
    vignette: 0.3,
    zoom: [cx, ground, 0.06 * flash],
    shade: [400, 1100, 0, 0.35 * pull],
  });
});
