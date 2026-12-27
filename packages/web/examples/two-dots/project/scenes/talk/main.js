// 会说话就行（talk，全片 84.8–100.8，长 16 秒）。
//   0–4 三个人三个“不会”，“会说话吗？”，“那就行。”
//   4–14.4 四个人四句话，四支完全不同的片子：包子广告 bun.js、讲解图 jump.js、睡前故事 bedtime.js、年终总结 bars.js。
//   14.4 四支缩成四格，都还在放；中间空着一格，光标在闪：“你的呢？”
// 每句话：说话的人从下面弹上来，话框里边说边打字，一发送，新片子就从话框里炸开。人和道具在 people.js。
import { createBubble } from "../../code/bubble.js";
import { chase, clamp, ease, lerp, quake, seg, spring } from "../../code/motion.js";
import { createSay, wordsOf } from "../../code/say.js";
import { movable } from "../../code/stage.js";
import { frame } from "../../code/things.js";
import { drawBars } from "./bars.js";
import { drawBedtime } from "./bedtime.js";
import { drawBun, warmBun } from "./bun.js";
import { drawJump } from "./jump.js";
import { PARTS, put, reachable } from "./parts.js";
import { drawTrio, SKIN, speaker } from "./people.js";

/* ---------- 时刻表（秒）---------- */
const TRIO = { each: [0, 0.8, 1.6], out: 2.36, up: 2.46, nod: 2.92, chat: 3.2 };
/** at 开口；words 打完字；send 发送，片子出来。 */
const ASKS = [
  { at: 4.0, typed: 4.32, send: 4.46, color: SKIN.orange, wear: "chef" },
  { at: 7.2, typed: 7.5, send: 7.62, color: SKIN.blue, wear: "glasses" },
  { at: 9.6, typed: 9.9, send: 10.02, color: SKIN.pink, wear: "bun" },
  { at: 12.0, typed: 12.32, send: 12.44, color: SKIN.teal, wear: "tired" },
];
const GRID = { at: 14.4, ask: 14.62, push: 15.1, end: 16 };

const canvas = document.querySelector("#picture");
canvas.width = 1080;
canvas.height = 1920;
const ctx = canvas.getContext("2d");
const cannot = wordsOf("cannot"),
  wishes = wordsOf("wishes"),
  adWords = String(aq.param("bun")).trim().split(/\s+/),
  yours = String(aq.param("yours"));
await Promise.all(
  [
    '700 60px "AQ B612"',
    '900 128px "Noto Sans SC"',
    '800 62px "Noto Sans SC"',
    '700 330px "Noto Serif SC"',
    '700 124px "Noto Serif SC"',
  ].map((font) =>
    document.fonts.load(
      font,
      `${adWords.join("")}${yours}地球月球米年终总结季度一二三四0123456789`,
    ),
  ),
);
warmBun();

const say = createSay(),
  bubble = createBubble(),
  words = movable("words", "大字"),
  box = movable("bubble", "话框");
words.el.append(say.el);
box.el.append(bubble.el);
document.body.append(words.el, box.el);

const LINES = [
  ...cannot.map((text, i) => ({
    at: TRIO.each[i] + 0.02,
    until: TRIO.each[i + 1] ?? TRIO.out + 0.02,
    text,
  })),
  { at: TRIO.up, until: TRIO.chat - 0.02, text: String(aq.param("ask")), size: 176 },
  { at: TRIO.chat, until: ASKS[0].at + 0.08, text: String(aq.param("fine")), size: 186 },
];

/* ---------- 四支片子。u 是片子自己的秒；little 是缩在格子里 ---------- */
const FILMS = [
  (u, little) => drawBun(ctx, u, adWords, little),
  (u) => drawJump(ctx, u),
  (u) => drawBedtime(ctx, u),
  (u) => drawBars(ctx, u, String(aq.param("sum"))),
];
/** 缩成格子以后，每支从自己最好看的地方接着放。 */
const REPLAY = [2.05, 1.25, 1.3, 14.4 - ASKS[3].send];
const paint = (i, u, little = false) => {
  ctx.save();
  FILMS[i](u, little);
  ctx.restore();
};

