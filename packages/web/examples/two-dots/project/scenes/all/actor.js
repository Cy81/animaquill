// 会换衣服的“人”。衣服（suit）是几层叠起来的：每一层是同一个姿势再画一遍，能错开、描边、发光。
// 用法：const actor = createActor(); actor.draw({ x, y, h, pose, … }, { fill, stroke, width, layers: [{ dx, dy, fill, stroke, width, blur, alpha }] });
import { createRen, path, REN_TALL, shape } from "../../code/ren.js";

const LAYERS = 8;

export function createActor() {
  const el = document.createElement("div");
  el.style.cssText = "position:absolute;left:0;top:0";
  const make = () => {
    const ren = createRen();
    ren.body.setAttribute("stroke-linejoin", "round");
    ren.body.children[1].setAttribute("stroke", "none");
    el.append(ren.el);
    return ren;
  };
  const under = Array.from({ length: LAYERS }, make),
    main = make();
  for (const each of under) each.eyes.setAttribute("visibility", "hidden");
  const dress = (ren, { stroke = "none", width = 0, blur = 0 }) => {
    ren.body.setAttribute("stroke", width > 0 ? stroke : "none");
    ren.body.setAttribute("stroke-width", width.toFixed(2));
    const want = blur > 0.3 ? `blur(${blur.toFixed(2)}px)` : "";
    if (ren.el.style.filter !== want) ren.el.style.filter = want;
  };
  return {
    el,
    box: () => main.box(),
    draw(state, suit = {}) {
      const { layers = [], fill = "#f7f7f7", eye = "#141414", hide = false } = suit;
      under.forEach((ren, i) => {
        const one = layers[i];
        if (!one || (one.alpha ?? 1) < 0.004) return ren.set({ show: false });
        ren.set({
          ...state,
          x: state.x + (one.dx ?? 0),
          y: state.y + (one.dy ?? 0),
          sy: (state.sy ?? 1) * (one.sy ?? 1),
          pivot: one.sy < 0 ? 0 : state.pivot,
          fill: one.fill ?? fill,
          alpha: one.alpha ?? 1,
        });
        dress(ren, one);
      });
      main.set({ ...state, fill, eye });
      dress(main, suit);
      // 只剩眼睛（抠绿幕以后，脑袋和脚另外画）
      main.body.style.display = hide ? "none" : "";
    },
  };
}

/** “人”身上的坐标（字的千分之一，脚下是原点，向上为正）换到画面上，写成 SVG 的 transform。 */
export const onRen = ({ x, y, h, rot = 0, sx = 1, sy = 1, flip = 1, pivot = 0.5 }) => {
  const k = h / REN_TALL,
    mid = REN_TALL * pivot * k;
  return `translate(${x.toFixed(2)} ${(y - mid).toFixed(2)}) rotate(${rot.toFixed(3)}) translate(0 ${mid.toFixed(2)}) scale(${(k * sx * flip).toFixed(5)} ${(-k * sy).toFixed(5)})`;
};
/** 身上的一点在画面的哪里。 */
export const spot = ({ x, y, h, rot = 0, sx = 1, sy = 1, flip = 1, pivot = 0.5 }, [px, py]) => {
  const k = h / REN_TALL,
    mid = REN_TALL * pivot * k,
    a = px * k * sx * flip,
    b = mid - py * k * sy,
    r = (rot * Math.PI) / 180;
  return [x + a * Math.cos(r) - b * Math.sin(r), y - mid + a * Math.sin(r) + b * Math.cos(r)];
};
/** 整个人的轮廓，分开的脑袋、两只脚，还有脖子两边、四个脚腕的点。单位同上。 */
export function pieces(pose) {
  const s = shape(pose),
    n = s.pie.length / 2,
    left = (list) => list.slice(0, n),
    right = (list) => list.slice(n).toReversed();
  const cut = (list, from, to) =>
    path([
      ...left(list).slice(from, to + 1),
      ...right(list)
        .slice(from, to + 1)
        .toReversed(),
    ]);
  return {
    whole: path(s.joint) + path(s.pie) + path(s.na),
    head: cut(s.pie, 0, 6),
    feet: cut(s.pie, n - 5, n - 1) + cut(s.na, n - 5, n - 1),
    neck: [left(s.pie)[5], right(s.pie)[5]],
    ankles: [left(s.pie)[n - 5], right(s.pie)[n - 5], left(s.na)[n - 5], right(s.na)[n - 5]],
  };
}
