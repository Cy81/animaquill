// 它原本多大
import { ease, lerp, seg, smooth, spring } from "../../code/motion.js";
import { origin as shot } from "../../code/shots.js";
import { stage } from "../../code/stage.js";
import { frame, thing } from "../../code/things.js";

const $ = (selector) => document.querySelector(selector);
$(".layer").insertAdjacentHTML(
  "beforeend",
  `<div class="tag moon" style="text-align: center; transform: translateX(-50%)"><span></span><br><b>3475</b> 公里</div>`,
);
const S = await stage($("canvas"), { draws: ["moon"] });
const ball = thing("earth", "地球", { round: true }),
  orb = thing("moon", "月亮", { round: true });
frame((t) => {
  const d = shot.mm(t),
    q = shot.shake(t),
    dive = seg(t, 1.42, 1.6, ease.inCubic),
    z = (1 + 0.02 * t) * (1 + 1.6 * dive);
  const size = lerp(150, 338, spring(t + 0.03, { freq: 2.6, damping: 0.6 })) * z;
  const [x, y, r] = ball.circle(1130 + q[0], 398 + q[1] + 700 * dive, size);
  S.begin();
  S.earth({
    d,
    x,
    y,
    r,
    lon: 105 + 150 * (1 - shot.grow(t)) + t * 5,
    lat: 22,
    dim: smooth(0.42 + shot.grow(t) * 3),
    exposure: 1.1,
    milky: 0.42 * aq.param("sky"),
    sun: [-0.62, 0.48, 0.62],
    galaxy: { turn: 60 + 10 * shot.grow(t), tilt: 6, roll: 28 },
  });
  // 月亮按真的比例，和它底边对齐
  const m = spring(t - 0.8 + 0.012, { freq: 3.4, damping: 0.68 }),
    wide = (size * 3474.8) / 12742,
    place = [lerp(2140, 1664, m) + q[0], 398 + q[1] + 700 * dive + size - wide, wide],
    [mx, my, mr] = t > 0.78 ? orb.circle(...place) : place;
  if (t > 0.78) S.moon({ x: mx, y: my, r: mr, sun: [-0.62, 0.48, 0.62], turn: 0.1, gain: 1.2 });
  S.end({ bloom: 0.5, shade: [300, 900, 0, 0.35], zoom: [x, y, 0.08 * Math.exp(-t * 16)] });
  const l = $(".moon");
  l.firstChild.textContent = aq.param("name");
  l.style.visibility = t > 0.78 ? "visible" : "hidden";
  l.style.left = `${mx}px`;
  l.style.top = `${my - mr - 128}px`;
  l.style.opacity = 1 - dive * 3;
});
