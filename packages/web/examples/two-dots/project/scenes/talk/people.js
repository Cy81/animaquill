// 说话的人：粉色的姑娘、橙色的包子铺老板、蓝色的大叔（后来是老师）、青色的上班族。
// 开头三个人各自的倒霉事也在这里：笔断了、被胶片缠住、被代码砸头。
import { chase, clamp, ease, lerp, noise, random, seg, spring } from "../../code/motion.js";
import { crouch, mix, paintRen, REN_TALL, shape, STAND } from "../../code/ren.js";
import { blush, inHead } from "../../code/person/face.js";
import { PARTS, put } from "./parts.js";

export const SKIN = { pink: "#ff6f9f", orange: "#ff9a3c", blue: "#5b86ff", teal: "#35c2b0" };
const MONO = '700 60px "AQ B612", monospace';

/* ---------- 行头：在脑袋的坐标里画，原点是头顶，x 朝右，y 朝脖子 ---------- */
const WEAR = {
  chef(ctx, t) {
    // 高帽子，跟着脑袋晃
    ctx.rotate(0.05 * Math.sin(t * 6));
    ctx.fillStyle = "#fffaf0";
    ctx.beginPath();
    ctx.moveTo(-92, 26);
    ctx.lineTo(-100, -90);
    ctx.bezierCurveTo(-210, -110, -180, -270, -70, -240);
    ctx.bezierCurveTo(-40, -320, 60, -320, 80, -240);
    ctx.bezierCurveTo(190, -260, 205, -110, 100, -90);
    ctx.lineTo(92, 26);
    ctx.fill();
    ctx.fillStyle = "#e6d8c4";
    ctx.fillRect(-98, -20, 196, 46);
    for (const x of [-46, 0, 46]) ctx.fillRect(x - 4, -190, 8, 120);
  },
  glasses(ctx) {
    ctx.strokeStyle = "#141414";
    ctx.lineWidth = 13;
    ctx.fillStyle = "rgb(255 255 255 / .5)";
    for (const x of [-46, 46]) {
      ctx.beginPath();
      ctx.arc(x, 92, 42, 0, 7);
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-6, 86);
    ctx.lineTo(6, 86);
    ctx.moveTo(-86, 84);
    ctx.lineTo(-104, 72);
    ctx.moveTo(86, 84);
    ctx.lineTo(104, 72);
    ctx.stroke();
  },
  /** 妈妈的丸子头。 */
  bun(ctx) {
    ctx.fillStyle = "#7a2145";
    ctx.beginPath();
    ctx.arc(0, -62, 66, 0, 7);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-90, 52);
    ctx.bezierCurveTo(-100, -40, 100, -40, 90, 52);
    ctx.bezierCurveTo(60, 6, -30, 2, -90, 52);
    ctx.fill();
    ctx.strokeStyle = "#a53b66";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(0, -62, 38, 0.6, 3.6);
    ctx.stroke();
  },
  /** 上班的：歪领带、黑眼圈、头顶快没电的电池。 */
  tired(ctx, t) {
    ctx.fillStyle = "rgb(20 60 80 / .45)";
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(s * 38, 122, 26, 13, 0, 0, 7);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(4, 250);
    ctx.rotate(0.16);
    ctx.fillStyle = "#ff4b4b";
    ctx.beginPath();
    ctx.moveTo(-24, 0);
    ctx.lineTo(24, 0);
    ctx.lineTo(14, 34);
    ctx.lineTo(38, 190);
    ctx.lineTo(0, 228);
    ctx.lineTo(-38, 190);
    ctx.lineTo(-14, 34);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.translate(0, -96);
    ctx.lineWidth = 11;
    ctx.strokeStyle = "#fff";
    ctx.strokeRect(-70, -34, 128, 68);
    ctx.fillStyle = "#fff";
    ctx.fillRect(62, -14, 13, 28);
    ctx.fillStyle = `rgb(255 75 75 / ${Math.sin(t * 15.7) > -0.2 ? 1 : 0.15})`;
    ctx.fillRect(-58, -22, 22, 44);
    ctx.restore();
  },
};

