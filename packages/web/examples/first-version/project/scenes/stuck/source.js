// 背景里往上流的是这个镜头真正的源代码：从正在跑的函数里取出来，改了代码，这里跟着变。
import { clamp, ease, seg, chase } from "../../code/motion.js";
import { AT } from "./times.js";

/** 一共取多少行，够流到扫描光把它收走。 */
const LINES = 112;
/** 要上色的：注释、字符串、关键字、数字。 */
const WORDS =
  /(\/\/.*$)|("[^"]*"|`[^`]*`)|\b(const|let|function|return|if|else|for|of|in|new|show|set)\b|(\b\d[\d.]*\b)/g;
/** 代码里的 < 和 & 换成网页认得的写法。 */
const safe = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

/** 一行代码上好色的 HTML。 */
function paint(line) {
  let out = "";
  let from = 0;
  for (const m of line.matchAll(WORDS)) {
    out += safe(line.slice(from, m.index));
    const tag = m[1] ? "u" : m[2] ? "b" : "i";
    out += `<${tag}>${safe(m[0])}</${tag}>`;
    from = m.index + m[0].length;
  }
  return out + safe(line.slice(from));
}

/** sheet 是平常的代码，hot 是被光照亮的那一份，functions 是要给人看的函数。返回的函数画第 t 秒。 */
export function createSource([sheet, hot], functions) {
  // 长的行折开，让画面左右都有字
  const lines = functions
    .map(String)
    .join("\n\n")
    .split("\n")
    .flatMap((line) => {
      const pad = /^ */.exec(line)[0];
      return (
        line
          .match(/.{1,84}(?:[ ,;]|$)|.+/g)
          ?.map((part, i) => (i ? `${pad}    ${part.trim()}` : part)) ?? [""]
      );
    })
    .slice(0, LINES);
  sheet.innerHTML = lines
    .map((line, i) => `<div><u>${String(i + 1).padStart(4)}  </u>${paint(line)}</div>`)
    .join("");
  hot.innerHTML = lines
    .map((line, i) => `<div>${String(i + 1).padStart(4)}  ${safe(line)}</div>`)
    .join("");
  /** 一直往上流；每顶上来一行字，就跟着猛地走一截。 */
  const flowed = (t) =>
    620 * (t - 1.4) +
    chase(
      t,
      [
        [0, 0],
        ...AT.real.map((at, i) => [at - 0.05, 230 * (i + 1)]),
        [AT.surge - 0.03, 230 * AT.real.length + 620],
      ],
      { freq: 3, damping: 0.8 },
    );
  return (t, shake) => {
    const tilt = 1 - seg(t, 1.62, 2.24, ease.inOutCubic);
    const near = 1 - seg(t, 1.42, 1.75, ease.outExpo);
    const [x, y] = [shake.dx * 0.5, shake.dy * 0.5];
    // 扫描光来之前已经摆平，之后只用平面的变换，少叠几层
    const place =
      tilt === 0
        ? `translate(${x}px, ${y}px)`
        : `translate3d(${x}px, ${y}px, ${-900 * near}px) rotateX(${16 * tilt}deg) rotateY(${-20 * tilt}deg) rotateZ(${7 * tilt}deg)`;
    for (const each of [sheet, hot])
      each.style.transform = `${place} translateY(${-clamp(flowed(t), 0, 2750)}px)`;
  };
}
