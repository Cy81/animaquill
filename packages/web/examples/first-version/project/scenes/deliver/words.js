// 三行字：第一行砸满一屏宽；第二行砸进来时把它往上一顶、挤小，自己成了主角；下面跟一行小署名。
// 漩涡在下面成形时字还停着，然后原地一缩、淡走。这里把字写成图，算出每一刻四个角在哪，画由 storm.js 来画。
import * as THREE from "three";
import { clamp, lerp, smooth, spring } from "../../code/motion.js";
import { WIDTH } from "../../code/things.js";
import { LIFT_AT } from "./space.js";

/** 第一行砸进来；第二行在拔起的那一下砸进来；署名出来。 */
const FIRST_AT = 0.1875;
const SECOND_AT = LIFT_AT;
export const SIGN_AT = 0.9;
/** 三行字一起走。 */
export const WORDS_OUT = 1.8;
/** 推近、缩小都绕着这个高。 */
const MIDDLE = 580;
/** 第二行没有字的时候，署名往上挪到这里。 */
const SIGN_UP = 680;

/** 字的图：四周多留一点，放得下最大的字。 */
const PAGE = { width: WIDTH + 160, height: 440 };
/** 一行字最宽多宽。 */
const WIDEST = 862;
/** 荧光绿的字。 */
const GREEN = "#c8e98c";

/** 一行字写成一张图，字写到 width 那么宽，字少的时候最大到 most，字多的时候小到 least 就不再缩，改成往宽里写；accent 那几个字是荧光绿。 */
function write({ text, width, least = 0, most }, accent) {
  const canvas = new OffscreenCanvas(PAGE.width, PAGE.height),
    ctx = canvas.getContext("2d"),
    font = (size) => `900 ${size}px "Noto Sans SC"`;
  const greens = accent ? text.split(accent) : [text];
  const parts = greens
    .flatMap((piece, i) => (i ? [{ piece: accent, green: true }, { piece }] : [{ piece }]))
    .filter(({ piece }) => piece);
  ctx.font = font(100);
  let long = 0,
    left = 0;
  parts.forEach((part, i) => {
    const size = ctx.measureText(part.piece);
    if (i === 0) left = size.actualBoundingBoxLeft;
    part.at = long;
    long += i === parts.length - 1 ? size.actualBoundingBoxRight : size.width;
  });
  const fit = (goal) => (100 * goal) / (long + left),
    size = Math.min(Math.max(fit(width), least), fit(WIDEST), most),
    wide = ((long + left) * size) / 100,
    start = (PAGE.width - wide) / 2 + (left * size) / 100;
  ctx.font = font(size);
  for (const { piece, at, green } of parts) {
    ctx.fillStyle = green ? GREEN : "#fff";
    ctx.fillText(piece, start + (at * size) / 100, PAGE.height / 2 + size * 0.38);
  }
  const map = new THREE.CanvasTexture(canvas);
  Object.assign(map, {
    colorSpace: THREE.NoColorSpace,
    premultiplyAlpha: true,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    anisotropy: 8,
  });
  return { map, wide, size };
}

/** 三行字写什么，哪几个字是荧光绿；big、sign 是两样能挪的东西：大字、署名。 */
export async function createWords({ first, second, byline, accent }, { big, sign }) {
  const lines = [
    { text: first.trim(), width: 850, most: 220, from: FIRST_AT, big: 1.15, thing: big },
    { text: second.trim(), width: 862, most: 260, from: SECOND_AT, big: 1.28, thing: big },
    { text: byline.trim(), width: 500, least: 44, most: 80, from: SIGN_AT, big: 1.2, thing: sign },
  ];
  const all = lines.map(({ text }) => text).join("");
  await document.fonts.load('900 100px "Noto Sans SC"', all);
  const [top, main, small] = lines.map((line) =>
    line.text ? { ...line, ...write(line, accent.trim()) } : undefined,
  );

  /** 第 t 秒的三行字：每行一张图、不透明度、四个角在画面上的位置（-1 到 1）。顺便说好大字和署名在哪里。 */
  function pose(t) {
    const out = clamp((t - WORDS_OUT) / 0.13);
    if (out >= 1) return [];
    const push =
      (1 + 0.06 * (1 - Math.exp(-1.5 * Math.max(t - SECOND_AT, 0)))) * (1 - 0.2 * out ** 2);
    const give = main ? spring(t - SECOND_AT + 0.05, { freq: 6.4, damping: 0.66 }) : 0; // 第一行让位
    const shown = [];
    /** y 是这一行的中间，scale 是它自己的大小。 */
    const add = (line, y, scale = () => 1) => {
      const since = line ? t - line.from + 0.03 : 0;
      if (since <= 0) return;
      const size =
        lerp(line.big, 1, spring(since, { freq: 5.2, damping: 0.66 })) * scale(since) * push;
      shown.push({
        ...line,
        size,
        y: MIDDLE + (y - MIDDLE) * push,
        alpha: Math.min(1, since / 0.02) * (1 - smooth(out)),
        half: [(line.wide * size) / 2, (line.size * size) / 2],
      });
    };
    add(top, lerp(520, 436, give), (since) =>
      lerp(1 + 0.05 * (1 - Math.exp(-2 * since)), 0.64, give),
    );
    add(main, 630);
    add(small, main ? 812 : SIGN_UP);

    for (const thing of [big, sign]) {
      const mine = shown.filter((line) => line.thing === thing);
      if (!mine.length) continue;
      const wide = Math.max(...mine.map(({ half }) => half[0]));
      thing.at([
        540 - wide,
        Math.min(...mine.map(({ y, half }) => y - half[1])),
        540 + wide,
        Math.max(...mine.map(({ y, half }) => y + half[1])),
      ]);
    }
    return shown.map(({ map, alpha, size, y, thing }) => ({
      map,
      alpha,
      corners: [
        [-1, 1],
        [1, 1],
        [-1, -1],
        [1, -1],
      ].map(([i, j]) =>
        carried(thing, [
          (i * PAGE.width * size) / 1080,
          1 - (y + (j * PAGE.height * size) / 2) / 960,
        ]),
      ),
    }));
  }
  return { pose };
}
/** 画面上的一点（-1 到 1）跟着 thing 挪到哪里。 */
function carried(thing, [x, y]) {
  if (!thing.moved()) return [x, y];
  const m = thing.clip();
  return [m[0] * x + m[4] * y + m[12], m[1] * x + m[5] * y + m[13]];
}
