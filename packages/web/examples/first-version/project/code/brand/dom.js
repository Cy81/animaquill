// 定版用的网页元素：建元素、渐变，还有把“在画面上挪”换算到推近、震动过的那一层里。

/** 建一个 SVG 元素：名字、属性、里面放什么。 */
export function svg(tag, attrs = {}, ...inside) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  set(el, attrs);
  el.append(...inside);
  return el;
}
/** 一次写几个属性。digits 是数字留几位小数，不写就照原样写。 */
export function set(el, attrs, digits) {
  for (const [key, value] of Object.entries(attrs))
    el.setAttribute(key, digits === undefined ? value : value.toFixed(digits));
}
/** 铺满画面的一张 SVG。 */
export const sheet = (...inside) =>
  svg("svg", { width: 1080, height: 1920, viewBox: "0 0 1080 1920" }, ...inside);
/** 渐变里的几个颜色：[[位置, 不透明度, 颜色], …]，不写颜色是 color。 */
export const stops = (list, color = "#fff") =>
  list.map(([offset, opacity, own = color]) =>
    svg("stop", { offset, "stop-color": own, "stop-opacity": opacity }),
  );
/** 从上到下的渐变，位置写成画面的 y。 */
export const upright = (id, list) =>
  svg(
    "linearGradient",
    { id, gradientUnits: "userSpaceOnUse", x1: 0, y1: 0, x2: 0, y2: 1920 },
    ...stops(list.map(([y, opacity]) => [y / 1920, opacity])),
  );
/** 建一个 div，放进 parent。 */
export function div(name, parent) {
  const el = document.createElement("div");
  el.className = name;
  parent?.append(el);
  return el;
}
/** 露出来还是藏起来。 */
export const show = (el, on) => {
  el.style.visibility = on ? "visible" : "hidden";
};

/** 绕着一点变：matrix 原来是绕着左上角的。 */
export const around = (x, y, matrix) =>
  new DOMMatrix().translate(x, y).multiply(matrix).translate(-x, -y);
/** 一个框经过 matrix 以后占多大一块：[左, 上, 右, 下]。 */
export function boxThrough(matrix, [left, top, right, bottom]) {
  const corners = [
    [left, top],
    [right, top],
    [right, bottom],
    [left, bottom],
  ].map(([x, y]) => matrix.transformPoint({ x, y }));
  const xs = corners.map((each) => each.x),
    ys = corners.map((each) => each.y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
/** 几个框合起来的框；一个都没有就没有。 */
export function union(boxes) {
  const all = boxes.filter(Boolean);
  if (!all.length) return undefined;
  const side = (k, pick) => pick(...all.map((each) => each[k]));
  return [side(0, Math.min), side(1, Math.min), side(2, Math.max), side(3, Math.max)];
}
/** 能挪的东西 thing 在画面上的挪法，换算到 view 这一层里面：没动过它就没有。 */
export const inside = (thing, view) =>
  thing.moved() ? view.inverse().multiply(new DOMMatrix(thing.matrix())).multiply(view) : undefined;
/** 给一组 SVG 写上这个挪法，没有就拿掉。 */
export function carry(group, move) {
  if (move) group.setAttribute("transform", String(move));
  else if (group.hasAttribute("transform")) group.removeAttribute("transform");
}
