// 时间码：秒大、帧小，左边对齐，从右边冲进来，每 1/30 秒跳一格，每一格都是清楚的数。
import { FROM, STOP, wound } from "./pace.js";

/** 字号；左上角在画面的哪里；数字的墨迹在一行里从上到下的哪一截。 */
const SIZE = 156;
export const CODE = { x: 76, y: 212, middle: 212 + SIZE * 0.5 };
const INK = [0.12, 0.88];
/** 时间码自己一秒几帧；隔多久跳一格。 */
const FPS = 60;
const TICK = 1 / 30;

await document.fonts.load('700 40px "AQ B612"', "0123456789:/");

/** 建好每一格。wide 是整条多宽，place(左右, 歪几度, 不透明度) 摆好，count(t) 换数字，box(左右) 是它在画面的哪里。 */
export function createTimecode(el) {
  const ruler = document.createElement("canvas").getContext("2d"),
    digits = {};
  ruler.font = `700 ${SIZE}px "AQ B612"`;
  el.style.fontSize = `${SIZE}px`;
  let wide = 0; // 按字号算
  // 秒的十位、个位是 s10、s1，帧的是 f10、f1，其余照样写
  for (const what of ["0", ":", "s10", "s1", "/", "f10", "f1"]) {
    const fixed = what.length === 1,
      width = ruler.measureText(fixed ? what : "0").width / SIZE;
    const cell = document.createElement("div");
    cell.className = "cell";
    cell.style.cssText = `left:${wide * SIZE}px;width:${width * SIZE}px;line-height:${SIZE}px`;
    el.append(cell);
    wide += width;
    if ("/f".includes(what[0])) cell.style.opacity = 0.62;
    if (fixed) cell.textContent = what;
    else digits[what] = cell;
  }
  return {
    count(t) {
      const step = Math.floor(t / TICK + 1e-6) * TICK,
        frames = t >= STOP ? 0 : Math.round(FROM * (1 - wound(step)) * FPS),
        s = Math.floor(frames / FPS),
        f = frames % FPS;
      const now = { s10: Math.floor(s / 10), s1: s % 10, f10: Math.floor(f / 10), f1: f % 10 };
      for (const id in digits) digits[id].textContent = now[id];
    },
    place(aside, skew, opacity) {
      el.style.transform = `translate(${(CODE.x + aside).toFixed(2)}px, ${CODE.y}px) skewX(${skew.toFixed(3)}deg)`;
      el.style.opacity = opacity.toFixed(4);
    },
    box: (aside) => [
      CODE.x + aside,
      CODE.y + INK[0] * SIZE,
      CODE.x + aside + wide * SIZE,
      CODE.y + INK[1] * SIZE,
    ],
  };
}
