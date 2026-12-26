// 数据：圆环图一下子长满，外面一圈放射的柱子跟着圆转，底下一排立体的柱子轰地升起来。圆是圆环图；挪它，放射的柱子跟着。
import { clamp, ease, lerp, noise, smooth } from "../../code/motion.js";
import { TAU, disc, layer, linear, polar, radial, random } from "./kit.js";

/** 三种颜色：蓝、亮的青、最高的那几根用的红。 */
const BLUE = "#4c7dff",
  CYAN = "#7fe3ff",
  HOT = "#ff6b57";
/** 放射的柱子各有多长。 */
const RAYS = (() => {
  const rnd = random(14);
  return Array.from(
    { length: 90 },
    (_, k) =>
      0.14 +
      1.0 * Math.abs(noise(k * 0.31, 6)) +
      0.4 * rnd() * (0.4 + Math.abs(noise(k * 0.11, 2))),
  );
})();
/** 底下那排柱子：[第几根, 多高]。 */
const COLUMNS = [230, 330, 280, 420, 350, 510, 640].map((h, k) => [k, h]);
/** 圆环图的三段：[占多少, 颜色]，加起来是正中写的 87%。 */
const PARTS = [
  [0.46, BLUE],
  [0.27, CYAN],
  [0.14, HOT],
];
/** 折线上一个个点有多高。 */
const POINTS = [0.2, 0.36, 0.3, 0.52, 0.5, 0.72, 0.7, 0.98, 1.02, 1.2];

