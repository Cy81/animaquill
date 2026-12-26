// 水墨：宣纸上一笔转出来的圆，起笔饱、收笔飞白，收笔压过起笔，圆是合上的。远山在雾里，一叶小船。印里刻的是播放三角。圆就是这一笔；挪它，甩出去的墨点跟着。
import { noise } from "../../code/motion.js";
import { TAU, disc, layer, linear, polar, radial, random, sheet } from "./kit.js";

/** 宣纸：深浅不匀，有纤维，四边旧一点。 */
const PAPER = sheet(1080, 1920, (g, w, h) => {
  g.fillStyle = "#efe5d0";
  g.fillRect(0, 0, w, h);
  const rnd = random(2);
  for (let k = 0; k < 60; k++) {
    const x = rnd() * w,
      y = rnd() * h,
      q = 120 + rnd() * 340;
    g.fillStyle = radial(
      g,
      x,
      y,
      0,
      q,
      [0, rnd() < 0.5 ? "rgba(255,250,236,.2)" : "rgba(196,170,126,.1)"],
      [1, "rgba(230,215,185,0)"],
    );
    g.fillRect(x - q, y - q, q * 2, q * 2);
  }
  g.lineCap = "round"; // 纸里的纤维
  for (let k = 0; k < 900; k++) {
    const x = rnd() * w,
      y = rnd() * h,
      a = rnd() * TAU,
      q = 8 + rnd() * 34;
    g.strokeStyle = rnd() < 0.6 ? "rgba(120,92,52,.13)" : "rgba(255,255,248,.4)";
    g.lineWidth = 0.6 + rnd() * 0.9;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(
      x + Math.cos(a) * q * 0.5 + rnd() * 8,
      y + Math.sin(a) * q * 0.5 + rnd() * 8,
      x + Math.cos(a) * q,
      y + Math.sin(a) * q,
    );
    g.stroke();
  }
  g.fillStyle = radial(
    g,
    w / 2,
    860,
    520,
    1250,
    [0, "rgba(140,104,56,0)"],
    [1, "rgba(150,108,56,.15)"],
  );
  g.fillRect(0, 0, w, h);
});
/** 毛笔圈的贴图多大。 */
const SIZE = 760;
/** 这一笔转过多少弧度：比一圈多一点，收笔压过起笔。 */
const SWEEP = 6.35;
/** 毛笔圈：一百多根毫毛各走各的，墨越走越少，有的先干，露出纸来。 */
const BRUSH_RING = sheet(SIZE, SIZE, (g) => {
  const rnd = random(58);
  g.translate(SIZE / 2, SIZE / 2);
  g.lineCap = "butt";
  // 先洇开一层淡墨
  g.save();
  g.filter = "blur(9px)";
  g.strokeStyle = "rgba(38,36,38,.4)";
  g.lineWidth = 66;
  g.beginPath();
  g.arc(0, 0, 219, 0.02, 2.9);
  g.stroke();
  g.lineWidth = 46;
  g.strokeStyle = "rgba(38,36,38,.2)";
  g.beginPath();
  g.arc(0, 0, 220, 2.8, 4.6);
  g.stroke();
  g.restore();
  const hairs = 170, // 多少根毫毛
    step = 0.024; // 一小段一小段地画，每段转多少
  for (let b = 0; b < hairs; b++) {
    const u = b / (hairs - 1),
      side = Math.abs(u - 0.5) * 2,
      ink = 0.5 + rnd() * 0.95 - side * 0.22,
      start = -0.05 + side * side * 0.13 + rnd() * 0.05,
      end = SWEEP - rnd() * 0.35 - side * 0.15,
      thick = 0.9 + rnd() * 1.5,
      seed = 100 + b;
    for (let a = start; a < end; a += step) {
      const q = a / SWEEP,
        wide =
          0.62 +
          0.38 * Math.min(1, q * 9) -
          0.2 * Math.sin(q * 5) -
          (0.42 * Math.max(0, q - 0.72)) / 0.28;
      const wet =
        ink * (1.18 - q * 0.75) +
        0.24 * noise(a * 3.1, seed) +
        0.2 * noise(a * 11, seed + 400) +
        0.12 * noise(a * 2, 7);
      if (wet < 0.33) continue;
      const rr = 220 + (u - 0.5) * 74 * wide + 3 * noise(a * 2.2, 9) + 1.2 * noise(a * 6, seed);
      g.strokeStyle = `rgba(20,18,20,${Math.min(0.94, 0.3 + wet * 0.75)})`;
      g.lineWidth = thick * (0.7 + wet * 0.5);
      g.beginPath();
      g.arc(0, 0, rr, a, a + step * 1.25);
      g.stroke();
    }
  }
  for (let k = 0; k < 46; k++) {
    const [x, y] = polar(0, 0, 220 + (rnd() - 0.5) * 210, SWEEP - 0.5 + rnd() * 1.1);
    disc(g, x, y, 0.8 + rnd() ** 4 * 8, `rgba(22,20,22,${0.35 + rnd() * 0.5})`);
  }
});
/** 一层远山：脊上墨重，往下化进雾里。tall 起伏多高，dark 多浓，rough 多碎，bank 是往右低下去多少。 */
const ridge = (seed, tall, dark, rough, bank = 0) =>
  sheet(1300, 620, (g, w, h) => {
    const rnd = random(seed),
      at = (x) => {
        let v = 0,
          a = 1;
        for (let o = 0; o < 6; o++) {
          v += a * noise((x / w) * 3.1 * 2 ** o + 11, seed + o);
          a *= rough;
        }
        return h * 0.42 - v * tall + bank * Math.min(1, (x / w) * 2.1) ** 0.8;
      };
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += 3) g.lineTo(x, at(x));
    g.lineTo(w, h);
    g.closePath();
    g.fillStyle = linear(
      g,
      0,
      h * 0.42 - tall,
      0,
      h * 0.82,
      [0, `rgba(30,34,40,${dark})`],
      [0.45, `rgba(48,54,60,${dark * 0.5})`],
      [1, "rgba(90,96,100,0)"],
    );
    g.fill();
    g.save();
    g.clip();
    for (let k = 0; k < 900; k++) {
      const x = rnd() * w,
        y = at(x) + 2 + rnd() ** 2.4 * 170,
        q = 10 + rnd() * 44,
        lean = at(x + 6) > at(x - 6) ? 0.62 : -0.62;
      g.strokeStyle = `rgba(22,24,28,${dark * 0.2 * (1 - (y - at(x)) / 180)})`;
      g.lineWidth = 1 + rnd() * 6;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + lean * q * 0.3, y + q * 0.5, x + lean * q, y + q);
      g.stroke();
    }
    g.restore();
    g.beginPath();
    for (let x = 0; x <= w; x += 3) g.lineTo(x, at(x) + 1.5);
    g.strokeStyle = `rgba(20,22,26,${dark * 0.8})`;
    g.lineWidth = 3;
    g.stroke();
  });
