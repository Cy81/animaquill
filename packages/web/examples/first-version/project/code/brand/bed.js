// 定版的底：时间轴的轨道，横着流；每一记跟着字往上顶一段，亮一圈，片段被敲亮。字后面压得很暗。
import { BEAT } from "../beat.js";
import { clamp, ease, lerp, random, seg, smoother, spring } from "../motion.js";
import { sheet, stops, svg, upright } from "./dom.js";
import { HERO } from "./mark.js";
import { GREEN } from "./text.js";
import {
  ASK_AT,
  ASK_NUDGE,
  BRAND_HOLD,
  CARET_AT,
  FREE_AT,
  FREE_NUDGE,
  NAME_AT,
  POSTER_AT,
  bump,
  shove,
} from "./times.js";

/** 底往四面多铺一截：镜头推近、震动都不露边。 */
const AREA = { x: -240, y: -250, width: 1560, height: 2420 };
/** 一圈轨道多长：比看得见的宽，接得上。 */
const LOOP = 2600;
/** 两条轨道之间空多少。 */
const GAP = 9;
/** 每一记底往上走多少：比字慢，所以在后面。 */
const RISE = 230;
/** 一组轨道和真的时间轴一样：字、画面、音乐、音效，各有各的高；empty 是空着的地方占几成。 */
const KINDS = [
  { kind: "text", height: 28, empty: 0.5, opacity: 0.7 },
  { kind: "picture", height: 74, empty: 0.1, opacity: 0.75 },
  { kind: "music", height: 44, empty: 0, opacity: 0.4 },
  { kind: "sfx", height: 34, empty: 0.55, opacity: 0.4 },
];
/** 底上亮一圈：[时刻, 从哪一行亮起, 多亮]。 */
const RINGS = [
  [0, 640, 0.2],
  [NAME_AT, 900, 0.16],
  [ASK_AT, 760, 0.22],
  [ASK_NUDGE, 760, 0.12],
  [FREE_AT, 700, 0.22],
  [FREE_NUDGE, 760, 0.12],
  [POSTER_AT, 850, 0.26],
  [CARET_AT, 1140, 0.12],
];
/** 片段被敲亮：[时刻, 字的中心高, 多亮]。 */
const STRIKES = [
  [0, 640, 1],
  [NAME_AT, 860, 0.9],
  [ASK_AT, 740, 1],
  [ASK_NUDGE, 740, 0.4],
  [FREE_AT, 760, 1],
  [FREE_NUDGE, 760, 0.4],
  [POSTER_AT, 720, 1],
];
/** 换一屏的那几记。 */
const TURNS = [NAME_AT, ASK_AT, FREE_AT, POSTER_AT];
/** 每一拍。 */
const BEATS = Array.from({ length: 8 }, (_, k) => k * BEAT);

/** 底往上走了多少。 */
const climb = (t) =>
  60 * shove(t, NAME_AT) + RISE * (shove(t, ASK_AT) + shove(t, FREE_AT)) + 14 * t;
/** 到最后一共走多少。 */
const FULL = climb(BRAND_HOLD);

/** 高 y 的那一行这一刻多亮了几分。 */
const lightAt = (y, t) =>
  RINGS.reduce((sum, [at, from, much]) => {
    const late = t - at - Math.max(Math.abs(y - from) - 380, 0) / 2600;
    return late > 0 ? sum + much * (1 - Math.exp(-late * 40)) * Math.exp(-late * 7) : sum;
  }, 0);
/** x, y 那里的片段被敲得多亮。越远越晚，0.25 秒内暗回去。 */
const struck = (x, y, t) => {
  const sum = STRIKES.reduce((all, [at, from, much]) => {
    const late = t - at + 0.03 - Math.hypot(x - 540, y - from) / 17000;
    return late > 0 && late < 0.6
      ? all + much * (1 - Math.exp(-late * 90)) * Math.exp(-late * 13)
      : all;
  }, 0);
  return 0.46 * (1 - Math.exp(-2.4 * sum));
};

