// 副歌最后那一句：演唱会上（three）唱的是“会说话，就○○”，这里又唱到，两个圈啪、啪填上“够”“了”。摆法、样子和那边的歌词一样。
import { createRing } from "../../code/dots.js";
import { clamp, ease, seg, spring } from "../../code/motion.js";
import { T } from "./times.js";

const SIZE = 232,
  STEP = 236;
/** 两行字的第一个字的正中，和 three 场的歌词同一个地方。 */
const UPPER = [178, 246],
  LOWER = [296, 480],
  Y = LOWER[1];
export function createEnough(before, text) {
  const el = document.createElement("div");
  el.style.cssText = "position:absolute;left:0;top:0;width:1080px;height:1920px";
  const all = [...String(text)].slice(0, 3),
    above = [...String(before)].slice(0, 3),
    X = all.map((_, i) => LOWER[0] + i * STEP),
    rings = all.slice(1).map(() => createRing()), // 第一个字是现成的，后面的先是圈
    holes = rings.map((_, i) => {
      // 圈里是黑的洞，后面是月亮也看得清
      const one = document.createElement("div"),
        r = SIZE * 0.42;
      one.style.cssText = `position:absolute;left:${X[i + 1] - r}px;top:${Y - r}px;width:${2 * r}px;height:${2 * r}px;border-radius:50%;background:#1c0a2ae6;box-shadow:0 0 34px 16px #1c0a2ab0`;
      return one;
    }),
    make = (c) => {
      const one = Object.assign(document.createElement("span"), { textContent: c });
      one.style.cssText = `position:absolute;left:0;top:0;width:${SIZE}px;height:${SIZE}px;font:900 ${SIZE}px/${SIZE}px var(--sans);text-align:center;color:#fff;paint-order:stroke fill;-webkit-text-stroke:17px #1c0a2a`;
      return one;
    },
    letters = all.map(make),
    sung = above.map(make);
  el.append(...holes, ...rings.map((r) => r.el), ...letters, ...sung);
  /** 一个字：u 是亮了多久，big 是砸下来时多大多少，gone 是收掉了多少。 */
  const pop = (one, i, [x, y], u, big, gone) => {
    const hot = Math.exp(-u * 7),
      k = 1 + big * (1 - spring(u, { freq: 4.2, damping: 0.5 }));
    one.style.opacity = 1;
    one.style.color = "#fff";
    one.style.transform = `translate(${(x - SIZE / 2).toFixed(1)}px,${(y - SIZE / 2 - 50 * gone).toFixed(1)}px) scale(${k.toFixed(4)}) rotate(${(6 * hot * Math.sin(u * 24) * (i % 2 ? 1 : -1)).toFixed(2)}deg)`;
    one.style.textShadow = `0 0 ${(40 + 60 * hot).toFixed(0)}px rgb(255 190 80 / ${(0.55 + 0.45 * hot).toFixed(3)}), 0 14px 40px #000a`;
  };
  return {
    el,
    /** 占画面的哪一块；这一刻没有就没有。 */
    box: (t) =>
      t >= T.talk[0] && t < T.enoughEnd
        ? [
            UPPER[0] - SIZE / 2,
            UPPER[1] - SIZE / 2,
            LOWER[0] + 2 * STEP + SIZE / 2,
            LOWER[1] + SIZE / 2,
          ]
        : undefined,
    draw(t) {
      const on = t >= T.talk[0] && t < T.enoughEnd;
      el.style.display = on ? "" : "none";
      if (!on) return;
      const gone = seg(t, T.enoughEnd - 0.12, T.enoughEnd, ease.inQuad);
      el.style.opacity = 1 - gone;
      sung.forEach((one, i) => {
        const u = t - T.talk[i],
          at = [UPPER[0] + i * STEP, UPPER[1]];
        if (u >= 0) pop(one, i, at, u, 0.3, gone);
        else {
          // 还没唱到：暗的
          one.style.opacity = 0.55 * clamp((t - T.talk[0]) / 0.05);
          one.style.color = "#8f8ac0";
          one.style.textShadow = "";
          one.style.transform = `translate(${at[0] - SIZE / 2}px,${at[1] - SIZE / 2}px)`;
        }
      });
      letters.forEach((one, i) => {
        const u = t - (i ? T.fills[i - 1] : T.enough);
        if (u < 0) one.style.opacity = 0;
        else pop(one, i, [X[i], Y], u, i ? 0.9 : 0.4, gone);
      });
      rings.forEach((ring, i) => {
        const at = T.fills[i];
        holes[i].style.opacity = clamp((t - T.enough) / 0.08) * (1 - clamp((t - at) / 0.05));
        ring.draw(t, {
          x: X[i + 1],
          y: Y,
          r: SIZE * 0.42,
          show: clamp((t - T.enough) / 0.08),
          pop: t >= at ? t - at : undefined,
          call: 1,
        });
      });
    },
  };
}
