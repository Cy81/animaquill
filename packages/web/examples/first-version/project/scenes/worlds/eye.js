// 手绘：一只独眼的毛怪，眼珠跟着圆转。线是抖的，像一张一张画出来的。圆是它的眼睛；挪开了，底下是画过的毛。
import { noise } from "../../code/motion.js";
import { TAU, disc, linear, polar, radial } from "./kit.js";

/** 勾线的颜色，和身子的紫。 */
const LINE = "#21123f",
  FUR = "#7c4dff";
/** 过一串点的闭合曲线。 */
function curve(ctx, points) {
  const n = points.length,
    mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  ctx.beginPath();
  ctx.moveTo(...mid(points[n - 1], points[0]));
  for (let i = 0; i < n; i++)
    ctx.quadraticCurveTo(...points[i], ...mid(points[i], points[(i + 1) % n]));
  ctx.closePath();
}
/** 一圈毛茸茸的边。 */
function furry(ctx, t, grow = 0) {
  ctx.beginPath();
  const n = 46;
  for (let i = 0; i <= n; i++) {
    const a = Math.PI * 0.5 + (i / n) * TAU,
      tuft = (k) => 1 + 0.012 * noise(k * 1.7 + t * 9, 8),
      up = Math.sin(a) < 0;
    const at = (b, k) => [
      540 + (382 + grow) * k * Math.cos(b) * (up ? 1 : 1.1),
      960 + (up ? 520 + grow : 1300) * k * Math.sin(b),
    ];
    if (!i) ctx.moveTo(...at(a, 1));
    else {
      ctx.quadraticCurveTo(
        ...at(a - (TAU / n) * 0.75, 1.085 * tuft(i)),
        ...at(a - (TAU / n) * 0.36, 1.055 * tuft(i)),
      );
      ctx.quadraticCurveTo(...at(a - (TAU / n) * 0.2, 1.0), ...at(a, 0.99));
    }
  }
  ctx.closePath();
}
/** 用粗线描一遍，w 是多粗。 */
const ink = (ctx, w) => {
  ctx.lineWidth = w;
  ctx.strokeStyle = LINE;
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.stroke();
};
/** 一只角，side 是 -1 左、1 右。 */
function horn(ctx, side, t) {
  ctx.save();
  ctx.translate(540 + side * 222, 548);
  ctx.scale(side * 0.86, 0.86);
  ctx.rotate(0.1 + 0.05 * Math.sin(t * 13));
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(-70, 70);
    ctx.bezierCurveTo(-60, -80, 10, -150, 150, -215);
    ctx.bezierCurveTo(170, -80, 150, 40, 80, 110);
    ctx.closePath();
  };
  path();
  ctx.fillStyle = "#fff1d0";
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.lineWidth = 30;
  ctx.strokeStyle = "#ff9d5c";
  for (const q of [0, 1, 2]) {
    ctx.beginPath();
    ctx.moveTo(-90 + q * 50, -10 - q * 62);
    ctx.quadraticCurveTo(60, 20 - q * 58, 190, -40 - q * 40);
    ctx.stroke();
  }
  ctx.restore();
  path();
  ink(ctx, 16);
  ctx.restore();
}
/** 身子的大小：收窄一点，两边露出底下的放射线，眼睛还是那么大。 */
const BODY = 0.86;
/** 底色和放射线，毛怪的身子、角、嘴。 */
function back(ctx, s) {
  const { t, p, spin, r, cx, cy, W, H, hub } = s;
  ctx.fillStyle = "#ffd12e";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#ffdc5c";
  ctx.beginPath();
  for (let k = 0; k < 14; k++) {
    const a = -spin * 0.35 + (k / 14) * TAU;
    ctx.moveTo(cx, cy);
    ctx.lineTo(...polar(cx, cy, 1500, a));
    ctx.lineTo(...polar(cx, cy, 1500, a + TAU / 28));
    ctx.closePath();
  }
  ctx.fill();
  ctx.fillStyle = "#ffb22a";
  ctx.globalAlpha = 0.5;
  for (let y = 0; y < 13; y++)
    for (let x = 0; x < 28; x++) {
      const q = 11 * (1 - y / 13);
      disc(ctx, x * 42 + (y % 2) * 21 - 20, y * 36 + 6, q);
      ctx.fill();
    }
  ctx.globalAlpha = 1;
  // 身子跟着拍子一缩一弹
  const squash = 0.035 * Math.exp(-p * 3.2) * Math.cos(p * 9);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(BODY * (1 + squash), BODY * (1 - squash));
  ctx.translate(-cx, -cy);
  horn(ctx, -1, t);
  horn(ctx, 1, t);
  // 身体：光从眼睛往外散，越往边上越深；右边一道黄底反上来的暖光
  furry(ctx, t);
  ctx.save();
  ctx.shadowColor = "rgba(150,70,0,.5)";
  ctx.shadowBlur = 50;
  ctx.shadowOffsetY = 26;
  ctx.fillStyle = FUR;
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = radial(
    ctx,
    cx + hub.dx,
    cy + hub.dy,
    r * 0.7 * hub.size,
    900 + r * 0.7 * Math.max(hub.size - 1, 0),
    [0, "#9a78ff"],
    [0.28, "#7a4ff2"],
    [0.62, "#5730cc"],
    [1, "#371a96"],
  );
  ctx.fillRect(-100, 0, W + 200, H * 1.3);
  furry(ctx, t);
  ctx.lineJoin = "round";
  ctx.lineWidth = 58;
  ctx.strokeStyle = linear(
    ctx,
    560,
    700,
    960,
    820,
    [0, "rgba(255,176,74,0)"],
    [1, "rgba(255,176,74,0.92)"],
  );
  ctx.stroke();
  // 左上一道冷光
  ctx.lineWidth = 54;
  ctx.strokeStyle = linear(
    ctx,
    200,
    560,
    520,
    760,
    [0, "rgba(214,196,255,0.6)"],
    [1, "rgba(214,196,255,0)"],
  );
  ctx.stroke();
  ctx.fillStyle = "rgba(214,196,255,.75)";
  ctx.beginPath();
  ctx.ellipse(340, 572, 92, 32, -0.66, 0, TAU);
  ctx.fill();
  disc(ctx, 246, 676, 17, "rgba(214,196,255,.75)");
  ctx.lineCap = "round";
  ctx.lineWidth = 10;
  ctx.strokeStyle = "rgba(48,20,130,.75)"; // 毛
  for (const [x, y] of [
    [212, 930],
    [262, 1090],
    [830, 1080],
    [868, 940],
    [214, 1240],
    [866, 1250],
    [470, 500],
    [560, 474],
    [650, 508],
    [190, 1560],
    [262, 1760],
    [840, 1740],
    [896, 1540],
    [540, 1830],
  ]) {
    ctx.beginPath();
    ctx.moveTo(x - 20, y);
    ctx.quadraticCurveTo(x - 10, y + 24, x, y + 3);
    ctx.quadraticCurveTo(x + 10, y + 26, x + 22, y - 2);
    ctx.stroke();
  }
  ctx.restore();
  furry(ctx, t);
  ink(ctx, 18);
  // 嘴
  const jaw = 1 + 0.12 * Math.sin(t * 17),
    w = 128,
    y = 1500,
    mouth = () => {
      ctx.beginPath();
      ctx.moveTo(cx - w, y + 6 * noise(t * 9, 2));
      ctx.quadraticCurveTo(cx, y + 40, cx + w, y + 6 * noise(t * 9, 4));
      ctx.bezierCurveTo(cx + w - 6, y + 118 * jaw, cx + 68, y + 152 * jaw, cx, y + 152 * jaw);
      ctx.bezierCurveTo(cx - 68, y + 152 * jaw, cx - w + 6, y + 118 * jaw, cx - w, y);
      ctx.closePath();
    };
  mouth();
  ctx.fillStyle = "#35103f";
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  ctx.ellipse(cx + 8, y + 148 * jaw, 78, 48, 0, 0, TAU);
  ctx.fillStyle = "#e8506f";
  ctx.fill();
  ink(ctx, 8);
  for (const [x, q, h] of [
    [-62, 40, 30],
    [58, 38, 26],
  ]) {
    ctx.beginPath();
    ctx.moveTo(cx + x - q / 2, y - 10);
    ctx.lineTo(cx + x - q * 0.36, y + 20 + h * 0.8);
    ctx.quadraticCurveTo(cx + x, y + 32 + h, cx + x + q * 0.36, y + 20 + h * 0.8);
    ctx.lineTo(cx + x + q / 2, y - 10);
    ctx.closePath();
    ctx.fillStyle = "#e6dcf5";
    ctx.fill();
    ink(ctx, 8);
  }
  ctx.restore();
  mouth();
  ink(ctx, 14);
  ctx.restore();
}
/** 眼睛：全画面最亮的地方，下面压一团影子，四周一圈冷光。眼珠跟着圆转，眨一下，上面三根睫毛。 */
function ball(ctx, s) {
  const { t, from, spin, r, cx, cy } = s;
  disc(
    ctx,
    cx,
    cy,
    r * 1.6,
    radial(
      ctx,
      cx,
      cy,
      r * 0.95,
      r * 1.6,
      [0, "rgba(206,186,255,.55)"],
      [1, "rgba(206,186,255,0)"],
    ),
  );
  disc(
    ctx,
    cx + 10,
    cy + 40,
    r * 1.22,
    radial(
      ctx,
      cx + 10,
      cy + 40,
      r * 0.86,
      r * 1.22,
      [0, "rgba(28,8,90,.8)"],
      [1, "rgba(28,8,90,0)"],
    ),
  );
  disc(
    ctx,
    cx,
    cy,
    r,
    radial(
      ctx,
      cx - r * 0.25,
      cy - r * 0.3,
      r * 0.2,
      r * 1.35,
      [0, "#ffffff"],
      [0.62, "#fdf9ff"],
      [1, "#b9a5ee"],
    ),
  );
  ctx.save();
  ctx.clip();
  const [ex, ey] = polar(cx, cy, r * 0.4, spin);
  ctx.save();
  ctx.translate(ex, ey);
  ctx.rotate(spin);
  ctx.scale(0.9, 1);
  disc(ctx, 0, 0, r * 0.47, "#12cdb0");
  ink(ctx, 13);
  ctx.lineWidth = 9;
  ctx.strokeStyle = "#0a8f86";
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * TAU;
    ctx.beginPath();
    ctx.moveTo(...polar(0, 0, r * 0.3, a));
    ctx.lineTo(...polar(0, 0, r * (k % 2 ? 0.41 : 0.37), a));
    ctx.stroke();
  }
  disc(ctx, 0, 0, r * 0.265, LINE);
  ctx.restore();
  disc(ctx, ex - r * 0.13, ey - r * 0.16, r * 0.105, "#fff");
  disc(ctx, ex + r * 0.13, ey + r * 0.12, r * 0.05, "#fff");
  // 眨一下眼：切进来 0.04 秒后合上，马上睁开
  const blink = Math.max(0, 1 - Math.abs(t - from - 0.078) / 0.04) ** 0.7;
  if (blink > 0)
    for (const [side, reach] of [
      [-1, 1.12],
      [1, 0.9],
    ]) {
      const y = cy + side * r * (1.02 - reach * blink),
        bow = -side * r * 0.26 * (1 - blink) + r * 0.12;
      ctx.beginPath();
      ctx.moveTo(cx - r * 1.2, y);
      ctx.quadraticCurveTo(cx, y + bow * 2, cx + r * 1.2, y);
      ctx.lineTo(cx + r * 1.2, cy + side * r * 1.3);
      ctx.lineTo(cx - r * 1.2, cy + side * r * 1.3);
      ctx.closePath();
      ctx.fillStyle = side < 0 ? "#8a66ff" : "#6a41e0";
      ctx.fill();
      ink(ctx, 15);
    }
  ctx.restore();
  curve(
    ctx,
    Array.from({ length: 20 }, (_, k) =>
      polar(cx, cy, r * (1.012 + 0.012 * noise(k * 1.3 + t * 10, 5)), (k / 20) * TAU),
    ),
  );
  ink(ctx, 19);
  // 三根睫毛
  for (const a of [-2.1, -1.57, -1.04]) {
    const b = a + 0.05 * noise(t * 8 + a, 6);
    ctx.beginPath();
    ctx.moveTo(...polar(cx, cy, r * 1.03, a));
    ctx.quadraticCurveTo(
      ...polar(cx, cy, r * 1.17, a + (a + 1.57) * 0.06),
      ...polar(cx, cy, r * 1.26, b + (a + 1.57) * 0.22),
    );
    ink(ctx, 17);
  }
}
export default { back, ball };