/** 说话的人：从话框后面弹上来，说一个字点一下头，说完缩回去。u 是出来了多久，gone 是几时缩回去。 */
export function speaker(ctx, u, { color, wear, gone, x = 250, low = 1250, h = 540 }) {
  const up = spring(u, { freq: 3, damping: 0.52 }) * (1 - seg(u, gone, gone + 0.2, ease.inCubic));
  if (up < 0.01) return;
  const talk = Math.abs(Math.sin(u * 19)) * (1 - seg(u, 0.75, 0.95)),
    pose = {
      ...STAND,
      fl: [-215, 0],
      fr: [215, 0],
      top: [40 * Math.sin(u * 9.5) * (1 - seg(u, 0.75, 0.95)), 940 - 38 * talk],
      hip: [0, 660 - 12 * talk],
    },
    who = { x, y: low + (1 - up) * (h * 1.5), h, pose, rot: (1 - Math.min(1, up)) * -14 };
  put(ctx, PARTS.speaker, [x - 0.3 * h, who.y - 1.15 * h, x + 0.3 * h, who.y], () => {
    paintRen(ctx, {
      ...who,
      fill: color,
      look: [0.35, 0.15],
      mood: wear === "tired" ? "sad" : "plain",
      blink: Math.abs(u - 0.42) < 0.05 ? 1 : 0,
    });
    inHead(ctx, who, () => WEAR[wear](ctx, u));
  });
}

/* ---------- 开头三个人，各站一条竖着的色块 ---------- */
const FLOOR = 1240,
  H = 330;
const PANELS = [
  ["#5c1537", "#8f2a56", SKIN.pink],
  ["#5a2a08", "#94500f", SKIN.orange],
  ["#14235e", "#2a418f", SKIN.blue],
];
const headAt = (who, a = 0, b = 0) => {
  const { top, up } = shape(who.pose).head,
    k = who.h / REN_TALL;
  return [
    who.x + (top[0] + up[1] * a - up[0] * b) * k,
    who.y - (top[1] - up[0] * a - up[1] * b) * k,
  ];
};

