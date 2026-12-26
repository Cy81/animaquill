// 定版的标：用粗笔沿着中线把它“露”出来，收笔甩出一道绿光。位置和大小由外面给。
import { LOGO, LOGO_SPINE } from "../logo.js";
import { clamp, lerp, smoother } from "../motion.js";
import { carry, set, sheet, stops, svg } from "./dom.js";
import { GREEN } from "./text.js";
import { BRAND_LEAD } from "./times.js";

/** 标砸实的地方：中心和边长。前一段的卡片正好拼在这里。 */
export const HERO = { x: 540, y: 640, size: 312 };
/** 标的墨迹在 24 格里的 [左, 上, 右, 下]。 */
export const MARK_INK = [2.6, 2.3, 22.1, 21.4];

/** 刚开始写的时候有多小，越长越快的程度。 */
const SEED = 0.05;
const GROW = 2.2;
/** 收笔甩出去的光多久飞完，飞到哪里，到那里时每秒走多快。 */
const FLICK = { time: 0.25, to: [-130, 1150], speed: [-1500, 700] };
/** 收笔那一笔的中线。 */
const LAST_STROKE = "M20.2 12.7C20.3 13.2 20 13.6 19.5 13.9C16.4 15.8 12.7 17.8 9.8 20.9";

/** 写到几成：起笔沉，收笔越来越快。 */
const written = (t) => {
  const x = clamp((t + BRAND_LEAD) / BRAND_LEAD);
  return x * (0.5 + 0.5 * x);
};
/** 标有多大：从一点里越长越快，强拍上到满，接着原来的速度冲过头，弹回来。 */
export const grown = (t) =>
  t < 0
    ? lerp(SEED, 1, clamp(1 + t / BRAND_LEAD) ** GROW)
    : 1 + (((1 - SEED) * GROW) / BRAND_LEAD / 46) * Math.exp(-t * 20) * Math.sin(t * 46);

/** 光的尾巴：path 上过去 span 秒走过的路，头粗尾细，最宽 width。start 以前还没有。 */
export function ribbon(path, t, span, width, start = 0) {
  const left = [],
    right = [],
    pieces = 26;
  for (let k = 0; k <= pieces; k++) {
    const f = k / pieces,
      at = Math.max(t - span * (1 - f), start);
    const [x, y] = path(at),
      [ax, ay] = path(at - 0.002),
      [bx, by] = path(at + 0.002);
    const dx = bx - ax,
      dy = by - ay,
      far = Math.hypot(dx, dy) || 1,
      half = (width * f ** 1.6 * Math.sqrt(1 - clamp((f - 0.94) / 0.06) ** 2)) / 2;
    left.push(`${(x - (dy / far) * half).toFixed(2)} ${(y + (dx / far) * half).toFixed(2)}`);
    right.unshift(`${(x + (dy / far) * half).toFixed(2)} ${(y - (dx / far) * half).toFixed(2)}`);
  }
  return `M${left.join("L")}L${right.join("L")}Z`;
}

