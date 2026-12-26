// 画 SVG 的小工具：建元素、改属性、摆位置、方向模糊。
const SVG = "http://www.w3.org/2000/svg";

/** 建一个 SVG 元素，放进 parent。 */
export function make(name, attributes = {}, parent) {
  const element = document.createElementNS(SVG, name);
  set(element, attributes);
  parent?.append(element);
  return element;
}
/** 一次改几个属性。 */
export function set(element, attributes) {
  for (const key in attributes) element.setAttribute(key, attributes[key]);
}
/** 显示或者藏起来。 */
export function show(element, on) {
  element.style.display = on ? "" : "none";
}
/** 绕着 (x, y) 缩放、转、挪，写成 transform。 */
export const about = (x, y, { dx = 0, dy = 0, sx = 1, sy = sx, turn = 0 }) =>
  `translate(${x + dx} ${y + dy}) rotate(${turn}) scale(${sx} ${sy}) translate(${-x} ${-y})`;
/** 一个框 [左, 上, 右, 下] 照 about 那样摆过以后，在画面上占多大一块。 */
export function boxAbout([left, top, right, bottom], x, y, move) {
  const { dx = 0, dy = 0, sx = 1, sy = sx, turn = 0 } = move;
  const angle = (turn * Math.PI) / 180;
  const corners = [
    [left, top],
    [right, top],
    [right, bottom],
    [left, bottom],
  ].map(([a, b]) => {
    const [across, down] = [(a - x) * sx, (b - y) * sy];
    return [
      x + dx + across * Math.cos(angle) - down * Math.sin(angle),
      y + dy + across * Math.sin(angle) + down * Math.cos(angle),
    ];
  });
  return union(corners.map(([a, b]) => [a, b, a, b]));
}
/** 几个框合起来的框。一个都没有就没有。 */
export function union(boxes) {
  if (!boxes.length) return undefined;
  const side = (i, pick) => pick(...boxes.map((box) => box[i]));
  return [side(0, Math.min), side(1, Math.min), side(2, Math.max), side(3, Math.max)];
}
/** 把能挪的东西（code/things.js）挪开的那一下写到一组上；没挪过就什么都不写。 */
export function carry(group, thing) {
  if (thing.moved()) group.setAttribute("transform", thing.css());
  else group.removeAttribute("transform");
}

/** 给一组东西加上下方向的模糊。返回的函数每一帧调用，告诉它糊多少；慢了就摘掉滤镜。 */
export function createSmear(element, defs, id) {
  const filter = make(
    "filter",
    {
      id,
      filterUnits: "userSpaceOnUse",
      x: -300,
      y: -500,
      width: 1680,
      height: 2920,
      "color-interpolation-filters": "sRGB",
    },
    defs,
  );
  const blur = make("feGaussianBlur", {}, filter);
  return (amount) => {
    if (Math.abs(amount) > 0.7) {
      blur.setAttribute("stdDeviation", `0 ${Math.min(Math.abs(amount), 60)}`);
      element.setAttribute("filter", `url(#${id})`);
    } else element.removeAttribute("filter");
  };
}