/** 所有的轨道。每条是一组 SVG，记着自己在哪、有哪些片段。 */
function createLanes() {
  const rand = random(23),
    lanes = [];
  for (let y = -260 - FULL, k = 0; y < 2180; k++) {
    const { kind, height, empty, opacity } = KINDS[k % KINDS.length],
      base = 0.055 + rand() * 0.035;
    let body = `M-240 ${(height + GAP / 2).toFixed(1)}h0`,
      detail = "";
    const clips = [];
    for (let x = 0; x < LOOP - 90;) {
      const long =
        kind === "music" ? 700 + rand() * 700 : 90 + rand() ** 2 * (kind === "sfx" ? 220 : 460);
      const width = Math.min(long, LOOP - x - 6);
      if (rand() > empty) {
        clips.push({ x, width });
        const bits = details(kind, width, height, rand);
        for (const at of [x, x - LOOP]) {
          body += `M${(at + 6).toFixed(1)} 0h${(width - 12).toFixed(1)}q6 0 6 6v${height - 12}q0 6 -6 6h${(12 - width).toFixed(1)}q-6 0 -6 -6v${12 - height}q0 -6 6 -6z`;
          for (const [left, top, wide, tall] of bits)
            detail += `M${(at + left).toFixed(1)} ${top.toFixed(1)}h${wide.toFixed(1)}v${tall.toFixed(1)}h${(-wide).toFixed(1)}z`;
        }
      }
      x += width + 6;
    }
    const group = svg("g", {}, svg("path", { d: body, fill: "#fff", "fill-opacity": opacity }));
    if (detail) group.append(svg("path", { d: detail, fill: "#fff", "fill-opacity": 0.9 }));
    lanes.push({
      group,
      clips,
      y,
      middle: height / 2,
      base,
      from: rand() * LOOP,
      near: 0.8 + 0.4 * ((y + 900) / 3000),
    });
    y += height + GAP;
  }
  return lanes;
}
/** 片段上的细处：画面有名字条和一格一格的缩略图，声音有波形。每样是 [左, 上, 宽, 高]。 */
function details(kind, width, height, rand) {
  const bits = [];
  if (kind === "picture") {
    bits.push([0, 0, width, 18]);
    for (let x = 48; x < width - 12; x += 48) bits.push([x, 18, 2, height - 18]);
  }
  if (kind === "music" || kind === "sfx")
    for (let x = 8; x < width - 8; x += 7) {
      const fade = kind === "sfx" ? Math.exp((-x / width) * 2.4) : 1,
        tall = (height - 12) * fade * (0.25 + 0.75 * rand());
      bits.push([x, (height - tall) / 2, 3, tall]);
    }
  return bits;
}
/** 会被敲亮的片段：荧光绿为主，夹几块紫和暖白。 */
function createSparks(lanes) {
  const rand = random(71),
    sparks = [];
  for (const lane of lanes)
    for (const { x, width } of lane.clips) {
      const pick = rand();
      if (width < 60 || pick > 0.5) continue;
      const el = svg("rect", {
        y: 0,
        width: (width - 1).toFixed(1),
        height: lane.middle * 2,
        rx: 6,
        fill: pick < 0.36 ? GREEN : pick < 0.43 ? "#a08cff" : "#fff1d6",
        visibility: "hidden",
      });
      sparks.push({ el, lane, x, width, much: 0.6 + 0.4 * rand(), on: false });
    }
  return sparks;
}
/** 播放头：只陪着标出场，字来了就让开。标的上面、下面各一段，fade 是从哪里开始看得见，到哪里全实。 */
function createPlayhead(id) {
  const ends = [
    { top: -250, bottom: 392, fade: [392, 132] },
    { top: 1376, bottom: 2170, fade: [1376, 1636] },
  ];
  return ends.map(({ top, bottom, fade }, k) => {
    const paint = svg(
      "linearGradient",
      {
        id: `${id}-head${k}`,
        gradientUnits: "userSpaceOnUse",
        x1: 0,
        y1: fade[0],
        x2: 0,
        y2: fade[1],
      },
      svg("stop", { offset: 0, "stop-color": "#ff6a45", "stop-opacity": 0 }),
      svg("stop", { offset: 1, "stop-color": "#ff6a45" }),
    );
    const line = svg("rect", {
      x: HERO.x - 1.5,
      y: top,
      width: 3,
      height: bottom - top,
      fill: `url(#${id}-head${k})`,
    });
    return { paint, line };
  });
}

