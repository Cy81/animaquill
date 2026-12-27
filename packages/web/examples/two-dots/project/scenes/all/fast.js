// 越来越快那一段：十六样，一样 0.2 秒。下半屏是一长列真界面，一样往上滚一格；上半屏同时换一间房、换一身样子。
// 每一样：name 功能名（照 names.js 里的），piece 哪一块界面，show 画面怎么演，knob 界面上怎么动。
// show(u) 给回 { ren, suit, filter }；u 是这一样自己的第几秒。
import { clamp, ease, lerp, noise, seg, spring } from "../../code/motion.js";
import { air, createRen, crouch, mix, proud, run, sit, splat, STAND } from "../../code/ren.js";
import { createTimeline, wave } from "../../code/timeline.js";
import { piece } from "../../code/ui.js";
import { box } from "./eight.js";
import { circle, ground, noiseTile, rays, set, sheet, show, wall } from "./draw.js";
import { TOOLS } from "./names.js";
import { clinic, game, lamp } from "./rooms.js";
import { bath, film, greenRoom } from "./rooms2.js";
import { COUNT, EXPORT, FAST } from "./times.js";

const WIDE = 1024; // 一块界面摆多宽
const slide = (p, name, at, words) => {
  const knob = p.find(`[role=slider][aria-label="${name}"] [class*=sliderKnob]`),
    input = p.find(`input[role=spinbutton][aria-label="${name}"]`);
  knob.style.left = `${(at * 100).toFixed(1)}%`;
  if (input && words !== undefined) input.value = words;
};
const tick = (p, on) => (p.find("input[type=checkbox]").checked = on);
/** 一上来 0.08 秒里从 0 到 1。 */
const quick = (u, long = 0.09) => ease.outCubic(clamp(u / long));
/** 被界面推上来的那一下：先压扁再弹起。 */
const pop = (u) => {
  const s = spring(u, { freq: 5, damping: 0.42 });
  return { sy: lerp(0.82, 1, s), sx: lerp(1.12, 1, s), pivot: 0 };
};
/* 数到 52 的那一列名字：先是刚才八样，再是这十六样，中间插进别的真功能（names.js 里的），最后一个是“导出”。 */
const DONE = ["切割", "变速", "倒放", "自动关键帧", "推移", "色温", "混音器", "字幕"];
const countAt = (p) => 9 + (COUNT.to - 9) * clamp(p) ** 1.25;
export function nameList(names) {
  const list = [...DONE],
    more = TOOLS.filter((one) => !DONE.includes(one) && !names.includes(one));
  names.forEach((one, i) => {
    while (list.length < Math.round(countAt(i / names.length)) - 1) list.push(more.shift());
    list.push(one);
  });
  while (list.length < COUNT.to) list.push(more.shift());
  return list;
}
/**
 * 第 t 秒：编号（number）是这一样在名单里第几个，和大字一起换；near 是名单滚到第几行（带小数），换之前就飞快往下滚，正好滚到。
 * 最后一样演完，一路滚到 52，定格在“导出”。
 */
export function countUp(list, names) {
  const stops = [...names.map((one) => list.indexOf(one) + 1), COUNT.to];
  return (t) => {
    const i = Math.min(FAST.count - 1, Math.floor(t / FAST.long + 1e-6)),
      u = t - i * FAST.long,
      end = i === FAST.count - 1 ? EXPORT : FAST.long;
    return {
      number: u < end - 1e-6 ? stops[i] : stops[i + 1],
      near: lerp(stops[i], stops[i + 1], ease.inOutQuad(clamp((u - end + 0.07) / 0.07))),
    };
  };
}
const HERE = { x: 640, y: 1036, h: 490 };

/* 像素化的滤镜：每一格取一个点，涨满整格。 */
const PIX = 30;
document.body.insertAdjacentHTML(
  "beforeend",
  `<svg width="0" height="0" style="position:absolute"><filter id="all-pix" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feFlood x="${PIX / 2}" y="${PIX / 2}" width="1" height="1"/><feComposite width="${PIX}" height="${PIX}"/><feTile result="dots"/><feComposite in="SourceGraphic" in2="dots" operator="in"/><feMorphology operator="dilate" radius="${PIX / 2}"/></filter></svg>`,
);

