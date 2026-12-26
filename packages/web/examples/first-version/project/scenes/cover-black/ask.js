// 平面的那一层：AnimaQuill 的输入框（深色的底、右边荧光绿的发送键）和底下的品牌。画成一张透明的图，金属字盖在它上面。
import { LOGO_SHAPE } from "../../code/logo.js";
import { HEIGHT, WIDTH } from "../../code/things.js";

/** 输入框占画面的哪里：[左, 上, 右, 下]。 */
export const BOX = [84, 286, 996, 490];
/** 框的圆角、字的中线、字离左边多远、发送键的半径。 */
const [ROUND, LINE, PAD, SEND] = [46, 388, 34, 54];
/** 输入框里的字最大多大，装不下就缩小。 */
const SIZE = 138;
/** 品牌：中线在哪、字多大、标多大、标和字隔多远。 */
const BRAND = { y: 1624, size: 50, mark: 54, gap: 15 };

/** 量字用的笔。 */
const pen = new OffscreenCanvas(1, 1).getContext("2d");
/** 品牌的字体和字距。 */
function brandFont(g) {
  g.font = `900 ${BRAND.size}px "Noto Sans SC"`;
  g.letterSpacing = `${-0.03 * BRAND.size}px`;
}
/** 品牌占画面的哪里：[左, 上, 右, 下]。字体要先到齐。 */
export function brandBox() {
  brandFont(pen);
  const wide = BRAND.mark + BRAND.gap + pen.measureText("AnimaQuill").width,
    left = (WIDTH - wide) / 2;
  return [left, BRAND.y - BRAND.mark / 2, left + wide, BRAND.y + BRAND.mark / 2];
}

/** 输入框。glow 是大字映在下沿的虹彩：多亮（strength，0 到 1）、往左右偏多少（shift）。 */
export function drawAsk(g, text, glow) {
  const [x0, y0, x1, y1] = BOX,
    r = ROUND,
    y = LINE,
    sx = x1 - SEND - 32;
  // 框
  const face = g.createLinearGradient(0, y0, 0, y1);
  face.addColorStop(0, "#1a1a1b");
  face.addColorStop(1, "#111112");
  g.beginPath();
  g.roundRect(x0 + 1, y0 + 1, x1 - x0 - 2, y1 - y0 - 2, r);
  g.fillStyle = face;
  g.fill();
  // 下沿映着大字的虹彩：描边从灰过渡成青到紫，框里贴着下沿再有一道很淡的同色反光
  const hue = g.createLinearGradient(170 + glow.shift, 0, 910 + glow.shift, 0);
  for (const [at, c] of [
    [0, "79,140,232,0"],
    [0.12, "79,140,232,1"],
    [0.55, "180,79,208,1"],
    [0.88, "226,178,120,1"],
    [1, "226,178,120,0"],
  ])
    hue.addColorStop(at, `rgba(${c})`);
  const skin = new OffscreenCanvas(WIDTH, HEIGHT),
    s = skin.getContext("2d");
  // 从上往下，从没有到 a
  const fade = (top, bottom, a) => {
    const f = s.createLinearGradient(0, top, 0, bottom);
    f.addColorStop(0, "rgba(0,0,0,0)");
    f.addColorStop(1, `rgba(0,0,0,${a})`);
    return f;
  };
  // paint 画的东西只留下沿那一截，越往下越亮
  const reflect = (top, a, paint) => {
    s.globalCompositeOperation = "source-over";
    s.clearRect(0, 0, WIDTH, HEIGHT);
    s.beginPath();
    s.roundRect(x0 + 1, y0 + 1, x1 - x0 - 2, y1 - y0 - 2, r);
    paint();
    s.globalCompositeOperation = "destination-in";
    s.fillStyle = fade(top, y1, a * glow.strength);
    s.fillRect(0, 0, WIDTH, HEIGHT);
    g.drawImage(skin, 0, 0);
  };
  reflect(y1 - 46, 0.2, () => {
    s.fillStyle = hue;
    s.fill();
  });
  const edge = g.createLinearGradient(0, y0, 0, y1);
  edge.addColorStop(0, "#727274");
  edge.addColorStop(1, "#3a3a3c");
  g.strokeStyle = edge;
  g.lineWidth = 2;
  g.stroke();
  reflect(y1 - 60, 0.85, () => {
    s.strokeStyle = hue;
    s.lineWidth = 2.5;
    s.stroke();
  });
  // 字和光标；字多了就缩小，装得下
  const line = text.replace(/\s+/g, " "),
    room = sx - SEND - 40 - x0 - PAD;
  pen.letterSpacing = "0px";
  pen.font = `900 ${SIZE}px "Noto Sans SC"`;
  const wide = pen.measureText(line).width,
    fit = Math.min(1, room / Math.max(wide, 1)),
    caret = x0 + PAD + wide * fit + 9,
    tall = 124 * Math.max(fit, 0.4);
  g.fillStyle = "#f7f7f7";
  g.font = `900 ${SIZE * fit}px "Noto Sans SC"`;
  g.fillText(line, x0 + PAD, y + SIZE * fit * 0.375);
  g.beginPath();
  g.roundRect(caret, y - tall / 2, 7, tall, 3.5);
  g.fill();
  // 发送键
  g.beginPath();
  g.arc(sx, y, SEND, 0, 7);
  g.fillStyle = "#c8e98c";
  g.fill();
  g.beginPath();
  g.moveTo(sx, y + 24);
  g.lineTo(sx, y - 24);
  g.moveTo(sx - 22, y - 2);
  g.lineTo(sx, y - 24);
  g.lineTo(sx + 22, y - 2);
  g.strokeStyle = "#141414";
  g.lineWidth = 10.5;
  g.lineCap = g.lineJoin = "round";
  g.stroke();
}

/** 底下的品牌：标加名字，居中。 */
export function drawBrand(g) {
  const [left, top] = brandBox();
  g.save();
  g.fillStyle = "rgba(247,247,247,.86)";
  brandFont(g);
  g.fillText("AnimaQuill", left + BRAND.mark + BRAND.gap, BRAND.y + BRAND.size * 0.355);
  g.translate(left, top);
  g.scale(BRAND.mark / 24, BRAND.mark / 24);
  g.fill(LOGO_SHAPE);
  g.restore();
}
