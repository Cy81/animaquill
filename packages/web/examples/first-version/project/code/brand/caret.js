// 网址后面的光标：标的尖上射出一点绿光，绕过名字落在网址后面，立成 AI 的光标，之后一直亮着。
import { clamp, lerp, seg, smooth, spring } from "../motion.js";
import { carry, set, show, stops, svg } from "./dom.js";
import { ribbon } from "./mark.js";
import { GREEN } from "./text.js";
import { CARET_AT, SPARK_AT, bump } from "./times.js";

/** 光标的宽、高、离字多远；飞过来时是个圆点，半径 dot。 */
export const CARET = { width: 16, height: 92, gap: 26, dot: 12 };

/** id 是这一份定版的名字。 */
export function createCaret(id) {
  const light = [
    [0, 0.55],
    [0.2, 0.34],
    [0.5, 0.1],
    [1, 0],
  ];
  const paint = svg("radialGradient", { id: `${id}-caret` }, ...stops(light, GREEN)),
    glow = svg("ellipse", { fill: `url(#${id}-caret)` }),
    streak = svg("path", { fill: GREEN }),
    bar = svg("rect", { fill: GREEN });
  const el = svg("g", {}, glow, streak, bar);
  return {
    paint,
    el,
    /** path 是飞的那条弧线的四个控制点；没有网址就什么都不画。 */
    draw(t, path, move) {
      carry(el, move);
      const on = t > SPARK_AT && path !== undefined,
        flying = on && t < CARET_AT + 0.03;
      for (const each of [bar, glow]) show(each, on);
      show(streak, flying);
      if (!on) return;
      /** 光点在 when 那一刻在哪里。 */
      const fly = (when) => {
        const f = clamp((when - SPARK_AT) / (CARET_AT - SPARK_AT)),
          e = f * (1.35 - 0.35 * f),
          g = 1 - e,
          share = [g ** 3, 3 * g * g * e, 3 * g * e * e, e ** 3];
        return [0, 1].map((i) => path.reduce((sum, point, k) => sum + point[i] * share[k], 0));
      };
      // 立起来冲过头一次，再站稳
      const [cx, cy] = fly(t),
        stand = spring(t - CARET_AT + 0.075, { freq: 4.8, damping: 0.5 }),
        beat = bump(t - CARET_AT, 0.05);
      const width = Math.max(lerp(CARET.dot * 2, CARET.width, stand), 8),
        height = lerp(CARET.dot * 2, CARET.height, stand),
        rx = lerp(CARET.dot, 3, clamp(stand));
      set(bar, { x: cx - width / 2, y: cy - height / 2, width, height, rx }, 2);
      const born = seg(t, SPARK_AT, SPARK_AT + 0.03);
      set(
        glow,
        {
          cx,
          cy,
          rx: lerp(64, 50, clamp(stand)) + 20 * beat,
          ry: lerp(64, 104, clamp(stand)) + 26 * beat,
          opacity: born * (0.5 + 0.5 * beat),
        },
        3,
      );
      if (flying) {
        const thick = 17 * (1 - smooth((t - CARET_AT + 0.05) / 0.08));
        streak.setAttribute("d", ribbon(fly, t, 0.08, thick, SPARK_AT));
      }
    },
  };
}
