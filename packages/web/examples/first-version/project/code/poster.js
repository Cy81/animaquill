// 片子里的那张海报：白底、四行巨字、两条细线、几行小字、左下一个小小的标。只有 HTML 和 SVG，放多大都清楚。
// 海报上的字都在开头两张表里：改了，写着它的镜头（logo、edit）一起变。
// 这里只管“摆好的样子”：每个字、标、小字的 el.style.transform 归用的镜头管，变换的中心都在各自的正中。
import { LOGO } from "./logo.js";
import { NAME, SITE } from "./story.js";

/** 海报的尺寸，单位是像素；lines 是标题，正好四行，字多了会一起变小。 */
export const POSTER = {
  lines: ["让 AI", "做视频，", "你随时", "接手。"],
  left: 84,
  right: 996,
  top: 412, // 第一行字格的上沿
  em: 196, // 字号
  advance: 190, // 一个汉字占的宽，比字号小一点，收紧
  pitch: 200, // 行距；字格 190 × 200，参考线就是它
  logo: { x: 121, y: 1282, size: 84 }, // 标的正中和大小
};

/** “还能改吗”那一镜改完以后的标题：最后一行换了词，最后的句号被拎起来当太阳。也是正好四行。 */
export const EDITED = ["让 AI", "做视频，", "你随时", "能改。"];

/** 小字，一条一句。空着就不画，长了会变小，不会压到旁边的。 */
const NOTES = {
  name: NAME, // 左上：软件的名字
  kind: "AI 视频编辑器", // 上面正中：它是什么
  year: "2026", // 右上：年份
  price: "开源免费", // 标的右边，第一行
  where: "电脑浏览器打开就用", // 标的右边，第二行
  version: "1.0", // 再往右，第一行：版本号
  edition: "第一版", // 再往右，第二行
  site: SITE, // 左下：网址
  length: "片长 33 秒", // 右下：片子多长
};

/** 纸和墨的颜色。 */
const PAPER = "#f4f4f2";
const INK = "#171717";

/** 900 字重里每个字符的 [占宽, 墨迹左, 上, 右, 下]，单位是字号，从基线量起。写死，就不用等字体载入。 */
const SHAPES = {
  "，": [0.56, 0.172, -0.25, 0.438, 0.156],
  "。": [0.5, 0.016, -0.25, 0.375, 0.094],
  "！": [0.5, 0.141, -0.75, 0.359, 0.016],
  "？": [0.56, 0.031, -0.766, 0.484, 0.016],
  "、": [0.5, 0.031, -0.266, 0.375, 0.078],
  "：": [0.5, 0.141, -0.672, 0.359, 0.016],
  A: [0.66, -0.016, -0.75, 0.672, 0],
  I: [0.35, 0.078, -0.75, 0.266, 0],
  " ": [0.24, 0, 0, 0, 0],
};
/** 数字、大写、小写字母各占多宽，单位是字号。 */
const LATIN =
  "0.609 0.609 0.609 0.609 0.609 0.609 0.609 0.609 0.609 0.609|0.66 0.695 0.667 0.729 0.63 0.604 0.733 0.774 0.35 0.586 0.708 0.598 0.877 0.764 0.786 0.687 0.786 0.708 0.639 0.64 0.763 0.643 0.935 0.657 0.608 0.619|0.606 0.658 0.537 0.658 0.596 0.398 0.616 0.658 0.321 0.323 0.634 0.332 0.985 0.658 0.637 0.658 0.658 0.464 0.51 0.445 0.654 0.607 0.897 0.598 0.604 0.532"
    .split("|")
    .map((s) => s.split(" ").map(Number));
/** 一个汉字占多宽，单位是字号。 */
const TIGHT = POSTER.advance / POSTER.em;

/** 一个字符占多宽、墨迹在哪，写法和 SHAPES 一样。 */
function shapeOf(ch) {
  if (SHAPES[ch]) return SHAPES[ch];
  const code = ch.codePointAt(0),
    at = [48, 65, 97].findIndex((from, k) => code >= from && code < from + LATIN[k].length);
  if (at < 0 && code < 0x80) return [0.4, 0.05, -0.75, 0.35, 0.1]; // 半角的标点
  if (at < 0) return [TIGHT, 0.012, -0.86, 0.985, 0.1]; // 汉字
  const w = LATIN[at][code - [48, 65, 97][at]];
  return [
    w,
    0.03,
    at === 2 ? -0.82 : -0.75,
    w - 0.03,
    at === 2 && "gjpqy".includes(ch) ? 0.23 : 0.01,
  ];
}
/** 一行字占多宽，单位是字号。 */
export const widthOf = (text) => [...text].reduce((sum, ch) => sum + shapeOf(ch)[0], 0);

/**
 * 标题排好的样子：字号（size）、每一行写到哪里为止（ends），和每个字 { ch, row, x, y, w, h, left, top }：
 * x、y 是墨迹的正中，w、h 是墨迹多大，left、top 是字格的左上角离墨迹的左上角多远。
 */