/** 断成两截的大画笔，slim 是往身子上收多少（色块窄的时候）。 */
function shaft(ctx) {
  ctx.fillStyle = "#e9c08a";
  ctx.beginPath();
  ctx.moveTo(-9, 0);
  ctx.lineTo(-13, -250);
  for (const [a, b] of [
    [-8, -268],
    [-2, -248],
    [4, -272],
    [9, -250],
    [13, -262],
  ])
    ctx.lineTo(a, b); // 茬口
  ctx.lineTo(9, 0);
  ctx.fill();
  ctx.fillStyle = "#c9964f";
  ctx.fillRect(3, -248, 7, 246);
}
function tip(ctx) {
  ctx.fillStyle = "#c8ccd6";
  ctx.fillRect(-19, -34, 38, 40);
  ctx.fillStyle = "#8d93a3";
  ctx.fillRect(-19, -18, 38, 6);
  ctx.fillStyle = "#23c6ff";
  ctx.beginPath();
  ctx.moveTo(-19, -34);
  ctx.bezierCurveTo(-46, -76, -20, -112, 4, -142);
  ctx.bezierCurveTo(14, -110, 44, -76, 19, -34);
  ctx.fill();
  ctx.fillStyle = "#a5ecff";
  ctx.beginPath();
  ctx.ellipse(-12, -74, 6, 22, 0.2, 0, 7);
  ctx.fill();
}
function brush(ctx, who, u, slim, up) {
  const snap = 0.38,
    [hx, hy] = headAt(who),
    lean = 0.12 * slim + 0.03 * Math.sin(u * 7),
    base = who.x + 96 * slim;
  ctx.save();
  ctx.translate(base, who.y - 6);
  ctx.rotate(lean);
  shaft(ctx);
  ctx.restore();
  // 笔头：先在杆上，啪，掉下来，砸在头上歪着
  const k = clamp((u - snap) / 0.2),
    stay = u > snap + 0.2 ? spring(u - snap - 0.2, { freq: 5, damping: 0.3 }) : 0,
    from = [base + 30, who.y - 262],
    to = [hx + 8 + 14 * up, hy - 4 - 14 * up]; // up：一抬头，笔头往上滑，横在头顶，脸露出来
  ctx.save();
  if (u < snap) {
    ctx.translate(...from);
    ctx.rotate(lean + 0.1 * seg(u, snap - 0.12, snap) * Math.sin(u * 90));
  } else {
    ctx.translate(
      lerp(from[0], to[0], k),
      lerp(from[1], to[1], k * k) - 60 * Math.sin(k * Math.PI),
    );
    ctx.rotate(
      lerp(0.12, lerp(-2.6, -1.75, up), ease.inOutQuad(k)) + (k === 1 ? (1 - stay) * 0.5 : 0),
    );
  }
  tip(ctx);
  ctx.restore();
}
/** 糊在脸上的颜料，往下流。 */
function paintOnFace(ctx, who, u, up) {
  const v = u - 0.58;
  if (v < 0) return;
  inHead(ctx, who, () => {
    const k = spring(v, { freq: 4, damping: 0.5 });
    ctx.fillStyle = "#23c6ff";
    ctx.beginPath();
    ctx.moveTo(-84, -6);
    ctx.lineTo(84, -6);
    for (const [x, y] of [
      [84, 60],
      [62, 34],
      [44, 150],
      [22, 46],
      [-6, 58],
      [-30, 214],
      [-52, 60],
      [-84, 110],
    ])
      ctx.quadraticCurveTo(
        x + 14,
        y * k * 0.7,
        x,
        y * k * (0.8 + 0.25 * clamp(v)) * lerp(1, 0.42, clamp(up)),
      );
    ctx.fill();
  });
  const r = random(5);
  for (let i = 0; i < 16; i++) {
    const a = r() * 6.28,
      s = 240 + 420 * r(),
      size = 4 + 9 * r(),
      [hx, hy] = headAt(who),
      y = hy + Math.sin(a) * s * v + 900 * v * v;
    if (y < FLOOR + 40) {
      ctx.fillStyle = "#23c6ff";
      ctx.beginPath();
      ctx.arc(hx + Math.cos(a) * s * v, y, size, 0, 7);
      ctx.fill();
    }
  }
}
/** 一段胶片：沿着几个点走的带子，打着齿孔。 */
function strip(ctx, points, wide) {
  ctx.lineJoin = "round";
  for (const [w, color] of [
    [wide, "#17120e"],
    [wide * 0.56, "#ffd9a0"],
  ]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.lineCap = "butt";
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  }
  ctx.strokeStyle = "#17120e"; // 一格一格
  ctx.lineWidth = wide * 0.6;
  ctx.setLineDash([4, 34]);
  ctx.stroke();
  ctx.setLineDash([3.5, 6]);
  ctx.strokeStyle = "#ffeccf";
  ctx.lineWidth = wide * 0.1;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    points.forEach(([x, y], i) =>
      i ? ctx.lineTo(x, y + s * wide * 0.39) : ctx.moveTo(x, y + s * wide * 0.39),
    );
    ctx.stroke();
  }
  ctx.setLineDash([]);
}
/** 缠在肚子以下的三圈，脖子和脸都露着：front 是绕到前面的那半圈，不然是后面的。 */
function wraps(ctx, who, u, slim, front) {
  const near = (slim - 0.4) / 0.6, // 1 是贴近一个人，0 是三个都看见
    tilt = Math.sin((who.rot * Math.PI) / 180);
  let end; // 没缠上的那一头从哪里甩出去：缠到第几圈，就在第几圈的右边
  for (let i = 0; i < 3; i++) {
    const from = 0.04 + i * 0.17,
      k = seg(u, from, from + 0.16, ease.inOutQuad),
      at = 58 + i * 43,
      x = who.x + tilt * at, // 人歪到哪边，胶片跟到哪边
      y = who.y - at,
      wide =
        (lerp(84, 44, clamp(at / 210)) + 14) *
        lerp(0.72, 1, near) *
        (1 + 0.35 * (1 - spring(u - from - 0.16, { freq: 4, damping: 0.45 }))),
      lean = i % 2 ? 0.22 : -0.2,
      points = [],
      right = [x + wide, y + wide * lean];
    end = end ? [lerp(end[0], right[0], k), lerp(end[1], right[1], k)] : right;
    if (k <= 0) continue;
    for (let j = 0; j <= 18 * k; j++) {
      const a = (front ? 0 : Math.PI) + (j / 18) * Math.PI;
      points.push([
        x + Math.cos(a) * wide,
        y + Math.sin(a) * wide * 0.2 + Math.cos(a) * wide * lean,
      ]);
    }
    if (points.length > 2) strip(ctx, points, 32);
  }
  // 甩出去的这一头绕开脸，拖到右上角
  if (!front) return;
  const far = who.x + lerp(132, 192, near);
  strip(
    ctx,
    Array.from({ length: 19 }, (_, j) => {
      const q = j / 18;
      return [
        lerp(end[0] - 8, far, ease.outQuad(q)),
        lerp(end[1], who.y - 480, q ** 1.6) + 12 * Math.sin(j * 0.6 - u * 9) * q,
      ];
    }),
    28,
  );
}
/** 转圈的晕眼：两个白圆盘，里面的螺旋一直转。 */
function dizzyEyes(ctx, who, u) {
  inHead(ctx, who, () => {
    ctx.lineWidth = 9;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#141414";
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 46, 92);
      ctx.fillStyle = "#fff8ec";
      ctx.beginPath();
      ctx.arc(0, 0, 44, 0, 7);
      ctx.fill();
      ctx.rotate(side * u * 11);
      ctx.beginPath();
      for (let j = 0; j <= 40; j++) {
        const a = (j / 40) * 4.4 * Math.PI,
          out = 2 + (j / 40) * 35;
        ctx.lineTo(Math.cos(a) * out * side, Math.sin(a) * out);
      }
      ctx.stroke();
      ctx.restore();
    }
  });
}
const CODE = ["{", ";", "</>", "}", "()", "=>", "[]", ";", "&&", "/*", "!=", "0x"].map(
  (word, i) => ({
    word,
    x: [-130, 96, -60, 130, 20, -120, 70, 140, -20, -90, 110, 40][i],
    at: i * 0.055,
    s: 0.55 + 0.35 * ((i * 7) % 5) * 0.2,
    side: i % 2 ? 1 : -1,
  }),
);
const CODE_COLOR = ["#9fe8ff", "#ffd479", "#c5b3ff"];
function code(ctx, word) {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = MONO;
  ctx.fillStyle = CODE_COLOR[word.length % 3];
  ctx.fillText(word, 0, 0);
}
/** 砸在头上的大花括号。 */
function brace(ctx) {
  ctx.scale(2.5, 2.5);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = MONO;
  ctx.lineWidth = 9;
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#0c1536";
  ctx.strokeText("}", 0, 0);
  ctx.fillStyle = "#ffd479";
  ctx.fillText("}", 0, 0);
}
/** 代码像下雨一样砸下来；一个大“}”扣在头上。 */
function codeRain(ctx, who, u, slim, up) {
  const [hx, hy] = headAt(who);
  for (const one of CODE) {
    const v = u - one.at,
      land = 0.4;
    if (v < 0) continue;
    const floor = who.y - 14,
      y =
        v < land
          ? lerp(who.y - 640, floor, (v / land) ** 2)
          : floor - (v - land < 0.3 ? Math.sin(((v - land) / 0.3) * Math.PI) * 46 : 0);
    ctx.save();
    ctx.translate(
      who.x + (one.x * 1.05 + (v > land ? one.side * 14 * clamp((v - land) / 0.3) : 0)) * slim,
      y,
    );
    ctx.rotate(one.side * (0.3 + 0.7 * clamp(v / land)));
    ctx.scale(one.s, one.s);
    code(ctx, one.word);
    ctx.restore();
  }
  if (u < 0.12) return;
  const v = clamp((u - 0.12) / 0.3),
    sit = u > 0.42 ? spring(u - 0.42, { freq: 5, damping: 0.3 }) : 0;
  ctx.save();
  ctx.translate(hx, lerp(hy - 520, hy - 6 - 22 * up, v * v));
  ctx.rotate(lerp(0.9, 1.57, v) + (v === 1 ? (1 - sit) * 0.35 : 0));
  ctx.scale(lerp(0.7, 1, slim), lerp(0.7, 1, slim));
  brace(ctx);
  ctx.restore();
}
/** “那就行。”落下的那一刻：三样负担一起炸成碎片，满屏飞。v 是炸开了多久，i 是第几个人。 */
function blast(ctx, x, v, i) {
  const r = random(31 + i * 7),
    many = [9, 16, 18][i];
  for (let n = 0; n < many; n++) {
    const a = -Math.PI * (0.06 + 0.88 * ((n + r()) / many)),
      s = 620 + 760 * r(),
      px = x + Math.cos(a) * (40 + s * 1.25 * v),
      py = FLOOR - 150 - 130 * r() + Math.sin(a) * s * v + 1500 * v * v,
      turn = (r() - 0.5) * 26 * v + r() * 6,
      size = 0.6 + 0.8 * r();
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(turn);
    if (i === 0) {
      if (n === 1) tip(ctx);
      else if (n === 5) {
        ctx.translate(0, 120);
        shaft(ctx);
      } else {
        // 一坨坨颜料
        ctx.fillStyle = "#23c6ff";
        ctx.beginPath();
        ctx.ellipse(0, 0, 20 * size, 11 * size, 0, 0, 7);
        ctx.fill();
      }
    } else if (i === 1)
      strip(
        ctx,
        Array.from({ length: 6 }, (_, j) => [j * 13 * size - 32, 9 * Math.sin(j * 0.9 + v * 20)]),
        26 * size,
      );
    else if (n === 8) brace(ctx);
    else {
      ctx.scale(size, size);
      code(ctx, CODE[n % CODE.length].word);
    }
    ctx.restore();
  }
}
/** 头上弹出来的话框，里面是说话的声波。 */
function chat(ctx, x, y, u, t, color) {
  const k = spring(u, { freq: 3.8, damping: 0.45 });
  if (u <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k * 1.02, k * 1.02);
  ctx.rotate((1 - k) * 0.3);
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.roundRect(-138, -196, 276, 150, 52);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-34, -56);
  ctx.quadraticCurveTo(-16, -20, 4, 0);
  ctx.quadraticCurveTo(14, -24, 34, -56);
  ctx.fill();
  ctx.fillStyle = color;
  for (let i = -3; i <= 3; i++) {
    const h = 24 + 74 * Math.abs(noise(t * 5.5 + i * 3.7, 21)) * (1 - Math.abs(i) * 0.14) + 14;
    ctx.beginPath();
    ctx.roundRect(i * 32 - 9, -121 - h / 2, 18, h, 9);
    ctx.fill();
  }
  ctx.restore();
}