export async function createFast(view, front) {
  /* ---------- rooms.js、rooms2.js 里的六间房，at 是从房里的第几秒放起，speed 是放多快 ---------- */
  const room = (it, at, speed, more) => {
    const back = it.back(),
      near = it.front?.();
    return {
      back: back.el,
      front: near?.el,
      show(u) {
        const t = at + u * speed,
          v = more?.values?.(u), // 只有灯要：亮到几成
          state = it.act(t, v);
        it.draw?.(t, state, back.k, near?.k, v);
        return { ren: state, suit: it.suit(t, v), ...more?.look?.(u) };
      },
    };
  };
  /* ---------- 新画的几间，都很简单 ---------- */
  const plain = (color, dark, extra, act) => {
    const s = sheet(`${wall(color)}${extra}${ground(1004, dark)}<g data-k="after"></g>`);
    return { back: s.el, show: (u) => act(u, s.k) };
  };
  const nine = Array.from({ length: 8 }, () => createRen()),
    ghosts = box("", ...nine.map((r) => r.el));
  const tl = createTimeline({ zoom: 3.1 }),
    song = tl.clip({
      kind: "music",
      name: "配乐",
      loud: (t) => 0.55 + 0.45 * noise(t * 7, 3),
      line: true,
    });
  tl.ruler.el.style.display = tl.playhead.el.style.display = "none";
  const RAINBOW = ["#ff2f6d", "#ffe14d", "#141414"];

  const LIST = [
    {
      name: "发光",
      piece: "fx-glow",
      ...room(lamp, 4.02, 1.6, { values: (u) => ({ glow: 100 * quick(u) }) }),
      knob: (p, u) => slide(p, "强度", quick(u), `${Math.round(200 * quick(u))}%`),
    },
    {
      name: "模糊",
      piece: "fx-blur",
      ...room(clinic, 7.5, 1, {
        look: (u) => ({
          filter: `blur(${(24 * quick(u) * (1 - seg(u, 0.12, 0.17))).toFixed(1)}px)`,
        }),
      }),
      knob: (p, u) =>
        slide(
          p,
          "半径",
          0.7 * quick(u) * (1 - seg(u, 0.12, 0.17)),
          `${Math.round(70 * quick(u) * (1 - seg(u, 0.12, 0.17)))}`,
        ),
    },
    {
      name: "像素化",
      piece: "fx-pixelate",
      ...room(game, 9.24, 1.1, { look: () => ({ filter: "url(#all-pix)" }) }),
      knob: (p, u) => slide(p, "大小", 0.27 * quick(u), `${Math.round(30 * quick(u))}`),
    },
    {
      name: "马赛克",
      piece: "fx-mosaic",
      ...room(bath, 10.49, 1.9),
      knob: (p, u) => tick(p, u > 0.02),
    },
    {
      name: "抠绿幕",
      piece: "fx-chroma-key",
      ...room(greenRoom, 11.93, 2.1),
      knob: (p, u) => tick(p, u > 0.035),
    },
    {
      name: "颗粒",
      piece: "fx-grain",
      ...room(film, 13.95, 1.6, {
        look: () => ({ filter: "grayscale(.92) sepia(.5) contrast(1.1)", grain: 0.65 }),
      }),
      knob: (p, u) => slide(p, "强度", 0.85 * quick(u), `${Math.round(85 * quick(u))}%`),
    },
    {
      name: "描边",
      piece: "fx-outline",
      knob: (p, u) => slide(p, "宽度", 0.75 * quick(u), `${Math.round(45 * quick(u))}`),
      ...plain(
        "#2f5bff",
        "#1f42cc",
        `<path data-k="fan" fill="#4a72ff" d="${rays(640, 760, 16, 2200)}"/>`,
        (u, k) => {
          const w = 150 * spring(u, { freq: 5, damping: 0.4 });
          set(k.fan, { transform: `rotate(${(u * 80).toFixed(1)} 640 760)` });
          return {
            ren: { ...HERE, pose: proud(1), rot: 6, mood: "happy", look: [0.4, -0.5] },
            suit: {
              layers: RAINBOW.map((c, i) => ({
                fill: c,
                stroke: c,
                width: Math.max(0, w * [1, 0.66, 0.3][i]),
              })),
            },
          };
        },
      ),
    },
    {
      name: "倒影",
      piece: "fx-reflection",
      knob: (p, u) => slide(p, "不透明度", quick(u), `${Math.round(100 * quick(u))}%`),
      ...plain(
        "#0aa5c9",
        "#0aa5c9",
        `<rect x="-1100" y="800" width="3300" height="700" fill="#0b7fae"/><path data-k="glint" stroke="#8ff0ff" stroke-width="10" stroke-linecap="round"/>`,
        (u, k) => {
          set(k.glint, {
            d: Array.from(
              { length: 9 },
              (_, i) =>
                `M${((i * 263 + u * 300) % 1200) - 80} ${850 + ((i * 97) % 270)}h${60 + ((i * 31) % 90)}`,
            ).join(""),
          });
          return {
            ren: {
              ...HERE,
              y: 800,
              h: 430,
              pose: mix(STAND, air(1, 1), 0.5 + 0.5 * Math.sin(u * 20)),
              look: [0, 1],
              mood: "wide",
            },
            suit: { layers: [{ sy: -0.72, dy: 14, fill: "#d6f7ff", alpha: 0.75 * quick(u) }] },
          };
        },
      ),
    },
    {
      name: "弹簧",
      piece: "ease-menu-spring",
      knob: () => {},
      ...plain(
        "#ff8a00",
        "#d96f00",
        `<path data-k="coil" fill="none" stroke="#7a3d00" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/>`,
        (u, k) => {
          const s = spring(u + 0.02, { freq: 5, damping: 0.18 }),
            top = lerp(960, 660, s);
          let d = "M560 1020";
          for (let i = 1; i <= 9; i++)
            d += `L${i % 2 ? 730 : 550} ${(1020 + (top - 1020) * (i / 9.6)).toFixed(1)}`;
          set(k.coil, { d });
          return {
            ren: {
              x: 640,
              y: top - 10,
              h: 420,
              pose: mix(crouch(1), air(0, 1), clamp(s)),
              mood: "wide",
              look: [0, 0.9],
            },
          };
        },
      ),
    },
    {
      name: "抖动",
      piece: "noise-popover",
      knob: (p, u) => (p.find('input[aria-label="幅度"]').value = `${Math.round(60 * quick(u))}%`),
      ...plain(
        "#7a4dff",
        "#5c33dd",
        `<path fill="#8b63ff" d="${rays(640, 760, 12, 2200)}"/>`,
        (u) => {
          const j = (n) => noise(u * 55 + 7, n) * 60;
          return {
            ren: {
              ...HERE,
              x: 640 + j(1),
              y: 1036 + j(2) * 0.4,
              rot: j(3) * 0.25,
              pose: STAND,
              mood: "dizzy",
            },
            suit: {
              layers: [
                { dx: j(4) * 1.6 - 34, dy: j(5), fill: "#ffe14d" },
                { dx: j(6) * 1.6 + 34, dy: j(7), fill: "#ff5c9a" },
              ],
            },
          };
        },
      ),
    },
    {
      name: "运动路径",
      piece: "props-transform-keyed",
      knob: (p, u) => {
        p.find("input[aria-label='位置 X']").value = String(Math.round(-325 + 3250 * u));
        p.find("input[aria-label='位置 Y']").value = String(
          Math.round(-145 - 1600 * Math.sin(u * 15.7) * 0.2),
        );
      },
      ...plain(
        "#00a870",
        "#008a5a",
        `<path d="M170 1000C300 560 780 560 930 1000" fill="none" stroke="#fff" stroke-width="8" stroke-dasharray="4 18" stroke-linecap="round"/><path d="M150 980h40v40h-40zM530 650h40v40h-40zM910 980h40v40h-40z" fill="#0c3b2a" stroke="#fff" stroke-width="8"/>`,
        (u) => {
          const s = ease.inOutQuad(clamp(u / 0.2)),
            w = 1 - s,
            x = w ** 3 * 170 + 3 * w * w * s * 300 + 3 * w * s * s * 780 + s ** 3 * 930,
            y = w ** 3 * 1000 + 3 * w * w * s * 560 + 3 * w * s * s * 560 + s ** 3 * 1000;
          return {
            ren: {
              x,
              y: y + 120,
              h: 330,
              pose: air(1, 1),
              rot: lerp(-50, 60, s),
              mood: "wide",
              look: [0.9, 0.3],
            },
          };
        },
      ),
    },
    {
      name: "镜像翻转",
      piece: "fx-flip",
      knob: (p, u) => {
        const on = u > 0.05,
          sw = p.find("[role=switch][aria-label='上下翻转']");
        sw.setAttribute("aria-checked", on);
        sw.textContent = on ? "开" : "关";
      },
      ...plain(
        "#ff5c9a",
        "#ff5c9a",
        `<path d="M540 -100V1200" stroke="#fff" stroke-width="8" stroke-dasharray="26 22"/><rect x="540" y="-200" width="1700" height="1500" fill="#e8427f"/>`,
        (u) => ({
          ren: {
            x: 800,
            y: 1010,
            h: 470,
            pose: run(0.15 + u * 2, 1),
            flip: 1,
            look: [-0.9, 0],
            mood: "wide",
            rot: u > 0.05 ? 180 * ease.outCubic(clamp((u - 0.05) / 0.08)) : 0,
          },
          copy: {
            x: 280,
            y: 1010,
            h: 470,
            pose: run(0.15 + u * 2, 1),
            flip: -1,
            look: [-0.9, 0],
            mood: "wide",
          },
        }),
      ),
    },
    {
      name: "混响",
      piece: "fx-reverb",
      knob: (p, u) => {
        slide(p, "大小", lerp(0.4, 1, quick(u)), `${Math.round(lerp(40, 100, quick(u)))}%`);
        slide(p, "衰减时间", lerp(0.07, 0.44, quick(u)), `${lerp(0.8, 4.5, quick(u)).toFixed(1)}s`);
      },
      ...plain(
        "#1d0f47",
        "#1d0f47",
        `<g>${[
          ["#3d2289", 1.5],
          ["#5231ad", 1.16],
          ["#6b45cf", 0.88],
          ["#8b66e6", 0.64],
          ["#b195f5", 0.44],
          ["#e9dcff", 0.27],
        ]
          .map(
            ([c, s]) =>
              `<path fill="${c}" d="M${640 - 420 * s} 1300V${760 - 200 * s}Q${640 - 420 * s} ${760 - 620 * s} 640 ${760 - 760 * s}Q${640 + 420 * s} ${760 - 620 * s} ${640 + 420 * s} ${760 - 200 * s}V1300Z"/>`,
          )
          .join("")}</g><path data-k="echo" fill="none" stroke="#fff"/>`,
        (u, k) => {
          set(k.echo, {
            d: [0, 1, 2, 3]
              .map((i) => circle(640, 640, 90 + ((u * 2600 + i * 180) % 760)))
              .join(""),
            "stroke-width": 16,
            opacity: 0.6,
          });
          return {
            ren: {
              ...HERE,
              h: 420,
              pose: { ...STAND, hip: [0, 640], top: [0, 990], fl: [-420, 0], fr: [420, 0] },
              mood: "shut",
              look: [0, 1],
              ...pop(u),
            },
            suit: {
              layers: [1, 2, 3].map((i) => ({
                dx: 0,
                dy: -60 * i * quick(u),
                fill: "#ffffff",
                alpha: 0.3 / i,
              })),
            },
          };
        },
      ),
    },
    {
      name: "音量线",
      piece: box("width:336px;height:92px;"),
      knob: (p, u) =>
        song.set({
          x: 0,
          w: 1048,
          y: 0,
          h: 270,
          part: [0, 3],
          picked: 1,
          level: lerp(0.35, 0.94, quick(u)),
        }),
      ...plain(
        "#b0305f",
        "#b0305f",
        `<path data-k="hill" fill="#ff9dbd"/><path data-k="line" fill="none" stroke="#fff" stroke-width="16"/>`,
        (u, k) => {
          const s = spring(u, { freq: 3.6, damping: 0.4 }),
            high = lerp(100, 330, s);
          set(k.hill, {
            d: wave((t) => 0.55 + 0.45 * noise(t * 3.2 + u * 2, 3), 0, 4, 1320, high * 2, 11),
            transform: `translate(-120 ${1130 - high})`,
          });
          set(k.line, { d: `M-200 ${1100 - high}H1300` });
          return {
            ren: {
              x: 720,
              y: 1094 - high,
              h: 340,
              pose: mix(crouch(0.8), STAND, clamp(s)),
              look: [0, -0.9],
              mood: "wide",
            },
          };
        },
      ),
    },
    {
      name: "条形图",
      piece: "props-bars",
      knob: () => {},
      ...plain(
        "#00796b",
        "#005e53",
        `<g data-k="bars">${["#ffc400", "#ff5c9a", "#35c6f4", "#ff8a00"].map((c) => `<rect fill="${c}" rx="14"/>`).join("")}</g>`,
        (u, k) => {
          const tall = [150, 100, 270, 200].map(
            (h, i) => h * spring(u + 0.05 - i * 0.012, { freq: 3.6, damping: 0.4 }),
          );
          [...k.bars.children].forEach((bar, i) =>
            set(bar, {
              x: 90 + i * 235,
              y: 1010 - Math.max(0, tall[i]),
              width: 195,
              height: Math.max(0, tall[i]),
            }),
          );
          return {
            ren: {
              x: 657,
              y: 1010 - tall[2],
              h: 300,
              pose: mix(crouch(0.8), proud(1), clamp(u / 0.12)),
              mood: "happy",
              look: [0, -0.6],
            },
          };
        },
      ),
    },
    {
      name: "改代码",
      piece: "code-editor",
      knob(p, u) {
        const row = p.all(".view-line")[4],
          number = row.querySelector(".mtk6");
        number.textContent = u > 0.05 ? "9" : "1";
        row.style.background = `rgb(200 233 140 / ${u > 0.05 ? 0.16 + 0.5 * Math.exp(-(u - 0.05) * 9) : 0.1})`;
      },
      ...plain(
        "#2f5bff",
        "#2f5bff",
        `<path d="${Array.from({ length: 4 }, (_, i) => `M${i * 360} -200V1300M-200 ${i * 377}H1300`).join("")}" stroke="#5a7dff" stroke-width="6"/>`,
        (u) => {
          const s = u > 0.05 ? spring(u - 0.05, { freq: 4, damping: 0.45 }) : 0;
          const at = (n) => ({
            x: lerp(540, 180 + (n % 3) * 360, s),
            y: lerp(1036, 350 + Math.floor(n / 3) * 372, s),
            h: lerp(500, 300, s),
          });
          return {
            ren: { ...at(4), pose: STAND, mood: "wide", look: [Math.sin(u * 40), 0] },
            crowd: [0, 1, 2, 3, 5, 6, 7, 8].map((n, i) => ({
              ...at(n),
              pose: [
                run(0.1),
                proud(1),
                air(1, 1),
                sit(1),
                run(0.6, -1),
                splat(1),
                crouch(1),
                proud(-1),
              ][i],
              look: [(1 - (n % 3)) * 0.8, 1 - Math.floor(n / 3)],
              mood: ["happy", "plain", "wide", "small"][i % 4],
              show: s > 0,
              fill: [
                "#ffc400",
                "#ff5c9a",
                "#c8f0ff",
                "#ff8a00",
                "#7dffb0",
                "#d0b8ff",
                "#ffb3a8",
                "#fff3b0",
              ][i],
            })),
          };
        },
      ),
    },
  ];
  /* ---------- 界面排成一列 ---------- */
  const panels = await Promise.all(
    LIST.map(async (one) =>
      typeof one.piece === "string" ? piece(one.piece) : { el: one.piece, width: 336, height: 92 },
    ),
  );
  LIST[13].piece.append(tl.el);
  const column = box("");
  let y = 0;
  panels.forEach((p, i) => {
    p.scale = i === 13 ? 1 : WIDE / p.width;
    p.top = y;
    y += (i === 13 ? 300 : p.height * p.scale) + 34;
    column.append(p.el);
  });
  const grain = box(
    `width:1500px;height:1400px;background:${noiseTile(256, 5, 0.9)};background-size:512px 512px;mix-blend-mode:overlay;opacity:.6`,
  );
  const copy = createRen();
  view.append(...LIST.map((r) => r.back), copy.el, ghosts);
  front.append(...LIST.filter((r) => r.front).map((r) => r.front), grain);
  for (const r of LIST) for (const el of [r.back, r.front]) if (el) el.style.display = "none";
  let shown = -1;
  return {
    column,
    names: LIST.map((r) => r.name),
    /** t 是这一段自己的第几秒；on 是 false 就全收起来。 */
    draw(t, on) {
      const i = on ? Math.min(FAST.count - 1, Math.floor(t / FAST.long + 1e-6)) : -1;
      if (i !== shown) {
        LIST.forEach((r, n) => {
          for (const el of [r.back, r.front]) if (el) show(el, n === i);
        });
        shown = i;
      }
      show(column, on);
      show(ghosts, i === 15);
      if (!on) {
        show(grain, false);
        copy.set({ show: false });
        return undefined;
      }
      const u = t - i * FAST.long,
        one = LIST[i],
        got = one.show(u);
      if (i === 15) got.crowd.forEach((state, n) => nine[n].set(state));
      copy.set(got.copy ?? { show: false });
      show(grain, !!got.grain);
      if (got.grain)
        grain.style.transform = `translate(${-((Math.floor(t * 12) * 137) % 300)}px,${-((Math.floor(t * 12) * 211) % 200)}px)`;
      // 界面一格一格往上滚，正在用的那块停在最上面，下一块露个头
      const roll = i === 0 ? 1 : ease.outCubic(clamp(u / 0.08)),
        at = lerp(i ? panels[i - 1].top : 0, panels[i].top, roll);
      panels.forEach((p, n) => {
        const top = p.top - at + 28,
          seen = top < 820 && top + p.height * p.scale > -10;
        show(p.el, seen);
        if (!seen) return;
        p.el.style.transform = `translate(28px,${top.toFixed(1)}px) scale(${p.scale.toFixed(4)})`;
        p.el.style.opacity = n === i ? 1 : 0.45;
        if (n === i) one.knob(p, u);
      });
      return { index: i, u, name: one.name, ...got };
    },
  };
}
