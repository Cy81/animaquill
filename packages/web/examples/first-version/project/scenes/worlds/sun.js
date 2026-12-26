// 太阳：干净的扁平插画。天、云、两层山、一片湖，太阳的倒影在水上抖。圆就是太阳；挪它，光芒、日晕、倒影都跟着。
import { noise, smooth } from "../../code/motion.js";
import { TAU, disc, layer, linear, polar, radial, random, sheet } from "./kit.js";

/** 一层山：几座峰，每座一个亮面一个暗面，山脊是折线。peaks 是 [山顶的左右, 多高, 半边多宽]。先算好，画的时候只填色。 */
function range(seed, base, peaks) {
  const rnd = random(seed);
  return peaks.map(([x, h, w]) => {
    const top = [x, base - h],
      left = [],
      right = [],
      spine = [];
    const steps = 5;
    for (let k = 1; k <= steps; k++) {
      const q = k / steps,
        y = base - h * (1 - q);
      left.push([x - w * q + (k < steps ? (rnd() - 0.35) * w * 0.12 : 0), y]);
      right.push([x + w * q + (k < steps ? (rnd() - 0.65) * w * 0.12 : 0), y]);
      spine.push([x + (k % 2 ? 1 : -0.55) * w * 0.13 * (0.5 + rnd()) * Math.min(1, q * 1.6), y]);
    }
    return { top, left, right, spine, h };
  });
}
/** 填一个多边形。 */
const poly = (ctx, points, fill) => {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
};
/** 画一层山：light、dark 是亮面和暗面，snow 是山尖上雪的亮面和暗面。 */
function mountains(ctx, list, light, dark, snow) {
  for (const m of list) {
    poly(ctx, [m.top, ...m.right, ...m.left.toReversed()], light);
    poly(ctx, [m.top, ...m.right, ...m.spine.toReversed()], dark);
    if (snow) {
      const [x, y] = m.top,
        a = m.left[0],
        b = m.right[0],
        c = m.spine[0];
      const mix = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
      const l1 = mix(m.top, a, 1.7),
        r1 = mix(m.top, b, 1.6);
      poly(ctx, [[x, y], c, mix(l1, c, 0.62), mix(mix(m.top, l1, 0.72), c, 0.35), l1], snow[0]);
      poly(ctx, [[x, y], r1, mix(mix(m.top, r1, 0.7), c, 0.4), mix(r1, c, 0.6), c], snow[1]);
    }
  }
}
/** 远处带雪的山。 */
const FARS = range(3, 1420, [
  [60, 330, 330],
  [330, 250, 300],
  [1010, 360, 380],
  [760, 235, 300],
  [560, 170, 280],
]);
/** 近一点的山，矮，在两边。 */
const MIDS = range(8, 1430, [
  [-40, 330, 330],
  [205, 215, 240],
  [1120, 330, 360],
  [880, 205, 250],
]);

/** 一朵云：k 是大小，tone 是底下那道影子的颜色。 */
function cloud(ctx, x, y, k, tone) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  for (const [fill, dy] of [
    [tone, 9],
    ["#ffffff", 0],
  ]) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (const [a, b, w, h] of [
      [-150, 0, 300, 46],
      [-96, -40, 150, 86],
      [-20, -66, 96, 112],
      [40, -30, 88, 76],
      [-205, 24, 190, 26],
      [70, 20, 170, 26],
    ])
      ctx.roundRect(a, b + dy, w, h, h / 2 > 48 ? 48 : h / 2);
    ctx.fill();
  }
  ctx.restore();
}
/** 一棵松树：五层三角，左半边亮一点。h 是多高。 */
function pine(ctx, x, y, h, fill, edge) {
  const w = h * 0.23;
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (let k = 0; k < 5; k++) {
    const a = y - h + (h * k) / 5.6,
      b = a + h * 0.3,
      ww = w * (0.34 + k * 0.17);
    ctx.moveTo(x, a);
    ctx.lineTo(x + ww, b);
    ctx.lineTo(x - ww, b);
    ctx.closePath();
  }
  ctx.fill();
  ctx.fillStyle = edge;
  ctx.beginPath();
  for (let k = 0; k < 5; k++) {
    const a = y - h + (h * k) / 5.6,
      b = a + h * 0.3,
      ww = w * (0.34 + k * 0.17);
    ctx.moveTo(x, a);
    ctx.lineTo(x - ww * 0.1, b);
    ctx.lineTo(x - ww, b);
    ctx.closePath();
  }
  ctx.fill();
}
/** 两边的松林：[左右, 脚下多低, 多高]，越靠边越高，正中让开。 */
const PINES = (() => {
  const rnd = random(21),
    list = [];
  for (let k = 0; k < 26; k++) {
    const x = -60 + (k / 25) * 1200,
      side = Math.abs(x - 540) / 540;
    if (side < 0.36) continue;
    list.push([
      x + rnd() * 30,
      1700 - side * 40 + rnd() * 30,
      130 + 330 * side ** 1.6 * (0.6 + rnd() * 0.6),
    ]);
  }
  return list;
})();

