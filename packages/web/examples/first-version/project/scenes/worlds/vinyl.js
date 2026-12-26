// 黑胶唱片：圆是正中的片心，整张唱片放在一台橙色的唱机上；挪它，转盘、唱片和唱臂一起走。
// 灯打在沟纹上的两道光不动，片心、灰尘和转盘边上的点在转；唱针在切点上落下来。
import { LOGO_SHAPE } from "../../code/logo.js";
import { clamp, ease, noise, spring } from "../../code/motion.js";
import { TAU, disc, grain, linear, polar, radial, random, sheet } from "./kit.js";

/** 唱片和转盘的半径（片心是 250 时）。 */
const EDGE = 490;
const RIM = 524;
/** 唱片的沟纹，曲子之间空一道。 */
const GROOVES = sheet(EDGE * 2, EDGE * 2, (g, w) => {
  const rnd = random(12),
    c = w / 2;
  disc(g, c, c, EDGE, "#0d0b0c");
  const gaps = [312, 352, 398, 446]; // 曲子之间的空
  for (let q = 262; q < EDGE - 9; q += 1.45) {
    const gap = Math.min(...gaps.map((x) => Math.abs(q - x))),
      v = gap < 4 ? 7 : 20 + rnd() * 26 + 10 * Math.sin(q * 0.11) + 8 * Math.sin(q * 0.031);
    g.strokeStyle = `rgb(${v * 1.1},${v},${v * 0.98})`;
    g.lineWidth = gap < 4 ? 2 : 0.9;
    disc(g, c, c, q);
    g.stroke();
  }
  g.lineWidth = 7;
  g.strokeStyle = "#1b1718";
  disc(g, c, c, EDGE - 4);
  g.stroke();
  g.lineWidth = 2;
  g.strokeStyle = "rgba(255,210,170,.5)";
  disc(g, c, c, EDGE - 1.5);
  g.stroke();
});
/** 沿着圆的下边从左往右排字：from 是第一个字的角，step 是隔多少弧度。 */
function around(g, text, r, from, step) {
  [...text].forEach((ch, i) => {
    g.save();
    g.rotate(from - i * step);
    g.translate(0, r);
    g.fillText(ch, 0, 0);
    g.restore();
  });
}
/** 片心上印的字。 */
const RECORD = String(aq.param("record") ?? "").trim();
/** 片心上的字用什么字体，n 是字号。 */
const recordFont = (n) => `700 ${n}px "AQ B612", "Noto Sans SC"`;
/** 等片心上的字体。画唱片之前要等它。 */
export const loadLabel = () => document.fonts.load(recordFont(21), RECORD).catch(() => {});
/** 片心：上红下白，一个标，沿着下边印一圈字。 */
const LABEL = sheet(600, 600, (g) => {
  g.translate(300, 300);
  g.textAlign = "center";
  g.textBaseline = "middle";
  disc(g, 0, 0, 290, "#f04e23");
  g.save();
  disc(g, 0, 0, 290);
  g.clip();
  g.fillStyle = "#ffe9cf";
  g.fillRect(-300, 18, 600, 300);
  g.fillStyle = "#1c1412";
  g.fillRect(-300, 6, 600, 12);
  g.fillStyle = "#ffb13b";
  g.fillRect(-300, -10, 600, 16);
  g.restore();
  g.save();
  g.translate(-79, -218);
  g.scale(6.6, 6.6);
  g.fillStyle = "#ffe9cf";
  g.fill(LOGO_SHAPE);
  g.restore();
  g.fillStyle = "#1c1412";
  // 字多了就排密、写小，最多占满下半圈
  const count = Math.max([...RECORD].length, 1),
    step = Math.min(0.122, 2.7 / count);
  g.font = recordFont(Math.min(21, step * 258 * 0.95));
  around(g, RECORD, 258, 0.003 + (step * (count - 1)) / 2, step);
  g.lineWidth = 3;
  g.strokeStyle = "rgba(28,20,18,.85)";
  for (const [y, w] of [
    [118, 150],
    [140, 104],
    [162, 60],
  ]) {
    g.beginPath();
    g.moveTo(-w / 2, y);
    g.lineTo(w / 2, y);
    g.stroke();
  }
  g.strokeStyle = "rgba(0,0,0,.16)";
  g.lineWidth = 2;
  for (const q of [282, 96, 92]) {
    disc(g, 0, 0, q);
    g.stroke();
  }
  // 压进纸里的一圈
  g.strokeStyle = "rgba(255,255,255,.22)";
  disc(g, 0, 0, 94);
  g.stroke();
});
/** 唱片上的灰：[离圆心多远, 方向, 多大, 多亮]。 */
const DUST = (() => {
  const rnd = random(31);
  return Array.from({ length: 70 }, () => [
    270 + rnd() * 205,
    rnd() * TAU,
    0.8 + rnd() * 1.6,
    0.25 + rnd() * 0.5,
  ]);
})();

