// 放回去的句号：一个清楚的金圈，画在压暗的那层上面，最后一帧它最亮。
import { seg, smooth } from "../../code/motion.js";
import { drawing } from "./dom.js";
import { RETURNED } from "./plan.js";

/** 句号爆亮以后收成金圈，收了多少。 */
export const settled = (t) => seg(t, RETURNED + 0.03, RETURNED + 0.17, smooth);

/** poster 是跟着「海报」走的（见 move.js），stones 说句号在哪。 */
export function createSeal(parent, poster, stones) {
  const svg = drawing(parent);
  svg.innerHTML = `<defs><radialGradient id="ember"><stop offset=".30" stop-color="#ffb52e" stop-opacity=".34"/><stop offset="1" stop-color="#ff9a1f" stop-opacity="0"/></radialGradient></defs><circle r="80" fill="url(#ember)"/><circle r="17" fill="#0b0a12"/><circle r="23.5" fill="none" stroke="#ffd45e" stroke-width="14"/>`;
  const rings = [...svg.querySelectorAll("circle")];
  return (t) => {
    const gold = settled(t);
    svg.style.opacity = gold;
    svg.style.visibility = gold > 0.001 ? "visible" : "hidden";
    if (gold <= 0.001) return;
    const [x, y] = stones.homeAt(t).map((v) => v.toFixed(2));
    for (const ring of rings) {
      ring.setAttribute("cx", x);
      ring.setAttribute("cy", y);
    }
    svg.style.transformOrigin = `${x}px ${y}px`;
    svg.style.transform = poster.scale === 1 ? "none" : `scale(${poster.scale})`;
  };
}
