// 定版的字：量每个字符的墨迹，把一行排得左右正好对齐，再一个字符一个元素地放好。
import { lerp } from "../motion.js";
import { div, show } from "./dom.js";

/** 荧光绿：AI 的颜色。 */
export const GREEN = "#c8e98c";
/** 量字用的字体。 */
const FAMILY = '"Noto Sans SC"';
/** 空格的宽，千分之一字号。 */
const SPACE = 225;
/** 收紧的一行里，AI 前面和后面的空格只留这么一点（负的是还要靠拢）。 */
const TIGHT = { before: 32, after: -46 };
/** 这两个字的边不照量出来的算，写成 [墨迹左, 墨迹右]：排在一行的头尾时看着更齐。 */
const EDGES = { 改: [24, 980], 软: [30, 970] };

/** 只用来量字的小画布，不显示。 */
const ruler = new OffscreenCanvas(1, 1).getContext("2d");
/** 一个字符的 [占宽, 墨迹左, 墨迹右]，千分之一字号。字体要先载好。 */
function measure(char, weight) {
  ruler.font = `${weight} 1000px ${FAMILY}`;
  const size = ruler.measureText(char);
  const edges = EDGES[char] ?? [-size.actualBoundingBoxLeft, size.actualBoundingBoxRight];
  return [size.width, ...edges].map(Math.round);
}

/** 单独的“AI”这两个字母排在第几个，别的词里的不算。 */
function findAi(chars) {
  const found = new Set();
  chars.forEach((char, i) => {
    const alone = !/[a-z]/i.test((chars[i - 1] ?? "") + (chars[i + 2] ?? ""));
    if (char === "A" && chars[i + 1] === "I" && alone) found.add(i).add(i + 1);
  });
  return found;
}

/**
 * 排一行：字号按撑满 width 算，字少了最大到 most。墨迹的左边正好在 0。
 * track 是字距（几倍字号），bigger 是 AI 两个字母放大几倍，还站在同一条基线上；tight 是把 AI 两边的空格收紧。
 */
export function setLine(
  text,
  { width, most, weight = 900, track = 0, bigger = 1, tight = false, green = false },
) {
  const all = [...text.trim()];
  if (!all.length) return { size: most, weight, width: 0, chars: [] };
  const ai = findAi(all),
    last = all.length - 1;
  const ink = all.map((char, i) => {
    if (char === " ") {
      if (tight && ai.has(i + 1)) return [TIGHT.before, 0, 0];
      return [tight && ai.has(i - 1) ? TIGHT.after : SPACE, 0, 0];
    }
    return measure(char, weight).map((v) => v * (ai.has(i) ? bigger : 1));
  });
  const long =
    ink.reduce((sum, [wide, , right], i) => sum + (i < last ? wide : right), -ink[0][1]) / 1000 +
    last * track;
  const size = Math.min(width / long, most);
  let x = -ink[0][1] / 1000;
  const chars = all.map((char, i) => {
    const at = x * size;
    x += ink[i][0] / 1000 + track;
    return { char, x: at, scale: ai.has(i) ? bigger : 1, color: green && ai.has(i) ? GREEN : "" };
  });
  return {
    size,
    weight,
    width: size < most ? width : long * size,
    chars: chars.filter(({ char }) => char.trim()),
  };
}
/** 排好的一行里，word 这几个字从哪里到哪里：[左, 右]。没有这几个字就没有。 */
export function findWord(line, word) {
  const letters = [...word].filter((char) => char.trim());
  if (!letters.length) return undefined;
  const at = line.chars.findIndex((_, i) =>
    letters.every((letter, k) => line.chars[i + k]?.char === letter),
  );
  if (at < 0) return undefined;
  return [line.chars[at].x, line.chars[at + letters.length]?.x ?? line.width];
}

/** 一行字的元素。整行是一块，一起到、一起走。 */
export function createRow(line, parent) {
  const el = div("row", parent);
  const letters = line.chars.map(({ char, x, scale, color }) => {
    const each = document.createElement("i");
    each.textContent = char;
    each.style.cssText = `left:${x.toFixed(2)}px;top:${(-1.16 * scale * line.size).toFixed(2)}px;font-size:${(scale * line.size).toFixed(3)}px;font-weight:${line.weight};${color ? `color:${color}` : ""}`;
    el.append(each);
    return { each, x };
  });
  let sweeping = false;
  return {
    el,
    ...line,
    /** 没有字的一行不占地方，也没有框。 */
    empty: !letters.length,
    /**
     * 放到 x, y（墨迹的左边、基线），放大 scale 倍；move 是人挪它的那一下，在这一层里的矩阵。
     * 给回没挪动时占多大一块，看不见就没有。
     */
    place(x, y, scale = 1, move) {
      const on = !this.empty && y > -400 && y < 2500;
      show(el, on);
      if (!on) return undefined;
      el.style.transform = `${move ?? ""}translate(${x.toFixed(3)}px,${y.toFixed(3)}px) scale(${scale.toFixed(5)})`;
      const size = line.size * scale;
      return [x, y - 0.9 * size, x + line.width * scale, y + 0.12 * size];
    },
    /** 一道 AI 的绿光从左到右扫过字面：f 从 0 到 1，两头都在字外面。 */
    sweep(f) {
      const on = f > 0 && f < 1;
      if (!on && !sweeping) return;
      sweeping = on;
      for (const { each, x } of letters) {
        const at = lerp(-0.35, 1.35, f) * line.width - x,
          soft = 0.24 * line.width;
        each.style.color = on ? "transparent" : "";
        each.style.backgroundImage = on
          ? `linear-gradient(100deg, #fff ${(at - soft).toFixed(1)}px, ${GREEN} ${(at - soft * 0.3).toFixed(1)}px, ${GREEN} ${at.toFixed(1)}px, #fff ${(at + soft * 0.35).toFixed(1)}px)`
          : "";
        each.style.webkitBackgroundClip = each.style.backgroundClip = on ? "text" : "";
      }
    },
  };
}