/** 一道道短线，围着脑袋往外蹦：愣住了。 */
function startled(ctx, x, y, v) {
  const k = clamp(v / 0.22);
  if (k <= 0 || k >= 1) return;
  ctx.strokeStyle = "#fff";
  ctx.lineCap = "round";
  ctx.lineWidth = 7 * (1 - k);
  ctx.beginPath();
  for (const a of [-2.5, -2, -1.57, -1.14, -0.64]) {
    const r = 46 + 34 * ease.outCubic(k);
    ctx.moveTo(x + Math.cos(a) * r, y + 14 + Math.sin(a) * r);
    ctx.lineTo(x + Math.cos(a) * (r + 24), y + 14 + Math.sin(a) * (r + 24));
  }
  ctx.stroke();
}
const EYES = [
  // 愣住以后互相看：每个人 [什么时候, 往哪边看]，-1 左、1 右
  [[2.62, 1]],
  [
    [2.6, -1],
    [2.76, 1],
  ],
  [[2.64, -1]],
];
/**
 * 三个人。wide 是一条色块多宽，big 是人放多大，slim 是道具往身上收多少：贴近一个人的时候宽，三个都看见的时候窄。
 * at：{ each: 三个人各自开场的时刻, up: 一起抬头愣住, nod: 一起点头, chat: 负担炸飞、话框弹出 }。
 */