/** 沟纹上的反光：一把一把的扇形，两边对称。 */
const SHINE = sheet(EDGE * 2, EDGE * 2, (ctx) => {
  const r0 = 254,
    r1 = EDGE - 2;
  // 一把扇形：朝哪边、半边多宽、什么颜色、多亮
  ctx.translate(EDGE, EDGE);
  const lobe = (at, half, color, alpha) => {
    for (const a of [at, at + Math.PI]) {
      const g = ctx.createConicGradient(a - half, 0, 0),
        w = (2 * half) / TAU;
      for (const [q, k] of [
        [0, 0],
        [0.25, 0.16],
        [0.42, 0.62],
        [0.5, 1],
        [0.58, 0.62],
        [0.75, 0.16],
        [1, 0],
      ])
        g.addColorStop(q * w, `rgba(${color},${alpha * k})`);
      g.addColorStop(1, `rgba(${color},0)`);
      ctx.beginPath();
      ctx.moveTo(...polar(0, 0, r0, a - half));
      ctx.arc(0, 0, r1, a - half, a + half);
      ctx.arc(0, 0, r0, a + half, a - half, true);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
    }
  };
  lobe(-0.98, 0.5, "255,196,140", 0.62);
  lobe(-0.93, 0.13, "255,238,214", 0.6);
  lobe(-0.3, 0.22, "255,120,60", 0.26);
  lobe(-1.75, 0.26, "120,150,255", 0.14);
});
/** 转盘坐进去的一圈凹槽，(x, y) 是圆心。 */
function drawGroove(g, x, y) {
  g.lineWidth = 6;
  g.strokeStyle = linear(
    g,
    0,
    y - 560,
    0,
    y + 560,
    [0, "rgba(120,30,4,.6)"],
    [1, "rgba(255,226,180,.75)"],
  );
  disc(g, x, y, RIM + 13);
  g.stroke();
}
/** 面板四边多画一截。 */
const PAD = 120;
/** 唱机的面板：橙色的漆面，窗格的光斜着打下来。groove 是带不带转盘的凹槽。 */
const deck = (groove) => (g, w, h) => {
  g.translate(PAD, PAD);
  g.fillStyle = linear(g, 0, 0, 1080, 1920, [0, "#ffb65c"], [0.42, "#f27a3a"], [1, "#c8401d"]);
  g.fillRect(-PAD, -PAD, w, h);
  // 窗格的光
  g.save();
  g.filter = "blur(10px)";
  g.globalCompositeOperation = "screen";
  g.fillStyle = "rgba(255,206,138,.4)";
  for (const [x, wide] of [
    [-560, 210],
    [-310, 210],
    [400, 210],
    [650, 210],
  ]) {
    g.beginPath();
    g.moveTo(x, -200);
    g.lineTo(x + wide, -200);
    g.lineTo(x + wide + 760, 2100);
    g.lineTo(x + 760, 2100);
    g.fill();
  }
  g.restore();
  if (groove) drawGroove(g, 540, 860);
  // 右下：调速的推子
  g.save();
  g.translate(872, 1610);
  g.fillStyle = "rgba(110,26,4,.55)";
  g.beginPath();
  g.roundRect(-9, -170, 18, 340, 9);
  g.fill();
  g.strokeStyle = "rgba(255,226,180,.5)";
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = "rgba(255,236,208,.8)";
  for (let k = -8; k <= 8; k++)
    g.fillRect(-58 - (k % 4 ? 0 : 12), k * 19 - 1.5, 28 + (k % 4 ? 0 : 12), 3);
  g.restore();
  // 左下：两个速度键的底座和大启停键
  g.save();
  g.translate(214, 1612);
  disc(g, 10, 20, 122, radial(g, 10, 20, 84, 122, [0, "rgba(90,18,0,.6)"], [1, "rgba(90,18,0,0)"]));
  const cap = g.createConicGradient(-2.3, 0, 0);
  for (const [q, c] of [
    [0, "#fff6ea"],
    [0.13, "#c3aea1"],
    [0.3, "#7d6a60"],
    [0.46, "#f0dfd2"],
    [0.62, "#948176"],
    [0.8, "#6a574e"],
    [1, "#fff6ea"],
  ])
    cap.addColorStop(q, c);
  disc(g, 0, 0, 96, cap);
  disc(g, 0, 0, 84, linear(g, -60, -60, 60, 60, [0, "#cdbdb2"], [1, "#f8eee5"]));
  disc(g, 0, 0, 80, linear(g, -60, -60, 60, 60, [0, "#fbf3ea"], [1, "#b9a79c"]));
  g.restore();
  g.fillStyle = radial(
    g,
    120,
    60,
    0,
    1200,
    [0, "rgba(255,226,160,.34)"],
    [1, "rgba(255,170,90,0)"],
  );
  g.fillRect(-PAD, -PAD, w, h);
  g.fillStyle = radial(g, 480, 800, 640, 1360, [0, "rgba(60,6,0,0)"], [1, "rgba(60,6,0,.5)"]);
  g.fillRect(-PAD, -PAD, w, h);
  g.setTransform(1, 0, 0, 1, 0, 0);
  grain(g, w, h, 0.4);
};
/** 带凹槽的面板，和没有凹槽的：转盘挪开了，凹槽跟着它画。 */
const DECK = sheet(1080 + PAD * 2, 1920 + PAD * 2, deck(true));
const PLAIN_DECK = sheet(1080 + PAD * 2, 1920 + PAD * 2, deck(false));
/** 转盘的贴图多大，连影子。 */
const DISC = (RIM + 90) * 2;
/** 转盘和唱片，不转的那一半。 */
const PLATTER = sheet(DISC, DISC, (g, w) => {
  g.translate(w / 2, w / 2);
  disc(
    g,
    14,
    34,
    RIM + 56,
    radial(g, 14, 34, RIM - 40, RIM + 56, [0, "rgba(80,14,0,.75)"], [1, "rgba(80,14,0,0)"]),
  );
  disc(g, 0, 8, RIM + 5, "#3a1c14");
  const metal = g.createConicGradient(-2.2, 0, 0);
  for (const [q, c] of [
    [0, "#fff1e2"],
    [0.12, "#a68d80"],
    [0.3, "#5d4a42"],
    [0.45, "#e9d3c4"],
    [0.6, "#7a645a"],
    [0.8, "#4a3932"],
    [1, "#fff1e2"],
  ])
    metal.addColorStop(q, c);
  disc(g, 0, 0, RIM + 5, metal);
  disc(g, 0, 0, EDGE + 5, "#1c0f0b");
  g.drawImage(GROOVES(), -EDGE, -EDGE);
});

