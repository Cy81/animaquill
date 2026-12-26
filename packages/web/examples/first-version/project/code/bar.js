// 对话条和气泡长什么样、怎么动：条子弹上来、打字、发送，带着字飞起来收成气泡。什么时候说哪一句在 say.js。
// 每个样子都只由时刻算出来，位置按 1080 × 1920 的画面量。
//
//   const slab = createSlab("节奏再快点");               // 一块底：可以是条子，可以是气泡，也可以在两者之间
//   parent.append(slab.el);
//   slab.draw(typing(slab, { t, pop, type, enter, step })); // 条子：弹上来、打字、按发送键
//   slab.draw(flight(slab, { t, enter, from, to }));     // 飞起来收成气泡，然后留在那里
import { clamp, lerp, ease, seg, spring, smooth } from "./motion.js";

/** 条子：左右两边、中心多高、多厚、圆角、字号、字离左边多远，发送键的半径和位置。 */
export const BAR = {
  x0: 84,
  x1: 916,
  y: 1400,
  h: 148,
  r: 24,
  size: 76,
  pad: 48,
  send: 46,
  sendX: 834,
};
/** 气泡停的地方、多高、圆角、字号、字离两边多远。tail 是右下角那个小一点的圆角，widest 是最宽多宽。 */
export const BUBBLE = { x: 540, y: 258, h: 164, r: 48, tail: 15, size: 84, pad: 62, widest: 912 };

/** 气泡边上一圈细线，比底亮一点。 */
const EDGE = "#474747";
const SVG = "http://www.w3.org/2000/svg";
/** 建一个 SVG 元素。 */
const make = (name, attributes = {}, parent) => {
  const el = document.createElementNS(SVG, name);
  for (const k in attributes) el.setAttribute(k, attributes[k]);
  parent?.append(el);
  return el;
};
/** 改几个属性。 */
const set = (el, attributes) => {
  for (const k in attributes) el.setAttribute(k, attributes[k]);
};
/** 写进属性里的数，两位小数。 */
const fixed = (v) => v.toFixed(2);
/** 显示或者藏起来。 */
const show = (el, on) => {
  el.style.display = on ? "" : "none";
};
/** 颜色拆成红绿蓝。 */
const rgb = (c) =>
  c[0] === "#"
    ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
    : c.match(/[\d.]+/g).map(Number);
/** 两个颜色之间。 */
const mix = (a, b, p) => {
  const x = rgb(a),
    y = rgb(b),
    q = clamp(p);
  return `rgb(${x.map((v, i) => fixed(lerp(v, y[i], q))).join(",")})`;
};
/** 碰一下：从 0 冲到 1（过 1/k 秒），再落回 0，处处连续。 */
export const kick = (dt, k = 40) => (dt <= 0 ? 0 : dt * k * Math.exp(1 - dt * k));

/** 从 x0 到 x1 的一条线，每一处高低由 offset(x) 给。 */
function linePath(x0, x1, y, offset, step = 3) {
  if (x1 - x0 < 1) return "";
  let d = "";
  const n = Math.max(1, Math.ceil((x1 - x0) / step));
  for (let i = 0; i <= n; i++) {
    const x = lerp(x0, x1, i / n);
    d += `${i ? "L" : "M"}${fixed(x)} ${fixed(y + offset(x))}`;
  }
  return d;
}

/** 圆角的框，四个角各有各的半径：左上、右上、右下、左下。 */
function shape({ x0, x1, y0, y1, r }) {
  const [a, b, c, d] = r.map((v) => Math.min(v, (y1 - y0) / 2, (x1 - x0) / 2)),
    k = 0.45; // 控制点离角多远：比正圆弧方一点
  const to = (...p) => p.map(fixed).join(" ");
  return (
    `M${to(x0 + a, y0)}H${fixed(x1 - b)}C${to(x1 - b * k, y0, x1, y0 + b * k, x1, y0 + b)}V${fixed(y1 - c)}C${to(x1, y1 - c * k, x1 - c * k, y1, x1 - c, y1)}` +
    `H${fixed(x0 + d)}C${to(x0 + d * k, y1, x0, y1 - d * k, x0, y1 - d)}V${fixed(y0 + a)}C${to(x0, y0 + a * k, x0 + a * k, y0, x0 + a, y0)}Z`
  );
}

