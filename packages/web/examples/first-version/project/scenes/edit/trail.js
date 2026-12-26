// 第二段“每一帧”：太阳走过的路画成一条金色的关键帧线。清晨、正午、黄昏三颗大菱形，底下各挂一块牌子；路上几个小点是中间的帧。
import { clamp, ease, lerp, seg, spring } from "../../code/motion.js";
import { hit } from "../../code/beat.js";
import { div, drawing, label, shape } from "./dom.js";
import { DAWN, DUSK, NOON } from "./plan.js";

/** 线和菱形的金色，描边的墨色。 */
const GOLD = "#ffc21f",
  INK = "#171717";
/** 三颗大菱形：太阳什么时候到，牌子上写哪个参数。 */
const STOPS = [
  { at: DAWN, param: "dawn" },
  { at: NOON, param: "noon" },
  { at: DUSK, param: "dusk" },
];
/** 线从哪一刻走到的地方开始画。 */
const START = DAWN - 0.001;

/** sun 是太阳走的路（sun.js）：人把太阳挪开，线、菱形、牌子一起过去。 */
export function createTrail(parent, sun) {
  const svg = drawing(parent);
  svg.innerHTML = `<defs><radialGradient id="glow"><stop offset="0" stop-color="#ffd257" stop-opacity=".95"/><stop offset=".45" stop-color="#ffb52e" stop-opacity=".5"/><stop offset="1" stop-color="#ff9a1f" stop-opacity="0"/></radialGradient></defs>`;
  const stroke = (color, width) =>
    shape(svg, "path", {
      fill: "none",
      stroke: color,
      "stroke-width": width,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    });
  const border = stroke(INK, 25),
    road = stroke(GOLD, 13),
    beads = shape(svg, "g", { fill: "#fff", stroke: INK, "stroke-width": 6 });
  const stops = STOPS.map(({ at, param }) => {
    const diamond = shape(svg, "g");
    shape(diamond, "circle", { r: 150, fill: "url(#glow)" });
    shape(diamond, "rect", {
      x: -55,
      y: -55,
      width: 110,
      height: 110,
      rx: 12,
      fill: GOLD,
      stroke: INK,
      "stroke-width": 9,
      transform: "rotate(45)",
    });
    const tag = div(
      "top:-34px;height:68px;border-radius:34px;text-align:center;white-space:nowrap;font:900 48px/65px 'Noto Sans SC',sans-serif;color:#171717;box-shadow:0 6px 18px #17171740;transform-origin:50% 0",
      parent,
    );
    const stop = { at, param, diamond, tag, written: true };
    stop.write = label(tag, 48, 210, (long, written) => {
      const wide = Math.max(Math.round(long + 43), 84);
      tag.style.width = `${wide}px`;
      tag.style.left = `${-wide / 2}px`;
      stop.written = written;
    });
    return stop;
  });
  /** 中间的帧：一拍五格，离大菱形太近的不画。 */
  const steps = Array.from({ length: 16 }, (_, i) => DAWN + (i * 0.375) / 5)
    .filter((at) => at < 2.86 && STOPS.every((stop) => Math.abs(stop.at - at) > 0.03))
    .map((at) => ({ at, dot: shape(beads, "circle") }));

  return (t) => {
    const on = t > DAWN - 0.04 && t < 2.98;
    svg.style.display = on ? "" : "none";
    if (!on) {
      for (const { tag } of stops) tag.style.display = "none";
      return;
    }
    // 线从太阳走过的地方一路画过来，最后从头上收掉
    const from = Math.max(START, lerp(START, 2.96, ease.inCubic(seg(t, 2.68, 2.98)))),
      to = Math.max(Math.min(t, 2.95), from + 0.001);
    let path = "";
    for (let i = 0; i <= 90; i++) {
      const [x, y] = sun.at(lerp(from, to, i / 90));
      path += `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    border.setAttribute("d", path);
    road.setAttribute("d", path);
    border.style.opacity = road.style.opacity = seg(t, 1.88, 1.92);
    for (const { at, dot } of steps) {
      const k = at > from && at < to ? spring(t - at, { freq: 6, damping: 0.5 }) : 0,
        [x, y] = sun.at(at);
      dot.setAttribute("cx", x);
      dot.setAttribute("cy", y);
      dot.setAttribute("r", Math.max(18 * k, 0).toFixed(2));
      dot.style.display = k > 0 ? "" : "none";
    }
    stops.forEach((stop, i) => {
      const { at, param, diamond, tag, write } = stop,
        [x, y] = sun.at(at),
        k =
          at > from
            ? spring(t - at + 0.05, { freq: 5, damping: 0.55 }) * (1 + 0.4 * hit(t, at, 10))
            : 0;
      diamond.style.display = k > 0 ? "" : "none";
      diamond.setAttribute("transform", `translate(${x} ${y}) scale(${k})`);
      write(aq.param(param));
      const shown = k > 0 && t >= at - 0.02 && stop.written,
        here = !(t >= stops[i + 1]?.at); // 太阳落到哪颗，哪颗的牌子是金的
      tag.style.display = shown ? "" : "none";
      tag.style.background = here ? GOLD : "#ffffff";
      if (shown)
        tag.style.transform = `translate(${x}px,${(y + 82 * k + 40).toFixed(2)}px) scale(${clamp(k, 0, 1.12).toFixed(4)})`;
    });
  };
}
