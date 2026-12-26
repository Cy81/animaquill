// 第三段“每个细节”：一条大参数，“鸟 ◂ 30 ▸ 只”。拖一下多十倍，数和天上的鸟在同一帧变。
import { clamp, ease, seg, spring } from "../../code/motion.js";
import { hit } from "../../code/beat.js";
import { FULL, div, label } from "./dom.js";
import { TENFOLD } from "./plan.js";

/** 整条的正中高度和高。 */
const Y = 1424,
  TALL = 214;
/** 数前面、后面的字从哪里开始，到哪里为止。 */
const LEFT = 112,
  RIGHT = 902;
/** 底板比字宽出多少。 */
const PAD = 26;
/** 中间那块金的，左边和右边；它的正中也是整条的正中。 */
const CHIP = [267, 747],
  MIDDLE = 507;
/** 整条的中心：缩放和转动绕着它。 */
const CENTER = [MIDDLE, Y];
/** 每一档：写什么、多大的字、横着收多少。天上真的有这么多只（见 birds.js），改了数，那边也要改。 */
const STEPS = [
  ["30", 194, 1],
  ["300", 184, 1],
  ["3000", 154, 1],
  ["30000", 154, 0.78],
];

/** thing 是「鸟的数量」，moved 是跟着它走的（见 move.js）。 */
export function createCounter(parent, thing, moved) {
  const root = div(FULL, parent),
    bar = div(
      `left:0;top:${Y - TALL / 2}px;width:1080px;height:${TALL}px;transform-origin:${MIDDLE}px 50%`,
      root,
    ),
    plate = div(
      `top:0;height:${TALL}px;border-radius:46px;background:#171217e6;box-shadow:0 22px 60px #1a081455,inset 0 2px #ffffff2e`,
      bar,
    );
  /** 数前面、后面的字。 */
  const word = (x) =>
    div(
      `left:${x}px;top:0;width:150px;height:${TALL}px;text-align:center;font:900 145px/${TALL - 8}px 'Noto Sans SC',sans-serif;color:#f7f7f7;white-space:nowrap`,
      bar,
    );
  const before = word(LEFT),
    after = word(RIGHT - 150);
  /** 底板的左右：哪边没有字，就收到金块旁边。 */
  const edges = [LEFT - PAD, RIGHT + PAD];
  const fit = (side, bare, full) => (_, written) => {
    edges[side] = written ? full : bare;
    plate.style.left = `${edges[0]}px`;
    plate.style.width = `${edges[1] - edges[0]}px`;
  };
  const writeBefore = label(before, 145, 150, fit(0, CHIP[0] - PAD, LEFT - PAD)),
    writeAfter = label(after, 145, 150, fit(1, CHIP[1] + PAD, RIGHT + PAD));

  const chip = div(
      `left:${CHIP[0]}px;top:18px;width:${CHIP[1] - CHIP[0]}px;height:${TALL - 36}px;border-radius:30px;background:#ffce63;transform-origin:50% 50%`,
      bar,
    ),
    flash = div("left:0;top:0;width:100%;height:100%;border-radius:30px;background:#fff6dc", chip);
  const arrow = (d) => {
    const el = div("top:0;left:0;width:36px;height:60px", bar);
    el.innerHTML = `<svg width="36" height="60" viewBox="0 0 36 60" style="position:absolute;left:0;top:0"><path d="${d}" fill="#171217" stroke="#171217" stroke-width="6" stroke-linejoin="round"/></svg>`;
    return el;
  };
  const less = arrow("M31 6 L6 30 L31 54 Z"),
    more = arrow("M5 6 L30 30 L5 54 Z");
  const digits = STEPS.map(([text, size, thin]) => ({
    thin,
    el: div(
      `left:${MIDDLE - 400}px;top:0;width:800px;height:${TALL}px;text-align:center;font:700 ${size}px/${TALL}px 'AQ B612','Noto Sans SC',sans-serif;color:#171217;transform-origin:50% 50%`,
      bar,
      text,
    ),
  }));
  /** 往右拽了多少：每一拍前拽过去，拍点上松一口气退回来。 */
  const pull = (t) =>
    TENFOLD.reduce(
      (sum, at) =>
        sum +
        74 * (ease.inCubic(seg(t, at - 0.17, at)) - spring(t - at, { freq: 2.6, damping: 0.9 })),
      0,
    );
  /** 从画面底下升上来、又沉下去，要走多远。人往上挪过、放大过，就走远一点，好整条藏到画面外。 */
  const travel = (least) => {
    if (!moved.moved) return least;
    const reach =
      Math.hypot((edges[1] - edges[0]) / 2, TALL / 2) *
      Math.abs(Math.sin(Math.abs(moved.turn % Math.PI) + Math.atan2(TALL, edges[1] - edges[0])));
    return Math.max(least, 1920 - (Y + moved.y) + Math.max(reach, TALL / 2) * moved.scale + 40);
  };
  return {
    /** 光标捏在数的右下角。 */
    grip: (t) => moved.to([668 + pull(t), Y + 66], CENTER),
    draw(t) {
      writeBefore(aq.param("bird"));
      writeAfter(aq.param("unit"));
      const come = spring(t - 2.93, { freq: 4.2, damping: 0.74 }),
        go = ease.inCubic(seg(t, 4.3, 4.48)),
        on = t > 2.93 && t < 4.48;
      root.style.display = on ? "" : "none";
      if (!on) return;
      const slide = (1 - come) * travel(560) + go * travel(660);
      thing.at(
        [edges[0], Y - TALL / 2 + slide, edges[1], Y + TALL / 2 + slide],
        [CENTER[0], CENTER[1] + slide],
      );
      root.style.transform = thing.css();
      const kick = TENFOLD.reduce((sum, at) => sum + hit(t, at, 15), 0),
        step = TENFOLD.filter((at) => t >= at - 1e-4).length,
        tug = pull(t);
      bar.style.transform = `translateY(${slide.toFixed(2)}px) scale(${1 + 0.012 * kick + 0.004 * (t - 3)})`;
      before.style.transform = `translateX(${-8 * kick}px)`;
      after.style.transform = `translateX(${8 * kick}px)`;
      chip.style.transform = `scale(${1 + 0.035 * kick},${1 + 0.13 * kick})`;
      flash.style.opacity = clamp(kick);
      digits.forEach(({ el, thin }, i) => {
        el.style.visibility = i === step ? "visible" : "hidden";
        el.style.transform = `translateX(${tug * 0.1}px) scale(${thin * (1 + (i > 1 ? 0.04 : 0.11) * kick)},${1 + 0.12 * kick})`;
      });
      const sway = 4 * Math.sin(t * 15),
        eager = clamp(tug / 74);
      less.style.transform = `translate(${CHIP[0] + 10 - sway - 10 * kick}px,${TALL / 2 - 30}px)`;
      more.style.transform = `translate(${CHIP[1] - 46 + sway + 10 * kick + 8 * eager}px,${TALL / 2 - 30}px)`;
    },
  };
}
