// 时间轴：头几帧和上一场（sky）最后的样子一模一样（播放条、字、四个片段、配乐、音效），然后收成窄窄的一条，把地方让给属性面板。
// 播放头从头到尾没停过。片段里的小画抄自 scenes/sky/desk.js。
import { aiMark } from "../../code/ai-marks.js";
import { lerp, random, seg, smoother } from "../../code/motion.js";
import { createTimeline, timecode } from "../../code/timeline.js";
import { piece } from "../../code/ui.js";

const ZOOM = 3,
  START = 11.8; // 这一场的 0 秒在时间轴的第几秒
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
const CLIPS = [
  ["海底", 0, 2.9],
  ["海面", 2.9, 4.6],
  ["雷暴", 4.6, 6.2],
  ["太空", 6.2, 40],
];
const PAD = (s) =>
    0.32 +
    0.2 * Math.sin(s * 1.7) +
    0.16 * Math.sin(s * 23) * Math.sin(s * 5.1) +
    (s > 6.2 ? 0.16 : 0),
  HITS = (s) =>
    [0.4, 3.1, 5.0, 5.4, 5.9, 6.2, 10.2].reduce(
      (m, a) => (s < a ? m : m + 0.9 * Math.exp(-(s - a) * 3.4)),
      0.02,
    ) *
    (0.7 + 0.3 * Math.sin(s * 71));

export async function createTracks(panel) {
  const strip = await piece("transport"),
    tl = createTimeline({ zoom: ZOOM });
  strip.inner.style.width = `${1080 / 2.95}px`;
  strip.find("[aria-label='播放'] svg").innerHTML =
    `<rect x="5" y="3" width="5" height="18" rx="1"/><rect x="14" y="3" width="5" height="18" rx="1"/>`; // 一直在放
  const clock = strip.find("output");
  if (clock.nextElementSibling) clock.nextElementSibling.textContent = `| ${timecode(14)}`;
  tl.el.style.zIndex = 3;
  strip.el.style.zIndex = 4;
  panel.append(tl.el, strip.el);
  const lanes = [tl.lane(), tl.lane(), tl.lane(), tl.lane()],
    film = CLIPS.map(([name], i) => tl.clip({ kind: "scene", name, film: FILMS[i] })),
    words = [
      tl.clip({ kind: "text", name: "一句话。" }),
      tl.clip({ kind: "text", name: "哪里怪怪的？" }),
    ],
    music = tl.clip({ kind: "music", name: "配乐", loud: PAD }),
    sound = tl.clip({ kind: "sfx", name: "风、雷", loud: HITS });
  const marks = CLIPS.map(([, from, to]) => {
    const mark = aiMark("clip", {
      x: 0,
      y: 0,
      width: ((Math.min(to, 14) - from) * 84 - 4) / ZOOM,
      height: 188 / ZOOM,
    });
    mark.el.style.transformOrigin = "0 0";
    mark.el.style.zIndex = 3;
    tl.el.append(mark.el);
    return mark;
  });
  return (t) => {
    const now = START + t,
      k = smoother(seg(t, 0.3, 0.72)),
      gone = 1 - seg(k, 0, 0.55),
      px = lerp(84, 118, k),
      left = lerp(now * 84, 470 + 12 * t, k),
      y = lerp(268, 62, k);
    clock.textContent = timecode(now);
    strip.el.style.display = gone > 0 ? "" : "none";
    strip.el.style.opacity = gone;
    strip.el.style.transform = `translate(0,${(-110 * k).toFixed(1)}px) scale(2.95)`;
    tl.view({ from: now, px, left });
    tl.ruler.set({ y: lerp(112, 0, k) });
    tl.playhead.set({ at: now, top: lerp(138, 14, k), bottom: lerp(900, 164, k) });
    [
      [584, 122],
      [462, 122],
      [260, 202],
      [184, 76],
    ].forEach(([at, h], i) => lanes[i].set({ y: at - 200 * k, h, alpha: gone }));
    CLIPS.forEach(([, from, to], i) => {
      film[i].set({ from, to, y, h: lerp(188, 98, k), ai: 0.55 * (1 - gone) });
      marks[i].el.style.display = gone > 0 ? "" : "none";
      marks[i].el.style.opacity = gone;
      marks[i].el.style.transform =
        `translate(${(left + (from - now) * px).toFixed(1)}px,${y.toFixed(1)}px) scale(${((ZOOM * px) / 84).toFixed(4)},${((ZOOM * lerp(188, 98, k)) / 188).toFixed(4)})`;
    });
    words[0].set({ from: 7.8, to: 9.1, y: 192 - 200 * k, h: 58, alpha: gone });
    words[1].set({ from: 10.2, to: 11.72, y: 192 - 200 * k, h: 58, alpha: gone });
    music.set({ from: 0, to: 14, y: 470 + 160 * k, h: 106, alpha: gone });
    sound.set({ from: 0.3, to: 11.6, y: 592 + 160 * k, h: 106, alpha: gone });
  };
}