/** 天：上面深蓝，靠近地平线是暖的。 */
const paintSky = (g, w, h) => {
  g.fillStyle = linear(
    g,
    0,
    0,
    0,
    1420,
    [0, "#0f6cc0"],
    [0.32, "#2f92d8"],
    [0.6, "#6fbfe6"],
    [0.72, "#b5dfe6"],
    [0.88, "#ffe9bd"],
    [1, "#ffd79a"],
  );
  g.fillRect(0, 0, w, h);
};
/** 太阳四周的天亮一圈。 */
function paintGlow(g) {
  g.fillStyle = radial(
    g,
    540,
    860,
    300,
    760,
    [0, "rgba(255,248,220,0)"],
    [0.25, "rgba(255,248,220,.3)"],
    [1, "rgba(255,248,220,0)"],
  );
  disc(g, 540, 860, 760);
  g.fill();
}
/** 太阳四周已经亮了一圈的天。 */
const LIT_SKY = sheet(1080, 1920, (g, w, h) => {
  paintSky(g, w, h);
  paintGlow(g);
});
/** 没有亮圈的天：太阳被挪开时用，亮圈跟着太阳单独画。 */
const PLAIN_SKY = sheet(1080, 1920, paintSky);

/** 照在天上的大片光芒：慢慢转，往外淡掉。 */
function drawBeams(ctx, { t, spin, r, cx, cy }) {
  ctx.fillStyle = radial(
    ctx,
    cx,
    cy,
    r,
    1250,
    [0, "rgba(255,255,255,.08)"],
    [0.05, "rgba(255,255,255,.12)"],
    [0.13, `rgba(255,255,255,${0.42 + 0.3 * Math.exp(-14 * t)})`],
    [0.35, `rgba(255,255,255,${0.2 + 0.4 * Math.exp(-14 * t)})`],
    [1, "rgba(255,255,255,0)"],
  );
  ctx.beginPath();
  for (let k = 0; k < 16; k++) {
    const a = spin * 0.25 + (k / 16) * TAU;
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 1400, a, a + TAU / 32);
    ctx.closePath();
  }
  ctx.fill();
}
/** 天，和太阳后面的云。 */
function back(ctx, s) {
  const { t, p } = s;
  if (s.moved) ctx.drawImage(PLAIN_SKY(), 0, 0);
  else ctx.drawImage(LIT_SKY(), 0, 0);
  s.round(() => {
    if (s.moved) paintGlow(ctx);
    drawBeams(ctx, s);
  });
  layer(ctx, s, 1 + p * 0.02, () => {
    cloud(ctx, 150 + t * 90, 500, 0.62, "#cfeaf5");
    cloud(ctx, 985 - t * 60, 420, 0.78, "#c3e4f3");
  });
}
/** 太阳：日晕、一圈尖角、日面。 */
function ball(ctx, s) {
  const { t, spin, r, cx, cy } = s;
  // 日晕：空气被照亮了一大团，盖过芒，往外化进天里
  disc(
    ctx,
    cx,
    cy,
    r * 2.5,
    radial(
      ctx,
      cx,
      cy,
      r * 0.9,
      r * 2.5,
      [0, "rgba(255,238,184,.95)"],
      [0.18, "rgba(255,240,200,.62)"],
      [0.5, "rgba(255,251,240,.26)"],
      [1, "rgba(255,255,255,0)"],
    ),
  );

  // 太阳：一圈跟着圆转的尖角，长短相间。进来那一下往外一窜，再弹回来。底下是大字的位置，转到那里的收短
  const burst = 1 + 1.5 * Math.exp(-13 * t) * Math.cos(t * 24);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(spin);
  ctx.fillStyle = ctx.strokeStyle = radial(
    ctx,
    0,
    0,
    r * 1.2,
    r * 1.75,
    [0, "#ffe486"],
    [0.4, "#ffca3c"],
    [1, "#ffb02a"],
  );
  ctx.lineJoin = "round";
  ctx.lineWidth = 12;
  ctx.beginPath();
  for (let k = 0; k < 20; k++) {
    const a = (k / 20) * TAU,
      low = smooth((Math.sin(a + spin) - 0.6) / 0.3),
      long = r * (k % 2 ? 0.22 : 0.42) * burst * (1 - 0.62 * low),
      w = k % 2 ? 0.05 : 0.068;
    ctx.moveTo(...polar(0, 0, r * 1.21, a - w));
    ctx.lineTo(...polar(0, 0, r * 1.21 + long, a));
    ctx.lineTo(...polar(0, 0, r * 1.21, a + w));
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  // 日面：一个偏左上的亮处，往右下慢慢变橙；边上再亮一线，像真的在发光。头几帧还留着上一个镜头那颗球的两层圆高光，化进来
  disc(
    ctx,
    cx,
    cy,
    r,
    radial(
      ctx,
      cx - r * 0.34,
      cy - r * 0.38,
      0,
      r * 1.5,
      [0, "#fffae0"],
      [0.22, "#fff0b0"],
      [0.55, "#ffcf4a"],
      [0.82, "#ffae2c"],
      [1, "#ff9a24"],
    ),
  );
  const old = Math.exp(-t * 26);
  if (old > 0.02)
    for (const [size, off, c] of [
      [0.86, 0.1, "255,240,170"],
      [0.62, 0.2, "255,250,215"],
    ])
      disc(ctx, cx - r * off, cy - r * off, r * size, `rgba(${c},${0.6 * old})`);
  ctx.lineWidth = r * 0.03;
  ctx.strokeStyle = linear(
    ctx,
    cx - r * 0.7,
    cy - r * 0.7,
    cx + r * 0.7,
    cy + r * 0.7,
    [0, "rgba(255,255,240,.95)"],
    [0.5, "rgba(255,244,190,.35)"],
    [1, "rgba(255,226,140,.6)"],
  );
  disc(ctx, cx, cy, r * 0.985);
  ctx.stroke();
}
/** 太阳前面：山、湖和倒影、近处的云、松林、鸟。 */
function front(ctx, s) {
  const { t, p, hub, W } = s;
  // 太阳挪到哪儿，地平线上的光和水里的倒影就跟到哪儿的正下方；太阳小了，倒影也窄
  const cx = s.cx + hub.dx;
  layer(ctx, s, 1 + p * 0.03, () =>
    mountains(ctx, FARS, "#8fc3dc", "#6fabcd", ["#ffffff", "#d3e9f4"]),
  );
  // 远山罩在一层暖雾里，离太阳越近越亮
  ctx.fillStyle = linear(
    ctx,
    0,
    1130,
    0,
    1430,
    [0, "rgba(255,226,176,0)"],
    [1, "rgba(255,230,184,.85)"],
  );
  ctx.fillRect(0, 1130, W, 300);
  ctx.save();
  ctx.translate(cx, 1418);
  ctx.scale(2.2 * hub.size, 1);
  ctx.beginPath();
  ctx.arc(0, 0, 290, Math.PI, TAU);
  ctx.fillStyle = radial(
    ctx,
    0,
    0,
    0,
    290,
    [0, "rgba(255,232,170,.85)"],
    [0.5, "rgba(255,230,176,.4)"],
    [1, "rgba(255,230,180,0)"],
  );
  ctx.fill();
  ctx.restore();
  layer(ctx, s, 1 + p * 0.055, () => mountains(ctx, MIDS, "#3f86b3", "#2b6a98"));

  // 湖
  ctx.fillStyle = linear(
    ctx,
    0,
    1415,
    0,
    1920,
    [0, "#ffdf9e"],
    [0.12, "#8fd0e2"],
    [0.5, "#2f86bd"],
    [1, "#0f4f86"],
  );
  ctx.fillRect(0, 1418, W, 520);
  ctx.fillStyle = "rgba(30,86,130,.4)";
  ctx.beginPath();
  ctx.moveTo(0, 1418);
  ctx.lineTo(330, 1418);
  ctx.lineTo(60, 1520);
  ctx.lineTo(0, 1530);
  ctx.moveTo(1080, 1418);
  ctx.lineTo(730, 1418);
  ctx.lineTo(1000, 1530);
  ctx.lineTo(1080, 1545);
  ctx.fill();
  // 太阳的倒影：两头尖的光片，近岸密而长，越往下越疏、越短、越淡，左右错着晃
  ctx.save();
  ctx.translate(cx, 1418);
  ctx.scale(0.62 * hub.size, 1);
  ctx.beginPath();
  ctx.arc(0, 0, 440, 0, Math.PI);
  ctx.fillStyle = radial(
    ctx,
    0,
    0,
    0,
    440,
    [0, "rgba(255,226,150,.85)"],
    [0.45, "rgba(255,220,150,.38)"],
    [1, "rgba(255,214,150,0)"],
  );
  ctx.fill();
  ctx.restore();
  for (let k = 0; k < 22; k++) {
    const q = k / 21,
      y = 1424 + 390 * q ** 1.55,
      sway = noise(t * 5 + k * 1.9, 5),
      w =
        hub.size *
        (330 - 250 * q ** 0.8) *
        (0.62 + 0.55 * noise(t * 4.5 + k * 2.7, 9) + 0.3 * (k % 2)),
      x = cx + hub.size * ((k % 2 ? 1 : -1) * (6 + 46 * q) + sway * (14 + 60 * q)),
      h = 2.5 + 7.5 * q;
    if (w < 16) continue;
    ctx.fillStyle = k % 3 === 0 ? "#fffbe2" : "#ffdc78";
    ctx.globalAlpha = 0.95 - 0.62 * q;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y);
    ctx.quadraticCurveTo(x, y - h, x + w / 2, y);
    ctx.quadraticCurveTo(x, y + h, x - w / 2, y);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // 别处水面上的反光，让开倒影
  for (let k = 0; k < 12; k++) {
    const y = 1450 + k * 27,
      x = ((k * 397 + t * (60 + k * 9)) % 1300) - 110;
    if (Math.abs(x + 40 - cx) < 260) continue;
    ctx.fillStyle = "rgba(255,255,255,.35)";
    ctx.beginPath();
    ctx.roundRect(x, y, 70 + k * 7, 4 + k * 0.4, 4);
    ctx.fill();
  }

  // 近处：云从太阳前面飘过去，松林，几只鸟
  layer(ctx, s, 1 + p * 0.08, () => {
    cloud(ctx, 70 + t * 170, 1120, 0.95, "#cde8f2");
    cloud(ctx, 1030 - t * 140, 1010, 0.8, "#cde8f2");
  });
  layer(ctx, s, 1 + p * 0.12, () => {
    for (const [x, y, h] of PINES) pine(ctx, x, y, h, "#0f3f5c", "#1b5a78");
    ctx.fillStyle = "#0b3049";
    ctx.beginPath();
    ctx.moveTo(-90, 1690);
    ctx.bezierCurveTo(180, 1640, 300, 1790, 560, 1800);
    ctx.bezierCurveTo(800, 1800, 900, 1650, 1180, 1690);
    ctx.lineTo(1180, 2100);
    ctx.lineTo(-90, 2100);
    ctx.fill();
  });
  ctx.strokeStyle = "#12466b";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const [x, y, k, f] of [
    [196, 668, 0.9, 0],
    [118, 706, 0.66, 2],
    [92, 640, 0.5, 4],
    [850, 590, 0.7, 1],
  ]) {
    const flap = Math.sin(t * 17 + f) * 13 * k,
      X = x + t * 70,
      Y = y - t * 24;
    ctx.beginPath();
    ctx.moveTo(X - 34 * k, Y - flap);
    ctx.quadraticCurveTo(X - 14 * k, Y - 12 * k, X, Y);
    ctx.quadraticCurveTo(X + 14 * k, Y - 12 * k, X + 34 * k, Y - flap);
    ctx.stroke();
  }
}
export default { back, ball, front, reach: 1.6 };
