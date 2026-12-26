// 巨字的排版：按字的墨迹（不是字框）对齐，每一行都撑满同样的宽度，左右边缘是齐的。
import { make } from "./svg.js";

/** 大字的字体。 */
export const FACE = '900 1000px "Noto Sans SC"';
/** 只用来量字的画笔。 */
const pen = document.createElement("canvas").getContext("2d");

/** 一个字在 1000 号时墨迹的左、右、上、下，离它的原点多远。 */
function ink(char) {
  if (!char.trim()) return { char, left: 0, right: 240, up: -Infinity, down: -Infinity }; // 空格
  pen.font = FACE;
  const m = pen.measureText(char);
  return {
    char,
    left: -m.actualBoundingBoxLeft,
    right: m.actualBoundingBoxRight,
    up: m.actualBoundingBoxAscent,
    down: m.actualBoundingBoxDescent,
  };
}

/** 参数里的一段字拆成一行一行：用 / 或者回车分开，空的行不要。 */
export const linesOf = (text) =>
  String(text)
    .split(/[/\n]/)
    .map((line) => line.trim())
    .filter(Boolean);

/**
 * 把几行字排进 box（x、y、宽、高）。每一行撑满 box 的宽，高度靠轻微的拉长压扁凑，最多到 stretch 的范围；
 * 还是太高（一行只有一两个字），就整个缩小，左右居中。over 是允许比框高出多少。
 * 给回每一行的位置和大小，和每个字的中心 cx、cy，以及画它要用的缩放。
 */
export function setLines(lines, box, { gap, stretch, over = 0 }) {
  const tight = 35; // 字和字的墨迹隔多远，千分之一字号
  const space = Math.min(gap, box.h / 4 / lines.length);
  const room = box.h - space * (lines.length - 1);
  const rows = lines.map((line) => {
    const inks = [...line].map(ink);
    const wide = inks.reduce((sum, i) => sum + i.right - i.left, 0) + tight * (inks.length - 1);
    const up = Math.max(...inks.map((i) => i.up));
    const down = Math.max(...inks.map((i) => i.down));
    return { inks, wide, up, down, k: Math.min(box.w / wide, box.h / (up + down)) };
  });
  const highOf = () => rows.reduce((sum, row) => sum + (row.up + row.down) * row.k, 0);
  const fit = (room + over) / (highOf() * stretch[0]);
  if (fit < 1) for (const row of rows) row.k *= fit;
  const natural = highOf();
  const sy = Math.min(Math.max(room / natural, stretch[0]), stretch[1]);
  let y = box.y + (room - natural * sy) / 2;
  return rows.map(({ inks, wide, up, down, k }) => {
    const w = k === box.w / wide ? box.w : wide * k;
    const h = (up + down) * k * sy;
    const base = y + up * k * sy;
    let x = box.x + (box.w - w) / 2;
    const row = { x, y, w, h, cx: box.x + box.w / 2, cy: y + h / 2 };
    row.glyphs = inks.map((i) => {
      const width = (i.right - i.left) * k;
      const glyph = {
        char: i.char,
        cx: x + width / 2,
        cy: row.cy,
        kx: k,
        ky: k * sy,
        dx: -((i.left + i.right) / 2),
        dy: (base - row.cy) / (k * sy),
      };
      x += width + tight * k;
      return glyph;
    });
    y += h + space;
    return row;
  });
}

/** 一行字占的框：[左, 上, 右, 下]。 */
export const boxOfRow = ({ x, y, w, h }) => [x, y, x + w, y + h];

/** 把一行画进 parent，mark 里有的字用 marked 的颜色。每个字外面一层 g，原点在字的正中，动画只管这一层的 transform。 */
export function drawRow(row, parent, fill, mark = "", marked = fill) {
  const group = make("g", {}, parent);
  const glyphs = row.glyphs.map((glyph) => {
    const holder = make("g", {}, group);
    const text = make(
      "text",
      {
        transform: `scale(${glyph.kx} ${glyph.ky})`,
        x: glyph.dx,
        y: glyph.dy,
        fill: mark.includes(glyph.char) ? marked : fill,
        "font-family": "Noto Sans SC",
        "font-weight": 900,
        "font-size": 1000,
      },
      holder,
    );
    text.textContent = glyph.char;
    return { ...glyph, holder };
  });
  return { ...row, group, glyphs };
}
