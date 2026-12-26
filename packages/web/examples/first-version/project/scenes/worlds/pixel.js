// 像素：72 × 128 格的小游戏，金币一格一格地转（故意不连续，一秒 32 格）。圆是金币；挪它，后面的光和闪光跟着。
import { TAU, random } from "./kit.js";

/** 画面横竖各多少格。 */
const COLS = 72;
const ROWS = 128;
/** 一秒走几步。 */
const RATE = 32;
/** 金币的贴图多少格见方，和金币的半径。 */
const COIN = 40;
const COIN_RADIUS = 16.6;
/** 一张小画布，一格一个像素。 */
const small = (w, h) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c.getContext("2d", { willReadFrequently: true });
};
/** 整个画面、金币、单独的闪光（金币被挪开时才用）。 */
const world = small(COLS, ROWS);
const coin = small(COIN, COIN);
const sparks = small(COLS, ROWS);
/** 填一块格子。 */
const px = (g, x, y, w, h, c) => {
  g.fillStyle = c;
  g.fillRect(Math.round(x), Math.round(y), w, h);
};
/** 小骑士：头盔上插一支羽毛。一个字母一格，点是空的。 */
const HERO = [
  "......ggg...",
  "....ggGg....",
  "...nnnnn....",
  "..nmmmmmn...",
  ".nmmmmmmmn..",
  ".nmkkkkkkn..",
  ".nmkwkkwkn..",
  ".nmmmmmmmn..",
  "..nnnnnnn...",
  ".vvuuuuun...",
  "vvnuuyuunmm.",
  "vv.nuuuun...",
  "v..nnnnnn...",
  "...nn..nn...",
];
/** 小骑士的每个字母是什么颜色。 */
const TINT = {
  g: "#c8e98c",
  G: "#8fbf4a",
  n: "#2b2f55",
  m: "#dfe6ff",
  k: "#161a38",
  w: "#7ff0ff",
  u: "#6a5cff",
  v: "#ff5d7a",
  y: "#ffe14d",
};

/** 一层圆圆的山，edge 是山脊上的亮边。 */
function hills(g, base, tall, wide, shift, c, edge) {
  for (let x = 0; x < COLS; x++) {
    const a = (x + shift) / wide,
      y = Math.round(base - tall * Math.abs(Math.sin(a)) ** 0.7);
    px(g, x, y, 1, ROWS - y, c);
    px(g, x, y, 1, 2, edge);
  }
}
/** 一朵云。 */
function cloud(g, x, y) {
  for (const [a, b, w, h] of [
    [3, 0, 8, 2],
    [1, 2, 14, 2],
    [0, 4, 18, 3],
  ])
    px(g, x + a, y + b, w, h, "#ffffff");
  px(g, x, y + 6, 18, 1, "#bfe6ff");
  px(g, x + 11, y + 4, 5, 1, "#dff3ff");
}
/** 一块 9 × 9 的砖：gem 时中间嵌一颗宝石。 */
function block(g, x, y, [body, light, dark], gem) {
  px(g, x, y, 9, 9, body);
  px(g, x, y, 9, 1, light);
  px(g, x, y, 1, 9, light);
  px(g, x, y + 8, 9, 1, dark);
  px(g, x + 8, y, 1, 9, dark);
  if (gem) {
    px(g, x + 3, y + 2, 3, 5, "#7ff0ff");
    px(g, x + 2, y + 3, 5, 3, "#7ff0ff");
    px(g, x + 3, y + 3, 1, 2, "#ffffff");
    px(g, x + 5, y + 5, 1, 1, "#2aa7d8");
  } else {
    px(g, x + 2, y + 2, 2, 1, light);
    px(g, x + 5, y + 5, 2, 1, dark);
    px(g, x + 3, y + 6, 1, 1, dark);
  }
}

/** 金币的一格：turn 是转到的角度，宽窄按余弦，侧面露出厚度。 */
function paintCoin(g, turn) {
  g.clearRect(0, 0, COIN, COIN);
  const R = COIN_RADIUS,
    k = Math.cos(turn),
    half = Math.abs(k),
    side = Math.sin(turn) >= 0 ? 1 : -1,
    thick = Math.round(Math.abs(Math.sin(turn)) * 4);
  for (let y = 0; y < COIN; y++)
    for (let x = 0; x < COIN; x++) {
      const Y = y - 19.5;
      let c = null;
      for (let d = 0; d <= thick && !c; d++) {
        // 先看正面，再看厚度
        const X = x - 19.5 + side * (d - thick / 2),
          u = X / Math.max(half, 0.07),
          q = Math.hypot(u, Y);
        if (q > R) continue;
        if (d) {
          c = y % 4 < 2 ? "#b86a10" : "#8a4708";
          continue;
        }
        const lit = -(u * 0.6 + Y * 0.8) / R;
        if (q > R - 1.6) c = lit > 0.1 ? "#ffe98a" : "#8a4708";
        else if (q > R - 4) c = lit > 0.45 ? "#fffbe0" : lit > -0.35 ? "#ffd23c" : "#e79a1c";
        else if (q > R - 5.4) c = lit > 0 ? "#b86a10" : "#ffe98a";
        else {
          const X2 = u, // 正反两面印的都是朝右的播放三角
            play = X2 > -4.5 && X2 < 6.5 && Math.abs(Y) < (6.5 - X2) * 0.72;
          c = play
            ? Math.abs(Y) > (6.5 - X2) * 0.72 - 1.7 && Y < 0
              ? "#fff6c4"
              : "#fffbe0"
            : lit > 0.28
              ? "#ffd23c"
              : lit > -0.3
                ? "#ffbe26"
                : "#f0a51c";
          if (!play && X2 - 1.5 > -4.5 && X2 - 1.5 < 6.5 && Math.abs(Y - 1.5) < (8 - X2) * 0.72)
            c = "#b86a10";
        }
        // 一道斜着扫过去的高光，只扫币缘，不劈开中间的图案
        if (q < R - 1.6 && q > R - 5.4 && Math.abs(u + Y * 0.55 - 26 * k + 10) < 2.2) c = "#fffbe0";
      }
      if (c) px(g, x, y, 1, 1, c);
    }
}
/** 六步转半圈，跳过最窄的那一格：圆的样子不丢，头尾都是正圆。 */
const TURNS = [0, 0.42, 0.7, 2.44, 2.72, Math.PI];
/** 金币四周的闪光：[方向, 离金币几格, 闪的相位]。 */
const SPARKS = (() => {
  const rnd = random(4);
  return Array.from({ length: 9 }, (_, k) => [
    (k / 9) * TAU + rnd() * 0.4,
    21 + rnd() * 9,
    Math.floor(rnd() * 6),
  ]);
})();