export function drawTrio(ctx, t, at, { wide, big, slim }) {
  const free = Math.max(0, t - at.chat),
    heads = [],
    away = []; // 被挪开的人，等三条色块都画完再画
  PANELS.forEach(([dark, light, skin], i) => {
    const x = wide * (i + 0.5),
      u = t - at.each[i];
    /* 色块：上面暗下面亮，地上一圈光 */
    const g = ctx.createLinearGradient(0, 300, 0, FLOOR);
    g.addColorStop(0, dark);
    g.addColorStop(1, light);
    ctx.save();
    ctx.beginPath();
    ctx.rect(wide * i - (i ? 0 : 900), -900, i === 1 ? wide + 1 : wide + 900, 3600);
    ctx.clip();
    ctx.fillStyle = g;
    ctx.fillRect(-900, -900, 3600, FLOOR + 900);
    ctx.fillStyle = dark;
    ctx.fillRect(-900, FLOOR, 3600, 1600);
    // 人和道具按 330 高画，这里一起放大
    ctx.translate(x, FLOOR);
    ctx.scale(big, big);
    ctx.translate(-x, -FLOOR);
    const spot = ctx.createRadialGradient(x, FLOOR - 170, 0, x, FLOOR - 170, 330);
    spot.addColorStop(0, `${skin}66`);
    spot.addColorStop(1, `${skin}00`);
    ctx.fillStyle = spot;
    ctx.fillRect(x - 330, FLOOR - 500, 660, 500);
    ctx.fillStyle = `${skin}38`;
    ctx.beginPath();
    ctx.ellipse(x, FLOOR + 8, 150, 15, 0, 0, 7);
    ctx.fill();
    /* 人：先丧气，愣住，互相看，点两下头，最后蹦起来 */
    const hurt = [0.58, 0.55, 0.42][i],
      bonk = u > hurt ? Math.exp(-(u - hurt) * 9) : 0,
      up = spring(t - at.up, { freq: 3.4, damping: 0.5 }),
      nod =
        t > at.nod && t < at.nod + 0.28
          ? Math.abs(Math.sin(((t - at.nod) / 0.28) * Math.PI * 2))
          : 0,
      hop = free > 0 ? Math.sin(clamp(free / 0.36) * Math.PI) * 34 : 0,
      foot = lerp(178, 250, (slim - 0.4) / 0.6),
      side =
        t > at.up
          ? chase(t, [[at.up, 0], ...EYES[i], [at.nod - 0.03, 0]], { freq: 6, damping: 0.8 })
          : 0;
    let pose = mix(
      { ...STAND, hip: [0, 628], top: [[-96, 70, -60][i], 858], fl: [-foot, 0], fr: [foot, 0] },
      crouch(0.9),
      bonk * 0.8,
    );
    pose = mix(pose, { ...STAND, top: [0, 945], fl: [-foot * 0.9, 0], fr: [foot * 0.9, 0] }, up);
    pose.top = [pose.top[0] + 46 * side, pose.top[1] - 120 * nod];
    // 缠着胶片的站不稳：左右晃，歪向哪边，另一只脚就离地
    const sway = i === 1 && !free ? Math.sin(t * 11) * seg(u, 0.1, 0.4) * (1 - clamp(up)) : 0;
    if (sway) {
      pose.top = [pose.top[0] + 40 * sway, pose.top[1]];
      pose.fl = [pose.fl[0], pose.fl[1] + 90 * Math.max(0, sway)];
      pose.fr = [pose.fr[0], pose.fr[1] + 90 * Math.max(0, -sway)];
    }
    const who = {
      x,
      y: FLOOR - hop,
      h: H,
      pose,
      rot: 6 * sway,
    };
    ctx.fillStyle = "rgb(0 0 0 / .28)";
    ctx.beginPath();
    ctx.ellipse(x, FLOOR + 4, 110 - hop * 0.4, 8, 0, 0, 7);
    ctx.fill();
    const awake = t > at.up,
      dizzy = i === 1 && !awake && u > 0.3;
    const face = {
      ...who,
      fill: skin,
      look: awake
        ? [side, free > 0 ? 0.1 : side ? 0 : 0.35 - 1.2 * nod]
        : [[-0.5, 0.4, -0.3][i], -0.8],
      mood:
        free > 0.04 ? "happy" : awake ? "wide" : i === 1 ? "wide" : bonk > 0.35 ? "shut" : "sad",
      blink: Math.abs(t - at.up - 0.09) < 0.03 ? 1 : 0,
    };
    const one = PARTS[["pink", "orange", "blue"][i]];
    const box = [
      Math.max(x - 130, x - wide / 2 / big),
      who.y - H * 1.05,
      Math.min(x + 130, x + wide / 2 / big),
      who.y,
    ];
    const body = () => {
      if (i === 1 && !free) wraps(ctx, who, u, slim, false);
      paintRen(ctx, dizzy ? { ...face, eye: null } : face);
      if (dizzy) dizzyEyes(ctx, who, u);
      if (free > 0.04) blush(ctx, who, 1);
      else if (i === 0) {
        paintOnFace(ctx, who, u, up);
        brush(ctx, who, u, slim, up);
      } else if (i === 1) wraps(ctx, who, u, slim, true);
      else codeRain(ctx, who, u, slim, up);
    };
    if (one.moved()) away.push([one, box, body, x]);
    else put(ctx, one, box, body);
    const [hx, hy] = headAt(who);
    startled(ctx, hx, hy, t - at.up);
    ctx.restore();
    heads.push([x + (hx - x) * big, FLOOR + (hy - FLOOR) * big]);
  });
  for (const [one, box, body, x] of away) {
    ctx.save();
    ctx.translate(x, FLOOR);
    ctx.scale(big, big);
    ctx.translate(-x, -FLOOR);
    put(ctx, one, box, body);
    ctx.restore();
  }
  if (!free) return;
  /* 炸开：白光一闪，碎片满屏飞，不受色块的边管 */
  heads.forEach((_, i) => {
    if (free > 0.8) return;
    const x = wide * (i + 0.5);
    ctx.save();
    ctx.translate(x, FLOOR);
    ctx.scale(big, big);
    ctx.translate(-x, -FLOOR);
    const k = clamp(free / 0.22);
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 26 * (1 - k);
    if (k < 1) {
      ctx.beginPath();
      ctx.arc(x, FLOOR - 170, 60 + 200 * ease.outCubic(k), 0, 7);
      ctx.stroke();
    }
    blast(ctx, x, free, i);
    ctx.restore();
  });
  heads.forEach(([x, y], i) => chat(ctx, x, y - 34, free - 0.08 - i * 0.07, t, PANELS[i][2]));
}
