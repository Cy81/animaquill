// 打进输入框的那句要求（story.js 的 WISH）排好版：每个字多大、在哪、哪一刻落地，后来又落进时间轴的哪一格。
// 句子可以改：几行、一行几个字都行。字多了整块缩小，时间按字数重新排，总是在同样的几拍里打完。
import "./fonts.js";
import { chase, lerp } from "../../code/motion.js";
import { S16 } from "../../code/beat.js";
import { WISH } from "../../code/story.js";
import { letters, LANE, ROWS } from "../../code/page/ui.js";
import { FIRST_CLIP, LAST_CLIP } from "./times.js";

/** 一行一行的字，空的行不算。 */
const lines = WISH.map((line) => [...line.trim()]).filter((line) => line.length);
const LAST = lines.length - 1;
/** 用到的字，每个只留一个。 */
const used = [...new Set(lines.flat())];

/** 字模一行几格。字越多，格子越小，整张图不会大过显卡能放的。 */
const COLS = Math.max(4, Math.ceil(Math.sqrt(used.length)));
/** 每个字的字模。 */
export const font = letters(used, {
  size: Math.floor(2400 / COLS),
  cell: Math.floor(2544 / COLS),
  cols: COLS,
  gap: Math.ceil(96 / COLS),
});

/* ── 在哪里：单位是输入框自己的（space.js），左上角是原点 ── */
/** 字离输入框左边多远；第一行离上边多远。 */
export const LEFT = 50;
const TOP = 83;
/** 字最多排这么宽。 */
const ROOM = 870;
/** 标点：不剪成片段；在行尾时可以伸出去一点。 */
const MARK = /[\s\p{P}]/u;
/** 一行有几个字号宽，行尾的标点不算。 */
const measure = (line) =>
  line.reduce(
    (sum, ch, i) =>
      sum + (i && i === line.length - 1 && MARK.test(ch) ? 0 : font.cells[ch].advance),
    0,
  );
/** 整块字缩小多少：排不下才缩，1 是不缩。 */
export const SHRINK = Math.min(
  1,
  ROOM / (264 * Math.max(...lines.map(measure), 1)),
  5 / Math.max(lines.length, 1),
);
/** 字号，和两行离多远。 */
export const EM = 264 * SHRINK;
export const PITCH = 270 * SHRINK;

/* ── 哪一刻落地：单位是十六分音符 ── */
/** n 个字均匀地落在 from 到 to 之间，第 i 个在哪一刻；只有一个就在正中。 */
const spread = (from, to, i, n) => (n > 1 ? from + (i * (to - from)) / (n - 1) : (from + to) / 2);
/** n 个字落在 span 格里，每一下多重：一格一个字是 1。 */
const force = (span, n) => Math.min(1, span / Math.max(n - 1, 1));
/** 中间那几行一共几个字。 */
const MIDDLE = lines.slice(1, -1).flat().length;

/**
 * 每个字：ch 是什么字，row 第几行，wide 多宽，x、y 正中在哪，end 右边在哪，at 哪一刻落地。
 * heavy 是最后一行的：不是打出来的，是从镜头前砸下来的。force 是落得多重：打得越密，一下越轻，画面不会抖成一团、亮成一片。
 */
export const typed = [];
/** 每一行第一个字落地的时刻。 */
export const rowAt = [];
{
  let middle = 0;
  lines.forEach((line, row) => {
    let x = LEFT;
    line.forEach((ch, i) => {
      const wide = font.cells[ch].advance * EM;
      // 第一行开场前就在；中间的从第 1 格打到第 9 格；最后一行在第 12 到 14 格砸完
      const step =
        row === LAST
          ? spread(12, 14, i, line.length)
          : row === 0
            ? (i - line.length) * 2
            : spread(1, 9, middle++, MIDDLE);
      if (!i) rowAt.push(step * S16);
      typed.push({
        ch,
        row,
        wide,
        x: x + wide / 2 - (ch === "，" ? 30 * SHRINK : 0), // 逗号贴着前面的字
        y: TOP + (132 + 270 * row) * SHRINK,
        end: x + wide,
        at: step * S16,
        heavy: row === LAST,
        force: row === LAST ? force(2, line.length) : row === 0 ? 1 : force(8, MIDDLE),
      });
      x += wide;
    });
  });
}
/** 字占的那一块：[左, 上, 右, 下]。行尾的标点只有左边一小半有墨。 */
export const WORDS = [
  LEFT,
  TOP,
  Math.max(LEFT + EM, ...typed.map((c) => (MARK.test(c.ch) ? c.end - 0.45 * c.wide : c.end))),
  TOP + PITCH * Math.max(lines.length, 1),
];
/** 砸下来的那几下，整页跟着一下一下被拽回来。没有字也照样拽。 */
export const pulls = lines.length
  ? typed.filter((c) => c.heavy).map((c) => c.at)
  : [12, 13, 14].map((step) => step * S16);

