// 盖在画面上的网页元素：加一个 div，加一张和画面一样大的 SVG，在里面加图形，把字缩到放得下。
import { widthOf } from "../../code/poster.js";

/** 和画面一样大的一层，挪它的时候 transform 从左上角算。 */
export const FULL = "left:0;top:0;width:1080px;height:1920px;transform-origin:0 0";

/** 加一个绝对定位的 div，css 是它的样式。 */
export function div(css, parent, text) {
  const el = document.createElement("div");
  el.style.cssText = `position:absolute;${css}`;
  if (text !== undefined) el.textContent = text;
  parent?.append(el);
  return el;
}

/** 在 SVG 里加一个图形。 */
export function shape(parent, tag, attributes = {}) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const key in attributes) el.setAttribute(key, attributes[key]);
  parent.append(el);
  return el;
}

/** 和画面一样大的一张 SVG，里面的坐标就是画面的像素。 */
export function drawing(parent) {
  const svg = shape(parent, "svg", { viewBox: "0 0 1080 1920" });
  svg.style.cssText = "position:absolute;left:0;top:0;width:1080px;height:1920px;overflow:visible";
  return svg;
}

/** 一个会变的字：text 变了才写进 el，按最多 room 像素宽定字号，再把实际多宽告诉 resize。 */
export function label(el, size, room, resize) {
  let last;
  return (text) => {
    if (text === last) return;
    last = text;
    const long = widthOf(text),
      fit = Math.min(size, room / Math.max(long, 0.01));
    el.textContent = text;
    el.style.fontSize = `${fit}px`;
    resize?.(long * fit, text.trim() !== "");
  };
}
