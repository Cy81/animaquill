// 会动的时间轴：片段能切、能补、能变速、能复制，“人”能在上面跑。样子和颜色照软件的深色主题。
//   const tl = createTimeline({ zoom: 3.4 });  // 比真界面大几倍
//   const run = tl.clip({ kind: "scene", name: "跑", film: thumbs("#2f5bff", [run(0), run(0.5)]) });
//   frame((t) => { tl.view({ from: 0, px: 200, left: 0 }); run.set({ from: 1, to: 3, y: 1200 }); tl.ruler.set({ y: 900 }); tl.playhead.set({ at: t, top: 940, bottom: 1500 }); });
import { clamp } from "./motion.js";
import { REN_TALL, renPath } from "./ren.js";

/** 七种片段的颜色：名字条、底、波形。 */
const KINDS = {
  video: ["#3e5e79", "#273643", "#89beeb"],
  scene: ["#6d5f86", "#38323f", "#c4b1ea"],
  image: ["#225151", "#1d3434", "#71c9c8"],
  text: ["#5a5a5a", "#3c3c3c", "#d6d6d6"],
  voice: ["#845a43", "#443228", "#eab091"],
  music: ["#764e5e", "#3b2a31", "#e4a1ba"],
  sfx: ["#6f6236", "#3c3623", "#d0bc7e"],
};
/** 名字前面的小记号，从软件里抄的，画在 24×24 的格子里。 */
const GLYPHS = {
  video: "M4 4h16v16H4zM8 4v16M16 4v16M4 9h4M4 15h4M16 9h4M16 15h4",
  scene: "M8 7l-5 5 5 5M16 7l5 5-5 5M13.500 5l-3 14",
  image: "M3 5h18v14H3zM4 17l5-5 4 4 3-3 4 4M15.500 9.500h.01",
  text: "M5 6h14M12 6v13",
  voice: "M3 10v4M7.500 7v10M12 4v16M16.500 8v8M21 10.500v3",
  music: "M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0M20 16a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  sfx: "M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0M20 16a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  frozen:
    "M12 2v20M3.300 7l17.400 10M20.700 7L3.300 17M9 4l3 3 3-3M9 20l3-3 3 3M4 11l4-1.700L7.300 5M20 13l-4 1.700.700 4.300M20 11l-4-1.700.700-4.300M4 13l4 1.700L7.300 19",
};

const CSS = `
.tl { position:absolute; left:0; top:0; width:0; height:0; }
.tl-clip { position:absolute; left:0; top:0; overflow:hidden; transform-origin:0 0; }
.tl-clip .bar { position:absolute; left:0; right:0; top:0; display:flex; align-items:center; overflow:hidden; white-space:nowrap; color:#f7f7f7; font-family:var(--sans); font-weight:600; }
.tl-clip .bar svg { flex:none; fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; stroke-linejoin:round; opacity:.85; }
.tl-clip .bed { position:absolute; left:0; right:0; bottom:0; background-repeat:repeat-x; }
.tl-clip .line { position:absolute; left:0; right:0; background:#fff; box-shadow:0 1px 2px #0008; }
.tl-clip .edge { position:absolute; inset:0; }
.tl-ruler { position:absolute; left:0; top:0; width:1080px; background:#252525; }
.tl-ruler svg { position:absolute; left:0; top:0; overflow:visible; font-family:var(--num); }
.tl-head { position:absolute; left:0; top:0; width:0; height:0; }
.tl-head i { position:absolute; background:#ff6a45; box-shadow:0 0 0 2px #000a; }
.tl-head svg { position:absolute; overflow:visible; }
`;
let styled = false;
const make = (cls, html = "") =>
  Object.assign(document.createElement("div"), { className: cls, innerHTML: html });