/** 已经建了几块，给渐变起不重复的名字。 */
let made = 0;
/** 一块底，上面有字、光标、信号线、发送键和勾。size、h、pad、r、weight 是收成气泡以后的字号、高、边距、圆角、粗细。 */
export function createSlab(
  text,
  { size = BUBBLE.size, h = BUBBLE.h, pad = BUBBLE.pad, r = BUBBLE.r, weight = 600 } = {},
) {
  const id = `slab${++made}`,
    chars = [...text];
  const el = document.createElement("div");
  el.style.cssText = "position:absolute;left:0;top:0;width:1080px;height:1920px";
  // 会动的都在 card 里；trace 留在原地，不跟着飞
  const card = document.createElement("div");
  card.style.cssText =
    "position:absolute;left:0;top:0;width:1080px;height:1920px;transform-origin:0 0";
  const shadow = document.createElement("div");
  shadow.style.cssText = "position:absolute;left:0;top:0";
  // 量字宽用的，看不见；放在 body 上，这一块藏起来时也量得到
  const ruler = document.createElement("div");
  ruler.style.cssText = `position:absolute;left:0;top:0;width:0;height:0;overflow:hidden;visibility:hidden;white-space:pre;font:${weight} 200px "Noto Sans SC",sans-serif`;
  const rulers = chars.map((_, i) => {
    const s = document.createElement("span");
    s.style.cssText = "position:absolute;left:0;top:0";
    s.textContent = chars.slice(0, i + 1).join("");
    ruler.append(s);
    return s;
  });
  const svg = make("svg", { width: 1080, height: 1920, viewBox: "0 0 1080 1920" });
  svg.style.cssText = "position:absolute;left:0;top:0;overflow:visible";
  const trace = svg.cloneNode();
  trace.style.transformOrigin = "0 0";
  const ring = make("circle", { fill: "none", stroke: "#c8e98c" }, trace);
  card.append(shadow, svg);
  el.append(trace, card);
  document.body.append(ruler);

  const defs = make("defs", {}, svg);
  const glowFill = make("radialGradient", { id: `${id}g` }, defs);
  for (const [o, a] of [
    [0, 0.95],
    [0.16, 0.66],
    [0.3, 0.4],
    [0.45, 0.2],
    [0.6, 0.085],
    [0.78, 0.022],
    [1, 0],
  ])
    make("stop", { offset: o, "stop-color": "#c8e98c", "stop-opacity": a }, glowFill);

  const body = make("path", {}, svg);
  const edge = make("path", { fill: "none" }, svg);
  // 信号线：还没走到的一段、走过的一段、头上的点
  const rest = make("path", { fill: "none", "stroke-linecap": "round" }, svg);
  const done = make(
    "path",
    { fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" },
    svg,
  );
  const head = make("circle", {}, svg);
  // 发送键：荡开的一圈、光、圆、箭头、勾
  const ripple = make("circle", { fill: "none", stroke: "#c8e98c" }, svg);
  const glow = make("circle", { fill: `url(#${id}g)` }, svg);
  const disc = make("circle", {}, svg);
  const arrow = make(
    "path",
    {
      d: "M0 11V-11M-10 -1L0 -11L10 -1",
      fill: "none",
      "stroke-width": 4.6,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    },
    svg,
  );
  const tick = make(
    "path",
    {
      d: "M-11.5 .8L-3.6 8.6L11.5 -7.6",
      fill: "none",
      stroke: "#141414",
      "stroke-width": 5.4,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      pathLength: 1,
    },
    svg,
  );
  const words = make(
    "g",
    { "font-family": '"Noto Sans SC", sans-serif', "font-weight": weight, "font-size": 100 },
    svg,
  );
  const glyphs = chars.map((c) => {
    const g = make("text", { fill: "#f7f7f7" }, words);
    g.textContent = c;
    return g;
  });
  const caret = make("rect", { fill: "#f7f7f7", rx: 2.5 }, svg);

  let widths = null;
  /** 每个字右边沿到开头有多远，按 1 像素的字号算。字体到了才记住。 */
  function advances() {
    if (widths) return widths;
    const now = [0, ...rulers.map((s) => s.offsetWidth / 200)];
    if (document.fonts.status === "loaded" && now.at(-1) > 0) widths = now;
    return now;
  }
  /** 收尾的全角标点右边是空的，气泡右边少留一点，看着才居中。 */
  const slack =
    { "。": 0.62, "，": 0.62, "、": 0.62, "！": 0.54, "：": 0.54, "；": 0.54, "？": 0.42 }[
      chars.at(-1)
    ] ?? 0;

  return {
    el,
    chars,
    pad,
    r,
    advances,
    slack,
    /** 气泡停在 (x, y) 时左右上下在哪。话太长就缩小字号，底跟着矮一点。 */
    bubble(x = BUBBLE.x, y = BUBBLE.y) {
      const long = advances().at(-1) - slack,
        fit = Math.min(size, (BUBBLE.widest - pad * 2) / long);
      const w = long * fit + pad * 2,
        tall = fit < size ? h * (0.5 + (0.5 * fit) / size) : h;
      return {
        x0: x - w / 2,
        x1: x + w / 2,
        y0: y - tall / 2,
        y1: y + tall / 2,
        textX: x - w / 2 + pad,
        y,
        size: fit,
      };
    },
    /**
     * 画成 s 说的样子，s 是空的就藏起来。carry 是整块被挪到哪（CSS 的 transform），left 是留在原地的那一圈光的。
     */
    draw(s, { carry = "", left = "none" } = {}) {
      show(el, Boolean(s));
      if (!s) return;
      const { x0, x1, y0, y1, move } = s;
      trace.style.transform = left;
      el.style.opacity = s.opacity ?? 1;
      card.style.transform = move
        ? `${carry}translate(${fixed(move.x + move.cx)}px,${fixed(move.y + move.cy)}px) rotate(${(move.turn ?? 0).toFixed(3)}deg) scale(${(move.s * (move.stretch ?? 1)).toFixed(5)},${(move.s * (move.squash ?? 1)).toFixed(5)}) translate(${fixed(-move.cx)}px,${fixed(-move.cy)}px)`
        : carry || "none";
      const d = shape(s);
      set(body, { d, fill: s.fill, "fill-opacity": 1 });
      set(edge, {
        d,
        stroke: s.edge,
        "stroke-width": s.edgeWidth,
        "stroke-opacity": 1,
      });
      const inset = 4, // 影子的框比底小一圈，角上才不会露出一条亮缝
        round = s.r
          .map((v) => `${fixed(Math.max(Math.min(v, (y1 - y0) / 2) - inset, 0))}px`)
          .join(" ");
      shadow.style.borderRadius = round;
      shadow.style.transform = `translate(${fixed(x0 + inset)}px,${fixed(y0 + inset)}px)`;
      shadow.style.width = `${fixed(Math.max(x1 - x0 - inset * 2, 0))}px`;
      shadow.style.height = `${fixed(Math.max(y1 - y0 - inset * 2, 0))}px`;
      shadow.style.boxShadow = `0 2px 6px rgba(0,0,0,${fixed(0.3 * s.shadow)}),0 22px 60px rgba(0,0,0,${fixed(0.5 * s.shadow)})`;

      const line = s.line;
      show(rest, line);
      show(done, line);
      show(head, line && line.head > 0);
      if (line) {
        const at = clamp(line.at, line.x0, line.x1),
          o = line.opacity ?? 1;
        set(rest, {
          d: linePath(at, line.x1, y0, line.offset),
          stroke: line.rest,
          "stroke-width": line.under ?? 3,
          "stroke-opacity": o,
        });
        set(done, {
          d: linePath(line.x0, at, y0, line.offset),
          stroke: line.tone,
          "stroke-width": line.width ?? 4,
          "stroke-opacity": o,
        });
        set(head, {
          cx: fixed(at),
          cy: fixed(y0 + line.offset(at)),
          r: fixed(line.head),
          fill: line.tone,
          "fill-opacity": o,
        });
      }

      glyphs.forEach((g, i) => {
        const c = s.glyphs[i];
        show(g, c && c.o > 0.001);
        if (c)
          set(g, {
            transform: `translate(${fixed(c.x)} ${fixed(c.y)}) rotate(${fixed(c.turn ?? 0)}) scale(${(c.size / 100).toFixed(5)}) translate(${fixed((-c.w * 100) / 2)} 37.5)`,
            "fill-opacity": c.o.toFixed(3),
          });
      });

      show(caret, s.caret && s.caret.o > 0.001);
      if (s.caret)
        set(caret, {
          x: fixed(s.caret.x),
          y: fixed(s.caret.y - s.caret.h / 2),
          width: 5,
          height: fixed(s.caret.h),
          "fill-opacity": s.caret.o.toFixed(3),
        });

      show(ring, s.ring);
      if (s.ring)
        set(ring, {
          cx: fixed(s.ring.x),
          cy: fixed(s.ring.y),
          r: fixed(s.ring.r),
          "stroke-width": fixed(s.ring.w),
          "stroke-opacity": s.ring.o.toFixed(3),
        });

      const b = s.button;
      for (const e of [glow, disc, arrow, tick, ripple]) show(e, b);
      if (b) {
        set(disc, {
          cx: fixed(b.x),
          cy: fixed(b.y),
          r: fixed(Math.max(b.r, 0)),
          fill: b.fill,
          stroke: b.ring ?? "none",
          "stroke-width": b.ring ? 5 : 0,
          "paint-order": "stroke",
        });
        set(arrow, {
          transform: `translate(${fixed(b.x)} ${fixed(b.y)}) scale(${((b.r / BAR.send) * 1.42).toFixed(4)})`,
          stroke: b.ink,
          "stroke-opacity": clamp(b.arrow).toFixed(3),
        });
        show(glow, b.glow > 0.004);
        set(glow, {
          cx: fixed(b.x),
          cy: fixed(b.y),
          r: fixed(b.glowSize),
          "fill-opacity": clamp(b.glow).toFixed(3),
        });
        show(tick, b.tick > 0.001);
        set(tick, {
          transform: `translate(${fixed(b.x)} ${fixed(b.y)}) scale(${(b.r / 29).toFixed(4)})`,
          "stroke-dasharray": `${clamp(b.tick).toFixed(3)} 2`,
        });
        show(ripple, b.ripple && b.ripple.o > 0.004);
        if (b.ripple)
          set(ripple, {
            cx: fixed(b.x),
            cy: fixed(b.y),
            r: fixed(b.ripple.r),
            "stroke-width": fixed(b.ripple.w),
            "stroke-opacity": b.ripple.o.toFixed(3),
          });
      }
    },
  };
}

/** 条子里的字号：字太长时缩小，装得下。 */
const barSize = (slab) =>
  Math.min(BAR.size, (BAR.sendX - BAR.send - 30 - BAR.x0 - BAR.pad) / slab.advances().at(-1));

/** 条子里第 i 个字的中心。 */
const inBar = (slab, i, size) => {
  const a = slab.advances();
  return BAR.x0 + BAR.pad + ((a[i] + a[i + 1]) / 2) * size;
};

/** 发送键在回车前这么久开始往下压，回车那一刻压到底。 */
const PRESS = 0.05;
/** 条子弹上来的弹簧。 */
const POP = { freq: 3.1, damping: 0.68 };

/** 条子弹上来以前，中心在画面底下这么低的地方。 */
export const BELOW = 2030;

/**
 * 条子在 t 时的样子：pop 弹上来，从 type 起每 step 秒打一个字，enter 按发送键。还没弹上来就没有。
 * hidden 是离弹到位还差几成。
 */
export function typing(slab, { t, pop, type, enter, step }) {
  if (t < pop) return null;
  const n = slab.chars.length,
    size = barSize(slab),
    a = slab.advances(),
    u = t - enter;
  const rise = spring(t - pop, POP),
    open = spring(t - pop - 0.015, { freq: 3.3, damping: 0.74 });
  let bump = 0; // 每敲一个字，条子往下点一下
  for (let i = 0; i < n; i++) bump += kick(t - type - i * step, 48);
  // 发送键压下去多少
  const down =
    smooth((u + PRESS) / PRESS) * (u < 0 ? 1 : 1 - spring(u, { freq: 4.2, damping: 0.42 }));
  const y = lerp(BELOW, BAR.y, rise) + bump * 3.2 + down * 9;
  const h = BAR.h * (1 - 0.1 * down) * (1 + 0.1 * (1 - clamp(rise)));
  const x0 = lerp(250, BAR.x0, open) + down * 7,
    x1 = lerp(750, BAR.x1, open) - down * 7;

  // 光标：一串弹簧，追着刚打出来的字
  let caretAt = 0;
  for (let i = 0; i < n; i++)
    caretAt += (a[i + 1] - a[i]) * spring(t - type - i * step, { freq: 9, damping: 0.72 });
  const left = x0 + BAR.pad,
    caretX = left + caretAt * size + 5;
  // 有字了发送键才亮，和真的输入框一样
  const lit = spring(t - type, { freq: 5, damping: 0.5 });
  const flash = u < -PRESS ? 0 : u < 0 ? 0.35 * smooth((u + PRESS) / PRESS) : 1;
  // 信号线：每敲一个字，从那个字往两边推开一道波
  const ripples = (x) => {
    let v = 0;
    for (let i = 0; i < n; i++) {
      const dt = t - type - i * step;
      if (dt <= 0 || dt > 0.5) continue;
      const far = Math.abs(x - (left + ((a[i] + a[i + 1]) / 2) * size)),
        front = dt * 900;
      v -= 13 * Math.exp(-dt * 11) * Math.exp(-(((far - front) / 46) ** 2)) * Math.min(dt * 90, 1);
    }
    return v;
  };
  return {
    x0,
    x1,
    y0: y - h / 2,
    y1: y + h / 2,
    r: Array(4).fill(BAR.r),
    fill: "#181818",
    edge: "#5a5a5a",
    edgeWidth: 3,
    shadow: 1,
    line: {
      x0: x0 + BAR.r,
      x1: x1 - BAR.r,
      at: lerp(x0 + BAR.r, caretX + 2, smooth((t - pop) / 0.12)),
      rest: "#8a8a8a",
      tone: "#f7f7f7",
      width: 4,
      head: 7.5,
      offset: ripples,
    },
    glyphs: slab.chars.map((_, i) => {
      const dt = t - type - i * step;
      if (dt < 0) return null;
      const land = 1 - spring(dt, { freq: 6.5, damping: 0.62 });
      return {
        x: inBar(slab, i, size) + x0 - BAR.x0,
        y: y - 10 * land,
        size: size * (1 + 0.3 * land),
        w: a[i + 1] - a[i],
        o: 1,
      };
    }),
    caret: { x: caretX, y, h: 86 * (1 - 0.1 * down), o: 1 },
    button: {
      x: BAR.sendX + (x1 - BAR.x1),
      y,
      r: BAR.send * (1 - 0.2 * down) * (0.94 + 0.06 * lit),
      fill: mix(mix("#313131", "#c8e98c", lit), "#f4ffdf", flash * 0.8),
      ink: mix("#ababab", "#141414", lit),
      arrow: 1,
      glow: flash,
      glowSize: 150 + 130 * (1 - Math.exp(-Math.max(u, 0) * 12)),
      tick: 0,
    },
    hidden: 1 - rise,
  };
}

/** 飞上去的弹簧，和底收紧、贴住字的弹簧。 */
const FLY = { freq: 3.4, damping: 0.8 },
  HUG = { freq: 6, damping: 0.9 };
/** 飞的时候往旁边弯多少像素、按速度歪多少度。 */
const BOW = -64,
  LEAN = 6;
/** 荧光点平时多大。 */
const DOT = 12;

/** 气泡角上的荧光：发送键缩成的一个点，一拍一拍地呼吸（AI 在做），check 时弹成一个勾，off 时灭掉。from 是发送键缩之前多大。 */
export function badge({ t, since, check = Infinity, off = Infinity, from = 0 }) {
  const u = t - since,
    after = t - check,
    small = spring(u, { freq: 4.4, damping: 0.85 });
  const pop = spring(after, { freq: 4, damping: 0.46 }),
    flash = from ? Math.exp(-u * 12) : 0;
  const breath =
    smooth((u - 0.3) / 0.8) *
    (1 - clamp(pop)) *
    (0.5 - 0.5 * Math.cos(((t % 0.75) / 0.75) * Math.PI * 2));
  return {
    r: Math.max(
      lerp(lerp(from, DOT, small) + breath * 4, 34, pop) *
        (1 - ease.inBack(clamp((t - off) / 0.12), 2)),
      0.01,
    ),
    fill: mix("#c8e98c", "#f4ffdf", from ? 0.8 * Math.exp(-u * 26) : 0),
    ink: "#141414",
    arrow: from ? 1 - smooth(u / 0.08) : 0,
    ring: `rgba(49,49,49,${fixed(smooth(u / 0.1) * (t < off ? 1 : 0))})`,
    glow: Math.max(flash, 0.5 * kick(after, 14)),
    glowSize: 110 + 170 * Math.exp(-u * 42),
    tick: seg(t, check + 0.035, check + 0.2, ease.outCubic),
    ripple:
      after > 0
        ? {
            r: 34 + 70 * ease.outCubic(clamp(after / 0.5)),
            w: 6 * (1 - clamp(after / 0.5)),
            o: 0.9 * (1 - clamp(after / 0.5)),
          }
        : null,
  };
}

/** 飞了 u 秒时走了几成，和这时有多快（最快的一刻是 1）。 */
const flown = (u) => [
  spring(u, FLY),
  u <= 0 ? 0 : (spring(u + 1e-3, FLY) - spring(u - 1e-3, FLY)) / 2e-3 / 8.6,
];

/**
 * 回车以后：从 from（条子当时的样子）飞到 to（slab.bubble(…) 给的位置），0.2 秒到位。
 * 底一上来就收紧，贴着字走，一路不比条子高；整块按速度歪一点，撞到位时压一下。
 * 发送键缩成一点荧光，粘在右下角跟着飞；它原来的地方留下一圈涟漪。
 * check：什么时候弹出勾；off：荧光点什么时候灭（活被打断了）；seed：漂起来从哪一段开始。
 * lead 是飞了几成。
 */
export function flight(slab, { t, enter, from, to, check = Infinity, off, seed }) {
  const u = t - enter,
    a = slab.advances(),
    n = slab.chars.length;
  const [lead, speed] = flown(u),
    hug = spring(u, HUG),
    p = clamp(hug);
  const arc = BOW * Math.sin(Math.PI * clamp(lead));
  // 字是一整串，不散开
  const first = from.glyphs[0],
    size = lerp(first.size, to.size, lead),
    textX = lerp(first.x - (a[1] / 2) * first.size, to.textX, lead) + arc;
  const y = lerp((from.y0 + from.y1) / 2, to.y, lead),
    h = lerp(from.y1 - from.y0, to.y1 - to.y0, p);
  const x0 = lerp(from.x0, textX - slab.pad, hug),
    x1 = lerp(from.x1, textX + (a[n] - slab.slack) * size + slab.pad, hug);

  // 停下以后还在轻轻地漂
  const calm = smooth((u - 0.3) / 0.8),
    floatY = calm * 3.2 * Math.sin((u + seed) * 2.1),
    turn = calm * 0.22 * Math.sin((u + seed) * 1.7 + 1);
  const nudge = kick(t - check, 22),
    land = kick(u - 0.13, 26);

  const send = from.button,
    stick = 1 - spring(u, { freq: 5, damping: 0.85 });
  const button = {
    ...badge({ t, since: enter, check, off, from: send.r }),
    x: x1 - 4 + (send.x - from.x1 + 4) * stick,
    y: y + h / 2 - 6 + (send.y - from.y1 + 6) * stick,
  };
  return {
    x0,
    x1,
    y0: y - h / 2,
    y1: y + h / 2,
    r: from.r.map((v, k) => lerp(v, k === 2 ? BUBBLE.tail : slab.r, p)),
    fill: mix(from.fill, "#313131", p),
    edge: mix(from.edge, EDGE, p),
    edgeWidth: lerp(3, 2, p),
    shadow: lerp(from.shadow, 0.9, p),
    // 信号线变成荧光绿，一道光从左跑到右，收进气泡里
    line:
      u < 0.3
        ? {
            x0: x0 + slab.r,
            x1: x1 - slab.r,
            at: lerp(x0 + slab.r, x1 - slab.r, ease.outCubic(clamp(u / 0.16))),
            rest: "#c8e98c00",
            tone: "#c8e98c",
            head: 0,
            width: 5,
            opacity: 1 - smooth((u - 0.1) / 0.18),
            offset: () => 0,
          }
        : null,
    glyphs: slab.chars.map((_, i) => ({
      x: textX + ((a[i] + a[i + 1]) / 2) * size,
      y,
      size,
      w: a[i + 1] - a[i],
      o: 1,
    })),
    caret: {
      x: textX + a[n] * size + 5,
      y,
      h: from.caret.h * (1 - 0.3 * p),
      o: 1 - smooth(u / 0.05),
    },
    button,
    // 按下去的那一下，光留在原地荡开，0.12 秒就熄，不留一个空圈
    ring:
      u < 0.12
        ? {
            x: send.x,
            y: send.y,
            r: 44 + 120 * ease.outCubic(u / 0.26),
            w: 12 * (1 - u / 0.26) ** 1.4,
            o: 0.95 * Math.exp(-u * 8) * (1 - u / 0.12),
          }
        : null,
    move: {
      x: 0,
      y: floatY - nudge * 5,
      cx: (x0 + x1) / 2,
      cy: y,
      s: 1 + nudge * 0.035,
      squash: 1 - 0.09 * land,
      stretch: 1 + 0.045 * land,
      turn: turn - LEAN * speed,
    },
    lead,
  };
}

/** 不从条子来的气泡：直接就在 to 那里。怎么出场由 move 说，button 是角上的荧光点。 */
export function resting(slab, to, move, button) {
  const a = slab.advances();
  return {
    x0: to.x0,
    x1: to.x1,
    y0: to.y0,
    y1: to.y1,
    r: [slab.r, slab.r, BUBBLE.tail, slab.r],
    fill: "#313131",
    edge: EDGE,
    edgeWidth: 2,
    shadow: 0.9,
    glyphs: slab.chars.map((_, i) => ({
      x: to.textX + ((a[i] + a[i + 1]) / 2) * to.size,
      y: to.y,
      size: to.size,
      w: a[i + 1] - a[i],
      o: 1,
    })),
    button: { x: to.x1 - 4, y: to.y1 - 6, ...button },
    move: { cx: (to.x0 + to.x1) / 2, cy: to.y, ...move },
  };
}
