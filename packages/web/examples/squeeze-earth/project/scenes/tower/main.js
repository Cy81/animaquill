// 一座塔那么高
import { clamp, ease, lerp, noise, seg, smooth, spring } from "../../code/motion.js";
import { landing, props } from "../../code/props-big.js";
import { tower as shot } from "../../code/shots.js";
import { W } from "../../code/squeeze.js";
import { stage } from "../../code/stage.js";
import { frame, thing } from "../../code/things.js";

const $ = (selector) => document.querySelector(selector);
$(".layer").insertAdjacentHTML(
  "beforeend",
  `<div class="tag tall" style="transform: translateX(-50%); font-size: 76px; font-weight: 900"><span></span> <b></b> 米</div>`,
);
const S = await stage($("canvas"), { draws: ["streaks"] }),
  A = await props(S, ["balance", "men", "tower"]),
  L = landing(W.dense),
  { CUT, FULL } = shot;
const ball = thing("earth", "地球", { round: true }),
  iron = thing("tower", "铁塔"),
  scale = thing("balance", "天平");
const MEN = 3000,
  SPAN = 0.5,
  START = 1.84; // 小人从什么时候开始落，落多久
frame((t) => {
  const q = shot.shake(t);
  const tag = $(".tall");
  tag.firstChild.textContent = aq.param("name");
  tag.children[1].textContent = aq.param("high");
  S.begin();
  if (t < CUT) {
    // 砸在一条光线上；塔从地下冲上来，只比它高一点点
    const push = 1 + 0.022 * t,
      gy = L.ground + q[1],
      x0 = 960 + (L.x - 40 * seg(t, 0.72, 1.1, ease.inOutCubic) - 960) * push + q[0] * 0.5,
      m = L.m * push,
      r0 = (W.dense * m) / 2,
      hop =
        26 * Math.max(0, Math.sin(Math.PI * clamp((t - 0.03) / 0.2))) +
        7 * Math.max(0, Math.sin(Math.PI * clamp((t - 0.23) / 0.12))),
      [X, y, r] = ball.circle(x0, gy - r0 - hop, r0);
    const sun = [-0.62, 0.48, 0.62],
      turn = 0.35 + t * 0.55 + 0.5 * spring(t - 0.78, { freq: 1.1, damping: 0.9 }),
      body = { d: W.dense * 1e3, r, lat: 18, clouds: 0, lights: 0, glow: 0.3, exposure: 0.8, sun },
      lon = 97 + 9 * t;
    S.earth({
      ...body,
      x: X,
      y,
      lon,
      milky: 0.5,
      stars: 1.5,
      galaxy: { turn: 60 + t * 3, tilt: 14, roll: 30 },
    });
    const up = spring(t - 0.8 + 0.02, { freq: 3.1, damping: 0.58 }),
      rise = [Math.min(0, (up - 1) * 345), 1 + Math.max(0, up - 1) * 0.55],
      tx0 = 960 + (1616 - 960) * push + q[0] * 0.5,
      tall0 = aq.param("high") * m,
      up0 = clamp(up),
      heat = t > 0.78 ? Math.exp(-(t - 0.86) * 5) : 0;
    if (t > 0.78) iron.at([tx0 - tall0 * 0.2, gy - tall0 * up0, tx0 + tall0 * 0.2, gy], [tx0, gy]);
    const [tx, ty, tall] = t > 0.78 ? iron.put(tx0, gy, tall0) : [tx0, gy, tall0];
    A.ground("black", { y: gy });
    // 倒影
    S.earth(
      {
        ...body,
        x: X,
        y: 2 * gy - y,
        lon: lon + 180,
        lat: -18,
        roll: 180,
        sun: [-0.62, -0.48, 0.62],
        exposure: 0.75,
        glow: 0.2,
        alpha: true,
        over: true,
      },
      [0, Math.ceil(gy), 1920, 1080],
    );
    if (t > 0.76) A.tower({ x: tx, y: 2 * gy - ty, tall, yaw: turn, rise, gain: 0.75, flip: true });
    A.ground("line", { y: gy, x: X, t, hit: 1 });
    if (t > 0.78) {
      A.tower({
        x: tx,
        y: ty,
        tall,
        yaw: turn,
        rise,
        heat: [heat * 0.3, heat * 0.36, heat * 0.42],
      });
      S.streaks({
        x: tx,
        y: ty,
        from: 40,
        tau: t - 0.79,
        len: 0.03,
        drag: 4.5,
        speed: 2300,
        wide: 1.7,
        seed: 21,
        life: 0.22,
        gain: 0.6,
        count: 160,
        aim: -Math.PI / 2,
        spread: 1.45,
        fall: 500,
      });
    }
    S.streaks({
      x: X,
      y: gy - 3,
      from: 20,
      tau: t + 0.012,
      len: 0.034,
      drag: 4,
      speed: 3300,
      wide: 1.8,
      seed: 9,
      life: 0.24,
      gain: 1.5,
      count: 420,
      aim: -Math.PI / 2,
      spread: 1.5,
      fall: 500,
    });
    const lab = seg(t, 0.9, 1.0, ease.outQuad);
    tag.style.visibility = t > 0.9 ? "visible" : "hidden";
    tag.style.opacity = lab * (1 - seg(t, 1.55, 1.6));
    tag.style.left = `${tx}px`;
    tag.style.top = `${ty - tall - 98 - 14 * (1 - lab)}px`;
    S.end({
      bloom: 0.55 + 0.4 * Math.exp(-t * 9),
      vignette: 0.45,
      shade: [420, 1000, 0, 0.25],
      zoom: [X, gy, 0.035 * Math.exp(-t * 14)],
    });
  } else {
    S.earth({
      d: 12742e6,
      x: -900,
      y: 0,
      r: 1,
      dim: 0,
      glow: 0,
      milky: 0.42,
      stars: 1.1,
      galaxy: { turn: 74 + t * 4, tilt: 16, roll: 34 },
    });
    // 左盘已经砸到底；小人往右盘里倒，一直倒到两边一样重
    tag.style.visibility = "hidden";
    const s = t - CUT,
      slam = spring(s + 0.035, { freq: 3.4, damping: 0.42 }),
      load = clamp((t - START) / SPAN),
      level = smooth(clamp((t - START - 0.12) / (FULL - START - 0.12))),
      ring = t > FULL ? -0.03 * Math.sin((t - FULL) * 15) * Math.exp(-(t - FULL) * 4.2) : 0,
      angle = lerp(0.235 * slam, 0, level) + ring,
      gone = seg(t, 3.07, 3.2, ease.inQuad),
      wob = 0.13 * Math.sin(s * 13) * Math.exp(-s * 4);
    const push = 1.1 + 0.045 * s + 0.05 * Math.exp(-s * 12),
      cx0 = lerp(1264, 1300, gone) + q[0],
      cy0 = 292 + q[1] - 30 * s * 0.5,
      bad = seg(t, 3.0, 3.2, ease.inQuad),
      tremble = bad * 16;
    scale.at(
      [cx0 - 420 * push, cy0 + 900 * gone - 90, cx0 + 420 * push, cy0 + 900 * gone + 700 * push],
      [cx0, cy0],
    );
    const [cx, cy, big] = scale.put(cx0, cy0, push);
    const at = A.balance({
      x: cx + tremble * noise(t * 41, 3),
      y: cy + tremble * noise(t * 41, 7) + 900 * gone,
      scale: big,
      yaw: -0.3 * (1 - seg(s, 0, 0.85, ease.inOutQuad)) + 0.02 * s,
      pitch: 0.215,
      angle: angle + bad * 0.1 * noise(t * 30, 4),
      sway: [wob + bad * 0.2 * noise(t * 24, 6), -wob * 0.7 + bad * 0.2 * noise(t * 24, 9)],
      room: 1,
      gain: 1.3,
      blob: [92, 0],
      warm: 2.2 * load,
      cubeOn: 138,
      cubeAt: [0, 0, 0],
      cubeTurn: 0.62,
      men:
        t > START - 0.36
          ? { t: t - START, span: SPAN, n: MEN, r: 132, h: 104, size: 18, gain: 1.15 }
          : undefined,
    });
    const dust = s + 0.02;
    S.streaks({
      x: at[0][0],
      y: at[0][1] + 6,
      from: 60,
      tau: dust,
      len: 0.024,
      drag: 5,
      speed: 1700,
      wide: 1.5,
      seed: 17,
      life: 0.18,
      gain: 0.9,
      count: 170,
      aim: -Math.PI / 2,
      spread: 1.6,
      fall: 1500,
    });
    S.end({
      bloom: 0.55,
      vignette: 0.42,
      shade: [300, 900, 0, 0.35],
      smear: [0, 120 * gone * (1 - gone)],
      zoom: [at[0][0], at[0][1], 0.03 * Math.exp(-s * 12)],
    });
  }
});