/** 远山、中间的山、近处的岸。 */
const FAR = ridge(5, 190, 0.2, 0.46),
  MID = ridge(23, 230, 0.36, 0.5),
  NEAR = ridge(41, 110, 0.66, 0.5, 560);
/** 朱红的印。 */
const SEAL = sheet(130, 130, (g, w) => {
  const rnd = random(3);
  g.fillStyle = "#c3281d";
  g.beginPath();
  g.roundRect(8, 8, 114, 114, 13);
  g.fill();
  g.globalCompositeOperation = "destination-out";
  g.lineJoin = "round";
  g.lineWidth = 13;
  g.beginPath();
  g.moveTo(46, 36);
  g.lineTo(95, 64);
  g.lineTo(47, 95);
  g.closePath();
  g.stroke(); // 刻一个播放三角
  for (let k = 0; k < 120; k++) disc(g, rnd() * w, rnd() * w, rnd() ** 3 * 4, "#000"); // 印泥没沾匀
});
/** 芦苇：[x, 根在哪, 多高, 往右歪多少]。 */
const REEDS = [
  [36, 1800, 210, 34],
  [78, 1800, 260, 22],
  [112, 1830, 190, 46],
  [160, 1830, 240, 40],
  [206, 1860, 170, 56],
];
/** 甩出去的墨点：[方向, 飞到圆的几倍远, 多大, 多浓]。不往印那边溅。 */
const DROPS = (() => {
  const rnd = random(66);
  return Array.from({ length: 34 }, () => [
    rnd() * TAU,
    1.12 + rnd() ** 2 * 1.1,
    1.4 + rnd() ** 4 * 9,
    0.4 + rnd() * 0.5,
  ]).filter(([a, d]) => Math.cos(a + 2.33) > -0.45 || d < 1.25);
})();

