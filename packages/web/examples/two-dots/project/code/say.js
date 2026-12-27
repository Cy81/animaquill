// 大字：一整句一个字一个字跳上来，时候到了往上一缩就收走。
// 用法：const say = createSay(); document.body.append(say.el);
//   say.draw(t, [{ at: 2.4, until: 3.9, text: "懒得动？", size: 160 }, …]);
//   text 里用 \n 换行，size 是字号，x、y、scale 是整句挪多少、放多大。
//   字写在 scene.json 的参数里，人在属性面板里就能改。
import { clamp, ease, lerp, seg, spring } from "./motion.js";

const CSS = `
.say { position:absolute; left:0; top:0; width:1080px; height:560px; pointer-events:none; color:#fff; }
.say .line { position:absolute; left:62px; top:236px; font:900 128px/1.12 var(--sans); white-space:pre; }
.say .line span { display:inline-block; transform-origin:50% 90%; }
`;
let styled = false;

const px = (n) => `${n.toFixed(2)}px`;

/** 参数里用空格隔开的几个词。 */
export const wordsOf = (id) => String(aq.param(id)).split(/\s+/).filter(Boolean);

export function createSay() {
  if (!styled) {
    styled = true;
    document.head.append(Object.assign(document.createElement("style"), { textContent: CSS }));
  }
  const el = document.createElement("div"),
    line = document.createElement("div");
  el.className = "say";
  line.className = "line";
  el.append(line);
  let now = {};
  const build = (one) => {
    now = one;
    line.replaceChildren(
      ...[...(one.text ?? "")].map((c) =>
        c === "\n"
          ? document.createElement("br")
          : Object.assign(document.createElement("span"), { textContent: c }),
      ),
    );
    line.style.fontSize = one.size ? `${one.size}px` : "";
  };
  return {
    el,
    /** 这一刻该出哪句就出哪句。一句的样子：{ at, until, text, size, color, x, y, scale } */
    draw(t, list) {
      const one = list.filter((each) => t >= each.at - 1e-6 && t < each.until - 1e-6).at(-1);
      el.style.display = one ? "" : "none";
      if (!one) return;
      if (one.text !== now.text || one.size !== now.size) build(one);
      const u = t - one.at,
        left = one.until - t,
        out = seg(0.12 - left, 0, 0.12, ease.inCubic);
      el.style.color = one.color ?? "#fff";
      el.style.opacity = 1 - out;
      el.style.transform = `translate(${one.x ?? 0}px,${(one.y ?? 0) - out * 40}px) scale(${one.scale ?? 1})`;
      el.style.transformOrigin = "60px 160px";
      [...line.querySelectorAll("span")].forEach((c, i) => {
        const k = spring(u - i * 0.035, { freq: 4.2, damping: 0.58 });
        c.style.transform = `translateY(${px((1 - k) * 70)}) scale(${(0.6 + 0.4 * k).toFixed(4)})`;
        c.style.opacity = clamp((u - i * 0.035) / 0.05);
      });
    },
  };
}

/** 小小印一个字在旁边（“囚”“入”“闪”“太”这些）：像字典里的字头，带一个细框。 */
export function createStamp(char) {
  const el = document.createElement("div");
  el.style.cssText =
    "position:absolute;left:0;top:0;width:150px;height:150px;border:5px solid currentColor;border-radius:14px;display:grid;place-items:center;font:900 104px/1 var(--sans);color:#fff";
  el.textContent = char;
  return {
    el,
    draw(t, { at, until = 99, x, y, scale = 1, color = "#fff" }) {
      const on = t >= at && t < until;
      el.style.display = on ? "grid" : "none";
      if (!on) return;
      const k = spring(t - at, { freq: 4.4, damping: 0.5 }),
        out = seg(t, until - 0.1, until);
      el.style.color = color;
      el.style.opacity = 1 - out;
      el.style.transform = `translate(${x - 75}px,${y - 75}px) rotate(${((1 - k) * -14 - 4).toFixed(2)}deg) scale(${(lerp(2, 1, clamp(k, 0, 1.2)) * scale).toFixed(4)})`;
    },
  };
}
