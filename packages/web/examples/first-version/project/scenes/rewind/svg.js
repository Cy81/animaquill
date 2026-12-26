// 画倒带的壳用的 SVG 元素。

/** 一次写几个属性。 */
export function set(el, attributes) {
  for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
}
/** 建一个元素，放进 parent。 */
export function make(name, attributes = {}, parent = undefined) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", name);
  set(el, attributes);
  parent?.append(el);
  return el;
}
/** 横着的渐变，放进 defs。stops 是 [[位置, 颜色, 不透明度], …]。 */
export function gradient(defs, id, stops) {
  const el = make("linearGradient", { id }, defs);
  for (const [offset, color, opacity] of stops)
    make("stop", { offset, "stop-color": color, "stop-opacity": opacity }, el);
}
