// 画布上画的小东西：脸红、蝴蝶结、爱心眼、落叶、龙爪子、雨伞、冷水、纸板咖啡。
import { clamp, ease, lerp, noise, random, smooth, spring } from "../../code/motion.js";
import { headPoint, inHead } from "../../code/person/face.js";

// 经一层函数拿路径：直接 new 的话，lint 会把 canvas 的 fill 当成数组的
const path2d = (d) => new Path2D(d);

const LIME = "#c8e98c";
export function heart(ctx, x, y, s, color, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(s, s);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0.5);
  ctx.bezierCurveTo(-0.2, 0.3, -0.6, 0.06, -0.6, -0.22);
  ctx.bezierCurveTo(-0.6, -0.62, -0.12, -0.62, 0, -0.26);
  ctx.bezierCurveTo(0.12, -0.62, 0.6, -0.62, 0.6, -0.22);
  ctx.bezierCurveTo(0.6, 0.06, 0.2, 0.3, 0, 0.5);
  ctx.fill();
  ctx.restore();
}
/** 眼睛变成爱心，一跳一跳。 */
export function loveEyes(ctx, who, k, look, t) {
  inHead(ctx, who, () => {
    for (const s of [-1, 1])
      heart(ctx, s * 39 + look * 22, 90, 62 * k * (1 + 0.14 * Math.sin(t * 15.7)), "#ff2f62");
  });
}
/** 蝴蝶结，扣在头顶偏一边。drop 是还差多高才落到头上。 */
export function bow(ctx, who, drop, squash, t) {
  inHead(ctx, who, () => {
    ctx.translate(34, -8 - drop);
    ctx.rotate(0.22 + drop * 0.002);
    ctx.scale(1 + squash * 0.3, 1 - squash * 0.35);
    const flap = 1 + 0.05 * Math.sin(t * 7);
    for (const s of [-1, 1]) {
      ctx.fillStyle = s < 0 ? "#ff3f7d" : "#ff5c9a";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(s * 50, -96 * flap, s * 146, -92 * flap, s * 136, -12);
      ctx.bezierCurveTo(s * 146, 66 * flap, s * 60, 62, 0, 0);
      ctx.fill();
      ctx.fillStyle = "#c81d59";
      ctx.beginPath();
      ctx.moveTo(s * 14, -4);
      ctx.quadraticCurveTo(s * 60, -42, s * 98, -34);
      ctx.quadraticCurveTo(s * 66, -8, s * 98, 18);
      ctx.quadraticCurveTo(s * 56, 18, s * 14, -4);
      ctx.fill();
    }
    ctx.fillStyle = "#ff8fbb";
    ctx.beginPath();
    ctx.ellipse(0, 0, 30, 34, 0, 0, 7);
    ctx.fill();
  });
}

