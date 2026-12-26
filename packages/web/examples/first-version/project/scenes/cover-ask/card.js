// 斜着立在前面的输入框：框和发光的边、写在里面的那句要求、下面一排的标和发送键。都是网页元素。
import { LOGO } from "../../code/logo.js";
import { CARD, SEND } from "./layout.js";

/** 框的宽、高、圆角。 */
const { w: W, h: H, round: ROUND } = CARD;
/** 字离框边多远，和一行最宽能有多宽。 */
const PAD = 58;
const ROOM = W - PAD * 2;
/** 字从多高开始，最低写到多高：再往下是发送键。 */
const FIRST_LINE = 68;
const LAST_LINE = 672;

/** 建一个 div，css 是它的样式。 */
function div(css, parent, className = "") {
  const element = document.createElement("div");
  element.style.cssText = css;
  if (className) element.className = className;
  parent.append(element);
  return element;
}

/** 只用来量字的画笔。 */
const pen = document.createElement("canvas").getContext("2d");
/** 量字之前，先等这几个字的字体。 */
export const loadFonts = (text) => document.fonts.load('900 100px "Noto Sans SC"', text);
/** 一行字有几个字号宽。逗号只算有墨的那一半。 */
function wide(text) {
  pen.font = '900 100px "Noto Sans SC"';
  const widthOf = (char) => {
    if (char === "，") return 0.62;
    if (char.codePointAt(0) > 0x2e80) return 1;
    if (/\d/.test(char)) return 0.6;
    return pen.measureText(char).width / 100;
  };
  return [...text].reduce((sum, char) => sum + widthOf(char), 0);
}

/** 那句要求拆成几行：前面的话在逗号后面断开，最后一行单独写得最大。 */
function linesOf(wish) {
  const before = wish.slice(0, -1).join("");
  return [...before.split(/(?<=[，。！？,!?])/), wish.at(-1) ?? ""]
    .map((line) => line.trim())
    .filter(Boolean);
}

/** 发光的边：从发送键沿右边跑到上沿，越跑越亮；上沿中间是一道信号线。 */
function drawGlow(card) {
  // 几条线一起画成一张图再贴上去：直接用 SVG 描，光这几条就要画三秒多
  const margin = 60; // 光往框外面散多远
  const sharp = 1.5; // 一个单位画几个像素
  const sheet = document.createElement("canvas");
  sheet.width = (W + margin * 2) * sharp;
  sheet.height = (H + margin * 2) * sharp;
  const g = sheet.getContext("2d", { willReadFrequently: true });
  g.setTransform(sharp, 0, 0, sharp, margin * sharp, margin * sharp);
  g.lineCap = g.lineJoin = "round";
  const fade = (x0, y0, x1, y1, stops) => {
    const paint = g.createLinearGradient(x0, y0, x1, y1);
    for (const [at, color] of stops) paint.addColorStop(at, color);
    return paint;
  };
  const stroke = (path, style, width, alpha = 1) => {
    g.strokeStyle = style;
    g.lineWidth = width;
    g.globalAlpha = alpha;
    g.stroke(new Path2D(path));
  };
  /** 一圈柔光：几道越来越宽、很淡的描边叠出来。 */
  const halo = (path, style, from, to, alpha, count) => {
    for (let i = 0; i < count; i++)
      stroke(path, style, from + (to - from) * (i / (count - 1)) ** 1.4, alpha);
  };

  g.strokeStyle = "rgb(200 233 140 / .32)";
  g.lineWidth = 3;
  g.beginPath();
  g.roundRect(1.5, 1.5, W - 3, H - 3, ROUND - 1.5);
  g.stroke();

  const right = `M${SEND.x} ${H}H${W - ROUND}A${ROUND} ${ROUND} 0 0 0 ${W} ${H - ROUND}V${ROUND}A${ROUND} ${ROUND} 0 0 0 ${W - ROUND} 0`;
  const up = (top) =>
    fade(SEND.x, H, W, 0, [
      [0, "rgb(200 233 140 / 0)"],
      [0.08, "rgb(200 233 140 / .6)"],
      [0.55, "rgb(200 233 140 / .62)"],
      [0.85, "#c8e98c"],
      [1, top],
    ]);
  // 左边只沾到一点，往下很快暗掉
  const left = `M${ROUND} 0A${ROUND} ${ROUND} 0 0 0 0 ${ROUND}V420`;
  const down = (top) =>
    fade(0, 0, 0, 420, [
      [0, top],
      [0.25, "rgb(200 233 140 / .7)"],
      [1, "rgb(200 233 140 / 0)"],
    ]);
  for (const [path, style] of [
    [right, up],
    [left, down],
  ]) {
    halo(path, style("#c8e98c"), 7, 44, 0.03, 14);
    stroke(path, style("#fbfff2"), 5);
  }
  const signal = wave(ROUND, W - ROUND);
  halo(signal, "#c8e98c", 12, 70, 0.032, 18);
  stroke(signal, "#fbfff2", 9);

  const image = new Image();
  image.src = sheet.toDataURL();
  image.style.cssText = `position:absolute;left:${-margin}px;top:${-margin}px;width:${W + margin * 2}px;height:${H + margin * 2}px`;
  card.append(image);
}
/** 信号线：一个主峰两个次峰，两头贴着框的上沿。 */
function wave(from, to, step = 13) {
  const at = (x) => {
    const u = (x - W * 0.5) / 100;
    const v = Math.cos(u * 3.6) * Math.exp(-u * u * 0.4);
    return -46 * (v > 0 ? v : v * 0.55);
  };
  let path = `M${from} 0`; // 点少一点，用曲线连：画起来快得多
  for (let x = from + step; x < to; x += step)
    path += `Q${x} ${at(x).toFixed(1)} ${x + step / 2} ${((at(x) + at(x + step)) / 2).toFixed(1)}`;
  return `${path}L${to} 0`;
}

