// 八问八答里的前五样：剪辑、变速、倒放、关键帧、转场。后三样在 eight2.js。
// 每一样都是一个函数，拿来自己要的界面，给回 { back, front, panel, draw }：
//   back、front 是“人”身后和身前的东西，panel 是下半屏的界面；draw(u) 画这一样自己的第 u 秒（0 到 0.8，0.4 是“有。”砸下来的那一刻），
//   并告诉 main.js 共用的几样东西怎么摆：bg 底色、split 画面和界面的分界、big 大字“有”、ren “人”、hand 箭头走的点。
import { clamp, ease, lerp, noise, seg, smooth, speedOf, spring } from "../../code/motion.js";
import { air, createRen, crouch, mix, run, splat, STAND, walk } from "../../code/ren.js";
import { createTimeline, thumbs, timecode } from "../../code/timeline.js";
import { piece } from "../../code/ui.js";
import { linear, morph, springy } from "./curves.js";
import { circle, ground, rays, set, sheet, show, wall } from "./draw.js";
import { createPanel } from "./keys.js";
import { ASK } from "./times.js";
import { createYou } from "./you.js";

/** “有。”砸下来的那一刻。 */
export const HIT = ASK.answer;
/** 大字平常站在哪、多大。 */
export const HOME = { x: 462, y: 628, h: 800 };
/** 像盖章：从镜头跟前砸到画面上，压扁一下再弹回来。给回 createYou().set 要的几个数。 */
export function stamp(u, at = HIT, home = HOME) {
  if (u < at - 0.07) return { show: false };
  const come = seg(u, at - 0.07, at, ease.inQuad),
    s = spring(u - at, { freq: 5.5, damping: 0.4 }),
    k = u < at ? lerp(2.5, 1, come) : 1;
  return {
    ...home,
    h: home.h * k,
    rot: u < at ? lerp(-9, 0, come) : 0,
    sx: u < at ? 1 : lerp(1.09, 1, s),
    sy: u < at ? 1 : lerp(0.86, 1, s),
    depth: u < at ? 60 : 26,
    alpha: seg(u, at - 0.07, at - 0.03),
  };
}
/** 一块界面里一样东西的中心，按没放大的像素，从这块界面的左上角量。 */
export function spotIn(p, el) {
  const a = p.el.getBoundingClientRect(),
    b = el.getBoundingClientRect(),
    k = a.width / p.width;
  return [(b.left + b.width / 2 - a.left) / k, (b.top + b.height / 2 - a.top) / k];
}
export const put = (p, x, y, scale, alpha = 1) => {
  p.el.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) scale(${scale})`;
  p.el.style.opacity = alpha;
};
export const box = (css, ...kids) => {
  const el = document.createElement("div");
  el.style.cssText = `position:absolute;left:0;top:0;${css}`;
  el.append(...kids);
  return el;
};
const beat = (t) =>
  0.35 + 0.65 * Math.abs(Math.sin(t * 7.85 + 0.6)) * (0.6 + 0.4 * noise(t * 9, 4));

/* ================= 剪辑：一刀下去，天、字、人、时间轴一起开 ================= */
export async function cut() {
  const X = 540, // 刀落在哪
    PX = 300;
  const bar = await piece("timeline-toolbar-scene"),
    knife = bar.find('[aria-label="在播放头切割"]');
  // 左右两半：里面的东西一模一样，各露出一半
  const halves = [-1, 1].map((side) => {
    const color = side < 0 ? "#2f5bff" : "#1f3fd6",
      sky = sheet(
        `${wall(color)}<path data-k="rings" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width="54"/>${ground(1004, side < 0 ? "#2448d8" : "#1833b3")}`,
      ),
      big = createYou(),
      ren = createRen(),
      el = box(
        `width:1080px;height:1130px;clip-path:${side < 0 ? `polygon(-1100px -1000px,${X}px -1000px,${X}px 1300px,-1100px 1300px)` : `polygon(${X}px -1000px,2200px -1000px,2200px 1300px,${X}px 1300px)`}`,
        sky.el,
        big.el,
        ren.el,
      );
    return { side, sky, big, ren, el };
  });
  const blade = sheet(`<path data-k="edge" fill="#fff"/><path data-k="bits" fill="#fff"/>`);
  const tl = createTimeline({ zoom: 3 }),
    film = thumbs("#2f5bff", [run(0), run(0.17), run(0.33), run(0.5), run(0.67), run(0.83)]),
    lanes = [0, 1, 2].map(() => tl.lane()),
    clips = [0, 1].map(() => tl.clip({ kind: "scene", name: "跑", film })),
    songs = [0, 1].map(() => tl.clip({ kind: "music", name: "配乐", loud: beat })),
    steps = [0, 1].map(() =>
      tl.clip({ kind: "sfx", name: "脚步", loud: (t) => Math.exp(-((t * 3) % 1) * 6) }),
    );
  return {
    back: [...halves.map((h) => h.el), blade.el],
    front: [],
    panel: [bar.el, tl.el],
    keys: { at: HIT, keys: ["Ctrl", "K"], stay: 0.3 },
    draw(u) {
      const open = u < HIT ? 0 : spring(u - HIT, { freq: 3.4, damping: 0.42 }) * 50,
        slip = u < HIT ? 0 : spring(u - HIT, { freq: 3, damping: 0.5 }) * 30,
        look = clamp((u - 0.5) / 0.06);
      for (const { side, sky, big, ren, el } of halves) {
        el.style.transform = `translate(${(side * open).toFixed(2)}px,${(side * slip).toFixed(2)}px) rotate(${(side * open * 0.035).toFixed(3)}deg)`;
        set(sky.k.rings, {
          d: [150, 330, 520, 720].map((r) => circle(X, 760, r + u * 90)).join(""),
        });
        big.set({ ...stamp(u, HIT, { ...HOME, x: X, y: 600 }), point: false });
        const land = u < HIT ? 0 : 1 - spring(u - HIT, { freq: 4, damping: 0.4 });
        ren.set({
          x: X,
          y: 1040,
          h: 500,
          pose: mix(
            STAND,
            { ...STAND, hip: [0, 600], top: [0, 860], fl: [-370, 0], fr: [370, 0] },
            land,
          ),
          pivot: 0,
          look: look ? [-side * look, 0.1] : [0, u > 0.2 ? 0.9 : 0],
          mood: u > HIT ? "wide" : "plain",
          blink: u > 0.12 && u < 0.17 ? 1 : 0,
        });
      }
      const flash = seg(u, HIT - 0.05, HIT) * (1 - seg(u, HIT + 0.02, HIT + 0.12)),
        fall = seg(u, HIT - 0.05, HIT + 0.02);
      show(blade.el, u > HIT - 0.06 && u < HIT + 0.4);
      set(blade.k.edge, {
        d: `M${X} -40L${X + 34 * flash} ${lerp(-40, 560, fall)}L${X} ${lerp(-40, 1200, fall)}L${X - 34 * flash} ${lerp(-40, 560, fall)}Z`,
      });
      // 刀落下去溅起来的碎屑
      const v = u - HIT;
      set(blade.k.bits, {
        d:
          v > 0
            ? Array.from({ length: 18 }, (_, i) =>
                circle(
                  X + (((i * 37) % 19) - 9) * 46 * v * 2.2,
                  1000 - ((i * 53) % 13) * 80 * v + 1500 * v * v,
                  13 * (1 - v / 0.42),
                ),
              ).join("")
            : "M0 0",
      });
      // 时间轴：播放头照常走，走到 X 正好按下去
      const time = 1.8 + (u - HIT);
      tl.view({ from: 1.8, px: PX, left: X });
      put(bar, 2, 12, 1.602);
      if (u > HIT - 0.05 && u < HIT + 0.14) knife.dataset.active = "";
      else delete knife.dataset.active;
      tl.ruler.set({ y: 66 });
      lanes[0].set({ y: 140, h: 206 });
      lanes[1].set({ y: 349, h: 126 });
      lanes[2].set({ y: 478, h: 126 });
      const gap = open / PX,
        on = u >= HIT;
      [
        [clips, 146, 194, -0.6, 3.9],
        [songs, 354, 116, -0.9, 4.2],
        [steps, 483, 116, 0.4, 3.5],
      ].forEach(([pair, y, h, from, to]) => {
        pair[0].set({
          from: from - gap,
          to: (on ? 1.8 : to) - gap,
          part: [from, on ? 1.8 : to],
          y,
          h,
          slide: 0,
          picked: on || pair !== clips ? 0 : 1,
          bright: on ? 0.5 * Math.exp(-v * 12) : 0,
        });
        pair[1].set({
          from: 1.8 + gap,
          to: to + gap,
          part: [1.8, to],
          y,
          h,
          slide: -((1.8 - from) * PX),
          picked: on && pair === clips ? 1 : 0,
          alpha: on ? 1 : 0,
          bright: on ? 0.5 * Math.exp(-v * 12) : 0,
        });
      });
      tl.playhead.set({ at: time, top: 78, bottom: 790, glow: on ? Math.exp(-v * 8) : 0 });
      return {
        bg: "#171717",
        floor: 0,
        big: { show: false },
        ren: { show: false },
        hand: { show: 0 },
        tag: { x: 60, y: 176 },
      };
    },
  };
}

/* ================= 变速：拖到 4×，“有”带着残影冲进来 ================= */
export async function speed() {
  const props = await piece("props-speed"),
    knob = props.find('[role=slider][aria-label="倍数"] [class*=sliderKnob]'),
    [times, long] = ["倍数", "时长"].map((name) => props.find(`input[aria-label="${name}"]`));
  const wind = sheet(
      `${wall("#ff4b33")}<path data-k="beams" fill="#ff6a50"/><path data-k="lines" stroke="#fff" stroke-linecap="round" fill="none"/>${ground(1004, "#d93a24")}<path data-k="road" stroke="#ff8a75" stroke-width="12" stroke-linecap="round"/>`,
    ),
    ghosts = ["#ffb08f", "#ff8f6d", "#ff7050"].map(() => createYou({ dot: false })),
    dust = sheet(`<path data-k="puffs" fill="#ffd2c7"/>`),
    tl = createTimeline({ zoom: 3 }),
    lane = tl.lane(),
    clip = tl.clip({
      kind: "scene",
      name: "跑",
      film: thumbs("#ff4b33", [run(0), run(0.17), run(0.33), run(0.5), run(0.67), run(0.83)]),
    });
  tl.ruler.el.style.display = "none";
  const S = 3.12;
  const at = (u) =>
    u < HIT - 0.1 ? -900 : lerp(-900, HOME.x, spring(u - HIT + 0.1, { freq: 2.9, damping: 0.5 }));
  /** 滑杆在百分之几：1× 在正中，每多十倍走半格，和软件里一样。 */
  const value = (u) => lerp(0.5, 0.801, ease.inOutCubic(seg(u, 0.14, HIT)));
  let home;
  return {
    back: [wind.el, ...ghosts.map((g) => g.el)],
    front: [dust.el],
    panel: [props.el, tl.el],
    draw(u) {
      put(props, 16, 26, S);
      home ??= spotIn(props, knob.parentElement);
      const p = value(u),
        rate = 10 ** ((p - 0.5) * 2),
        dash = clamp((u - HIT + 0.12) / 0.1);
      knob.style.left = `${(p * 100).toFixed(2)}%`;
      times.value = `${rate.toFixed(2).replace(/\.?0+$/, "")}×`;
      long.value = timecode(6 / rate);
      const far = 260 * u + 5200 * Math.max(0, u - 0.22) ** 1.5;
      let lines = "",
        road = "";
      for (let i = 0; i < 26; i++) {
        const w = 40 + 620 * dash * (0.4 + ((i * 29) % 11) / 11),
          x = ((((i * 347 - far * (0.7 + ((i * 13) % 7) / 9)) % 1900) + 1900) % 1900) - 500;
        lines += `M${x.toFixed(0)} ${150 + ((i * 211) % 820)}h${w.toFixed(0)}`;
      }
      for (let i = 0; i < 6; i++)
        road += `M${((((i * 300 - far * 1.2) % 1800) + 1800) % 1800) - 400} 1078h${90 + 200 * dash}`;
      set(wind.k.lines, { d: lines, "stroke-width": 7 + 4 * dash, opacity: 0.18 + 0.5 * dash });
      set(wind.k.beams, {
        d: `M-900 1010L${300 - far * 0.2} -100h260L-500 1010ZM200 1010L${1300 - far * 0.2} -100h200L560 1010Z`,
      });
      set(wind.k.road, { d: road });
      // 字：冲进来，刹住，往前一栽
      const x = at(u),
        v = speedOf(at, u),
        skew = clamp(v / 420, -16, 26) + 6 * seg(u, HIT, HIT + 0.1),
        big = {
          ...HOME,
          x,
          skew,
          show: u > HIT - 0.12,
          sx: 1 + clamp(Math.abs(v) / 26000, 0, 0.2),
        };
      ghosts.forEach((g, i) => {
        const late = 0.022 * (i + 1),
          gone = 1 - seg(u, HIT + 0.12, HIT + 0.3);
        g.set({
          ...big,
          x: Math.min(at(u - late) - 70 * (i + 1) * gone * dash, x),
          skew: skew + 2 * i,
          fill: ["#ffc2a8", "#ff9a7c", "#ff7a5e"][i],
          depth: 0,
          line: 0,
          alpha: gone * (0.9 - 0.2 * i),
          show: big.show,
        });
      });
      const q = u < HIT - 0.1 ? 0.12 + u * 1.1 : 0.4 + (u - HIT + 0.1) * 7;
      let puffs = "";
      if (dash > 0)
        for (let i = 0; i < 12; i++) {
          const life = (u * 4 + i / 12) % 1,
            px = 760 - life * 520 - (i % 3) * 30;
          puffs += circle(px, 1024 - life * (60 + (i % 4) * 30), 34 * (1 - life) * dash);
        }
      set(dust.k.puffs, { d: puffs || "M0 0" });
      const width = 1000 / rate;
      lane.set({ y: 374, h: 176 });
      clip.name(rate > 1.02 ? `跑 ${times.value}` : "跑");
      clip.set({ x: 40, w: width, y: 380, h: 164, picked: 1, slide: -far * 0.2 });
      tl.playhead.set({ x: 80 + 300 * u, top: 356, bottom: 790 });
      return {
        bg: "#ff4b33",
        floor: 0,
        big,
        ren: {
          x: 850 + (dash ? noise(u * 20, 3) * 10 : 0),
          y: 1036,
          h: 430,
          pose: dash ? mix(walk(q), run(q, 1, { lift: 420, stride: 900 }), dash) : walk(q),
          rot: 9 * dash,
          look: [dash ? 1 : 0.2, 0.2],
          mood: dash > 0.5 ? "wide" : "plain",
          blink: u > 0.05 && u < 0.16 ? 0.6 : 0,
          shadow: 0.35,
        },
        hand: {
          stops: [
            [0, 560, 1500],
            [0.12, 16 + home[0] * S, 1130 + 26 + home[1] * S],
          ],
          follow:
            u > 0.12
              ? [
                  16 + (home[0] + knob.parentElement.offsetWidth * (p - 0.5)) * S,
                  1130 + 26 + home[1] * S + 8,
                ]
              : undefined,
          hold: [[0.13, HIT]],
        },
        tag: { x: 60, y: 190 },
      };
    },
  };
}

/* ================= 倒放：“有”散架砸下来，再倒着砸回去 ================= */
export async function back() {
  const menu = await piece("menu-timeline-trim"),
    item = menu.all("[role^=menuitem]").find((e) => e.textContent.includes("倒放")),
    tl = createTimeline({ zoom: 3.4 }),
    lanes = [0, 1].map(() => tl.lane()),
    clip = tl.clip({
      kind: "scene",
      name: "倒放",
      film: thumbs("#7a4dff", [splat(1), crouch(1), STAND, air(1)]),
    }),
    song = tl.clip({ kind: "music", name: "配乐", loud: beat });
  item.disabled = false;
  const room = sheet(
      `${wall("#7a4dff")}<path data-k="fan" d="${rays(462, 628, 14, 2300)}" fill="#8b63ff"/>${ground(1004, "#5c33dd")}<path data-k="crack" fill="none" stroke="#3a1aa8" stroke-width="12" stroke-linejoin="round" stroke-linecap="round"/>`,
    ),
    tape = sheet(
      `<path data-k="tears" fill="#fff" opacity=".32"/><path data-k="lines" stroke="#1a0b52" stroke-width="5" opacity=".16" d="${Array.from({ length: 80 }, (_, i) => `M-200 ${i * 14}H1300`).join("")}"/><g data-k="sign" fill="#fff"><path d="M0 0L-92 58L0 116ZM98 0L6 58L98 116Z"/></g>`,
    );
  const S = 2.32;
  let home;
  /** 这一样里面的时刻：先往前砸，点了“倒放”再往回走，走得快一倍多。 */
  const inner = (u) => (u < HIT ? u : Math.max(0, HIT - (u - HIT) * 2.1));
  /** 第 i 笔散架以后：什么时候开始掉、横着飞多远、转多少、最后躺在多低。 */
  const FALL = [
    [0.05, -40, -24, 250],
    [0.02, -250, 50, 330],
    [0.1, 60, 16, 320],
    [0.07, 330, -52, 330],
    [0.12, 160, 80, 330],
    [0.09, -110, -74, 260],
  ];
  const fall = (i, t) => {
    const [at, dx, rot, low] = FALL[i],
      v = Math.max(0, t - at),
      down = Math.min(low, 5200 * v * v),
      k = down / low,
      hop =
        k >= 1
          ? 46 *
            Math.abs(Math.sin((v - Math.sqrt(low / 5200)) * 24)) *
            Math.exp(-(v - Math.sqrt(low / 5200)) * 16)
          : 0;
    return { dx: dx * k, dy: down - hop, rot: rot * k };
  };
  return {
    back: [room.el],
    front: [tape.el],
    panel: [tl.el, menu.el],
    draw(u) {
      put(menu, 60, 26, S);
      home ??= spotIn(menu, item);
      const t = inner(u),
        flat = seg(t, 0.2, 0.25, ease.outQuad),
        going = u > HIT && t > 0,
        done = u - HIT - HIT / 2.1;
      item.toggleAttribute("data-hover", u > 0.2 && u < HIT + 0.2);
      menu.el.style.opacity = 1 - seg(u, HIT + 0.1, HIT + 0.2);
      set(room.k.fan, { transform: `rotate(${(-t * 40).toFixed(2)} 462 628)` });
      set(room.k.crack, {
        d:
          flat > 0.01
            ? `M520 1040l${-90 * flat} ${20 * flat}l${-70 * flat} ${-14 * flat}l${-120 * flat} ${34 * flat}M560 1040l${110 * flat} ${26 * flat}l${80 * flat} ${-18 * flat}l${150 * flat} ${30 * flat}M540 1040l${10 * flat} ${50 * flat}l${-30 * flat} ${50 * flat}`
            : "M0 0",
      });
      show(tape.el, u > HIT);
      if (u > HIT) {
        let tears = "";
        for (let i = 0; i < 7; i++)
          tears += `M-200 ${((((i * 271 - u * 2600) % 1300) + 1300) % 1300) - 80}H1300v${10 + ((i * 7) % 5) * 9}H-200Z`;
        set(tape.k.tears, { d: going ? tears : "M0 0" });
        set(tape.k.lines, { opacity: going ? 0.2 : 0.1 });
        set(tape.k.sign, {
          transform: `translate(${890 - (going ? ((u * 9) % 1) * 26 : 0)} 210) scale(1.05)`,
        });
      }
      const s = done > 0 ? spring(done, { freq: 5, damping: 0.36 }) : 1;
      const time = 2.1 + (u < HIT ? u : HIT - (u - HIT) * 2.1);
      tl.view({ from: 1.75, px: 330, left: 540 });
      tl.ruler.set({ y: 10 });
      lanes[0].set({ y: 96, h: 236 });
      lanes[1].set({ y: 336, h: 170 });
      clip.set({
        from: -0.6,
        to: 3.9,
        y: 102,
        h: 222,
        picked: 1,
        slide: (u > HIT ? 1 : 0) * 300 * (u - HIT),
      });
      song.set({ from: -0.6, to: 4.4, part: [-0.6, 4.4], y: 342, h: 156 });
      tl.playhead.set({ at: time, top: 22, bottom: 790 });
      const shaky = going ? noise(u * 60, 5) * 9 : 0;
      return {
        bg: "#7a4dff",
        floor: 0,
        big: { ...HOME, x: HOME.x + shaky, sx: lerp(0.9, 1, s), sy: lerp(1.12, 1, s), depth: 26 },
        strokes: (i) => fall(i, t),
        ren: {
          x: 560 + shaky,
          y: 1040,
          h: 440,
          pose: mix(mix(STAND, crouch(0.6), seg(t, 0.1, 0.2)), splat(1), flat),
          pivot: 0,
          sy: done > 0 ? lerp(1.18, 1, s) : 1,
          sx: done > 0 ? lerp(0.88, 1, s) : 1,
          look: flat > 0.5 ? [0, 0.2] : t > 0.03 ? [-0.3, -1] : [0, 0.2],
          mood: flat > 0.5 ? "dizzy" : done > 0.02 ? "happy" : t > 0.04 ? "wide" : "plain",
          shadow: 0.4,
        },
        hand: {
          stops: [
            [0, 760, 1720],
            [0.32, 60 + home[0] * S + 60, 1156 + home[1] * S + 6],
            [0.8, 700, 1640],
          ],
        },
        tag: { x: 60, y: 176, early: true },
        quakes: [
          [0.24, 30],
          [HIT + HIT / 2.1, 34],
        ],
      };
    },
  };
}

/* ================= 关键帧：放三下，“有”顺着路线弹进来 ================= */
export async function keyframes() {
  const panel = await createPanel(),
    DROPS = [0.04, 0.16, 0.28],
    curve = morph([
      [0, linear],
      [HIT, springy],
    ]);
  panel.el.style.top = "-1040px"; // 它按整个屏幕算位置，这里从分界线算起
  const POINTS = [
    [190, 900, 190, -16],
    [600, 440, 190, 10],
    [470, 700, 640, 0],
  ]; // 每颗关键帧：x、y、字高、歪几度
  const room = sheet(
      `${wall("#00a8cc")}<path d="${Array.from({ length: 14 }, (_, i) => `M${i * 90 - 40} -100V1140M-100 ${i * 90 - 20}H1200`).join("")}" stroke="#fff" stroke-opacity=".1" stroke-width="4"/>${ground(1004, "#0089a8")}`,
    ),
    path = sheet(
      `<path data-k="route" fill="none" stroke="#fff" stroke-width="7" stroke-dasharray="4 17" stroke-linecap="round"/><path data-k="marks" fill="#fff" stroke="#0a2a33" stroke-width="7"/><g data-k="rings" fill="none" stroke="#fff"/>`,
    ),
    ghosts = [0, 1, 2, 3].map(() => createYou({ dot: false }));
  /** 走了几成（0 到 1 是第一段，1 到 2 是第二段），过了头就接着往外伸。 */
  const at = (s) => {
    const i = s < 1 ? 0 : 1,
      k = s < 2 ? s - i : 1 + (s - 2) * 0.5,
      a = POINTS[i],
      b = POINTS[i + 1];
    return a.map((v, j) => lerp(v, b[j], k));
  };
  const progress = (u) => (u < HIT ? 0 : 2 * spring(u - HIT + 0.02, { freq: 2.5, damping: 0.46 }));
  const pose = (s) => {
    const [x, y, h, rot] = at(s);
    return { x, y, h, rot };
  };
  return {
    back: [room.el, path.el, ...ghosts.map((g) => g.el)],
    front: [],
    panel: [panel.el],
    draw(u) {
      const drop = DROPS.filter((d) => u >= d).length;
      const now =
        u < HIT ? lerp(0.25, 2.25, seg(u, DROPS[0], DROPS[2])) : lerp(0.25, 2.25, seg(u, HIT, 0.8));
      const s = progress(u),
        here = u < HIT ? POINTS[Math.max(0, drop - 1)] : at(s);
      panel.draw(u, {
        now,
        curve: (p) => curve(p, u),
        drops: DROPS.map((d) => d - 0.06),
        values: [here[0] - 540, here[1] - 960],
        isPlaying: u > HIT,
      });
      set(path.k.route, {
        d:
          drop > 1
            ? `M${POINTS.slice(0, drop)
                .map(([x, y]) => `${x} ${y}`)
                .join("L")}`
            : "M0 0",
      });
      set(path.k.marks, {
        d:
          POINTS.slice(0, drop)
            .map(([x, y], i) => {
              const r =
                17 * lerp(2.6, 1, clamp(spring(u - DROPS[i], { freq: 5, damping: 0.5 }), 0, 1.2));
              return `M${x} ${y - r}L${x + r} ${y}L${x} ${y + r}L${x - r} ${y}Z`;
            })
            .join("") || "M0 0",
      });
      show(path.el, s < 1.4);
      // 问的时候：每放一颗，那里留一个小小的“有”；答的时候：身后一串影子
      ghosts.forEach((g, i) => {
        if (u < HIT)
          g.set({
            ...pose(i),
            h: i === 2 ? 300 : 190,
            show: i < drop && i < 3,
            fill: "#7fe0f2",
            side: "#0a6d85",
            depth: 8,
            line: 10,
            alpha: 0.9,
          });
        else {
          const past = progress(u - 0.028 * (i + 1));
          g.set({
            ...pose(past),
            show: u - 0.028 * (i + 1) > HIT && Math.abs(past - s) > 0.012,
            fill: ["#a9ecd0", "#7fe0e0", "#5fd0e6", "#3fc0dd"][i],
            depth: 0,
            line: 0,
            alpha: 0.85 - 0.18 * i,
          });
        }
      });
      const big = { ...pose(s), show: u >= HIT };
      const leap = u < HIT ? 0 : 1,
        ride = seg(u, HIT + 0.02, HIT + 0.16, ease.outQuad);
      const hopAt = DROPS.map((d) =>
        u > d - 0.1 && u < d + 0.02 ? Math.sin(((u - d + 0.1) / 0.12) * Math.PI) : 0,
      ).reduce((a, b) => a + b, 0);
      return {
        bg: "#00a8cc",
        floor: 0,
        big,
        // “人”先在地上看，字弹过来把它铲起来，骑在横上
        seat: leap ? { on: [742, 742], k: ride, sway: 1 } : undefined,
        ren: {
          x: 830,
          y: 1040 - hopAt * 40,
          h: leap ? lerp(400, 240, ride) : 400,
          pose: leap
            ? mix(
                air(1, 1),
                mix(
                  STAND,
                  { ...STAND, fl: [-260, 0], fr: [260, 0], hip: [0, 600], top: [20, 870] },
                  0.8,
                ),
                clamp((ride - 0.6) / 0.4),
              )
            : hopAt
              ? mix(STAND, air(0.7, -1), hopAt)
              : STAND,
          look: u < HIT ? [-0.9, 0.2 - drop * 0.3] : [-0.3, 0.5],
          mood: u < HIT ? "plain" : u < 0.56 ? "wide" : "happy",
          shadow: leap ? 0 : 0.35,
        },
        hand: {
          stops: [
            [0, 190, 900],
            [DROPS[0], 200, 910],
            [DROPS[1], 610, 430],
            [DROPS[2], 480, 640],
            [HIT, 486, 1092],
            [0.8, 640, 1240],
          ],
          clicks: [...DROPS, HIT],
          quick: 0.12,
        },
        tag: { x: 60, y: 176 },
        split: 1040,
      };
    },
  };
}

/* ================= 转场：“推移”，“有”像推土机一样把画面推走 ================= */
export async function change() {
  const library = await piece("lib-transitions"),
    tile = library.find('[data-group="type:transition.join"] [role=option][aria-label="推移"]'),
    fly = tile.querySelector("img").cloneNode(),
    tl = createTimeline({ zoom: 3.2 }),
    lane = tl.lane(),
    clips = [
      ["发呆", "#ff5c9a", [STAND, crouch(0.3)]],
      ["有", "#00796b", [run(0), run(0.5)]],
    ].map(([name, color, poses]) => tl.clip({ kind: "scene", name, film: thumbs(color, poses) })),
    join = tl.transition("推移");
  const S = 2.9,
    SEAM = 540;
  fly.style.cssText =
    "position:absolute;left:0;top:0;width:300px;border-radius:12px;outline:5px solid #f7f7f7;box-shadow:0 30px 60px #000c";
  const shelf = box(
    "top:300px;width:1080px;height:1400px;overflow:hidden;background:#252525;border-top:10px solid #171717",
    library.el,
  );
  const old = sheet(
      `${wall("#ff5c9a")}<path data-k="dots" fill="#ff7bb0"/>${ground(1004, "#e8427f")}`,
    ),
    next = sheet(
      `${wall("#00796b")}<path data-k="fan" fill="#0a8f7f"/>${ground(1004, "#005e53")}<path data-k="edge" fill="#ffc400"/><path data-k="rush" stroke="#fff" stroke-width="12" stroke-linecap="round" opacity=".6"/>`,
    );
  let dots = "";
  for (let i = -2; i < 9; i++)
    for (let j = 0; j < 8; j++) dots += circle(i * 170 + (j % 2) * 85, j * 140 + 20, 34);
  set(old.k.dots, { d: dots });
  let home;
  /** 新画面的左边走到哪：从右边进来，到头撞一下。 */
  const edge = (u) => 1080 * (1 - Math.min(1, ease.inOutQuad(seg(u, HIT, HIT + 0.24))));
  return {
    back: [old.el, next.el],
    front: [],
    panel: [tl.el, shelf],
    over: [fly],
    draw(u) {
      if (!home) {
        library.el.style.transform = "none";
        home = spotIn(library, tile.querySelector("img"));
      }
      const top = 430 - 300 - home[1] * S; // 要拎的那一排停在 y 1560 上下
      put(library, 24, top, S);
      if (u < 0.2) tile.dataset.hover = "";
      else delete tile.dataset.hover;
      const x = edge(u),
        moving = x > 0 && x < 1080;
      old.el.style.transform = `translate(${(x - 1080).toFixed(2)}px,0)`;
      show(old.el, x > 0);
      next.el.style.transform = `translate(${x.toFixed(2)}px,0)`;
      next.el.style.clipPath = "polygon(0 -200px, 2200px -200px, 2200px 1400px, 0 1400px)"; // 左边还是旧画面
      show(next.el, x < 1080);
      set(next.k.fan, {
        d: rays(462, 628, 16, 2000),
        transform: `rotate(${(u * 30).toFixed(1)} 462 628)`,
      });
      set(next.k.edge, { d: moving ? "M0 -100H24V1200H0Z" : "M0 0" });
      set(next.k.rush, {
        d: moving
          ? Array.from(
              { length: 9 },
              (_, i) => `M${700 + (i % 3) * 120} ${150 + i * 95}h${260 + (i % 4) * 90}`,
            ).join("")
          : "M0 0",
      });
      const hx = 24 + home[0] * S,
        hy = 1130 + 310 + top + home[1] * S,
        from = [hx, hy],
        to = [SEAM, 1130 + 190],
        k = seg(u, 0.1, HIT, ease.inOutCubic),
        hand = [lerp(from[0], to[0], k), lerp(from[1], to[1], k) - 60 * Math.sin(k * Math.PI)];
      fly.style.display = u > 0.08 && u < HIT + 0.02 ? "" : "none";
      fly.style.transform = `translate(${(hand[0] - 170).toFixed(1)}px,${(hand[1] - 110).toFixed(1)}px) rotate(${(-8 * Math.sin(k * Math.PI)).toFixed(2)}deg) scale(${lerp(1, 0.7, k).toFixed(3)})`;
      tl.view({ from: 0, px: 330, left: SEAM - 140 * seg(u, HIT, 0.8) });
      tl.ruler.set({ y: 8 });
      lane.set({ y: 84, h: 208 });
      const hit = u - HIT,
        squeeze = hit > 0 ? 0.4 * Math.exp(-hit * 10) : 0;
      clips[0].set({ from: -3, to: 0, y: 90, h: 194, picked: 1, bright: squeeze });
      clips[1].set({ from: 0, to: 4, y: 90, h: 194, picked: 1, bright: squeeze });
      join.el.style.transformOrigin = "50% 50%";
      join.set({
        at: 0,
        length: 0.62,
        y: 140,
        h: 144,
        alpha: hit >= 0 ? 1 : 0,
        scale: lerp(1.7, 1, clamp(spring(hit, { freq: 4.6, damping: 0.42 }), 0, 1.3)),
        picked: 1,
      });
      tl.playhead.set({ x: 400 + 40 * u, top: 22, bottom: 292 });
      // “有”贴着新画面的边推过来，到头往前栽一下
      const stop = spring(u - HIT - 0.24, { freq: 3.6, damping: 0.34 }),
        lean = moving ? 7 * seg(u, HIT, HIT + 0.1) : lerp(-9, 0, stop),
        big = {
          ...HOME,
          x: x + HOME.x + (moving ? -30 : -30 * (1 - stop)),
          skew: moving ? -lean : lean,
          show: x < 1080,
          depth: 26,
        };
      // “人”在发呆；一推，贴在边上滑出去，最后脸贴着画面的边
      const touch = x + 40,
        stand = 600,
        push = Math.min(stand, touch - 90),
        pressed = push < stand,
        flat = pressed ? clamp((300 - push) / 200) : 0;
      return {
        bg: u > HIT ? "#00796b" : "#ff5c9a",
        floor: 0,
        big,
        renFirst: true,
        ren: {
          x: Math.max(120, push),
          y: 1040,
          h: 500,
          pose: pressed
            ? mix(
                STAND,
                { ...STAND, hip: [-60, 640], top: [-150, 890], fl: [-330, 0], fr: [120, 0] },
                1 - flat,
              )
            : STAND,
          rot: pressed ? -10 * (1 - flat) : 0,
          sx: lerp(1, 0.4, flat),
          sy: lerp(1, 1.1, flat),
          pivot: 0,
          look: pressed ? [flat > 0.5 ? 0.4 : 1, 0] : [-0.8, -0.7],
          mood: pressed ? "wide" : "plain",
          blink: u > 0.2 && u < 0.27 ? 1 : 0,
          shadow: 0.35,
        },
        hand: {
          stops: [[0, from[0], from[1]]],
          follow:
            u < HIT + 0.02
              ? hand
              : [
                  lerp(to[0], 700, smooth((u - HIT) / 0.3)),
                  lerp(to[1], 1480, smooth((u - HIT) / 0.3)),
                ],
          hold: [[0.06, HIT]],
          clicks: [0.06, HIT],
        },
        tag: { x: 60, y: 176, away: x < 700 },
      };
    },
  };
}
