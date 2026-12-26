// 排字：不管几个字，都排成差不多大的一整块。先试分成几行最合适，每一行再撑满同样的宽，字少的一行就高一点。
import { clamp } from "../motion.js";

/** 用什么字体。 */
export const FACE = '"Noto Sans SC"';
/** 字和字、行和行最多隔多远。字小了，跟着变小。 */
const GAP = [23, 20];
/** 字可以压扁到几成、拉高到几倍，再多就难看了。最好看的是 LIKED。 */
const [FLAT, TALL, LIKED] = [0.6, 1.45, 0.85];
/** 最多几行。 */
const MOST_ROWS = 14;
/** 量字用的字号。 */
const EM = 400;

/** 一个一个撑满格子的方块字；别的（英文、数字）按词排，保住字母自己的宽窄。 */
const SQUARE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
/** 不能放在一行开头的标点。 */
const TRAILING = /^[，。！？、：；…」』）】》,.!?:;)]/u;

/** 这几个字撑满格子以后要粗细一致、笔画不糊在一起，字重是照着眼睛挑的。 */
const WEIGHTS = { 五: 760, 彩: 800, 斑: 760, 斓: 640, 的: 780, 黑: 720 };
/** 别的字按笔画多少挑字重：墨占得越满，用得越细。要等字体到了再量。 */
export function weightOf(text) {
  if (Object.hasOwn(WEIGHTS, text)) return WEIGHTS[text];
  if (!SQUARE.test(text)) return 800;
  if (!measured.has(text)) {
    const pen = new OffscreenCanvas(120, 120).getContext("2d", { willReadFrequently: true });
    pen.font = `800 100px ${FACE}`;
    pen.fillText(text, 10, 98);
    const { data } = pen.getImageData(0, 0, 120, 120);
    let ink = 0;
    for (let i = 3; i < data.length; i += 4) ink += data[i] / 255;
    measured.set(text, Math.round(clamp(840 - (ink / 10000 - 0.42) * 1100, 600, 840)));
  }
  return measured.get(text);
}
/** 量过的字，不再量第二遍。 */
const measured = new Map();

/** 等这些字的字体到齐：没挑过字重的先要能量的那一种，再要真正用的。 */
export async function loadFaces(text) {
  const load = (weight) => document.fonts.load(`${weight} 100px ${FACE}`, `${text}国H`);
  if ([...text].some((char) => !Object.hasOwn(WEIGHTS, char))) await load(800);
  await Promise.all([...new Set([...text].map(weightOf))].map(load));
}

/** 把一句话拆成一块一块：方块字一字一块，英文一词一块，太长的词断开。space 是前面有没有空格。 */
function pieces(line) {
  const all = [];
  for (const { 0: found, index } of line.matchAll(
    /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]|[^\s\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]{1,12}/gu,
  ))
    all.push({ text: found, space: all.length > 0 && /\s/.test(line[index - 1] ?? "") });
  return all;
}

/** 量一块字的墨迹：从哪里量起（left、top）、多宽、多高、自然的宽高比。 */
function measure(pen, { text, space }) {
  const square = SQUARE.test(text),
    font = `${weightOf(text)} ${EM}px ${FACE}`;
  pen.font = font;
  const ink = pen.measureText(text);
  let [left, right, top, bottom] = [
    ink.actualBoundingBoxLeft,
    ink.actualBoundingBoxRight,
    ink.actualBoundingBoxAscent,
    ink.actualBoundingBoxDescent,
  ];
  if (square) {
    // “一”“丨”这样扁的、窄的，照整个字的格子放，不撑成一块黑
    const full = pen.measureText("国");
    if (left + right < EM * 0.6)
      [left, right] = [full.actualBoundingBoxLeft, full.actualBoundingBoxRight];
    if (top + bottom < EM * 0.6)
      [top, bottom] = [full.actualBoundingBoxAscent, full.actualBoundingBoxDescent];
  } else {
    // 小写和标点站在同一条线上，最矮也按大写字母的高算
    top = Math.max(top, pen.measureText("H").actualBoundingBoxAscent);
    bottom = Math.max(bottom, 0);
  }
  const [w, h] = [left + right, top + bottom];
  return { text, font, space, left, top, w, h, wide: square ? 1 : w / h };
}