/** 唱臂的转轴。 */
const PIVOT = [932, 400];
/** 唱针落盘：从外面荡进来，按下去，弹一下，跟着沟纹慢慢往里走。lift 是离盘面多高。 */
function arm(ctx, s) {
  const dt = s.t - s.from,
    drop = spring(dt + 0.03, { freq: 4.6, damping: 0.5 }),
    lift = Math.max(0, 1 - spring(dt + 0.03, { freq: 5.4, damping: 0.62 }));
  const turn = 0.02 - 0.3 * (1 - drop) + 0.03 * dt + 0.004 * noise(s.t * 7, 4),
    rise = 1 + 0.05 * lift,
    [px, py] = PIVOT;
  const pose = () => {
    ctx.translate(px, py);
    ctx.rotate(turn);
    ctx.scale(rise, rise);
  };
  const tube = () => {
    ctx.beginPath();
    ctx.moveTo(14, -116);
    ctx.lineTo(0, 0);
    ctx.lineTo(-22, 500);
    ctx.quadraticCurveTo(-26, 572, -66, 616);
  };
  const head = () => {
    ctx.translate(-66, 616);
    ctx.rotate(0.66);
    ctx.beginPath();
    ctx.roundRect(-27, -12, 54, 124, 9);
  };
  // 影子：抬得越高离得越远
  ctx.save();
  ctx.translate(26 + 60 * lift, 38 + 84 * lift);
  pose();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const [w, a] of [
    [46, 0.08],
    [32, 0.13],
    [20, 0.22],
  ]) {
    tube();
    ctx.lineWidth = w;
    ctx.strokeStyle = `rgba(30,4,0,${a})`;
    ctx.stroke();
  }
  ctx.save();
  head();
  ctx.fillStyle = "rgba(30,4,0,.4)";
  ctx.fill();
  ctx.restore();
  ctx.restore();
  // 底座
  disc(
    ctx,
    px + 12,
    py + 22,
    116,
    radial(ctx, px + 12, py + 22, 70, 116, [0, "rgba(80,14,0,.6)"], [1, "rgba(80,14,0,0)"]),
  );
  disc(
    ctx,
    px,
    py,
    86,
    linear(
      ctx,
      px - 70,
      py - 70,
      px + 70,
      py + 70,
      [0, "#fff6ec"],
      [0.5, "#b9a79c"],
      [1, "#5b4a44"],
    ),
  );
  disc(
    ctx,
    px,
    py,
    71,
    linear(ctx, px - 70, py - 70, px + 70, py + 70, [0, "#4b3f3b"], [1, "#d9c8bd"]),
  );
  disc(ctx, px, py, 64, "#2a2220");
  ctx.save();
  pose();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const [w, c, dx] of [
    [22, "#4a3a35", 0],
    [18, "#b8aaa3", 0],
    [10, "#efe6e0", -3],
    [4, "#ffffff", -5],
  ]) {
    ctx.save();
    ctx.translate(dx, 0);
    tube();
    ctx.lineWidth = w;
    ctx.strokeStyle = c;
    ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.roundRect(-28, -168, 82, 82, 12);
  ctx.fillStyle = linear(
    ctx,
    -28,
    0,
    54,
    0,
    [0, "#6b5a53"],
    [0.25, "#fff4ea"],
    [0.5, "#9c8b83"],
    [1, "#2d2320"],
  );
  ctx.fill();
  disc(ctx, 0, 0, 35, linear(ctx, -26, -26, 26, 26, [0, "#fff"], [0.5, "#a89a93"], [1, "#3b2f2b"]));
  disc(ctx, 0, 0, 12, "#2a2220");
  head();
  ctx.fillStyle = linear(ctx, -27, 0, 27, 0, [0, "#4a403d"], [0.3, "#1d1817"], [1, "#0b0908"]);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,220,190,.55)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(-21, 64, 42, 40, 6);
  ctx.fillStyle = "#f04e23";
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(27, 26);
  ctx.quadraticCurveTo(60, 30, 63, 56);
  ctx.lineWidth = 6;
  ctx.strokeStyle = "#cbbdb5";
  ctx.stroke();
  ctx.restore();
}

