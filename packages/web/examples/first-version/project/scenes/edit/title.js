// 压在画面上方的巨字，一段一句。旧的那句总是被这一刻的动作带走：连着黑底整条推上去、太阳吸进去、鸟群冲散；新的砸在拍点上。
import { clamp, lerp, seg, spring } from "../../code/motion.js";
import { hit } from "../../code/beat.js";
import { widthOf } from "../../code/poster.js";
import { FULL, div } from "./dom.js";
import { around } from "./move.js";

/** 大字的正中，屏幕的像素。 */
export const CENTER = [540, 545];
/** 再怎么冲过头，也不超出这么宽。 */
const WIDEST = 912;
/** 最大的字号。 */
const BIGGEST = 280;
/** 一个字里墨迹的上沿、下沿离正中多远，字号的几倍。 */
const INK = [-0.45, 0.47];

/** 一个字符占多宽，单位是字号：汉字正好一个，字母窄一点。 */
const advance = (ch) => (ch >= "\u2e80" ? 1 : widthOf(ch));

/** 一句话拆成一个一个的字，按放得下来定字号。 */
function setWords(root, text) {
  const all = [...text.replace(/\s+/g, " ").trim()],
    wide = all.reduce((sum, ch) => sum + advance(ch), 0),
    size = Math.min(BIGGEST, (wide > 3 ? 880 : 868) / Math.max(wide, 0.1));
  root.replaceChildren();
  root.style.font = `900 ${size}px/${size * 1.3}px 'Noto Sans SC',sans-serif`;
  let pen = -wide / 2;
  const letters = all.map((ch) => {
    const x = 540 + (pen + advance(ch) / 2) * size;
    pen += advance(ch);
    const el = div(
      `left:${-size * 0.7}px;top:${-size * 0.67}px;width:${size * 1.4}px;height:${size * 1.3}px;text-align:center;transform-origin:50% 50%;white-space:pre`,
      root,
      ch,
    );
    return { x, el, half: (advance(ch) * size) / 2 };
  });
  return { letters, size, wide: wide * size };
}

/**
 * words 是几句话：[{ param, at, lead, from, dark, leave, gone }]。param 是哪个参数；at 是砸下来的时刻，提前 lead 秒开始；
 * from 是一开始多大；dark 是深色的字；leave 是从哪一刻到哪一刻离开，gone(t, 走了多少, [x, y]) 给出怎么离开。
 */
export function createTitle(parent, thing, words) {
  const carried = div(FULL, parent),
    sets = words.map((word) => ({
      ...word,
      root: div(`${FULL};color:${word.dark ? "#171717" : "#ffffff"}`, carried),
    }));
  /** 参数改了，就重新排。 */
  const refresh = (set) => {
    const text = aq.param(set.param);
    if (text !== set.text) Object.assign(set, { text }, setWords(set.root, text));
  };

  /** 画一句，给回每个字的框。 */
  function drawSet(set, t, nudge, punch) {
    const { root, letters, size, wide, at, leave, lead = 0.07, from = 1.55 } = set,
      on = t > at - lead && (!leave || t < leave[1]);
    root.style.display = on ? "" : "none";
    if (!on) return [];
    const count = letters.length,
      late = Math.min(0.008, 0.06 / Math.max(count - 1, 1)), // 一个字比前一个晚多少：字再多，也赶在拍点前后到齐
      apart = leave ? Math.min(0.012, (0.4 * (leave[1] - leave[0])) / Math.max(count - 1, 1)) : 0;
    const live = 1 + 0.01 * Math.max(t - at, 0), // 停着的时候也慢慢变大
      most = t < at - 0.012 ? 9 : WIDEST / wide,
      boxes = [];
    letters.forEach((letter, i) => {
      const since = t - at + lead - i * late,
        come = spring(since, { freq: 5.6, damping: 0.62 }),
        s = Math.min(lerp(from, 1, come) * punch * live, most),
        x = 540 + (letter.x - 540) * Math.min(lerp(1 + (from - 1) * 0.45, 1, come) * live, most),
        y =
          CENTER[1] +
          84 * (from - 1) * (1 - come) -
          nudge * Math.exp(-(((i - count / 2 + 0.2) / 1.1) ** 2));
      const p = leave && seg(t, leave[0] + i * apart, leave[1] - (count - 1 - i) * apart),
        out = leave ? set.gone(t, p, [x, y]) : {};
      const opacity = clamp(since / 0.02) * (out.fade ?? 1),
        [left, top, scale] = [out.x ?? x, out.y ?? y, s * (out.s ?? 1)];
      letter.el.style.opacity = opacity;
      letter.el.style.transform = `translate(${left.toFixed(2)}px,${top.toFixed(2)}px) rotate(${(out.r ?? 0).toFixed(2)}deg) scale(${scale.toFixed(4)})`;
      if (opacity > 0.3 && scale > 0.3 && letter.half)
        boxes.push([
          left - letter.half * scale,
          top + INK[0] * size * scale,
          left + letter.half * scale,
          top + INK[1] * size * scale,
        ]);
    });
    return boxes;
  }

  return {
    /** 第一句停住时的下沿在哪：黑条要垫到它下面。空的就没有。 */
    bottom() {
      refresh(sets[0]);
      return sets[0].letters.length ? CENTER[1] + INK[1] * sets[0].size : undefined;
    },
    /** nudge：被太阳顶了一下，顶起多少；beats：哪几刻跟着鼓一下。 */
    draw(t, { nudge = 0, beats = [] }) {
      const punch = 1 + beats.reduce((sum, at) => sum + 0.03 * hit(t, at, 12), 0);
      let box;
      for (const set of sets) {
        refresh(set);
        box = around(drawSet(set, t, nudge, punch)) ?? box;
      }
      if (box) thing.at(box, CENTER);
      carried.style.transform = thing.css();
    },
  };
}