/** 走到了第几步。 */
const stepOf = (s) => Math.floor((s.t - s.from) * RATE + 1e-4);
/** 画金币四周的闪光：一格一格地亮起来、灭掉。 */
function drawSparks(g, step) {
  for (const [a, d, f] of SPARKS) {
    const k = (step + f) % 6,
      x = 36 + Math.cos(a) * (d + k),
      y = 57 + Math.sin(a) * (d + k),
      n = [0, 1, 2, 2, 1, 0][k];
    if (y < 27) continue; // 太高的不画，画面上面留干净
    px(g, x, y - n, 1, 2 * n + 1, "#fffbe0");
    px(g, x - n, y, 2 * n + 1, 1, "#fffbe0");
  }
}
/** 天的色带，从上到下。清早的浅天：前后两个世界都亮，天一深四周就多闪一下。 */
const SKY = ["#98daff", "#a0deff", "#a9e2ff", "#b5e7ff", "#c4edff", "#d8f5ff"];
/** 天、云、山、地、砖、往金币上跳的小骑士。 */
function back(ctx, s) {
  const { W, H } = s,
    step = stepOf(s),
    g = world;
  // 天：一层一层的色带，交界处用棋盘点过渡
  SKY.forEach((c, i) => {
    px(g, 0, i * 17, COLS, 18, c);
    if (i)
      for (let x = 0; x < COLS; x++) {
        if (x % 2) px(g, x, i * 17 - 1, 1, 1, c);
        if (x % 4 === 0) px(g, x, i * 17 - 3, 1, 1, c);
      }
  });
  px(g, 0, 102, COLS, 26, "#d8f5ff");
  for (const [x, y, v] of [
    [2, 15, 1],
    [56, 20, 1],
    [30, 6, 1],
    [-6, 62, 2],
    [60, 72, 2],
  ])
    cloud(g, ((x - step * v + 100) % 100) - 14, y);
  hills(g, 104, 26, 13, step * 0.5 + 4, "#93dfcb", "#c0f3e2");
  hills(g, 110, 19, 9, step + 21, "#8ae2a4", "#b8f5b8");
  // 地
  for (let x = -9; x < COLS + 9; x += 9)
    for (let y = 0; y < 3; y++)
      block(g, x - ((step * 2) % 9), 110 + y * 9, ["#f0cd9a", "#fde6bb", "#dcb27a"]);
  px(g, 0, 107, COLS, 3, "#9bea86");
  px(g, 0, 107, COLS, 1, "#bdf79a");
  for (let x = 0; x < COLS; x++) if ((x + step * 2) % 5 < 2) px(g, x, 110, 1, 1, "#79d46c");
  for (const [x, y] of [
    [-3, 86],
    [6, 86],
    [53, 90],
    [62, 90],
  ])
    block(g, x, y, ["#a39cf0", "#cbc6ff", "#6f67c8"], x === 6 || x === 53);
  // 小人往金币上跳
  const jump = [0, 7, 12, 15, 16, 15, 12][Math.min(Math.max(step, 0), 6)],
    hx = 7 + step,
    hy = 93 - jump;
  HERO.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (TINT[ch]) px(g, hx + x, hy + y, 1, 1, TINT[ch]);
    }),
  );
  // 金币没被挪开时，闪光和背景画在同一张上，省一遍
  if (!s.moved) drawSparks(g, step);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(world.canvas, 0, 0, W, H);
  ctx.restore();
}
/** 金币，和它后面的光、四周的闪光。 */
function ball(ctx, s) {
  const { r, cx, cy, W, H } = s,
    step = stepOf(s),
    cell = r / COIN_RADIUS;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (s.moved) {
    sparks.clearRect(0, 0, COLS, ROWS);
    drawSparks(sparks, step);
    ctx.drawImage(sparks.canvas, 0, 0, W, H);
  }
  ctx.fillStyle = "rgba(255,246,190,.34)";
  ctx.beginPath();
  for (let y = -24; y < 24; y++) {
    const w = Math.floor(Math.sqrt(Math.max(0, 23.5 ** 2 - (y + 0.5) ** 2)));
    ctx.rect(cx - w * cell, cy + y * cell, 2 * w * cell, cell + 0.5);
  }
  ctx.fill();
  paintCoin(coin, TURNS[Math.min(Math.max(step, 0), 5)]);
  const half = (COIN / 2) * cell;
  ctx.drawImage(coin.canvas, cx - half, cy - half, half * 2, half * 2);
  ctx.restore();
}
export default { back, ball };