/** 唱机的面板，推子的帽在滑，启停键上亮着灯。 */
function back(ctx, s) {
  const dt = s.t - s.from;
  ctx.drawImage(s.moved ? PLAIN_DECK() : DECK(), -PAD, -PAD);
  const y = 1610 - 70 * spring(dt, { freq: 3.4, damping: 0.55 });
  ctx.fillStyle = "rgba(80,14,0,.4)";
  ctx.beginPath();
  ctx.roundRect(872 - 38, y - 14, 90, 56, 10);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(872 - 46, y - 28, 92, 54, 9);
  ctx.fillStyle = linear(
    ctx,
    0,
    y - 28,
    0,
    y + 26,
    [0, "#fff8ef"],
    [0.48, "#cdbdb2"],
    [0.52, "#8d7b71"],
    [1, "#e9dace"],
  );
  ctx.fill();
  disc(ctx, 214, 1612, 13, "#f04e23");
  disc(
    ctx,
    214,
    1612,
    60,
    radial(ctx, 214, 1612, 4, 60, [0, "rgba(255,90,40,.7)"], [1, "rgba(255,90,40,0)"]),
  );
}
/** 转盘、唱片、片心和唱臂，低音一圈一圈荡出去。 */
function ball(ctx, s) {
  const { spin, r, cx, cy } = s,
    k = r / 250,
    dt = s.t - s.from;
  if (s.moved) drawGroove(ctx, cx, cy);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(k, k);
  // 低音从唱片底下一圈一圈推出去
  for (const at of [0, 0.1875]) {
    const q = clamp((dt - at + 0.02) / 0.34);
    if (q <= 0 || q >= 1) continue;
    ctx.lineWidth = 26 * (1 - q) + 1;
    ctx.strokeStyle = `rgba(255,240,210,${0.6 * (1 - q) ** 1.5})`;
    disc(ctx, 0, 0, RIM + 6 + 330 * ease.outCubic(q));
    ctx.stroke();
  }
  ctx.drawImage(PLATTER(), -DISC / 2, -DISC / 2);
  ctx.fillStyle = "#2b1a15";
  ctx.beginPath();
  for (let d = 0; d < 96; d++) {
    const [x, y] = polar(0, 0, RIM - 14, spin + (d / 96) * TAU);
    ctx.moveTo(x + 5.5, y);
    ctx.arc(x, y, 5.5, 0, TAU);
  }
  ctx.fill();
  ctx.save();
  ctx.rotate(0.07 * Math.sin(spin) + 0.03 * Math.sin(spin * 2 + 1));
  ctx.drawImage(SHINE(), -EDGE, -EDGE);
  ctx.restore();
  for (const [q, a, w, o] of DUST) {
    const lit = Math.abs(Math.cos(a + spin + 0.95)) ** 6;
    disc(ctx, ...polar(0, 0, q, a + spin), w, `rgba(255,236,214,${o * (0.15 + lit)})`);
  }
  // 片心
  disc(ctx, 3, 8, 256, "rgba(0,0,0,.5)");
  ctx.save();
  ctx.rotate(spin);
  ctx.drawImage(
    LABEL(),
    -250 * (600 / 580),
    -250 * (600 / 580),
    500 * (600 / 580),
    500 * (600 / 580),
  );
  ctx.restore();
  disc(
    ctx,
    0,
    0,
    250,
    linear(
      ctx,
      -180,
      -180,
      180,
      180,
      [0, "rgba(255,255,255,.3)"],
      [0.45, "rgba(255,255,255,0)"],
      [1, "rgba(60,0,0,.34)"],
    ),
  );
  disc(ctx, 3, 6, 19, "rgba(0,0,0,.5)");
  disc(ctx, 0, 0, 17, linear(ctx, -12, -12, 12, 12, [0, "#fff"], [0.5, "#b0a49e"], [1, "#3c322e"]));
  disc(ctx, -4, -4, 6, "rgba(255,255,255,.9)");
  ctx.translate(-cx, -cy);
  arm(ctx, s);
  ctx.restore();
}
export default { back, ball, reach: 2.12 };
