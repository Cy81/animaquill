// “火”字的那两点落在哪：“人”两肩上两个空着的虚线圈，等你来点。
import { beatPhase } from "./beat.js";
import { clamp, ease } from "./motion.js";

const NS = "http://www.w3.org/2000/svg";
const node = (name, attributes = {}) => {
  const el = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attributes)) el.setAttribute(k, v);
  return el;
};
/** “人”站在 x、y，高 h 时，两点该在哪：{ left: [x, y], right: [x, y], r }。和“火”字的两点对得上。 */
export const dotsAt = ({ x = 540, y = 1030, h = 480 }) => ({
  left: [x - 0.313 * h, y - 0.613 * h],
  right: [x + 0.34 * h, y - 0.614 * h],
  r: 0.125 * h,
});

/**
 * 一个虚线空圈。draw(t, { x, y, r, show, pop, call })：pop 是破了多久（秒，没破就不写），像肥皂泡一样散成几截弧线；
 * call 是 0 到 1，越大越急着叫人看它。
 */
export function createRing({ color = "#f7f7f7" } = {}) {
  const el = node("svg", { width: 1, height: 1 });
  el.style.cssText = "position:absolute;left:0;top:0;overflow:visible;pointer-events:none";
  const halo = node("circle", { fill: "none", stroke: color }),
    ring = node("circle", { fill: `${color}14`, stroke: color, "stroke-linecap": "round" }),
    bits = Array.from({ length: 9 }, () =>
      node("path", { fill: "none", stroke: color, "stroke-linecap": "round" }),
    );
  el.append(halo, ring, ...bits);
  return {
    el,
    draw(t, { x, y, r = 60, show = 1, pop, call = 0 }) {
      const gone = pop !== undefined && pop >= 0;
      el.style.display = show > 0.002 && (!gone || pop < 0.5) ? "" : "none";
      el.style.opacity = show;
      const beat = Math.exp(-beatPhase(t) * 4.2),
        size = r * (1 + 0.07 * beat + 0.1 * call * beat),
        thick = r * 0.105;
      for (const c of [ring, halo]) {
        c.setAttribute("cx", x);
        c.setAttribute("cy", y);
        c.style.display = gone ? "none" : "";
      }
      ring.setAttribute("r", size);
      ring.setAttribute("stroke-width", thick);
      const dash = (2 * Math.PI * size) / 24;
      ring.setAttribute("stroke-dasharray", `${dash * 1.1} ${dash * 0.9}`);
      ring.setAttribute("stroke-dashoffset", (-t * r * 0.7).toFixed(2));
      ring.setAttribute("stroke-opacity", (0.72 + 0.28 * beat).toFixed(3));
      const p = beatPhase(t);
      halo.setAttribute("r", size * (1 + 0.9 * ease.outCubic(p)));
      halo.setAttribute("stroke-width", thick * 0.6 * (1 - p));
      halo.setAttribute("stroke-opacity", ((1 - p) * (0.25 + 0.55 * call)).toFixed(3));
      bits.forEach((bit, i) => {
        bit.style.display = gone ? "" : "none";
        if (!gone) return;
        const k = ease.outCubic(clamp(pop / 0.42)),
          a = (i / bits.length) * 2 * Math.PI + 0.4,
          far = r * (1 + 1.5 * k * (0.7 + (0.5 * ((i * 7) % 5)) / 5)),
          half = 0.3 * (1 - k);
        const point = (b) =>
          `${(x + Math.cos(b) * far).toFixed(1)} ${(y + Math.sin(b) * far).toFixed(1)}`;
        bit.setAttribute(
          "d",
          `M${point(a - half)}Q${(x + Math.cos(a) * far * 1.06).toFixed(1)} ${(y + Math.sin(a) * far * 1.06).toFixed(1)} ${point(a + half)}`,
        );
        bit.setAttribute("stroke-width", thick * 1.2 * (1 - k));
      });
    },
  };
}
