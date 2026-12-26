// 代码变成的画面和写在画面里的“全是AI写的”；最后整幅卷成一颗弹珠，被吃进正中的一点，那一点长成圆。
import { clamp, lerp, ease, seg, smooth, noise } from "../../code/motion.js";
import { AT, SCAN, short, knock, stagger } from "./times.js";
import { make, set, show, about, boxAbout, union, carry } from "./svg.js";
import { setLines, drawRow, boxOfRow } from "./type.js";
import { createPicture } from "./picture.js";

/** 荧光绿是 AI 的颜色，别的字是白的。 */
const GREEN = "#c8e98c";
const WHITE = "#f7f7f7";
/** 卷到哪里去：下一个镜头的圆心。 */
const CENTER = [540, 860];
/** 圆窗原来的半径，盖得住整个画面。 */
const WINDOW = 1215;

/** 这一刻整幅画面缩到多大、转了多少。 */
function rollAt(t) {
  const roll = seg(t, AT.gather, AT.gather + 0.125, (p) => p ** 3.4);
  const size = 1 - 0.93 * roll;
  return {
    roll,
    size,
    move: { sx: size * (1 + 0.025 * seg(t, AT.scan, AT.gather)), turn: 190 * roll },
  };
}

/** 画面：一幅夜里的山，念字的时候压暗，卷起来的时候外面有一圈荧光绿的边。 */
export function createWorld(parent, defs) {
  const cut = make("clipPath", { id: "cutWorld" }, defs);
  const hole = make("circle", { cx: CENTER[0], cy: CENTER[1] }, cut);
  const layer = make("g", { "clip-path": "url(#cutWorld)" }, parent);
  const rolled = make("g", {}, layer);
  const lit = make("g", { "clip-path": "url(#cutAbove)" }, rolled);
  const picture = createPicture(lit, defs);
  const dim = make("rect", { x: -900, y: -700, width: 2900, height: 3400, fill: "#0a0f0b" }, lit);
  const rim = make(
    "circle",
    { cx: CENTER[0], cy: CENTER[1], fill: "none", stroke: GREEN, "stroke-width": 6 },
    layer,
  );
  return (t, shake) => {
    const { roll, size, move } = rollAt(t);
    const on = t > SCAN[0] && t < AT.land + 0.115;
    show(layer, on);
    if (!on) return;
    hole.setAttribute("r", WINDOW * size);
    set(rim, { r: WINDOW * size - 3, opacity: 0.9 * seg(roll, 0.05, 0.6) });
    rolled.setAttribute("transform", about(...CENTER, move));
    dim.setAttribute(
      "opacity",
      0.5 * seg(t, 2.36, 2.5, smooth) * (1 - 0.8 * seg(t, 2.79, 2.86, smooth)),
    );
    picture.move(t, shake);
  };
}

/** 画面里的字：整句一起砸下来，和画面一起卷走。marked 里的字是荧光绿的，thing 是能挪的那样东西。 */
export function createWritten(parent, lines, marked, thing) {
  const layer = make("g", { "clip-path": "url(#cutWorld)" }, parent);
  const rolled = make("g", {}, layer);
  const place = make("g", {}, rolled);
  const words = make("g", {}, place);
  const rows = setLines(
    lines,
    { x: 104, y: 280, w: 822, h: 890 },
    { gap: 44, stretch: [0.9, 1.2] },
  ).map((row) => drawRow(row, words, WHITE, marked, GREEN));
  return (t) => {
    const { move } = rollAt(t);
    const on = t >= AT.scan && t < AT.land + 0.115;
    show(layer, on);
    if (!on || !rows.length) return;
    rolled.setAttribute("transform", about(...CENTER, move));
    const come = 1 - ease.outExpo(clamp((t - AT.scan + 0.032) / 0.12));
    const slam = {
      sx: 1 + 0.1 * come + 0.01 * seg(t, AT.scan, AT.gather),
      dy: -14 * knock(t, AT.scan, { freq: 5, decay: 9 }),
    };
    words.setAttribute("transform", about(515, 730, slam));
    for (const row of rows) {
      const step = stagger(0.012, row.glyphs.length);
      row.glyphs.forEach((glyph, k) => {
        const lag = short(t, AT.scan + step * k, { damping: 0.4 });
        glyph.holder.setAttribute(
          "transform",
          `translate(${glyph.cx} ${glyph.cy}) scale(1 ${1 + 0.12 * lag})`,
        );
      });
    }
    const box = boxAbout(union(rows.map(boxOfRow)), 515, 730, slam);
    const middle = boxAbout([515, 725, 515, 725], ...CENTER, move);
    thing.at(boxAbout(box, ...CENTER, move), middle.slice(0, 2));
    carry(place, thing);
  };
}

/** 画面卷到正中，剩下的那一点长成圆；旁边带着转的弧线，圆长大时被它收进去。 */
export function createSun(parent) {
  const [x, y] = CENTER;
  const layer = make("g", {}, parent);
  const swirl = make("g", { fill: "none", stroke: GREEN, "stroke-linecap": "round" }, layer);
  const arcs = [0, 1, 2, 3, 4].map(() => make("path", {}, swirl));
  const glow = make("circle", { cx: x, cy: y, fill: "url(#halo)" }, layer);
  const dot = make("circle", { cx: x, cy: y, fill: GREEN }, layer);
  return (t) => {
    show(layer, t >= AT.gather);
    if (t < AT.gather) return;
    const grow = seg(t, AT.land - 0.015, AT.end);
    const up = Math.sin(grow ** 1.7 * 1.32) / Math.sin(1.32);
    dot.setAttribute("r", (15 + 235 * up) * seg(t, AT.land + 0.03, AT.land + 0.075, smooth));
    set(glow, {
      r: 130 + 420 * up,
      opacity: 0.9 * seg(t, AT.land + 0.02, AT.land + 0.08) * (1 - grow),
    });
    arcs.forEach((arc, i) => {
      const from = i * 1.257 + 11 * (t - AT.land) + i * i;
      const to = from + 0.9 + 0.35 * noise(i * 3.1, 4);
      const reach = lerp(420 + 70 * i, 236, seg(t, AT.land - 0.03, AT.end, ease.inOutQuad));
      const point = (angle) => `${x + reach * Math.cos(angle)} ${y + reach * Math.sin(angle)}`;
      set(arc, {
        d: `M${point(from)}A${reach} ${reach} 0 0 1 ${point(to)}`,
        "stroke-width": 3 + i * 1.6,
        opacity: 0.8 * seg(t, AT.land - 0.01, AT.land + 0.06),
      });
    });
  };
}
