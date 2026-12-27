// 背面绕过来
import { label, size } from "../../code/gauges.js";
import { gilded } from "../../code/gold.js";
import { clamp, ease, keys, lerp, seg } from "../../code/motion.js";
import { back as shot } from "../../code/shots.js";
import { HOLE, looks } from "../../code/squeeze.js";
import { stage } from "../../code/stage.js";
import { frame, thing } from "../../code/things.js";
import { WORLD } from "../../code/world.js";

const $ = (selector) => document.querySelector(selector);
$(".layer").innerHTML =
  `<div class="tag sa" style="left: 0; top: 0; color: #f3f0e8; font-size: 64px; font-weight: 900; text-shadow: 0 2px 18px rgb(0 0 0 / 0.7)"></div>`;
$(".over").innerHTML = `<circle class="pin" r="10" fill="#f3f0e8"/>`;
const S = await stage($("canvas"), { maps: { land: await gilded() }, draws: [] }),
  read = label($(".layer"), { big: 112 });
const ball = thing("earth", "地球", { round: true }),
  sun = [-0.62, 0.48, 0.62];
// 一毫米画几个像素：从上一镜停下的地方，到球占满右边
const NEAR = 312 / looks(24 * WORLD.mass),
  FULL = 424 / looks(27.3 * WORLD.mass);
// 正对哪里。先把南美洲转到正面看一眼，再转到背后：正对北纬 14 度、东经 122 度时，正背面是南美洲内陆，能绕成一整圈
const facing = (t) => [
  keys(t, [
    [0, 50],
    [0.3, -46, ease.outQuad],
    [0.44, -64, ease.linear],
    [1.02, 122 - 360, ease.inOutQuad],
  ]) -
    1.2 * Math.max(0, t - 1.6),
  keys(t, [
    [0, 2],
    [0.36, -8],
    [1.02, 14],
  ]),
];
frame((t, held) => {
  const d = shot.mm(t),
    q = shot.shake(t),
    [lon, lat] = facing(t);
  // 合上以后：贴到左上边缘看清那是一整块陆地，再退回来看整圈，退到正中交给下一镜的钟
  const grow = seg(t, 0.05, 1.1, ease.inOutCubic),
    push = seg(t, 1.86, 2.36, ease.inOutCubic) * (1 - seg(t, 2.6, 3.02, ease.inOutCubic)),
    home = seg(t, 2.6, 3.06, ease.inOutCubic),
    ding = t >= 1.6 ? Math.exp(-(t - 1.6) * 4.5) : 0,
    r0 = looks(d) * lerp(lerp(NEAR, FULL, grow), FULL * 2.75, push) * (1 + 0.035 * ding);
  const [x, y, R] = ball.circle(
    lerp(lerp(lerp(1440, 1388, grow), 960, home), 1800, push) + q[0],
    lerp(lerp(556, 540, grow), 1130, push) + q[1],
    r0,
  );
  S.begin();
  S.earth({
    d,
    x,
    y,
    r: R,
    lon,
    lat,
    sun,
    dim: 1,
    glow: 0.4,
    clouds: lerp(0.35, 0.16, grow) * aq.param("clouds"),
    exposure: 1.25 + 0.12 * ding,
    milky: 0.35,
    stars: 1,
    galaxy: { turn: 70 + 3 * t, tilt: 10, roll: 30 },
  });
  S.end({
    bloom: 0.42 + 0.5 * ding,
    vignette: 0.45,
    shade: [560, 1150, 0, 0.5 * (1 - home)],
    zoom: [x, y, 0.015 * ding],
  });
  // 指着它：跟着南美洲走，转到边上就放手
  const at = where(d, -60 - lon, -14, lat, x, y, R),
    on = seg(t, 0.12, 0.24, ease.outCubic) * (1 - seg(t, 0.56, 0.66));
  $(".pin").setAttribute("cx", at[0]);
  $(".pin").setAttribute("cy", at[1]);
  const l = $(".sa");
  $(".pin").style.opacity = l.style.opacity = on;
  l.textContent = aq.param("name");
  l.style.transform = `translate(${at[0] + 26}px, ${at[1] - 44}px)`;
  read(size(shot.mm(held)), {
    at: [96, 892],
    move: q.map((v) => v * 0.4),
    alpha: 1 - seg(t, 2.9, 3.0),
  });
});
// 球面上一点（离正面多少经度、什么纬度，正面是什么纬度）出现在画面哪里：在弯光表里倒着找
function where(d, dlon, lat, front, x, y, R) {
  const D = Math.PI / 180,
    a = front * D,
    b = lat * D,
    l = dlon * D,
    X = Math.cos(b) * Math.sin(l),
    Y = Math.sin(b) * Math.cos(a) - Math.cos(b) * Math.cos(l) * Math.sin(a),
    Z = Math.sin(b) * Math.sin(a) + Math.cos(b) * Math.cos(l) * Math.cos(a),
    th = Math.acos(clamp(Z, -1, 1));
  let lo = 0,
    hi = 0.9999;
  for (let i = 0; i < 22; i++) {
    const m = (lo + hi) / 2;
    if (land(d, m) < th) lo = m;
    else hi = m;
  }
  const h = Math.hypot(X, Y);
  return [x + (X / h) * lo * R, y - (Y / h) * lo * R];
}
// 从看到的圆盘里 β 处出去的光落在球面离正面多少弧度：直接积分
function land(d, beta) {
  const u = HOLE / d,
    bm = 1 / Math.sqrt(1 - u),
    k = beta * bm;
  let s = 0;
  const n = 64;
  for (let i = 0; i < n; i++) {
    const p = (((i + 0.5) / n) * Math.PI) / 2,
      w = Math.sin(p);
    s +=
      ((k * Math.cos(p)) / Math.sqrt(Math.max(1e-9, 1 - k * k * w * w * (1 - u * w)))) *
      (Math.PI / 2 / n);
  }
  return s;
}
