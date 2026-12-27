// 软件的窗口：顶栏从上面落下来，时间轴从下面顶上来。顶栏和播放那一条是从真软件搬来的，片段用 code/timeline.js。
import { aiMark } from "../../code/ai-marks.js";
import { clamp, ease, lerp, random, seg, spring } from "../../code/motion.js";
import { createTimeline, timecode } from "../../code/timeline.js";
import { piece } from "../../code/ui.js";
import { BAR, SPLIT, T } from "./times.js";

const ZOOM = 3,
  PX = 84, // 一秒多少像素
  ROWS = { strip: 10, ruler: 112, text: 192, film: 268, music: 470, fx: 592 }; // 离分界线多远

/* ---------- 片段里的小画：和刚才飞过的四个地方一样 ---------- */
const picture = (body, w = 150, h = 100) => ({
  src: `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}<path d="M${w - 0.5} 0v${h}" stroke="#0007"/></svg>`)}")`,
  ratio: w / h,
});
const ramp = (id, ...stops) =>
  `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("")}</linearGradient></defs><rect width="100%" height="100%" fill="url(#${id})"/>`;
const snake = (d, k = 1) =>
  `<path d="${d}" fill="none" stroke="#1fae82" stroke-width="${9 * k}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#c8e98c" stroke-width="${2 * k}" stroke-linecap="round" transform="translate(0 ${-3 * k})"/>`;
const r = random(4),
  dots = (n, w, h, ink) =>
    Array.from(
      { length: n },
      () =>
        `<circle cx="${(r() * w).toFixed(1)}" cy="${(r() * h).toFixed(1)}" r="${(0.4 + r() * 0.9).toFixed(1)}" fill="${ink}"/>`,
    ).join("");
const FILMS = [
  picture(
    `${ramp("a", [0, "#2fb6c9"], [0.5, "#0e5a86"], [1, "#07294f"])}<path d="M30 0L6 100H46L52 0ZM92 0L84 100H128L110 0Z" fill="#bff6ff" opacity=".18"/>${snake("M8 74C34 40 52 92 78 60S118 46 134 52")}${dots(12, 150, 100, "#c9f7ff")}`,
  ),
  picture(
    `${ramp("b", [0, "#5a2f7c"], [0.45, "#f0765c"], [0.66, "#ffc07a"], [0.67, "#2a5f8f"], [1, "#0f2f5c"])}<path d="M52 72Q74 44 96 72" fill="#fff" opacity=".75"/>${snake("M66 96C60 74 84 60 74 40S84 18 82 14")}`,
  ),
  picture(
    `${ramp("c", [0, "#1d1a42"], [1, "#0b0b20"])}<ellipse cx="86" cy="42" rx="60" ry="40" fill="#6d63c9" opacity=".6"/><path d="M96 0L80 34L92 36L70 78L80 48L68 46Z" fill="#eef2ff"/>${snake("M34 98C24 76 52 66 40 44S52 18 50 12")}`,
  ),
  picture(
    `${ramp("d", [0, "#060a24"], [1, "#141a48"])}${dots(46, 150, 80, "#dfe6ff")}<circle cx="75" cy="292" r="226" fill="#2a3a86"/><circle cx="75" cy="292" r="226" fill="none" stroke="#6fb6ff" stroke-width="2.500"/>${snake("M18 58C40 24 58 70 84 40S116 30 130 24", 0.9)}<circle cx="132" cy="12" r="5" fill="#f4f1e6"/>`,
  ),
];
/** 四个片段在时间轴上的 [从, 到]：第三段从这一场的 0 秒开始。 */
const START = 4.6;
const CLIPS = [
  [0, 2.9],
  [2.9, START],
  [START, START + T.burst],
  [START + T.burst, 14],
];
const TUNES = {
  pad: (s) =>
    0.32 +
    0.2 * Math.sin(s * 1.7) +
    0.16 * Math.sin(s * 23) * Math.sin(s * 5.1) +
    (s > 6.2 ? 0.16 : 0),
  hits: (s) =>
    [0.4, 3.1, 4.6 + 0.4, 5.4, 5.9, 6.2, 10.2].reduce(
      (m, a) => (s < a ? m : m + 0.9 * Math.exp(-(s - a) * 3.4)),
      0.02,
    ) *
    (0.7 + 0.3 * Math.sin(s * 71)),
};