/** 那句要求：每行尽量撑满，最后一行最大，后面跟着光标。行多了就整个缩小。 */
function writeWish(card, wish) {
  const lines = linesOf(wish);
  const last = lines.length - 1;
  const biggest = (i) => (i === 0 ? 130 : i === last ? 284 : 196);
  const sizes = lines.map((text, i) =>
    Math.min(biggest(i), (ROOM - (i === last ? 34 : 0)) / (wide(text) * 0.985)),
  );
  const high = sizes.reduce((sum, size) => sum + size * 0.93 + 16, 0);
  const fit = Math.min(1, (LAST_LINE - FIRST_LINE) / high);
  let y = FIRST_LINE;
  lines.forEach((text, i) => {
    const size = sizes[i] * fit;
    const line = div(
      `left:${PAD - size * 0.03}px;top:${y - size * 0.16}px;font-size:${size}px;line-height:${size * 1.2}px;letter-spacing:${-size * 0.015}px`,
      card,
      "word",
    );
    line.textContent = text;
    line.style.textShadow = "0 10px 36px rgb(0 0 0 / .55)";
    if (i === last) {
      line.style.textShadow =
        "0 -1px 0 rgb(200 233 140 / .55), 0 1px 0 #3d5223, 0 2px 0 #344620, 0 3px 0 #2b3a1b, 0 4px 0 #222e16, 0 12px 40px rgb(0 0 0 / .6)";
      // 光标：细、比字高、是界面的强调色，才不会读成多出来的一笔
      div(
        `left:${PAD + size * wide(text) * 0.985 + 38}px;top:${y - size * 0.025}px;width:10px;height:${size * 0.97}px;box-shadow:0 0 14px rgb(200 233 140 / .8)`,
        card,
        "caret",
      );
      // 发送键的光也照到字上
      const shine = div(line.style.cssText, card, "word");
      shine.style.textShadow = "none";
      shine.style.color = "transparent";
      shine.style.background = `radial-gradient(330px 250px at ${SEND.x - PAD}px ${SEND.y - y + 40}px, #c8e98c, rgb(200 233 140 / .55) 45%, transparent)`;
      shine.style.webkitBackgroundClip = "text";
      shine.textContent = text;
    } else if (i === 0) line.style.color = "rgb(247 247 247 / .74)"; // 前面的话退后一点，先看见最后一行
    y += (sizes[i] * 0.93 + 16) * fit;
  });
}

/** 发送键：正被按下去，整颗缩一点、暗一档，上沿压进一道影子。 */
function drawSend(card) {
  const { x, y, r } = SEND;
  div(
    `left:${x - r}px;top:${y - r}px;width:${r * 2}px;height:${r * 2}px;transform:scale(.93);background:radial-gradient(circle at 50% 88%, #d3f19a, #b9dd7a 48%, #9cc25e);box-shadow:0 0 80px rgb(200 233 140 / .45), inset 0 16px 26px rgb(40 60 10 / .5)`,
    card,
    "send",
  ).innerHTML =
    `<svg width="128" height="128" viewBox="0 0 24 24" fill="none" stroke="#141414" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l7-7 7 7M12 19V5"/></svg>`;
}

/** 把输入框画进 layer，wish 是里面写的那句要求（一行一行的）。 */
export function createCard(layer, wish) {
  layer.style.perspective = `${CARD.eye}px`;
  layer.style.perspectiveOrigin = "540px 960px";
  const card = div(
    `position:absolute;left:${CARD.x}px;top:${CARD.y}px;width:${W}px;height:${H}px;transform:${CARD.turn}`,
    layer,
  );
  // 框的厚度和影子，再是框面：发送键旁边和上沿底下有一片光
  div(
    "background:#1d2613;transform:translate(-5px,13px);box-shadow:0 50px 90px 20px #000",
    card,
    "box",
  );
  div(
    `background:radial-gradient(420px 380px at ${SEND.x}px ${SEND.y}px, rgb(200 233 140 / .3), transparent), radial-gradient(620px 150px at 50% 0, rgb(200 233 140 / .22), transparent), #111210`,
    card,
    "box",
  );
  drawGlow(card);
  // 按下去漾开的两圈，垫在字的下面
  card.insertAdjacentHTML(
    "beforeend",
    `<svg style="position:absolute;left:0;top:0;overflow:visible" width="${W}" height="${H}" fill="none" stroke="#c8e98c"><circle cx="${SEND.x}" cy="${SEND.y}" r="${SEND.r + 18}" stroke-width="8" opacity=".85"/><circle cx="${SEND.x}" cy="${SEND.y}" r="${SEND.r + 38}" stroke-width="3" opacity=".35"/></svg>`,
  );
  writeWish(card, wish);
  div(`left:${PAD + 4}px;top:${SEND.y - 34}px`, card, "brand").innerHTML =
    `<svg width="72" height="72" viewBox="0 0 24 24"><path d="${LOGO}" fill="#f7f7f7"/></svg>AnimaQuill`;
  drawSend(card);
}