/** id 是这一份定版的名字，渐变和遮罩的编号都跟着它。 */
export function createBed(id) {
  const lanes = createLanes(),
    sparks = createSparks(lanes),
    playhead = createPlayhead(id);
  const mask = (name) =>
    svg(
      "mask",
      { id: `${id}-${name}`, maskUnits: "userSpaceOnUse", ...AREA },
      svg("rect", { ...AREA, fill: `url(#${id}-${name}-fade)` }),
    );
  /** 轨道只在上下露出来，中间让给字。 */
  const lanesFade = [
    [0, 0.6],
    [120, 0.9],
    [240, 0.42],
    [420, 0],
    [1340, 0],
    [1500, 0.5],
    [1720, 0.75],
    [1920, 0.5],
  ];
  /** 敲亮的片段在字后面留一点点。 */
  const sparksFade = [
    [0, 0.85],
    [170, 0.7],
    [330, 0.2],
    [450, 0.08],
    [1040, 0.08],
    [1200, 0.6],
    [1340, 1],
    [1920, 0.9],
  ];
  /** 标背后的一片白光。 */
  const glowFade = [
    [0, 0.11],
    [0.35, 0.055],
    [0.7, 0.014],
    [1, 0],
  ];
  /** 字后面的一束绿光，跟着拍子呼吸。 */
  const breathFade = [
    [0, 1],
    [0.2, 0.82],
    [0.45, 0.4],
    [0.7, 0.12],
    [0.88, 0.02],
    [1, 0],
  ];
  const laneGroup = svg("g", { mask: `url(#${id}-lanes)` }, ...lanes.map((lane) => lane.group)),
    sparkGroup = svg("g", { mask: `url(#${id}-sparks)` }, ...sparks.map((spark) => spark.el)),
    glow = svg("circle", { cx: HERO.x, cy: HERO.y, r: 640, fill: `url(#${id}-glow)` }),
    breath = svg("ellipse", { rx: 860, ry: 620, fill: `url(#${id}-breath)` });
  const el = sheet(
    svg(
      "defs",
      {},
      upright(`${id}-lanes-fade`, lanesFade),
      upright(`${id}-sparks-fade`, sparksFade),
      svg("radialGradient", { id: `${id}-glow` }, ...stops(glowFade)),
      svg("radialGradient", { id: `${id}-breath` }, ...stops(breathFade, GREEN)),
      mask("lanes"),
      mask("sparks"),
      ...playhead.map((each) => each.paint),
    ),
    laneGroup,
    sparkGroup,
    ...playhead.map((each) => each.line),
    glow,
    breath,
  );

  return {
    el,
    /** t 是强拍起几秒；moved 是标被人挪开了多少，它背后的光跟着去。 */
    draw(t, moved) {
      const wind =
        t +
        5 * (1 - Math.exp(-3.4 * Math.max(t, 0))) +
        TURNS.reduce((sum, at) => sum + 1.1 * calm(t - at + 0.06), 0) +
        3 * shove(t, POSTER_AT);
      const drop = FULL - climb(t);
      /** 离起点 start 的东西流到了哪里，一圈一圈地转。 */
      const flow = (start, near) => (((start - 210 * near * wind) % LOOP) + LOOP) % LOOP;
      for (const { group, y, middle, base, from, near } of lanes) {
        const now = y + drop,
          seen = now < 2180 && now > -340;
        group.setAttribute("visibility", seen ? "visible" : "hidden");
        if (!seen) continue;
        const x = flow(from, near);
        group.setAttribute("transform", `translate(${x.toFixed(2)} ${now.toFixed(2)})`);
        group.setAttribute("opacity", (base + lightAt(now + middle, t)).toFixed(4));
      }
      for (const spark of sparks) {
        const { el: rect, lane, x, width, much } = spark,
          y = lane.y + drop,
          left = flow(x + lane.from + 600, lane.near) - 600,
          away = y > 1950 || y < -90 || left > 1100 || left + width < -20,
          bright = away ? 0 : much * struck(clamp(540, left, left + width), y + lane.middle, t),
          on = bright >= 0.004;
        if (spark.on !== on) {
          spark.on = on;
          rect.setAttribute("visibility", on ? "visible" : "hidden");
        }
        if (!on) continue;
        rect.setAttribute("transform", `translate(${left.toFixed(2)} ${y.toFixed(2)})`);
        rect.setAttribute("opacity", bright.toFixed(4));
      }
      laneGroup.setAttribute("opacity", (seg(t, -0.02, 0.14, ease.outCubic) * 0.65).toFixed(4));
      const head = seg(t, 0.05, 0.4, ease.outCubic) * (1 - seg(t, 0.56, 0.74, smoother));
      for (const { line } of playhead) line.setAttribute("opacity", (0.8 * head).toFixed(4));

      const say = shove(t, ASK_AT),
        poster = shove(t, POSTER_AT);
      glow.setAttribute("cx", (lerp(HERO.x, 400, poster) + moved[0]).toFixed(1));
      glow.setAttribute("cy", (HERO.y + 60 * say - 100 * poster + moved[1]).toFixed(1));
      const kick = TURNS.reduce((sum, at) => sum + bump(t - at + 0.02, 0.06), 0);
      glow.setAttribute(
        "opacity",
        (seg(t, -0.05, 0.2, ease.outCubic) * (0.65 + 0.3 * kick)).toFixed(4),
      );
      breath.setAttribute("cx", lerp(HERO.x, 460, poster).toFixed(1));
      breath.setAttribute("cy", (HERO.y + 90 * say - 40 * poster).toFixed(1));
      const beat = BEATS.reduce((sum, at) => sum + bump(t - at + 0.02, 0.05), 0);
      breath.setAttribute(
        "opacity",
        (seg(t, 0.05, 0.4, smoother) * (0.08 + 0.1 * beat)).toFixed(4),
      );
    },
  };
}
/** 换屏时那一阵风：慢慢推到头，不回弹。 */
const calm = (since) => spring(since, { freq: 1.1, damping: 1 });
