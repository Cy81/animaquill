// 代码前面的“没有一帧是拍的”，和后来从上往下扫的那道光：光扫到哪，字和代码就收到哪，后面露出画面。
import { lerp, seg, smooth, spring, speedOf } from "../../code/motion.js";
import { AT, SCAN, short, knock, stagger } from "./times.js";
import { make, set, show, about, boxAbout, union, carry, createSmear } from "./svg.js";
import { setLines, drawRow, boxOfRow } from "./type.js";

/** 字的白。 */
const WHITE = "#f7f7f7";

/** 几行字。lines 是每一行的字，thing 是能挪的那样东西。 */
export function createReal(parent, defs, lines, thing) {
  const layer = make("g", { "clip-path": "url(#cutBelow)" }, parent);
  const place = make("g", {}, layer);
  const rows = setLines(
    lines,
    { x: 130, y: 300, w: 770, h: 900 },
    { gap: 34, stretch: [0.86, 1.2], over: 90 },
  ).map((each, i) => {
    const row = drawRow(each, place, WHITE);
    return {
      ...row,
      smear: createSmear(row.group, defs, `smear${i}`),
      at: AT.real[Math.min(i, 2)],
    };
  });
  return {
    layer,
    /** 前后脚从下面顶上来，不到十分之一秒全部到位，剩下的时间都留给人读。 */
    draw(t, shake) {
      const boxes = [];
      const push = 0.055 * spring(t - AT.surge + 0.03, { freq: 3.6, damping: 0.5 });
      rows.forEach((row, i) => {
        const how = { freq: 10, damping: 0.74, lead: 0.052 };
        const come = (u) => (i ? 700 : 480) * short(u, row.at, how);
        const move = { dy: come(t), sx: 1 + 0.022 * (t - 1.5) + push };
        const on = t > row.at - how.lead;
        show(row.group, on);
        row.group.setAttribute("transform", about(540, 860, move));
        row.smear(speedOf(come, t) * 0.002);
        const step = stagger(0.008, row.glyphs.length);
        row.glyphs.forEach((glyph, k) => {
          const kick = knock(t, AT.surge + stagger(0.012, row.glyphs.length) * (k + 2 * i), {
            freq: 5,
            decay: 11,
          });
          const lag = short(t, row.at + step * (k + 1), { freq: 7, damping: 0.5 }) - 0.5 * kick;
          glyph.holder.setAttribute(
            "transform",
            `translate(${glyph.cx} ${glyph.cy + 70 * lag}) scale(1 ${1 + 0.1 * lag})`,
          );
        });
        if (on) boxes.push(boxAbout(boxOfRow(row), 540, 860, move));
      });
      layer.setAttribute("transform", about(540, 900, shake));
      if (boxes.length && t < AT.scan)
        thing.at(boxAbout(union(boxes), 540, 900, shake), [515, 750]);
      carry(place, thing);
    },
  };
}

/** 扫描光，和跟着它走的三样：上面露出的画面（#cutAbove）、下面还剩的字（#cutBelow）、被照亮的代码（hot）。 */
export function createBeam(parent, defs, hot) {
  defs.insertAdjacentHTML(
    "beforeend",
    `<clipPath id="cutBelow"><rect x="-60" width="1200" height="2400"/></clipPath>
    <clipPath id="cutAbove"><rect x="-800" y="-600" width="2700"/></clipPath>
    <linearGradient id="beamTail" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c8e98c" stop-opacity="0"/><stop offset=".7" stop-color="#c8e98c" stop-opacity=".16"/><stop offset="1" stop-color="#e6ffb4" stop-opacity=".85"/></linearGradient>
    <linearGradient id="beamHead" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c8e98c" stop-opacity=".5"/><stop offset="1" stop-color="#c8e98c" stop-opacity="0"/></linearGradient>`,
  );
  const [below, above] = ["#cutBelow rect", "#cutAbove rect"].map((each) =>
    defs.querySelector(each),
  );
  const layer = make("g", {}, parent);
  make("rect", { x: -60, y: -340, width: 1200, height: 340, fill: "url(#beamTail)" }, layer);
  make("rect", { x: -60, y: 0, width: 1200, height: 120, fill: "url(#beamHead)" }, layer);
  make("rect", { x: -60, y: -6, width: 1200, height: 10, fill: "#fbffef" }, layer);
  return {
    layer,
    draw(t) {
      const y = lerp(-60, 2260, 1 - (1 - seg(t, ...SCAN)) ** 1.45);
      const on = t > SCAN[0] && t < SCAN[1];
      // 光走到字后面就收暗，让人只读字；出了字再亮回来
      const hush = 1 - 0.68 * seg(y, 180, 330, smooth) * (1 - seg(y, 1180, 1330, smooth));
      show(layer, on);
      set(layer, { transform: `translate(0 ${y})`, opacity: hush });
      below.setAttribute("y", y);
      above.setAttribute("height", Math.max(0, y + 600) + (on || t < SCAN[0] ? 0 : 600));
      // 光来之前，背后的代码先整屏亮一下
      const blaze =
        t > AT.surge - 0.02 && t < AT.scan - 0.05
          ? seg(t, AT.surge - 0.02, AT.surge) * Math.exp(-Math.max(t - AT.surge, 0) * 7)
          : 0;
      show(hot, on || blaze > 0.01);
      hot.style.opacity = on ? hush : 0.9 * blaze;
      hot.style.maskImage = on
        ? `linear-gradient(to bottom, transparent ${y - 520}px, rgba(0,0,0,.5) ${y - 200}px, #000 ${y - 20}px, #000 ${y + 30}px, transparent ${y + 190}px)`
        : "none";
    },
  };
}