/** 开头三个人：镜头贴着一个，甩到下一个，再退开看见三个。 */
function trio(t) {
  const back = spring(t - TRIO.out, { freq: 2.6, damping: 0.72 }),
    wide = lerp(540, 360, back), // 一条色块多宽；退开以后一人占满一条
    x =
      wide *
      chase(
        t,
        [
          [-1, 0.5],
          [TRIO.each[1] - 0.04, 1.5],
          [TRIO.each[2] - 0.04, 2.5],
          [TRIO.out, 1.5],
        ],
        { freq: 3.6, damping: 0.78 },
      ),
    zoom =
      lerp(2, 1, back) *
      (1 + 0.05 * seg(t, 0, 0.8) + 0.04 * seg(t, TRIO.chat, ASKS[0].at, ease.outCubic)),
    low = lerp(1370, 1590, back),
    [qx, qy] = [0.58, 1.35, 2.02, TRIO.chat].reduce(
      (s, at) => quake(t, at, { amount: at === TRIO.chat ? 30 : 16 }).map((v, i) => v + s[i]),
      [0, 0, 0],
    );
  ctx.save();
  ctx.translate(540 + qx, low + qy);
  ctx.scale(zoom, zoom);
  ctx.translate(-x, -1240);
  drawTrio(ctx, t, TRIO, { wide, big: lerp(1.5, 2.45, back), slim: lerp(1, 0.4, back) });
  ctx.restore();
}
/** 话框：一句话在逗号那里折成两行，字才够大。first 是第一行几个字，row 是一行放几个字。 */
const cardOf = (n) => {
  const all = [...wishes[n]].length,
    first = wishes[n].indexOf("，") + 1,
    row = Math.max(first, all - first),
    wide = 62 * row + 198,
    scale = Math.min(1.5, 930 / wide);
  return { scale, wide, first, row, w: wide * scale, h: (first ? 238 : 156) * scale };
};
const CARD_LOW = 1560;
/** 这一刻满屏在放什么。 */
function full(t) {
  const n = ASKS.findLastIndex(({ send }) => t >= send);
  reachable(true);
  if (n < 0) return trio(t);
  const u = t - ASKS[n].send,
    k = ease.inOutCubic(clamp((u - 0.03) / 0.36));
  if (k >= 1) return paint(n, u);
  reachable(false);
  // 一按发送，话框自己鼓起来，变成放片子的那块屏，一直长到满
  if (n) paint(n - 1, t - ASKS[n - 1].send, true);
  else trio(t);
  ctx.fillStyle = `rgb(6 6 10 / ${0.72 + 0.2 * k})`;
  ctx.fillRect(0, 0, 1080, 1920);
  const card = cardOf(n),
    puff = 1 + 0.05 * Math.sin(clamp(u / 0.1) * Math.PI),
    w = lerp(card.w * puff, 1080, k),
    h = lerp(card.h * puff, 1920, k),
    top = lerp(CARD_LOW - card.h / 2 - (card.h * puff) / 2, 0, k),
    zoom = Math.max(w / 1080, h / 1920);
  ctx.save();
  ctx.translate(540, top + h / 2);
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, lerp(42, 0, k));
  ctx.save();
  ctx.clip();
  ctx.scale(zoom, zoom);
  ctx.translate(-540, -960);
  paint(n, u);
  ctx.restore();
  ctx.strokeStyle = "#c8e98c";
  ctx.lineWidth = 16 * (1 - k);
  ctx.stroke();
  ctx.restore();
}

/* ---------- 四格 ---------- */
const [CW, CH] = [500, 600],
  // [左, 上, 从片子的哪个高度开始露]
  CELLS = [
    [30, 50, 250],
    [550, 50, 60],
    [30, 1150, 190],
    [550, 1150, 110],
  ],
  HOLE = [30, 680, 1020, 440];
