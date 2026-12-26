// 光标：白的是你，荧光绿的是 AI。尖上就是它指着的地方，旁边挂一个名牌，点下去泛起一圈。
import { clamp, lerp, noise } from "../../code/motion.js";
import { widthOf } from "../../code/poster.js";
import { FULL, div } from "./dom.js";
import { RETURNED } from "./plan.js";

/** 箭头的大小。 */
const SIZE = 178;
/** 名牌的字号、最宽能有多宽。 */
const NAME = 60,
  NAME_ROOM = 330;
/** 名牌里的字占多宽：汉字一个 60，别的一个 36。 */
const nameWidth = (text) => [...text].reduce((sum, ch) => sum + (ch > "z" ? 60 : 36), 0);

/** thing 是它自己；fill 是箭头和名牌的颜色；param 是名牌上写什么；flip 是箭头朝右上，身子在左边。 */
export function createHand(parent, thing, { fill, param, flip = false }) {
  const line = "#141414",
    root = div(FULL, parent);
  const ring = div(
      `left:-125px;top:-125px;width:250px;height:250px;border-radius:50%;border:8px solid ${fill};box-shadow:0 0 0 1.5px ${line}55,inset 0 0 0 1.5px ${line}55`,
      root,
    ),
    node = div("left:0;top:0;width:0;height:0;transform-origin:0 0", root),
    arrow = div("left:0;top:0;transform-origin:0 0", node),
    body = div(`left:0;top:0;transform-origin:0 0;transform:scaleX(${flip ? -1 : 1})`, arrow);
  body.innerHTML = `<svg width="${SIZE}" height="${SIZE * 1.25}" viewBox="-2 -2 24 30" style="position:absolute;left:${-SIZE / 12}px;top:${-SIZE / 12}px;overflow:visible">
    <path d="M1.8 5.2 L1.8 24.4 L7.0 19.6 L10.6 27.4 L14.6 25.6 L11 17.9 L18 17.4 Z" fill="#000" opacity=".18" transform="translate(1.6 1.4)"/>
    <path d="M0 0 L0 19.8 L5.1 15.2 L8.6 22.9 L12.3 21.2 L8.8 13.6 L15.4 13.2 Z" fill="${fill}" stroke="${line}" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
  const name = div(
    `padding:0 20px;height:84px;border-radius:13px;background:${fill};color:${line};font:900 ${NAME}px/82px 'Noto Sans SC',sans-serif;white-space:nowrap;transform-origin:0 0;box-shadow:0 8px 22px #00000055`,
    arrow,
  );
  let written,
    wide = 0; // 名牌多宽；没写名字就是 0
  /** 名字改了，就换上，太长就缩小。 */
  const write = (text) => {
    if (text === written) return;
    written = text;
    const long = nameWidth(text),
      fit = Math.min(1, NAME_ROOM / Math.max(long, 1));
    name.textContent = text;
    name.style.fontSize = `${NAME * fit}px`;
    name.style.display = text.trim() ? "" : "none";
    wide = text.trim() ? 40 + Math.max(long, widthOf(text) * NAME) * fit : 0;
  };
  return {
    /**
     * 这一刻指着 where(t)。press 是按下去多少；clicks 是点下去的时刻，泛起一圈，圈留在点下去的地方；show 是看不看得见；
     * tag 是名牌弹出来多少，under 是名牌挪到箭头下面多少；lean 是往哪边甩着走；seed 让两只手抖得不一样。
     */
    place(
      t,
      where,
      { press = 0, clicks = [], show = 1, tag = 1, seed = 1, lean = 0, under = 0 } = {},
    ) {
      write(aq.param(param));
      const [x, y] = where(t),
        seen = show > 0.01;
      node.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px)`;
      node.style.opacity = show;
      node.style.visibility = seen ? "visible" : "hidden";
      const shake = noise(Math.min(t, RETURNED) * 1.3, seed) * 2.5;
      arrow.style.transform = `scale(${lerp(1, 0.82, press)}) rotate(${shake - press * 6 + clamp(lean, -14, 14)}deg)`;

      const last = clicks.filter((at) => t >= at).at(-1),
        age = last === undefined ? 1 : clamp((t - last) / 0.36),
        [clickX, clickY] = last === undefined ? [x, y] : where(last);
      ring.style.opacity = age >= 1 || !seen ? 0 : (1 - age) ** 1.4;
      ring.style.transform = `translate(${clickX.toFixed(1)}px,${clickY.toFixed(1)}px) scale(${0.12 + 0.95 * (1 - (1 - age) ** 4)})`;

      const beside = SIZE * lerp(0.66, 0.1, under),
        over = flip
          ? -clamp(30 - (x - beside - wide), 0, Math.max(wide - 112, 0)) // 名字长了，别伸出左边
          : Math.max(x + beside + wide - 1050, 0), // 快出画面了，名牌往左下让
        left = (flip ? -beside - wide : beside) - over,
        top = SIZE * (0.62 + 0.36 * Math.max(clamp(Math.max(over, 0) / 40), under));
      name.style.left = `${left}px`;
      name.style.top = `${top}px`;
      name.style.opacity = clamp(tag * 2);
      name.style.transform = `scale(${tag})`;

      if (seen) {
        const [from, to] = flip ? [-SIZE * 0.62, 14] : [-14, SIZE * 0.62],
          box = [x + from, y - 14, x + to, y + SIZE * 0.96];
        if (wide && tag > 0.5)
          [box[0], box[2], box[3]] = [
            Math.min(box[0], x + left),
            Math.max(box[2], x + left + wide),
            Math.max(box[3], y + top + 84),
          ];
        thing.at(box, [x, y]);
      }
      root.style.transform = thing.css();
    },
  };
}