/** 把一串分成 count 行，最宽的一行尽量窄。标点不放在行首。 */
function wrap(items, count) {
  const width = [0];
  items.forEach((each, i) => width.push(width[i] + each.wide));
  // best[r][i]：前 i 块分成 r 行，最宽的一行有多宽、最后一行从哪一块开始
  const best = [[[0, 0]]];
  for (let row = 1; row <= count; row++) {
    best.push([]);
    for (let end = row; end <= items.length; end++)
      for (let start = row - 1; start < end; start++) {
        const before = best[row - 1][start];
        if (!before) continue;
        const poor = start > 0 && TRAILING.test(items[start].text) ? 1000 : 0,
          worst = Math.max(before[0], width[end] - width[start] + poor);
        if (!best[row][end] || worst < best[row][end][0]) best[row][end] = [worst, start];
      }
  }
  const rows = [];
  for (let row = count, end = items.length; row > 0; row--) {
    const start = best[row][end][1];
    rows.unshift(items.slice(start, end));
    end = start;
  }
  return rows;
}

/** 去掉小数的零头。 */
const tidy = (v) => Math.round(v * 100) / 100;

/** 这样分行，每一行多高、整块多宽多高，有多好（score，越大越好）。 */
function fit(rows, room) {
  const most = Math.max(...rows.map((row) => row.length)),
    gapX = Math.min(GAP[0], (0.09 * room.w) / most),
    gapY = Math.min(GAP[1], (0.08 * room.h) / rows.length),
    spare = room.h - gapY * (rows.length - 1);
  // 一行里的空格也占地方
  const wide = rows.map((row) =>
    row.reduce((sum, each, i) => sum + each.wide + (i && each.space ? 0.2 : 0), 0),
  );
  const heights = (w) => rows.map((row, i) => (w - gapX * (row.length - 1)) / wide[i]);
  const total = (list) => list.reduce((a, b) => a + b, 0);
  const natural = spare / total(heights(room.w));
  // 太高的收窄整块，太扁的不拉满高
  const w = natural < FLAT ? (room.w * natural) / FLAT : room.w,
    stretch = clamp(natural, FLAT, TALL),
    tall = heights(w).map((h) => h * stretch),
    h = total(tall) + gapY * (rows.length - 1);
  return {
    rows,
    wide,
    tall,
    gapX,
    gapY,
    w,
    h,
    score: (w * h) / Math.abs(natural / LIKED) ** (natural > LIKED ? 1 : -1),
  };
}

/**
 * 把 text 排进画面的一块地方（room：x、y、w、h）。给回每一块字用什么字体、画在哪个格子（cell），
 * 和整块字占多大（block），没有字时 block 是空的。
 * 字里有换行就照着分行，没有就自己分。
 */
export function layout(text, room) {
  const pen = new OffscreenCanvas(1, 1).getContext("2d"),
    lines = String(text)
      .split("\n")
      .map((line) => pieces(line).map((each) => measure(pen, each)))
      .map((line) => line.filter((each) => each.w > 0 && each.h > 0))
      .filter((line) => line.length);
  if (!lines.length) return { cells: [], block: undefined };
  let best = fit(lines, room);
  if (lines.length === 1)
    for (let count = 2; count <= Math.min(lines[0].length, MOST_ROWS); count++) {
      const next = fit(wrap(lines[0], count), room);
      if (next.score > best.score) best = next;
    }
  const { rows, wide, tall, gapX, gapY, w, h } = best,
    block = { x: room.x + (room.w - w) / 2, y: room.y + (room.h - h) / 2, w, h },
    cells = [];
  let y = block.y;
  rows.forEach((row, i) => {
    const unit = (w - gapX * (row.length - 1)) / wide[i]; // 宽高比是 1 的一块有多宽
    let x = block.x;
    row.forEach((each, k) => {
      if (k && each.space) x += 0.2 * unit;
      const cell = { x: tidy(x), y: tidy(y), w: tidy(each.wide * unit), h: tidy(tall[i]) };
      cells.push({ ...each, cell });
      x += cell.w + gapX;
    });
    y += tall[i] + gapY;
  });
  return { cells, block };
}