/** 纸、山、江水、船、芦苇、鸟。 */
function back(ctx, s) {
  const { t, p, W, H } = s;
  layer(ctx, s, 1.03, () => ctx.drawImage(PAPER(), 0, 0, W, H));
  layer(ctx, s, 1 + p * 0.02, () => ctx.drawImage(FAR(), -120 + p * 26, 850));
  layer(ctx, s, 1 + p * 0.05, () => {
    ctx.drawImage(MID(), -60 - p * 34, 1010);
  });
  // 江水留白，几道淡淡的波
  ctx.lineCap = "round";
  for (let k = 0; k < 9; k++) {
    const y = 1520 + k * 17,
      x = 190 + ((k * 211) % 620) + p * (20 + k * 8);
    ctx.strokeStyle = `rgba(40,44,50,${0.1 + 0.03 * k})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 70, y - 6, x + 150, y);
    ctx.stroke();
  }
  layer(ctx, s, 1 + p * 0.06, () => {
    // 船
    ctx.save();
    ctx.translate(430 + p * 40, 1560);
    ctx.rotate(0.03 * Math.sin(t * 9));
    ctx.fillStyle = "#1c1a1c";
    ctx.beginPath();
    ctx.moveTo(-74, -6);
    ctx.quadraticCurveTo(0, 26, 82, -14);
    ctx.quadraticCurveTo(40, 22, 0, 22);
    ctx.quadraticCurveTo(-46, 20, -74, -6);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(8, 4);
    ctx.quadraticCurveTo(4, -40, 18, -46);
    ctx.quadraticCurveTo(34, -38, 30, 6);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-8, -40);
    ctx.lineTo(20, -62);
    ctx.lineTo(46, -38);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#1c1a1c";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(26, -28);
    ctx.quadraticCurveTo(80, -90, 128, -70);
    ctx.stroke();
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(128, -70);
    ctx.lineTo(130, 14);
    ctx.stroke();
    ctx.restore();
  });
  layer(ctx, s, 1 + p * 0.1, () => {
    // 近处的岸和芦苇
    ctx.drawImage(NEAR(), -60, 1420, 1300, 620);
    ctx.strokeStyle = "rgba(18,18,20,.9)";
    for (const [x, y, q, lean] of REEDS) {
      const sway = lean + 12 * Math.sin(t * 6 + x * 0.05),
        X = x + sway,
        Y = y - q;
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + sway * 0.2, y - q * 0.6, X, Y);
      ctx.stroke();
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(X, Y);
      ctx.lineTo(X + sway * 0.3, Y - 40);
      ctx.stroke();
    }
  });
  ctx.strokeStyle = "rgba(24,22,24,.85)";
  ctx.lineWidth = 4;
  for (const [x, y, k, f] of [
    [846, 508, 1, 0],
    [912, 548, 0.76, 1],
    [796, 566, 0.66, 2.4],
    [930, 474, 0.55, 4],
  ]) {
    const X = x - p * 34,
      Y = y - p * 12,
      w = Math.sin(t * 15 + f) * 9 * k;
    ctx.beginPath();
    ctx.moveTo(X - 32 * k, Y - 4 - w);
    ctx.quadraticCurveTo(X - 10 * k, Y - 13 * k, X, Y);
    ctx.quadraticCurveTo(X + 12 * k, Y - 15 * k, X + 34 * k, Y - 8 - w);
    ctx.stroke();
  }
}
/** 圆，和被它甩出去的墨点。 */
function ball(ctx, s) {
  const { p, spin, r, cx, cy } = s;
  const fly = 1 - Math.exp(-7 * p);
  for (const [a, d, w, o] of DROPS)
    disc(
      ctx,
      ...polar(cx, cy, r * (0.95 + (d - 0.95) * fly), a + spin * 0.35),
      w,
      `rgba(24,22,24,${o})`,
    );
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(spin);
  const k = r / 252;
  ctx.scale(k, k);
  ctx.drawImage(BRUSH_RING(), -SIZE / 2, -SIZE / 2);
  ctx.restore();
}
/** 一方印：不跟着镜头放大，只慢慢往下沉一点。 */
function front(ctx, s) {
  const { p, cx, cy } = s;
  const pin = 1 / s.zoom;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(pin, pin);
  ctx.translate(-cx, -cy + 14 * p);
  ctx.drawImage(SEAL(), 128, 470, 104, 104);
  ctx.restore();
}
export default { back, ball, front, orbit: [195, 40, 29] };