/** id 是这一份定版的名字，渐变和遮罩的编号都跟着它。 */
export function createMark(id) {
  /* 笔很粗，走在上面那一撇时会把下面收笔的地方也蹭出来，所以收笔另用一支，各管各的地盘 */
  const pen = svg("path", {
    d: LOGO_SPINE,
    fill: "none",
    stroke: "#fff",
    "stroke-width": 7.2,
    "stroke-linejoin": "round",
    "stroke-linecap": "round",
  });
  const lastPen = pen.cloneNode();
  lastPen.setAttribute("d", LAST_STROKE);
  const long = pen.getTotalLength(),
    lastLong = lastPen.getTotalLength();
  const area = (name, d) => svg("clipPath", { id: `${id}-${name}` }, svg("path", { d }));
  const reveal = svg(
    "mask",
    { id: `${id}-pen`, maskUnits: "userSpaceOnUse", x: -4, y: -4, width: 32, height: 32 },
    svg("g", { "clip-path": `url(#${id}-upper)` }, pen),
    svg("g", { "clip-path": `url(#${id}-lower)` }, lastPen),
  );
  const ink = svg("path", { d: LOGO, fill: "#fff" }),
    shape = svg("g", {}, ink),
    held = svg("g", {}, shape);
  const spot = [
    [0, 1, "#fff"],
    [0.09, 1, "#f4ffdf"],
    [0.15, 0.6, "#d8f3a6"],
    [0.28, 0.24],
    [0.55, 0.06],
    [1, 0],
  ];
  const el = sheet(
    svg(
      "defs",
      {},
      svg("radialGradient", { id: `${id}-spot` }, ...stops(spot, GREEN)),
      reveal,
      area("upper", "M-4 -4H28V13L17.6 12.9L8.6 17V28H-4Z"),
      area("lower", "M28 13L17.6 12.9L8.6 17V28H28Z"),
    ),
    held,
  );

  /* 收笔甩出去的光：尾巴一层绿、一层白，头上一团 */
  const tail = svg("path", { fill: GREEN }),
    tailCore = svg("path", { fill: "#fff" }),
    head = svg("circle", { r: 62, fill: `url(#${id}-spot)` });
  const tails = svg("g", {}, tail, tailCore),
    heads = svg("g", {}, head);

  /** 中线上的 65 个点。 */
  const spine = Array.from({ length: 65 }, (_, k) => {
    const { x, y } = pen.getPointAtLength((k / 64) * long);
    return [x, y];
  });
  /** 笔尖这一刻在哪里。 */
  const tip = (t) => {
    const along = clamp(written(t)) * 64,
      k = Math.min(Math.floor(along), 63),
      unit = (HERO.size / 24) * grown(t);
    const [x, y] = [0, 1].map((i) => lerp(spine[k][i], spine[k + 1][i], along - k));
    return [HERO.x + (x - 12) * unit, HERO.y + (y - 12) * unit];
  };
  // 甩出去的那一刻接着收笔的速度
  const end = tip(0),
    before = tip(-0.004),
    speed = [0, 1].map((i) => (end[i] - before[i]) / 0.004);
  /** 光这一刻在哪里：强拍以前就是笔尖，以后甩出去。 */
  const flick = (t) => {
    if (t <= 0) return tip(t);
    const u = Math.min(t / FLICK.time, 1);
    return [0, 1].map(
      (i) =>
        (2 * u ** 3 - 3 * u * u + 1) * end[i] +
        (u ** 3 - 2 * u * u + u) * FLICK.time * speed[i] +
        (3 * u * u - 2 * u ** 3) * FLICK.to[i] +
        (u ** 3 - u * u) * FLICK.time * FLICK.speed[i],
    );
  };

  return {
    el,
    /** 尾巴从标的后面甩出来，不盖在白的笔画上；头在最前面。 */
    tails,
    heads,
    /** t 是强拍起几秒，on 是有没有开始，move 是人挪它的那一下。 */
    draw(t, on, { x, y, size }, move) {
      for (const group of [held, tails, heads]) carry(group, move);
      shape.setAttribute("visibility", on ? "visible" : "hidden");
      shape.setAttribute(
        "transform",
        `translate(${x.toFixed(3)} ${y.toFixed(3)}) scale(${(size / 24).toFixed(5)}) translate(-12 -12)`,
      );
      const done = written(t) * long,
        lastDone = done - (long - lastLong);
      pen.setAttribute("stroke-dasharray", `${done.toFixed(3)} 200`);
      lastPen.setAttribute("stroke-dasharray", `${Math.max(lastDone, 0).toFixed(3)} 200`);
      lastPen.setAttribute("visibility", lastDone > 0 ? "visible" : "hidden");
      if (written(t) >= 1) ink.removeAttribute("mask");
      else ink.setAttribute("mask", `url(#${id}-pen)`);

      const power = t < 0 || t > 0.24 ? 0 : 1 - smoother(t / 0.24);
      for (const each of [tail, tailCore, head]) {
        each.setAttribute("visibility", power > 0.002 ? "visible" : "hidden");
        each.setAttribute("opacity", power.toFixed(4));
      }
      if (power <= 0.002) return;
      const thick = Math.exp(-t * 9),
        [cx, cy] = flick(t);
      tail.setAttribute("d", ribbon(flick, t, 0.08, lerp(9, 26, thick)));
      tailCore.setAttribute("d", ribbon(flick, t, 0.04, lerp(4, 13, thick)));
      set(head, { cx, cy }, 2);
    },
  };
}