function grid(t) {
  const u = t - GRID.at,
    back = spring(u, { freq: 2.3, damping: 0.74 }),
    // 推进空格：先慢后快
    push = seg(t, GRID.push, GRID.end, ease.inQuad),
    zoom = lerp(1, 5.2, push) * (1 + 0.03 * clamp(u / 0.6)),
    black = seg(t, GRID.push + 0.3, GRID.end - 0.08, ease.inOutQuad);
  // 一开始镜头还贴着第四支片子，往后一退，四格都看见
  const start = 1080 / CW,
    z = lerp(start, 1, back) * zoom,
    caret = lerp(540, 905, ease.outQuad(push)), // 推的时候对准光标
    [cx, cy] = [lerp(CELLS[3][0] + CW / 2, caret, back), lerp(CELLS[3][1] + CH / 2, 900, back)];
  reachable(false);
  ctx.fillStyle = "#101012";
  ctx.fillRect(0, 0, 1080, 1920);
  ctx.save();
  ctx.translate(540, lerp(960, 900, back));
  ctx.scale(z, z);
  ctx.translate(-cx, -cy);
  if (black < 1)
    CELLS.forEach(([x, y, off], i) => {
      const come = i === 3 ? 1 : spring(u - i * 0.03, { freq: 3.4, damping: 0.62 });
      if (come <= 0.01) return;
      // 第四格从满屏缩下来，高矮也跟着收
      const high = i === 3 ? lerp((1920 / 1080) * CW, CH, clamp(back)) : CH,
        from = i === 3 ? off * clamp(back) : off;
      ctx.save();
      ctx.translate(x + CW / 2, y + CH / 2);
      ctx.scale(come, come);
      ctx.beginPath();
      ctx.roundRect(-CW / 2, -high / 2, CW, high, 34 * clamp(u / 0.2));
      ctx.save();
      ctx.clip();
      const s = CW / 1080;
      ctx.translate(-CW / 2, -high / 2 - from * s);
      ctx.scale(s, s);
      paint(i, REPLAY[i] + u, true);
      ctx.restore();
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgb(255 255 255 / .22)";
      ctx.stroke();
      ctx.restore();
    });
  // 空着的一格
  reachable(true);
  const open = spring(u - 0.12, { freq: 2.8, damping: 0.6 });
  if (open > 0.01) {
    const [x, y, w, h] = HOLE;
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.scale(open, open);
    ctx.fillStyle = "#050506";
    ctx.strokeStyle = "#c8e98c";
    ctx.lineWidth = 6;
    ctx.setLineDash([26, 20]);
    ctx.lineDashOffset = -t * 60;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 40);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    // 字一个个打出来，光标跟在后面一闪一闪
    ctx.font = `900 190px "Noto Sans SC", sans-serif`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    const chars = [...yours],
      wide = ctx.measureText(yours).width,
      count = chars.filter((_, i) => t >= GRID.ask + i * 0.09).length,
      left = -wide / 2 - 14;
    put(ctx, PARTS.yours, [left, -110, left + wide + 20, 110], () => {
      ctx.fillStyle = "#f7f7f7";
      ctx.globalAlpha = 1 - seg(t, GRID.push + 0.42, GRID.push + 0.72);
      ctx.fillText(chars.slice(0, count).join(""), left, 6);
      ctx.globalAlpha = 1;
      const at =
          left +
          ctx.measureText(chars.slice(0, count).join("")).width +
          (count === chars.length ? -46 : 14),
        on = ![
          [15.0, 15.12],
          [15.26, 15.38],
        ].some(([a, b]) => t >= a && t < b); // 闪两下
      ctx.fillStyle = "#c8e98c";
      if (on) ctx.fillRect(at, -98, 13, 196);
    });
    ctx.restore();
  }
  ctx.restore();
  ctx.fillStyle = `rgb(0 0 0 / ${seg(t, GRID.push + 0.55, GRID.end - 0.05)})`;
  ctx.fillRect(0, 0, 1080, 1920);
}

frame((t) => {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  if (t >= GRID.at) grid(t);
  else full(t);
  /* 说话的人和话框，盖在片子上面 */
  const n = ASKS.findLastIndex(({ at }) => t >= at),
    ask = ASKS[n];
  if (ask && t < ask.send + 0.7) {
    const u = t - ask.at,
      shade = clamp(u / 0.12) * (1 - seg(t, ask.send, ask.send + 0.2)),
      g = ctx.createLinearGradient(0, 520, 0, 1920);
    g.addColorStop(0, "rgb(8 8 12 / 0)");
    g.addColorStop(0.45, `rgb(8 8 12 / ${0.72 * shade})`);
    g.addColorStop(1, `rgb(8 8 12 / ${0.92 * shade})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 500, 1080, 1420);
    reachable(true);
    speaker(ctx, u, { ...ask, gone: ask.send - ask.at + 0.12 });
  }
  if (ask) {
    const len = [...wishes[n]].length,
      type = Array.from({ length: len }, (_, i) => lerp(ask.at + 0.02, ask.typed, i / (len - 1))),
      until = ask.send + 0.66,
      card = cardOf(n),
      sent = t >= ask.send + 0.03;
    bubble.draw(t, [
      {
        at: ask.at,
        until,
        text: wishes[n],
        type,
        send: ask.send,
        scale: card.scale,
        y: CARD_LOW,
        done: [[wishes[n], ask.send + 0.02]],
      },
    ]);
    // 发送以后话框变成了片子，只剩那句话留在上面
    bubble.card.style.cssText =
      `width:${card.wide}px;` +
      (sent
        ? "background:none;border-color:transparent;box-shadow:none;text-shadow:0 4px 26px #000,0 0 10px #000"
        : "");
    if (t < until && card.first && card.first < card.row && t >= type[card.first])
      bubble.letter(card.first - 1).style.marginRight = `${(card.row - card.first) * 62}px`;
    if (sent) bubble.card.lastChild.style.opacity = 0;
    if (t < until) box.at([540 - card.w / 2, CARD_LOW - card.h, 540 + card.w / 2, CARD_LOW]);
    else box.at();
  } else {
    bubble.draw(t, []);
    box.at();
  }
  say.draw(t, LINES);
  if (t < ASKS[0].at + 0.08) words.at([56, 230, 1000, 440]);
  else words.at();
});