export async function createDesk() {
  const el = document.createElement("div"),
    top = document.createElement("div"),
    low = document.createElement("div");
  el.style.cssText = "position:absolute;inset:0;overflow:hidden";
  top.style.cssText = `position:absolute;left:0;top:0;width:1080px;height:${BAR}px;background:#171717;overflow:hidden`;
  low.style.cssText = `position:absolute;left:0;top:0;width:1080px;height:1200px;background:#202020;border-top:10px solid #171717`;
  const [title, strip] = await Promise.all([piece("title-bar"), piece("transport")]);
  title.el.style.transform = "scale(2.9)";
  strip.inner.style.width = `${1080 / 2.95}px`;
  strip.el.style.transform = `translate(0,0) scale(2.95)`;
  // 一直在放：播放按钮换成暂停的样子
  strip.find("[aria-label='播放'] svg").innerHTML =
    `<rect x="5" y="3" width="5" height="18" rx="1"/><rect x="14" y="3" width="5" height="18" rx="1"/>`;
  const clock = strip.find("output");
  const tl = createTimeline({ zoom: ZOOM });
  top.append(title.el);
  low.append(tl.el, strip.el);
  el.append(low, top);
  const lanes = [tl.lane(), tl.lane(), tl.lane(), tl.lane()];
  const names = String(aq.param("clips")).split(/\s+/);
  const film = CLIPS.map((_, i) =>
      tl.clip({ kind: "scene", name: names[i] ?? "", film: FILMS[i] }),
    ),
    words = [
      tl.clip({ kind: "text", name: String(aq.param("one")) }),
      tl.clip({ kind: "text", name: String(aq.param("two")) }),
    ],
    music = tl.clip({ kind: "music", name: "配乐", loud: TUNES.pad }),
    sound = tl.clip({ kind: "sfx", name: "风、雷", loud: TUNES.hits });
  const TALL = 188;
  // 片段上 AI 的绿记号，按真界面的尺寸画好再放大
  const marks = CLIPS.map(([a, b]) => {
    const mark = aiMark("clip", {
      x: 0,
      y: 0,
      width: ((b - a) * PX - 4) / ZOOM,
      height: TALL / ZOOM,
    });
    mark.el.style.transformOrigin = "0 0";
    mark.el.style.zIndex = 3;
    tl.el.append(mark.el);
    return mark;
  });
  return {
    el,
    /** k 是窗口合上了多少（会冲过头一点再回来）。 */
    draw(t, k) {
      el.style.display = k > 0.001 ? "" : "none";
      if (k <= 0.001) return;
      top.style.transform = `translateY(${(-(BAR + 30) * (1 - k)).toFixed(2)}px)`;
      low.style.transform = `translateY(${lerp(1960, SPLIT, k).toFixed(2)}px)`;
      const now = START + t;
      clock.textContent = timecode(now);
      if (clock.nextElementSibling) clock.nextElementSibling.textContent = `| ${timecode(14)}`;
      tl.view({ from: 0, px: PX, left: 0 });
      tl.ruler.set({ y: ROWS.ruler });
      tl.playhead.set({ at: now, top: ROWS.ruler + 26, bottom: 900 });
      lanes[0].set({ y: ROWS.fx - 8, h: 122 });
      lanes[1].set({ y: ROWS.music - 8, h: 122 });
      lanes[2].set({ y: ROWS.film - 8, h: TALL + 14 });
      lanes[3].set({ y: ROWS.text - 8, h: 76 });
      // 四个片段一拍两个地落下来，盖上记号
      CLIPS.forEach(([from, to], i) => {
        const u = t - (T.shrink + 0.16 + i * 0.1),
          drop = 1 - spring(u, { freq: 3.4, damping: 0.55 }),
          x = from * PX,
          y = ROWS.film - Math.max(-0.12, drop) * 150;
        film[i].set({
          from,
          to,
          y,
          h: TALL,
          alpha: clamp(u / 0.05),
          lift: clamp(drop),
          slide: 0,
          bright: 0.5 * Math.exp(-Math.max(0, u - 0.12) * 9) * (u > 0.12 ? 1 : 0),
        });
        const v = u - 0.16,
          pop = spring(v, { freq: 4.4, damping: 0.5 });
        marks[i].el.style.opacity = clamp(v / 0.04);
        marks[i].el.style.transform =
          `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${ZOOM},${(ZOOM * lerp(1.35, 1, clamp(pop, 0, 1.3))).toFixed(4)})`;
      });
      const rise = (n) =>
        (1 - ease.outCubic(seg(t, T.shrink + 0.2 + n * 0.06, T.shrink + 0.55 + n * 0.06))) * 90;
      words[0].set({ from: START + T.say, to: START + T.seat, y: ROWS.text + rise(0), h: 58 });
      words[1].set({ from: START + T.shrink, to: START + 7.12, y: ROWS.text + rise(0), h: 58 });
      music.set({ from: 0, to: 14, y: ROWS.music + rise(1), h: 106 });
      sound.set({ from: 0.3, to: 11.6, y: ROWS.fx + rise(2), h: 106 });
    },
  };
}
