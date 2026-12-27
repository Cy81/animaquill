// 那个大大的“有。”：六笔分开，每一笔都能单独动、单独换颜色；有厚度，像一块盖下来的章。
//   const big = createYou(); big.set({ x: 480, y: 610, h: 800 }); big.stroke(4, { dy: -40, rot: 8, fill: "#fff" });
// x、y 是字的正中，h 是字高。笔画来自思源黑体最粗一档，单位是千分之一个字，y 向上。
export const STROKES = [
  "M50 739H951V603H50Z", // 横
  "M350 856 501 822Q466 708 413 596Q360 483 286 386Q212 290 113 222Q102 238 84 259Q67 280 49 300Q31 321 16 334Q82 377 136 436Q190 496 232 566Q273 636 302 710Q332 784 350 856Z", // 撇
  "M225 545H728V419H369V-94H225Z", // 月的左边和顶
  "M700 545H842V55Q842 5 830 -26Q819 -56 785 -73Q752 -89 708 -93Q663 -97 604 -97Q600 -67 588 -26Q575 15 561 43Q583 42 607 41Q631 40 650 40Q670 40 678 40Q690 40 695 44Q700 48 700 58Z", // 月的右边和钩
  "M350 377H720V257H350Z", // 里面第一横
  "M350 214H720V94H350Z", // 里面第二横
];
/** 每一笔的中心，转动时绕着它。 */
const MIDDLES = [
  [500, 671],
  [260, 540],
  [470, 300],
  [760, 220],
  [535, 317],
  [535, 154],
];
const DOT =
  "M193 250Q240 250 278 228Q315 205 338 167Q360 129 360 83Q360 37 338 -1Q315 -39 277 -62Q240 -84 193 -84Q147 -84 109 -62Q71 -39 48 -1Q26 37 26 83Q26 129 48 167Q71 205 109 228Q147 250 193 250ZM193 0Q228 0 252 24Q276 49 276 83Q276 106 265 125Q254 144 235 155Q216 166 193 166Q171 166 152 155Q133 144 122 125Q110 106 110 83Q110 60 122 41Q133 22 152 11Q171 0 193 0Z";
export const TALL = 953,
  CENTER = [484, 380];
export const LIME = "#c8e98c",
  INK = "#121212";

const LAYERS = 7; // 厚度叠几层
const f = (n) => n.toFixed(2);

export function createYou({ dot = true } = {}) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  el.setAttribute("width", 1);
  el.setAttribute("height", 1);
  el.style.cssText = "position:absolute;left:0;top:0;overflow:visible;pointer-events:none";
  const all =
    STROKES.map((d) => `<path d="${d}"/>`).join("") +
    (dot ? `<path data-dot fill-rule="evenodd" d="${DOT}" transform="translate(905 0)"/>` : "");
  el.innerHTML = `<g>${`<g data-side stroke-linejoin="round">${all}</g>`.repeat(LAYERS)}<g data-face>${all}</g></g>`;
  const sides = [...el.querySelectorAll("[data-side]")],
    face = el.querySelector("[data-face]"),
    parts = STROKES.map((_, i) => [...sides, face].map((g) => g.children[i])),
    dots = [...el.querySelectorAll("[data-dot]")];
  let now = { k: 1, x: 0, y: 0, rot: 0, sx: 1, sy: 1, skew: 0 };
  return {
    el,
    face,
    /**
     * x、y 正中，h 字高，rot 转几度，sx、sy 压扁拉长，skew 往右歪几度；fill 面的颜色，side 侧面的颜色，depth 多厚（像素），
     * line 边框多粗（字的千分之几）；point 写成 false 就没有句号。
     */
    set({
      x = 480,
      y = 610,
      h = 800,
      rot = 0,
      sx = 1,
      sy = 1,
      skew = 0,
      fill = LIME,
      side = INK,
      depth = 26,
      line = 26,
      alpha = 1,
      point = true,
      show = true,
    }) {
      el.style.display = show && alpha > 0.003 ? "" : "none";
      if (!show || alpha <= 0.003) return;
      const k = h / TALL;
      now = { k, x, y, rot, sx, sy, skew };
      el.style.opacity = alpha === 1 ? "" : alpha;
      const inner = `rotate(${f(rot)}) skewX(${f(-skew)}) scale(${(k * sx).toFixed(5)} ${(-k * sy).toFixed(5)}) translate(${-CENTER[0]} ${-CENTER[1]})`;
      sides.forEach((g, i) => {
        const far = (depth * (LAYERS - i)) / LAYERS;
        g.style.display = depth > 0.5 || i === LAYERS - 1 ? "" : "none";
        g.setAttribute("transform", `translate(${f(x + far * 0.55)} ${f(y + far)}) ${inner}`);
        g.setAttribute("fill", side);
        g.setAttribute("stroke", side);
        g.setAttribute("stroke-width", line);
      });
      face.setAttribute("transform", `translate(${f(x)} ${f(y)}) ${inner}`);
      face.setAttribute("fill", fill);
      for (const each of dots) each.style.display = point ? "" : "none";
    },
    /** 单独动第 i 笔：dx、dy 是画面上的像素（往右、往下），rot 绕自己的中心转。 */
    stroke(i, { dx = 0, dy = 0, rot = 0, fill, show = true } = {}) {
      const [cx, cy] = MIDDLES[i],
        move =
          dx || dy || rot
            ? `translate(${f(dx / now.k)} ${f(-dy / now.k)}) rotate(${f(-rot)} ${cx} ${cy})`
            : "";
      for (const part of parts[i]) {
        part.setAttribute("transform", move);
        part.style.display = show ? "" : "none";
      }
      const top = parts[i].at(-1);
      if (fill) top.setAttribute("fill", fill);
      else top.removeAttribute("fill");
    },
    /** 字里的一点（千分之一个字）在画面上哪里。 */
    spot([px, py]) {
      const a =
          (px - CENTER[0]) * now.k * now.sx +
          Math.tan((now.skew * Math.PI) / 180) * (py - CENTER[1]) * now.k * now.sy,
        b = -(py - CENTER[1]) * now.k * now.sy,
        r = (now.rot * Math.PI) / 180;
      return [now.x + a * Math.cos(r) - b * Math.sin(r), now.y + a * Math.sin(r) + b * Math.cos(r)];
    },
  };
}