/** 一根立体的柱子：正面、侧面、顶面。deep 是多厚。 */
function column(ctx, x, y, w, h, deep, face, side, top) {
  ctx.fillStyle = linear(ctx, 0, y - h, 0, y, [0, face], [1, "rgba(12,20,54,.95)"]);
  ctx.fillRect(x, y - h, w, h);
  ctx.fillStyle = linear(ctx, 0, y - h, 0, y, [0, side], [1, "rgba(6,10,28,.98)"]);
  ctx.beginPath();
  ctx.moveTo(x + w, y - h);
  ctx.lineTo(x + w + deep, y - h - deep * 0.6);
  ctx.lineTo(x + w + deep, y);
  ctx.lineTo(x + w, y);
  ctx.fill();
  ctx.fillStyle = top;
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.lineTo(x + deep, y - h - deep * 0.6);
  ctx.lineTo(x + w + deep, y - h - deep * 0.6);
  ctx.lineTo(x + w, y - h);
  ctx.fill();
}
/** 长到了多少，0 到 1，一下子就快到头。 */
const growth = (p) => ease.outExpo(clamp(p * 1.15 + 0.1));
/** 往下流的网格、折线、底下的柱子。 */
function back(ctx, s) {
  const { t, p, cx, cy, W, H } = s,
    grow = growth(p);
  ctx.fillStyle = radial(ctx, cx, cy, 0, 1250, [0, "#1c2b6b"], [0.45, "#0e1538"], [1, "#050817"]);
  ctx.fillRect(0, 0, W, H);
  // 网格往下流
  const slide = (t * 160) % 108;
  ctx.fillStyle = "rgba(130,160,255,.11)";
  for (let x = 0; x <= W; x += 108) ctx.fillRect(x - 0.75, 0, 1.5, H);
  for (let y = -108; y <= H; y += 108) ctx.fillRect(0, y + slide, W, 1.5);
  ctx.fillStyle = "rgba(190,210,255,.42)";
  for (let x = 0; x <= W; x += 108)
    for (let y = -108; y <= H; y += 108) ctx.fillRect(x - 2.5, y + slide - 1.75, 5, 5);
  // 后面一条折线，从左下冲到右上
  layer(ctx, s, 1 + p * 0.03, () => {
    const at = POINTS.map((v, k) => [
      -60 + (k * 1200) / (POINTS.length - 1),
      1010 - v * 640 * grow,
    ]);
    const line = () => {
      ctx.beginPath();
      at.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    };
    line();
    ctx.lineTo(1140, 1300);
    ctx.lineTo(-60, 1300);
    ctx.closePath();
    ctx.fillStyle = linear(
      ctx,
      0,
      420,
      0,
      1200,
      [0, "rgba(76,125,255,.42)"],
      [1, "rgba(76,125,255,0)"],
    );
    ctx.fill();
    ctx.lineJoin = "round";
    for (const [w, c] of [
      [26, "rgba(127,227,255,.13)"],
      [13, "rgba(127,227,255,.25)"],
      [5, "#c9f4ff"],
    ]) {
      line();
      ctx.lineWidth = w;
      ctx.strokeStyle = c;
      ctx.stroke();
    }
    for (const [x, y] of at) {
      disc(ctx, x, y, 11, "#0e1538");
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = "#c9f4ff";
      ctx.stroke();
    }
  });
  // 底下的柱子
  layer(ctx, s, 1 + p * 0.07, () => {
    for (const [k, h] of COLUMNS) {
      const up = ease.outExpo(clamp(p * 1.3 + 0.12 - k * 0.035)),
        hot = k === 6;
      column(
        ctx,
        30 + k * 138,
        2010,
        88,
        90 + h * up,
        32,
        hot ? "#d9503f" : "#355fd6",
        hot ? "#74211f" : "#1a3283",
        hot ? "#f0917f" : "#7f9ef2",
      );
    }
  });
}
/** 圆环图：后面压一团暗，外面一圈放射的柱子，正中写着数。 */
function ball(ctx, s) {
  const { t, p, spin, r, cx, cy } = s,
    grow = growth(p);
  disc(
    ctx,
    cx,
    cy,
    r * 2.2,
    radial(
      ctx,
      cx,
      cy,
      r * 0.9,
      r * 2.2,
      [0, "rgba(8,12,34,.9)"],
      [0.45, "rgba(8,12,34,.62)"],
      [1, "rgba(8,12,34,0)"],
    ),
  );
  // 放射的柱子
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(spin * 0.5);
  ctx.lineCap = "round";
  ctx.lineWidth = r * 0.034;
  RAYS.forEach((v, k) => {
    const a = (k / RAYS.length) * TAU,
      live = v * (0.86 + 0.3 * noise(t * 7 + k * 0.6, 3));
    // 转到圆底下的柱子收短
    const low = smooth((Math.sin(a + spin * 0.5) - 0.55) / 0.3),
      len = lerp(0.1 + 0.46 * live * grow, 0.04, low);
    ctx.strokeStyle = v > 0.8 ? HOT : k % 3 ? "rgba(98,142,255,.92)" : CYAN;
    ctx.beginPath();
    ctx.moveTo(...polar(0, 0, r * 1.21, a));
    ctx.lineTo(...polar(0, 0, r * (1.21 + len), a));
    ctx.stroke();
  });
  ctx.restore();
  // 圆环
  disc(ctx, cx, cy, r, "#0a1030");
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(spin - 1.6);
  ctx.lineCap = "butt";
  ctx.lineWidth = r * 0.27;
  ctx.strokeStyle = "#27356f";
  disc(ctx, 0, 0, r * 0.865);
  ctx.stroke();
  let a = 0;
  for (const [part, c] of PARTS) {
    const span = part * TAU * grow;
    ctx.strokeStyle = c;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.865, a + 0.012, Math.max(a + 0.013, a + span - 0.012));
    ctx.stroke();
    a += span;
  }
  ctx.restore();
  ctx.lineWidth = 3;
  ctx.strokeStyle = linear(
    ctx,
    cx - r,
    cy - r,
    cx + r,
    cy + r,
    [0, "rgba(255,255,255,.8)"],
    [0.5, "rgba(255,255,255,.06)"],
    [1, "rgba(255,255,255,.2)"],
  );
  disc(ctx, cx, cy, r - 1.5);
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.font = `700 ${r * 0.56}px "AQ B612"`;
  ctx.fillText(String(Math.round(87 * grow)), cx - r * 0.1, cy + r * 0.03);
  ctx.font = `700 ${r * 0.24}px "AQ B612"`;
  ctx.fillStyle = CYAN;
  ctx.fillText("%", cx + r * 0.38, cy + r * 0.11);
}
/** 四周压暗。 */
function front(ctx, { cx, cy, W, H }) {
  ctx.fillStyle = radial(ctx, cx, cy, 560, 1230, [0, "rgba(3,5,16,0)"], [1, "rgba(3,5,16,.6)"]);
  ctx.fillRect(0, 0, W, H);
}
export default { back, ball, front, reach: 1.6 };