/** 到这一刻落下了几个字。 */
export const landed = (t) => typed.findLastIndex((c) => t >= c.at - 1e-6) + 1;

/* ── 输入框有多高：打一行长一截，下面总留着再写一行和发送键的地方 ── */
const SPARE = [237, 210, 210, 242];
const heightAfter = (row) =>
  80 + 270 * (row + 2) * SHRINK + (SPARE[Math.max(row, 0)] ?? SPARE.at(-1));
/** 除了最后一行，每打一行，输入框有多高。 */
export const heights =
  lines.length > 1 ? lines.slice(0, -1).map((_, row) => heightAfter(row)) : [heightAfter(-1)];
/** 输入框这一刻有多高。 */
export const tall = (t) =>
  chase(
    t,
    heights.map((height, row) => [row ? rowAt[row] - 0.05 : -2, height]),
    { freq: 3.4, damping: 0.86 },
  );

/* ── 光标：字一落地就被推到字的后面；换行时像一道光甩下去 ── */
const caretStops = (side) => {
  const stops = [
    [Math.min(-1, (typed[0]?.at ?? 0) - 0.2), side === "x" ? LEFT : (typed[0]?.y ?? TOP + 132)],
  ];
  /** 比字早多久到：字打得密，就早得少一点。 */
  const lead = (i) => Math.min(0.06, 0.7 * (i ? typed[i].at - typed[i - 1].at : 1));
  typed.forEach((c, i) => {
    stops.push([c.at - lead(i), side === "x" ? c.end + 14 * SHRINK : c.y]);
    const next = typed[i + 1];
    if (!next || next.row === c.row) return;
    const wrap = next.at - lead(i + 1) - 0.006;
    stops.push([
      c.row === 0 ? wrap - 0.002 : Math.min(wrap, c.at + 0.09),
      side === "x" ? LEFT : next.y,
    ]);
  });
  return stops.toSorted((a, b) => a[0] - b[0]);
};
const across = caretStops("x"),
  down = caretStops("y"),
  quick = { freq: 9.5, damping: 0.82 };
/** 光标这一刻在哪：[x, y]。 */
export const caretAt = (t) => [chase(t, across, quick), chase(t, down, quick)];

/* ── 时间轴：前面几行落成上面一轨，后面几行落成下面一轨，从上往下念还是那句话 ── */
/** 前几行在上面一轨：五行里的两行。 */
const UPPER = LAST > 0 ? Math.max(1, Math.round(lines.length * 0.4)) : 0;
/** 两轨的样子：在哪、每一格的宽窄轮着来、颜色轮着来、字最大多大、飞过去时往上还是往下绕。 */
const TRACKS = [
  { lane: ROWS.sub, widths: [1], fills: ["#4e4e4e", "#5a5a5a"], em: 88, side: 1 },
  {
    lane: ROWS.pic,
    widths: [1.1, 0.9, 1.1, 1.1, 1.1, 1.1, 1, 1.1],
    fills: ["#5c4a86", "#4b3d72", "#66519a"],
    em: 104,
    side: -1,
  },
];
/** 每一格片段：是哪个字（c）、那一轨的第几格（n）、在编辑器的哪里、多大、什么颜色、哪一刻落下。播放头扫到哪，哪一块落下来。 */
export const clips = TRACKS.flatMap(({ lane: [y, h], widths, fills, em, side }, track) => {
  const chars = typed.filter((c) => !MARK.test(c.ch) && c.row < UPPER === (track === 0)),
    share = chars.map((_, n) => widths[n % widths.length]),
    all = share.reduce((a, b) => a + b, 0),
    room = LANE.w - 4 * chars.length;
  let x = LANE.x;
  return chars.map((c, n) => {
    const w = (share[n] / all) * room;
    const clip = {
      c,
      n,
      x,
      y,
      w,
      h,
      side,
      fill: fills[n % fills.length],
      em: Math.min(em, w / (0.94 * font.cells[c.ch].advance)),
      at: lerp(FIRST_CLIP, LAST_CLIP, (x + w / 2 - LANE.x) / LANE.w),
    };
    x += w + 4;
    return clip;
  });
});
