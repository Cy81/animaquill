// 四分之一
import { scales } from "../../code/gauges.js";
import { grip } from "../../code/hero.js";
import { ease, lerp, seg, speedOf, spring } from "../../code/motion.js";
import { props } from "../../code/props-big.js";
import { EARTH, quarter as shot } from "../../code/shots.js";
import { stage } from "../../code/stage.js";
import { frame, thing } from "../../code/things.js";

const $ = (selector) => document.querySelector(selector);
$(".layer").insertAdjacentHTML(
  "beforeend",
  `<div class="tag moon" style="text-align: center; transform: translateX(-50%)"><span></span> <b>3475</b> 公里</div>`,
);
$(".over").innerHTML =
  `<g stroke="#f3f0e8" stroke-width="3" stroke-dasharray="4 12" stroke-linecap="round"><path class="top"/><path class="low"/></g>`;
const S = await stage($("canvas"), { draws: ["moon", "streaks"] }),
  A = await props(S, ["dial"]);
const kilos = scales($(".layer"));
const ball = thing("earth", "地球", { round: true }),
  orb = thing("moon", "月亮", { round: true }),
  tool = thing("caliper", "卡尺"),
  scale = thing("dial", "体重秤", { round: true });
const { CUT, HIT, GO } = shot;
// 最后指针松了劲，一圈一圈转
const whirl = (t) => {
    const p = seg(t, GO, 3.2);
    return p * p * 2.6 * 2 * Math.PI;
  },
  angle = (t) => shot.needle(t, aq.param("weight"), A.turn, A.stop) + whirl(t);
