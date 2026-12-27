// 大字：当拍砸到位，两帧到八成，之后一直很慢地涨；走的时候顺着下一个动作的方向被带走。
import { fill } from "./facts.js";
import { ease, seg, spring } from "./motion.js";
import { thing } from "./things.js";

/** 几行字占多大一块。只量排版，砸进来时的缩放不算。 */
function boxOf(box, lines) {
  const at = lines.map((line) => [
    box.offsetLeft + line.offsetLeft,
    box.offsetTop + line.offsetTop,
    box.offsetLeft + line.offsetLeft + line.offsetWidth,
    box.offsetTop + line.offsetTop + line.offsetHeight,
  ]);
  const edge = (pick, i) => pick(...at.map((each) => each[i]));
  return [edge(Math.min, 0), edge(Math.min, 1), edge(Math.max, 2), edge(Math.max, 3)];
}

/** 一句。w 是 lines.js 里的一项，i 是第几句。 */
function phrase(root, w, i) {
  const move = document.createElement("div");
  move.className = "layer";
  const box = document.createElement("div");
  box.className = "word";
  Object.assign(box.style, {
    left: `${w.center ? 0 : (w.x ?? 96)}px`,
    top: `${w.y}px`,
    fontSize: `${w.size}px`,
    lineHeight: `${w.lead ?? 1.2}`,
    transformOrigin: w.center ? "50% 50%" : "0 50%",
    ...(w.center && { width: "1920px" }),
    ...(w.color && { color: w.color }),
  });
  move.append(box);
  root.append(move);
  const mine = thing(`word${i + 1}`, `第${"一二三四五"[i]}句`, { turn: true });
  let lines = [];
  let shown;

  const write = (text) => {
    if (text === shown) return;
    shown = text;
    lines = (text === "" ? [] : text.split("\n")).map((each, n) => {
      const line = document.createElement("div");
      line.textContent = each;
      if (w.center) line.style.margin = "0 auto";
      if (n > 0 && w.second) Object.assign(line.style, w.second);
      return line;
    });
    box.replaceChildren(...lines);
  };

  return (t, text, shake) => {
    const on = t >= w.at - 1e-6 && t < (w.to ?? Infinity);
    move.style.visibility = on ? "visible" : "hidden";
    if (!on) return;
    write(fill(text));
    if (lines.length === 0) return;
    mine.at(boxOf(box, lines));
    move.style.transform = mine.css();

    const since = t - w.at;
    const pop = (late = 0) =>
      w.still ? 1 : spring(since + 0.012 - late, { freq: 9, damping: 0.62 });
    const leave = (w.leave ?? 5) / 60;
    const p = w.to && w.out ? seg(t, w.to - leave, w.to, ease.inQuad) : 0;
    const [dx, dy] = w.out ?? [0, 0];
    const scale = (1 + (w.from ?? 0.34) * (1 - pop())) * (1 + 0.006 * since);
    box.style.transform = `translate(${shake[0] + dx * p}px, ${shake[1] + dy * p}px) rotate(${shake[2]}deg) scale(${scale}) skewX(${-Math.sign(dx) * 14 * p}deg)`;
    box.style.opacity = w.slow ? seg(since, 0, w.slow, ease.outQuad) : 1 - 0.65 * p;
    // 第二行比第一行晚一点点落地
    lines.forEach((line, n) => {
      const late = w.at > 0.02 && !w.still ? n / 90 : 0;
      line.style.transform = w.center ? "none" : `translateX(${-60 * (1 - pop(late))}px)`;
      line.style.opacity = since + 1e-6 >= late ? 1 : 0;
    });
  };
}

/** 一镜的几句。list 来自 lines.js；给回 (t, 每句的字, 晃动)。 */
export function words(root, list) {
  const all = list.map((w, i) => phrase(root, w, i));
  return (t, texts, shake) => all.forEach((each, i) => each(t, texts[i] ?? "", shake));
}