/** 时间码，和软件一样写成 分:秒/帧。 */
export const timecode = (seconds, fps = 60) => {
  const frames = Math.round(Math.max(0, seconds) * fps),
    s = Math.floor(frames / fps);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}/${String(frames % fps).padStart(2, "0")}`;
};

/**
 * 片段里的一格一格画面：底色上站着“人”，每个姿势一格，接着重复。ground 是地面的颜色。
 * 给回 clip 的 film：{ src, ratio }，ratio 是整条的宽是高的几倍。
 */
export function thumbs(
  bg,
  poses,
  { ground = "#0003", fill = "#f7f7f7", w = 80, h = 100, extra = "" } = {},
) {
  const k = (h * 0.6) / REN_TALL,
    cells = poses
      .map(
        (pose, i) =>
          `<g transform="translate(${i * w} 0)"><rect width="${w}" height="${h}" fill="${bg}"/><rect y="${h * 0.84}" width="${w}" height="${h * 0.16}" fill="${ground}"/>${extra}<path transform="translate(${w / 2} ${h * 0.86}) scale(${k} ${-k})" d="${renPath(pose)}" fill="${fill}"/><path d="M${w - 0.4} 0v${h}" stroke="#0005" stroke-width=".8"/></g>`,
      )
      .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${poses.length * w}" height="${h}" viewBox="0 0 ${poses.length * w} ${h}">${cells}</svg>`;
  return {
    src: `url("data:image/svg+xml,${encodeURIComponent(svg)}")`,
    ratio: (poses.length * w) / h,
  };
}
/** 一条波形的形状：loud(第几秒) 给 0 到 1。from、to 是片段放的那一段，w、h 是像素。 */
export function wave(loud, from, to, w, h, step = 6) {
  const mid = h / 2;
  let up = "",
    down = "";
  for (let x = 0; x <= w; x += step) {
    const v = clamp(loud(from + ((to - from) * x) / w)) * mid * 0.94 + 1;
    up += `${x ? "L" : "M"}${x.toFixed(1)} ${(mid - v).toFixed(1)}`;
    down = `L${x.toFixed(1)} ${(mid + v).toFixed(1)}${down}`;
  }
  return up && `${up}${down}Z`; // 片段还没露出来时宽是负的，什么都不画
}