frame((t, start) => {
  kilos(t, start, aq.param("title"), aq.param("weight"));
  const q = shot.shake(t);
  S.begin();
  const moon = $(".moon"),
    marks = [$(".top"), $(".low")];
  moon.firstChild.textContent = aq.param("name");
  if (t < CUT) {
    // 一捏，再一捏；钳口让开，镜头凑上去，月亮滑到旁边
    const d = shot.mm(t),
      near = spring(t - 0.72, { freq: 2.5, damping: 0.8 }),
      z = lerp(1, 2.62, near) * (1 + 0.03 * t),
      size = 366 * (d / EARTH) * z,
      floor = lerp(540, 1004, near),
      spot = [
        lerp(1330, 1150, near) + q[0],
        lerp(540, floor - (366 / 4) * z, near) + q[1] - 14 * near * (t - 0.8),
      ];
    const shut = 0.42 * Math.exp(-Math.max(0, t) * 60),
      away = seg(t, 0.66, 1.06, ease.inCubic),
      held =
        away < 1 ? grip(tool, spot, 335 * lerp(1, 1.12, near), [1350 * away, -60 * away]) : null,
      [x, y, r] = ball.circle(...spot, size),
      hot = Math.exp(-(t % 0.4) * 9) * (t < 0.8 ? 1 : 0);
    S.earth({
      d,
      x,
      y,
      r,
      lon: 96 - 6 * t - 30 * (1 - Math.exp(-t * 5)),
      lat: 20,
      clouds: lerp(1, 0.75, near),
      glow: 1,
      exposure: 1.12,
      sun: [-0.62, 0.48, 0.62],
      milky: 0.4,
      stars: 1.3,
      galaxy: { turn: 48 + t * 5 + near * 5, tilt: 10, roll: 26 },
      jaws: held
        ? {
            ...held,
            open: shut,
            angle: -90,
            yaw: 0.1 - 0.05 * t,
            pitch: 0,
            mm: 71.5,
            slide: 0,
            key: 1.35 + 0.5 * hot,
            fill: 1.05,
            blue: 1.2,
            opacity: 1,
          }
        : null,
    });
    for (const [at, g] of [
      [0, 1.3],
      [0.4, 1],
    ]) {
      const tau = t - at;
      if (tau > 0 && tau < 0.5)
        for (const s of [-1, 1])
          S.streaks({
            x,
            y: y + s * r,
            tau,
            len: 0.024,
            drag: 6,
            speed: 2900 * g,
            wide: 1.6,
            seed: at * 90 + 11 + s,
            life: 0.18,
            gain: 1.5 * g,
            count: 120,
            aim: Math.PI,
            spread: 1.2,
            fall: 500,
          });
    }
    const m = spring(t - 0.8 + 0.012, { freq: 3.0, damping: 0.66 }),
      wide = 366 * (3474.8 / 12742) * z,
      bottom = spot[1] + size,
      place = [lerp(2300, 1632, m) + q[0], bottom - wide, wide],
      [mx, my, mr] = t > 0.78 ? orb.circle(...place) : place;
    if (t > 0.78)
      S.moon({
        x: mx,
        y: my,
        r: mr,
        sun: [-0.62, 0.48, 0.62],
        turn: 0.12 + 0.5 * (1 - m),
        gain: 1.2,
      });
    const on = t > 0.78,
      rule = seg(t, 1.02, 1.3, ease.outCubic);
    moon.style.visibility = on ? "visible" : "hidden";
    moon.style.left = `${mx}px`;
    moon.style.top = `${my - mr - 84}px`;
    moon.style.opacity = seg(t, 0.92, 1.05);
    marks.forEach((e, i) => {
      const h = i ? bottom : y - r,
        a = x - (i ? r : 0) * 0.2,
        b = lerp(a, i ? mx + mr * 0.9 : mx - mr * 0.42, rule);
      e.style.visibility = rule > 0 ? "visible" : "hidden";
      e.setAttribute("d", `M${a} ${h}L${b} ${h}`);
      e.style.opacity = i ? 0 : 0.9;
    });
    S.end({
      bloom: 0.5,
      vignette: 0.4,
      shade: [420, 1100, 0, 0.45],
      zoom: [x, y, -0.06 * hot * hot],
    });
  } else {
    // 体重秤：俯拍。最后缩成正中一个圆，接下一镜的球
    const go = seg(t, GO, 3.2, (p) =>
        p < 0.8 ? 0.5 * (p / 0.8) ** 2.4 : 1 - 0.5 * ((1 - p) / 0.2) ** 1.6,
      ),
      push = 1 + 0.022 * (t - CUT) + 0.05 * Math.exp(-(t - CUT) * 9),
      jolt = t > HIT + 0.12 ? 0.045 * Math.exp(-(t - HIT - 0.12) * 7) : 0;
    const [x, y, r] = scale.circle(
        lerp(1384, 960, go) + q[0],
        lerp(540, 540, go) + q[1],
        lerp(424 * push * (1 + jolt), 260, go),
      ),
      turn = whirl(t) * 0.25 + (q[2] * Math.PI) / 180;
    A.dial({
      x,
      y,
      r,
      turn,
      needle: angle(t),
      sweep: speedOf(angle, t) / 120,
      grow: shot.crack(t) * aq.param("crack"),
      lit: 1,
      body: 1 - go,
    });
    moon.style.visibility = "hidden";
    marks.forEach((e) => (e.style.visibility = "hidden"));
    const hit = A.hit,
      hx = x + hit[0] * r,
      hy = y + hit[1] * r,
      tau = t - HIT - 0.125;
    if (tau > 0 && tau < 0.6)
      S.streaks({
        x: hx,
        y: hy,
        tau,
        len: 0.022,
        drag: 5,
        speed: 2100,
        wide: 1.5,
        seed: 31,
        life: 0.22,
        gain: 1.1,
        count: 150,
        aim: -2.4,
        spread: 2.6,
        fall: 1400,
      });
    S.end({
      bloom: 0.3 + 0.3 * jolt * 20,
      vignette: 0.42 * (1 - go),
      shade: [480, 1000, 0, 0.5 * (1 - go)],
      zoom: [x, y, 0.05 * go * (1 - go) * 4 + jolt],
    });
  }
});