export function layoutTitle(lines) {
  const { left, right, top, em, pitch } = POSTER,
    size = Math.min(em, (right - left) / Math.max(...lines.map(widthOf), 1e-3));
  const letters = [];
  const ends = lines.map((line, row) => {
    let pen = left;
    const base = top + pitch * row + (pitch + 0.76 * size) / 2; // 汉字的墨迹在行格里上下居中
    for (const ch of line) {
      const [wide, l, t, r, b] = shapeOf(ch);
      if (ch.trim())
        letters.push({
          ch,
          row,
          x: pen + ((l + r) / 2) * size,
          y: base + ((t + b) / 2) * size,
          w: (r - l) * size,
          h: (b - t) * size,
          left: -l * size,
          top: (-t - 1.16) * size, // 字体的上沿 1.16、下沿 0.288：行高等于它们的和，基线就落在 1.16 处
        });
      pen += wide * size;
    }
    return pen;
  });
  return { size, ends, letters };
}

/** 加一个绝对定位的 div。 */
const div = (css, parent) => {
  const el = document.createElement("div");
  el.style.cssText = `position:absolute;${css}`;
  parent?.append(el);
  return el;
};

/** 把一个排好的字放进 parent。 */
export function drawLetter({ ch, x, y, w, h, left, top }, size, parent) {
  const el = div(
    `left:${x - w / 2}px;top:${y - h / 2}px;width:${w}px;height:${h}px;transform-origin:50% 50%`,
    parent,
  );
  div(
    `left:${left}px;top:${top}px;font:900 ${size}px/1.448 'Noto Sans SC',sans-serif;white-space:pre`,
    el,
  ).textContent = ch;
  return el;
}

/** 参考线：两边的留白和字格，淡到刚好看得见。 */
function drawGuides(parent) {
  const { left, right, top, pitch, advance } = POSTER;
  const guides = div("left:0;top:0;width:1080px;height:1920px;opacity:.09", parent);
  for (let x = left; x <= right; x += advance)
    div(`left:${x - 0.5}px;top:0;width:1px;height:1920px;background:${INK}`, guides);
  for (let y = top - pitch * 2; y < 1920; y += pitch)
    div(`left:0;top:${y - 0.5}px;width:1080px;height:1px;background:${INK}`, guides);
  return guides;
}

/** 小字和细线。给回每一条的 { el, x, y, w, h, text }，x、y 是正中；细线的 text 是空的。 */
function drawNotes(parent) {
  const { left, right, advance } = POSTER,
    notes = [];
  const add = (x, y, w, h, css, text = "") => {
    const el = div(
      `left:${x - w / 2}px;top:${y - h / 2}px;width:${w}px;height:${h}px;${css}`,
      parent,
    );
    el.textContent = text;
    notes.push({ el, x, y, w, h, text });
  };
  const rule = (y) => add((left + right) / 2, y, right - left, 2, `background:${INK}`);
  /** 一条小字：wide 是给它留的宽，room 是最多能占多宽，再长就缩小。 */
  const word = (x, y, wide, room, text, { weight = 500, align = "left", dim = 1 } = {}) => {
    if (!text.trim()) return;
    const long = widthOf(text) * 1.03, // 细一点的汉字比 900 的宽一点
      size = Math.min(27, room / long),
      w = long * size > wide * 1.12 ? long * size : wide;
    add(
      align === "left" ? x + w / 2 : x - w / 2,
      y,
      w,
      size * 1.3,
      `font:${weight} ${size}px/${size * 1.3}px 'Noto Sans SC',sans-serif;white-space:nowrap;text-align:${align};color:color-mix(in srgb,${INK} ${dim * 100}%,${PAPER})`,
      text,
    );
  };
  const column = (n) => left + advance * n;
  word(left, 146, 160, 360, NOTES.name, { weight: 800 });
  word(column(2), 146, 176, 420, NOTES.kind);
  word(right, 146, 68, 90, NOTES.year, { align: "right" });
  rule(178);
  word(column(1), 1264, 112, 360, NOTES.price, { weight: 800 });
  word(column(1), 1302, 250, 360, NOTES.where, { dim: 0.55 });
  word(column(3), 1264, 56, 340, NOTES.version, { weight: 800 });
  word(column(3), 1302, 112, 340, NOTES.edition, { dim: 0.55 });
  rule(1774);
  word(left, 1808, 202, 560, NOTES.site);
  word(right, 1808, 148, 320, NOTES.length, { align: "right" });
  return notes;
}

/**
 * 做一张海报。el 是整张纸，1080 × 1920；letters 是标题的每个字 { el, x, y, w, h, ch, row }，small 是小字和细线，
 * logo 是标，guides 是参考线，title 是装标题的一层；text(四行字) 换掉标题。
 */
export function createPoster() {
  const el = div(
    `left:0;top:0;width:1080px;height:1920px;overflow:hidden;background:${PAPER};color:${INK};font-family:'Noto Sans SC',sans-serif;font-feature-settings:'palt' 0`,
  );
  const guides = drawGuides(el),
    small = drawNotes(el),
    title = div(`left:0;top:0;width:0;height:0;color:${INK}`, el),
    letters = [];
  const text = (lines = POSTER.lines) => {
    title.replaceChildren();
    const { size, letters: placed } = layoutTitle(lines);
    letters.length = 0;
    for (const letter of placed) letters.push({ ...letter, el: drawLetter(letter, size, title) });
  };
  text();
  const { x, y, size } = POSTER.logo;
  const mark = div(
    `left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px;transform-origin:50% 50%`,
    el,
  );
  mark.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" style="display:block;overflow:visible"><path d="${LOGO}" fill="${INK}"/></svg>`;
  return { el, letters, small, logo: { el: mark, x, y, size }, guides, title, text };
}