export function createTimeline({ zoom = 3.4 } = {}) {
  if (!styled) {
    styled = true;
    document.head.append(Object.assign(document.createElement("style"), { textContent: CSS }));
  }
  const el = make("tl");
  const now = { from: 0, px: 200, left: 0 };
  const xOf = (seconds) => now.left + (seconds - now.from) * now.px;

  /** 一个片段。kind 决定颜色；film 是里面的画面（thumbs 给的）；loud 是波形；line 写 true 有一条音量线。 */
  const clip = ({ kind = "scene", name = "", film, loud, line = false, glyph = kind } = {}) => {
    const [bar, bed, ink] = KINDS[kind],
      size = 14 * zoom,
      box = make(
        "tl-clip",
        `<div class="bed"></div><div class="bar"><svg viewBox="0 0 24 24"><path d="${GLYPHS[glyph]}"/></svg><span></span></div><div class="line"></div><div class="edge"></div>`,
      );
    const [bedEl, barEl, lineEl, edge] = box.children,
      [icon, label] = barEl.children;
    box.style.borderRadius = `${2 * zoom}px`;
    bedEl.style.top = `${size}px`;
    bedEl.style.backgroundColor = bed;
    barEl.style.cssText = `height:${size}px;background:${bar};font-size:${9.6 * zoom}px;padding-left:${5 * zoom}px;gap:${4 * zoom}px`;
    icon.style.cssText = `width:${9.5 * zoom}px;height:${9.5 * zoom}px`;
    label.textContent = name;
    lineEl.style.display = line ? "" : "none";
    if (kind === "text") barEl.style.bottom = 0;
    if (film) bedEl.style.backgroundImage = film.src;
    let svg;
    if (loud) {
      bedEl.innerHTML = `<svg style="position:absolute;left:0;top:0;overflow:visible"><path fill="${ink}"/></svg>`;
      svg = bedEl.firstChild.firstChild;
    }
    let drawn = "";
    const one = {
      el: box,
      bar: barEl,
      bed: bedEl,
      /** 改名字。 */
      name: (text) => {
        if (label.textContent !== text) label.textContent = text;
      },
      /**
       * from、to 是它在时间轴上的第几秒到第几秒（或者直接给 x、w 像素）；y 是上边，h 是高。
       * picked 选中（白框）；ai 是 AI 刚改的（荧光绿框）；dim 变暗；lift 拿起来（有影子）；
       * rot 歪几度，绕 origin 转；stretch 横着拉几倍（变速时画面跟着变形）；slide 里面的画面挪多少像素；
       * level 音量线的高低 0–1；part 是波形放的那一段 [从, 到]。
       */
      set({
        from,
        to,
        x = xOf(from),
        w = (to - from) * now.px,
        y,
        h = 40 * zoom,
        picked = 0,
        ai = 0,
        dim = 0,
        lift = 0,
        rot = 0,
        sx = 1,
        sy = 1,
        origin = "50% 50%",
        slide = 0,
        level = 0.6,
        part,
        alpha = 1,
        bright = 0,
      }) {
        const seen = w > 0.5 && alpha > 0.003 && x < 1400 && x + w > -400;
        box.style.display = seen ? "" : "none";
        if (!seen) return one;
        const gap = Math.min(1.2 * zoom, w * 0.2);
        box.style.width = `${(w - gap).toFixed(2)}px`;
        box.style.height = `${h.toFixed(2)}px`;
        box.style.transformOrigin = origin;
        box.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) rotate(${rot.toFixed(3)}deg) scale(${sx.toFixed(4)},${sy.toFixed(4)})`;
        box.style.opacity = alpha;
        box.style.filter =
          dim > 0.004 || bright > 0.004
            ? `brightness(${(1 - dim * 0.62 + bright * 1.4).toFixed(3)})`
            : "";
        box.style.boxShadow =
          lift > 0.004 ? `0 ${(26 * lift).toFixed(1)}px ${(50 * lift).toFixed(1)}px #000a` : "";
        const color = ai > 0.004 ? "#c8e98c" : "#f7f7f7",
          k = Math.max(picked, ai);
        edge.style.boxShadow =
          k > 0.004
            ? `inset 0 0 0 ${(1.6 * zoom * k).toFixed(2)}px ${color}, inset 0 0 0 ${(2.4 * zoom * k).toFixed(2)}px #0009`
            : `inset 0 0 0 1px #0004`;
        edge.style.borderRadius = `${2 * zoom}px`;
        if (kind === "text") barEl.style.height = `${h}px`;
        icon.style.display = w < 24 * zoom ? "none" : "";
        const tall = h - size;
        if (film) {
          bedEl.style.backgroundSize = `${(tall * film.ratio).toFixed(2)}px 100%`;
          bedEl.style.backgroundPositionX = `${slide.toFixed(2)}px`;
        }
        if (svg) {
          const [a, b] = part ?? [from ?? 0, to ?? w / now.px],
            key = `${a.toFixed(3)},${b.toFixed(3)},${w.toFixed(1)},${tall.toFixed(1)}`;
          if (key !== drawn) svg.setAttribute("d", wave(loud, a, b, w, tall));
          drawn = key;
        }
        if (line) {
          lineEl.style.height = `${(1.1 * zoom).toFixed(2)}px`;
          lineEl.style.top = `${(size + tall * (1 - level) - 0.5 * zoom).toFixed(2)}px`;
        }
        return one;
      },
    };
    el.append(box);
    return one;
  };

  /** 时间尺。y 是上边。 */
  const rulerEl = make(
    "tl-ruler",
    `<svg width="1080" height="${23 * zoom}"><path stroke="#707070" fill="none"/><g fill="#ababab"></g></svg>`,
  );
  rulerEl.style.height = `${23 * zoom}px`;
  rulerEl.style.borderBottom = `${zoom}px solid #171717`;
  const [ticks, numbers] = rulerEl.firstChild.children;
  ticks.setAttribute("stroke-width", zoom * 0.9);
  const ruler = {
    el: rulerEl,
    set({ y, alpha = 1 }) {
      rulerEl.style.transform = `translate(0,${y}px)`;
      rulerEl.style.opacity = alpha;
      const long = [0.5, 1, 2, 5, 10, 20, 30, 60].find((s) => s * now.px >= 74 * zoom) ?? 120,
        parts = 10,
        tall = 23 * zoom;
      let d = "",
        text = "";
      const first = Math.floor((now.from - now.left / now.px) / long) * parts;
      for (let i = first; xOf((i * long) / parts) < 1120; i++) {
        if (i < 0) continue;
        const s = (i * long) / parts,
          x = xOf(s),
          big = i % parts === 0;
        d += `M${x.toFixed(1)} ${tall}v${big ? -9 * zoom : -4 * zoom}`;
        if (big)
          text += `<text x="${(x + 3 * zoom).toFixed(1)}" y="${11 * zoom}" font-size="${10 * zoom}">${timecode(s)}</text>`;
      }
      ticks.setAttribute("d", d);
      numbers.innerHTML = text;
    },
  };

  /** 播放头。at 是第几秒（或直接给 x），top 是尖角的上边，bottom 是线到哪。 */
  const headEl = make(
    "tl-head",
    `<i></i><svg width="${11 * zoom}" height="${11 * zoom}" viewBox="0 0 22 22"><path d="M1 0h20v13L11 22 1 13z" fill="#ff6a45" stroke="#000a" stroke-width="1.500"/></svg>`,
  );
  const [stick, cap] = headEl.children;
  const playhead = {
    el: headEl,
    set({ at, x = xOf(at), top, bottom, alpha = 1, glow = 0, bend = 0 }) {
      headEl.style.transform = `translate(${x.toFixed(2)}px,0) skewX(${bend.toFixed(3)}deg)`;
      headEl.style.transformOrigin = `0 ${bottom}px`;
      headEl.style.opacity = alpha;
      stick.style.cssText = `left:${(-0.75 * zoom).toFixed(2)}px;top:${top + 5 * zoom}px;width:${(1.5 * zoom).toFixed(2)}px;height:${bottom - top - 5 * zoom}px${glow > 0 ? `;box-shadow:0 0 ${30 * glow}px ${8 * glow}px #ff6a4599` : ""}`;
      cap.style.cssText = `left:${-5.5 * zoom}px;top:${top}px`;
    },
  };

  /** 一条轨道的底。 */
  const lane = () => {
    const box = make("");
    box.style.cssText = `position:absolute;left:0;top:0;width:1080px;background:#202020;border-bottom:${zoom}px solid #171717`;
    el.prepend(box);
    return {
      el: box,
      set({ y, h = 44 * zoom, alpha = 1 }) {
        box.style.transform = `translate(0,${y}px)`;
        box.style.height = `${h}px`;
        box.style.opacity = alpha;
      },
    };
  };

  /** 两个片段中间的转场：半透明的黑块，一道斜线，写着名字。 */
  const transition = (name = "") => {
    const box = make(
      "",
      `<svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" style="position:absolute;inset:0"><path d="M0 100L100 0" stroke="#fff" stroke-width="1.500" vector-effect="non-scaling-stroke"/></svg><b></b>`,
    );
    box.style.cssText = `position:absolute;left:0;top:0;background:#000000a6;border:${0.6 * zoom}px solid #ffffff80;color:#fff;overflow:hidden;font:600 ${9.6 * zoom}px/${15 * zoom}px var(--sans)`;
    const label = box.lastChild;
    label.style.cssText = `position:absolute;left:0;right:0;top:0;text-align:center;white-space:nowrap;background:#000c`;
    label.textContent = name;
    el.append(box);
    return {
      el: box,
      /** at 是接缝在第几秒，length 是转场多长。 */
      set({
        at,
        length,
        x = xOf(at - length / 2),
        w = length * now.px,
        y,
        h = 40 * zoom,
        alpha = 1,
        scale = 1,
        picked = 0,
      }) {
        box.style.display = alpha > 0.003 ? "" : "none";
        box.style.opacity = alpha;
        box.style.width = `${w}px`;
        box.style.height = `${h}px`;
        box.style.transform = `translate(${x}px,${y}px) scale(${scale})`;
        box.style.borderColor = picked > 0.5 ? "#f7f7f7" : "#ffffff80";
      },
    };
  };
  el.append(rulerEl, headEl);
  headEl.style.zIndex = 5;
  rulerEl.style.zIndex = 4;
  return {
    el,
    zoom,
    /** 从第几秒看起、一秒多少像素、那一秒落在屏幕的哪个 x。 */
    view: (next) => Object.assign(now, next),
    x: xOf,
    clip,
    lane,
    ruler,
    playhead,
    transition,
  };
}