/* ---------- 冷风和一片叶子 ---------- */
export function wind(ctx, t, from, to) {
  if (t < from || t > to) return;
  const k = (t - from) / (to - from);
  ctx.save();
  ctx.lineCap = "round";
  for (let i = 0; i < 4; i++) {
    const x = lerp(-500, 1500, clamp(k * 1.25 - i * 0.08)),
      y = [520, 760, 1010, 1130][i],
      long = [330, 260, 380, 220][i];
    ctx.strokeStyle = `rgb(190 200 235 / ${0.34 * Math.sin(clamp(k * 1.25 - i * 0.08) * Math.PI)})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let j = 0; j <= 16; j++)
      ctx.lineTo(x - long + (long * j) / 16, y + 14 * Math.sin(j * 0.45 + i + t * 6));
    ctx.stroke();
  }
  ctx.restore();
}
/** 一片枯叶：x、y 在哪，rot 转多少，tilt 翻了多少面（-1 到 1）。 */
export function leaf(ctx, x, y, s, rot, tilt) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(s, s * tilt);
  ctx.fillStyle = tilt > 0 ? "#d9822b" : "#a85a1c";
  ctx.beginPath();
  ctx.moveTo(-1, 0);
  ctx.bezierCurveTo(-0.6, -0.62, 0.35, -0.6, 1, 0);
  ctx.bezierCurveTo(0.35, 0.6, -0.6, 0.62, -1, 0);
  ctx.fill();
  ctx.strokeStyle = "#7d3f12";
  ctx.lineWidth = 0.07;
  ctx.beginPath();
  ctx.moveTo(-1.45, 0.06);
  ctx.lineTo(0.8, 0);
  for (const a of [-0.45, 0, 0.4]) {
    ctx.moveTo(a, 0);
    ctx.lineTo(a + 0.25, -0.3);
    ctx.moveTo(a, 0);
    ctx.lineTo(a + 0.25, 0.3);
  }
  ctx.stroke();
  ctx.restore();
}

/* ---------- 龙爪子：和 code/dragon 一样的三档明暗、荧光绿勾边。x、y 是盖住的那只眼睛 ---------- */
const INK = "#0b3b36";
/** side -1 是画面左边那只；r 是眼睛多大；cover 盖上了多少（0 在下面，1 盖住）；open 指缝张开多少。 */
export function paw(ctx, x, y, side, r, cover, open, t) {
  if (cover <= 0.001) return;
  ctx.save();
  ctx.translate(x + side * r * 0.32, y + r * 0.98 + (1 - cover) * 820);
  ctx.rotate(side * -0.2 * (1 + 2 * (1 - cover)) + noise(t * 9, side + 4) * 0.02);
  ctx.scale(-side * r, r);
  ctx.lineCap = ctx.lineJoin = "round";
  // 手腕上一圈鬃毛，盖住后面，像戴着金毛袖口
  for (let i = 0; i < 9; i++) {
    const q = i / 4 - 1,
      a = q * 0.95 + 0.06 * Math.sin(t * 3 + i),
      long = 1.5 - 0.35 * Math.abs(q) + (i % 2) * 0.22;
    ctx.save();
    ctx.translate(q * 0.72, 0.62);
    ctx.rotate(-a);
    ctx.beginPath();
    ctx.moveTo(-0.34, 0);
    ctx.bezierCurveTo(-0.4, long * 0.5, -0.12, long * 0.8, 0.16, long);
    ctx.bezierCurveTo(0.12, long * 0.75, 0.42, long * 0.4, 0.34, 0);
    ctx.closePath();
    for (const [w, color] of [
      [0.16, INK],
      [0.07, LIME],
    ]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.stroke();
    }
    ctx.fillStyle = i % 2 ? "#e9a93a" : "#f5c451";
    ctx.fill();
    ctx.restore();
  }
  // 四根指头：[根在哪, 朝哪, 多长]，中间两根一分开就是指缝
  const fingers = [
    [-0.72, -0.3 - 0.34 * open, 1.32],
    [-0.25, -0.1 - 0.46 * open, 1.72],
    [0.25, 0.08 + 0.42 * open, 1.74],
    [0.72, 0.28 + 0.36 * open, 1.36],
  ].map(([fx, a, long]) => ({
    a,
    from: [fx, 0],
    tip: [fx + Math.sin(a) * long, -0.1 - Math.cos(a) * long],
  }));
  const palm = () => {
    ctx.beginPath();
    ctx.ellipse(0, 0.25, 1.2, 0.92, 0, 0, 7);
  };
  const lineTo = (f, dx = 0) => {
    ctx.beginPath();
    ctx.moveTo(f.from[0] + dx, f.from[1]);
    ctx.lineTo(f.tip[0] + dx, f.tip[1]);
  };
  for (const [w, color] of [
    [0.16, INK],
    [0.07, LIME],
  ]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    palm();
    ctx.stroke();
  }
  for (const f of fingers) {
    ctx.save(); // 爪尖
    ctx.translate(...f.tip);
    ctx.rotate(f.a);
    ctx.beginPath();
    ctx.moveTo(-0.24, -0.1);
    ctx.quadraticCurveTo(-0.24, -0.6, 0.08, -0.84);
    ctx.quadraticCurveTo(0.28, -0.5, 0.24, -0.1);
    ctx.closePath();
    for (const [w, color] of [
      [0.16, INK],
      [0.07, LIME],
    ]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.stroke();
    }
    ctx.fillStyle = "#fff6df";
    ctx.fill();
    ctx.fillStyle = "#dcb56b";
    ctx.beginPath();
    ctx.moveTo(0.04, -0.12);
    ctx.quadraticCurveTo(0.12, -0.5, 0.08, -0.78);
    ctx.quadraticCurveTo(0.28, -0.5, 0.24, -0.1);
    ctx.fill();
    ctx.restore();
    for (const [w, color] of [
      [0.88, INK],
      [0.79, LIME],
      [0.72, "#17866a"],
    ]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      lineTo(f);
      ctx.stroke();
    }
    ctx.strokeStyle = "#2cc295";
    ctx.lineWidth = 0.42;
    lineTo(f, -0.09);
    ctx.stroke();
    ctx.fillStyle = "#9bf5d2";
    ctx.beginPath();
    ctx.ellipse(f.tip[0] - 0.14, f.tip[1] + 0.1, 0.07, 0.19, f.a, 0, 7);
    ctx.fill();
  }
  ctx.fillStyle = "#17866a";
  palm();
  ctx.fill();
  ctx.save();
  palm();
  ctx.clip();
  ctx.fillStyle = "#2cc295";
  ctx.beginPath();
  ctx.ellipse(-0.18, 0.02, 1.08, 0.82, 0, 0, 7);
  ctx.fill();
  ctx.strokeStyle = "#0f5e50";
  ctx.lineWidth = 0.06;
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 5; j++) {
      ctx.beginPath();
      ctx.arc(-1.1 + j * 0.52 + (i % 2) * 0.26, 0.24 + i * 0.3, 0.26, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }
  ctx.restore();
  ctx.restore();
}

/* ---------- 雨伞：open 撑开多少 ---------- */
export function umbrella(ctx, x, y, s, open, tilt) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(s, s);
  ctx.strokeStyle = "#ffe3ee";
  ctx.lineCap = "round";
  ctx.lineWidth = 0.07;
  ctx.beginPath();
  ctx.moveTo(0, -1.1);
  ctx.lineTo(0, 1.35);
  ctx.arc(0.14, 1.35, 0.14, Math.PI, 0, true);
  ctx.stroke();
  const w = lerp(0.14, 1.25, open),
    top = lerp(-1.25, -1.02, open),
    low = lerp(0.35, -0.12, open);
  for (let i = 0; i < 6; i++) {
    const a = lerp(-w, w, i / 6),
      b = lerp(-w, w, (i + 1) / 6);
    ctx.fillStyle = i % 2 ? "#ffd3e2" : "#ff5c9a";
    ctx.beginPath();
    ctx.moveTo(0, top);
    ctx.quadraticCurveTo(a * 0.86, top + 0.12, a, low);
    ctx.quadraticCurveTo((a + b) / 2, low - 0.16 * open, b, low);
    ctx.quadraticCurveTo(b * 0.86, top + 0.12, 0, top);
    ctx.fill();
  }
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(0, top - 0.04, 0.07, 0, 7);
  ctx.fill();
  ctx.restore();
}

/* ---------- 一盆冷水 ---------- */
const DROPS = (() => {
  const r = random(17);
  return Array.from({ length: 70 }, () => [r(), r(), r(), r()]);
})();
/** 从天上砸在 x 这里，at 是砸到头上的那一刻，top 是头顶，floor 是地。 */
export function water(ctx, t, at, x, top, floor) {
  const u = t - at;
  if (u < -0.12 || u > 1.6) return;
  const head = lerp(-500, top, clamp((u + 0.12) / 0.12) ** 1.6),
    tail = lerp(-1500, floor, clamp((u - 0.02) / 0.3) ** 1.5);
  const front = u > 0 ? lerp(top, floor, clamp(u / 0.07)) : head;
  if (tail < front - 4) {
    // 水柱：几层，越里面越亮，边是歪的
    const N = 44;
    for (const [wide, color] of [
      [1, "rgb(74 146 196 / .92)"],
      [0.76, "rgb(120 196 236 / .95)"],
      [0.42, "rgb(214 244 255 / .95)"],
    ]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      const edge = (s) => (i) => {
        const y = lerp(tail, front, i / N),
          past = 1 + (0.42 + 0.4 * clamp((y - top) / (floor - top))) * smooth((y - top + 60) / 90);
        return [
          x +
            s *
              (178 * wide * past * Math.sqrt(Math.min(1, 0.08 + (i / N) * 3)) +
                20 * noise(y * 0.009 - t * 14 + s * 9, 3) +
                8 * noise(y * 0.03 - t * 20 + s * 5 + wide * 7, 4)),
          y,
        ];
      };
      const [l, r] = [edge(-1), edge(1)];
      ctx.moveTo(...l(0));
      for (let i = 1; i <= N; i++) ctx.lineTo(...l(i));
      ctx.quadraticCurveTo(x, front + 70 * wide * (u < 0 ? 1 : 0.2), ...r(N));
      for (let i = N - 1; i >= 0; i--) ctx.lineTo(...r(i));
      ctx.fill();
    }
  }
  if (u > 0) {
    // 砸开的水花：头上一圈、地上一圈
    DROPS.forEach(([a, b, c, d], i) => {
      const low = i % 2,
        v = u - (low ? 0.06 : 0) - 0.1 * d;
      if (v < 0) return;
      const ang = -Math.PI * (0.08 + 0.84 * a),
        sp = lerp(620, 1500, b) * (low ? 0.75 : 0.9),
        px = x + Math.cos(ang) * sp * v * 0.9,
        py = (low ? floor : top + 60) + Math.sin(ang) * sp * v * (low ? 0.8 : 0.62) + 2300 * v * v;
      if (py > floor + 40 * c + 10) return;
      const s = lerp(7, 24, c * c) * (1 - v * 0.35),
        vy = Math.sin(ang) * sp * 0.7 + 4600 * v,
        turn = Math.atan2(vy, Math.cos(ang) * sp);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(turn);
      ctx.fillStyle = "#a9dcf6";
      ctx.beginPath();
      ctx.moveTo(-s * 2.4, 0);
      ctx.quadraticCurveTo(0, -s * 1.1, s, -s * 0.4);
      ctx.arc(s * 0.7, 0, s * 0.62, -1.1, 1.1);
      ctx.quadraticCurveTo(0, s * 1.1, -s * 2.4, 0);
      ctx.fill();
      ctx.fillStyle = "#f2fcff";
      ctx.beginPath();
      ctx.arc(s * 0.6, -s * 0.15, s * 0.25, 0, 7);
      ctx.fill();
      ctx.restore();
    });
    // 地上推开的一圈
    const k = clamp((u - 0.05) / 0.5);
    if (k > 0 && k < 1) {
      ctx.strokeStyle = `rgb(222 246 255 / ${1 - k})`;
      ctx.lineWidth = 18 * (1 - k) + 2;
      ctx.beginPath();
      ctx.ellipse(
        x,
        floor + 14,
        120 + 420 * ease.outCubic(k),
        (120 + 420 * ease.outCubic(k)) * 0.17,
        0,
        0,
        7,
      );
      ctx.stroke();
    }
  }
}
/** 湿了以后从头上、身上往下滴。 */
export function drips(ctx, who, t, from) {
  if (t < from) return;
  const [hx, hy] = headPoint(who, 0, 0);
  for (let i = 0; i < 6; i++) {
    const u = ((t - from) * 1.7 + i * 0.37) % 1,
      x = hx + (i - 2.5) * 30,
      y0 = hy + 40 + (i % 3) * 90,
      y = y0 + 520 * u * u;
    if (y > who.y) continue;
    ctx.fillStyle = "#a9dcf6";
    ctx.beginPath();
    ctx.moveTo(x, y - 26);
    ctx.quadraticCurveTo(x + 11, y, x, y + 8);
    ctx.quadraticCurveTo(x - 11, y, x, y - 26);
    ctx.fill();
  }
}

/* ---------- 纸板咖啡：线稿、上色、背面 ---------- */
const NS = "http://www.w3.org/2000/svg";
/** 一笔画完的杯子：先绕碟子和杯身一圈，再绕杯口和把手一圈。原点是杯底正中，单位是像素。 */
const STROKE =
  "M-40 -8 C-190 -6 -232 -28 -226 -44 C-216 -70 -130 -62 -116 -60 C-160 -110 -172 -200 -168 -292 C-160 -334 160 -334 168 -292 C172 -200 160 -110 116 -60 C140 -62 216 -70 226 -44 C232 -26 180 -6 0 -6 C-30 -6 -70 -10 -90 -40 C-60 -46 70 -46 100 -48 C150 -110 168 -200 168 -292 C160 -250 -160 -250 -168 -292 C-160 -330 160 -330 168 -292 C172 -250 170 -240 166 -222 C250 -262 288 -190 250 -140 C226 -108 180 -96 146 -104 C190 -110 226 -140 222 -176 C218 -206 186 -202 164 -190";
const line = document.createElementNS(NS, "path");
line.setAttribute("d", STROKE);
const LONG = line.getTotalLength(),
  strokePath = new Path2D(STROKE);
/** 画到 k 的时候，笔尖在哪（相对杯底正中）。 */
export const penAt = (k) => {
  const p = line.getPointAtLength(LONG * clamp(k));
  return [p.x, p.y];
};
/** 剪下来的边：杯子外面让出一圈白。 */
const EDGE = 26,
  CUT = path2d(
    "M-226 -46 C-216 -70 -130 -62 -116 -60 C-160 -110 -172 -200 -168 -292 C-160 -334 160 -334 168 -292 L166 -222 C250 -262 288 -190 250 -140 C226 -108 180 -96 146 -104 C138 -86 128 -72 116 -60 C140 -62 216 -70 226 -46 C232 -10 120 4 0 4 C-120 4 -232 -10 -226 -46Z",
  );
function cupColors(ctx, t, k) {
  ctx.save();
  // 碟子
  const plate = ctx.createLinearGradient(-226, 0, 226, 0);
  plate.addColorStop(0, "#fff3e2");
  plate.addColorStop(1, "#d99f7a");
  ctx.fillStyle = plate;
  ctx.beginPath();
  ctx.ellipse(0, -36, 226, 34, 0, 0, 7);
  ctx.fill();
  ctx.fillStyle = "#b9764f";
  ctx.beginPath();
  ctx.ellipse(0, -46, 132, 17, 0, 0, 7);
  ctx.fill();
  // 把手
  ctx.strokeStyle = "#e2553f";
  ctx.lineWidth = 34;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(160, -212);
  ctx.bezierCurveTo(262, -252, 268, -140, 146, -122);
  ctx.stroke();
  // 杯身
  const body = ctx.createLinearGradient(-168, 0, 168, 0);
  body.addColorStop(0, "#ff8a62");
  body.addColorStop(0.35, "#ff6a4d");
  body.addColorStop(1, "#c43a34");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-168, -292);
  ctx.bezierCurveTo(-172, -200, -160, -110, -100, -56);
  ctx.quadraticCurveTo(0, -30, 100, -56);
  ctx.bezierCurveTo(160, -110, 172, -200, 168, -292);
  ctx.fill();
  ctx.fillStyle = "#ffd9c4";
  ctx.globalAlpha = 0.75;
  ctx.beginPath();
  ctx.moveTo(-142, -236);
  ctx.quadraticCurveTo(-138, -150, -100, -96);
  ctx.quadraticCurveTo(-112, -160, -112, -232);
  ctx.fill();
  ctx.globalAlpha = 1;
  // 杯口、咖啡、拉花的心
  ctx.fillStyle = "#fff3e2";
  ctx.beginPath();
  ctx.ellipse(0, -292, 168, 32, 0, 0, 7);
  ctx.fill();
  ctx.fillStyle = "#6b3417";
  ctx.beginPath();
  ctx.ellipse(0, -289, 148, 24, 0, 0, 7);
  ctx.fill();
  ctx.save();
  ctx.translate(0, -289);
  ctx.scale(1, 0.24);
  heart(ctx, 0, 0, 120 * spring(k, { freq: 1.6, damping: 0.5 }), "#ffe9cf");
  ctx.restore();
  ctx.restore();
}
/** 热气：三缕，往上扭着散开。 */
export function steam(ctx, x, y, t, k) {
  if (k <= 0) return;
  ctx.save();
  for (let i = 0; i < 3; i++) {
    // 一缕是一条两头尖的带子
    const at = (q) => [
        x + (i - 1) * 80 + Math.sin(q * 5.2 - t * 4.5 + i * 2) * (8 + 34 * q),
        y - q * 270 * k,
      ],
      wide = (q) => 17 * Math.sin((0.06 + 0.94 * q) * Math.PI) ** 0.7 * (1 - 0.35 * q),
      fade = ctx.createLinearGradient(0, y, 0, y - 270 * k);
    fade.addColorStop(0, "rgb(255 246 234 / 0)");
    fade.addColorStop(0.3, `rgb(255 246 234 / ${0.6 * k})`);
    fade.addColorStop(1, "rgb(255 246 234 / 0)");
    ctx.fillStyle = fade;
    ctx.beginPath();
    for (let j = 0; j <= 20; j++) ctx.lineTo(at(j / 20)[0] - wide(j / 20), at(j / 20)[1]);
    for (let j = 20; j >= 0; j--) ctx.lineTo(at(j / 20)[0] + wide(j / 20), at(j / 20)[1]);
    ctx.fill();
  }
  ctx.restore();
}
/**
 * 杯子。x、y 是杯底；draw 线画了多少；paint 上色多少（从下往上涨）；turn 转了几弧度（纸板的背面是牛皮纸，带支架）；lean 往后仰。
 */
export function cup(ctx, { x, y, s = 1, draw, paint, turn = 0, lean = 0, t }) {
  if (draw <= 0) return;
  const c = Math.cos(turn),
    sn = Math.sin(turn);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean);
  ctx.scale(s, s);
  if (paint > 0) {
    // 纸板有厚度：转的时候侧面露出来
    ctx.save();
    ctx.beginPath();
    ctx.rect(-400, -380 * paint - 10, 800, 460);
    ctx.clip();
    const wide = Math.abs(c) < 0.02 ? 0.02 : c;
    const cut = (dx, fill) => {
      ctx.save();
      ctx.translate(dx, 0);
      ctx.scale(wide, 1);
      ctx.fillStyle = ctx.strokeStyle = fill;
      ctx.lineWidth = EDGE;
      ctx.lineJoin = "round";
      ctx.stroke(CUT);
      ctx.fill(CUT);
      ctx.restore();
    };
    const thick = 15 * sn;
    if (c < 0) {
      // 背面的支架伸在后面
      ctx.fillStyle = "#8a5f37";
      ctx.beginPath();
      ctx.moveTo(-40 * wide, -230);
      ctx.lineTo(40 * wide, -230);
      ctx.lineTo(40 * wide + 90 * sn, 12);
      ctx.lineTo(-40 * wide + 90 * sn, 12);
      ctx.fill();
    }
    for (let i = 6; i > 0; i--) cut((thick * i) / 6, i % 2 ? "#a87b4c" : "#8f653b");
    cut(0, c > 0 ? "#fffaf0" : "#c79a66");
    ctx.save();
    ctx.scale(wide, 1);
    if (c > 0) cupColors(ctx, t, paint * 0.5);
    else {
      ctx.strokeStyle = "#a87b4c";
      ctx.lineWidth = 4;
      ctx.save();
      ctx.clip(CUT);
      for (let i = -260; i < 280; i += 22) ctx.strokeRect(i, -400, 0.1, 460);
      ctx.restore();
      ctx.fillStyle = "#9c6e40";
      ctx.fillRect(-46, -240, 92, 250);
      ctx.fillStyle = "#b98a55";
      ctx.fillRect(-40, -236, 80, 246);
    }
    ctx.restore();
    ctx.restore();
  }
  const fade = 1 - clamp(paint * 1.6 - 0.6);
  if (fade > 0) {
    ctx.strokeStyle = LIME;
    ctx.globalAlpha = fade;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.setLineDash([LONG * draw, LONG * 2]);
    for (const [w, a] of [
      [30, 0.16],
      [11, 1],
    ]) {
      ctx.lineWidth = w;
      ctx.globalAlpha = fade * a;
      ctx.stroke(strokePath);
    }
  }
  ctx.restore();
}
