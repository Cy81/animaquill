// 月亮的世界：夜空、远山，一根梅枝横过来，落着花。那个圆是满月，月海跟着圆转。
import { lerp, random } from "../../code/motion.js";
import {
  TAU,
  RADIUS,
  LEFT,
  TOP,
  BACK_WIDTH,
  BACK_HEIGHT,
  scenery,
  band,
  part,
  lay,
  put,
  push,
  world,
  radial,
  linear,
  disc,
  fillAll,
  blob,
  grain,
  fbm,
  plot,
  step,
} from "./brushes.js";

/** 月亮在云上照出来的暖光。 */
const moonGlow = (c) => blob(c, 0, 0, 470, 470, "255,226,160", 0.6, 0.36);
/** 夜空：星星和横着的云。moonlit 是画上月亮照出来的光；月亮被挪开时用没有光的那张。 */
const nightBack = (moonlit = true) =>
  scenery(moonlit ? "night" : "night-dark", (c) => {
    fillAll(
      c,
      linear(c, 0, TOP, 0, TOP + BACK_HEIGHT, [
        [0, "#03061a"],
        [0.28, "#081440"],
        [0.5, "#0f2a63"],
        [0.68, "#1f5078"],
        [1, "#071838"],
      ]),
    );
    const rnd = random(12);
    for (let i = 0; i < 120; i++) {
      const x = LEFT + rnd() * BACK_WIDTH,
        y = TOP + rnd() * 1100,
        r = 0.8 + rnd() * rnd() * 2.6;
      disc(c, x, y, r);
      c.fillStyle = `rgba(226,236,255,${0.25 + rnd() * 0.6})`;
      c.fill();
    }
    c.save();
    c.globalCompositeOperation = "screen";
    blob(c, 0, 0, 900, 900, "70,120,210", 0.42, 0.05);
    if (moonlit) moonGlow(c);
    c.restore();
    // 云：横着拉长的噪声，绕着月亮的被照成暖的。
    const mist = plot(400, 680, (i, j) => {
      const x = LEFT + i * 3,
        y = TOP + j * 3,
        d = Math.hypot(x, y),
        v = fbm(x * 0.0021 + 3, y * 0.0105 + fbm(x * 0.003, y * 0.004, 3) * 1.6, 5);
      const a =
          step(0.5, 0.78, v) *
          step(-900, -420, y) *
          step(620, 200, y) *
          (0.35 + 0.65 * step(760, 260, d)),
        warm = moonlit ? step(620, 240, d) : 0;
      return [lerp(120, 255, warm), lerp(158, 226, warm), lerp(226, 178, warm), a * 200];
    });
    c.imageSmoothingQuality = "high";
    c.drawImage(mist, LEFT, TOP, BACK_WIDTH, BACK_HEIGHT);
  });
/** 四重山，越近越黑，山脚化在雾里。 */
const ridges = () =>
  band("ridges", 385, TOP + BACK_HEIGHT, (c) => {
    const rnd = random(4);
    for (const [base, tall, wide, top, foot, seed] of [
      [560, 190, 300, "#2c6088", "#3d779c", 1],
      [690, 240, 250, "#16405f", "#2f688c", 5],
      [830, 220, 330, "#092440", "#1c4a6e", 9],
      [1010, 230, 420, "#020813", "#04101f", 14],
    ]) {
      /** 山脊在这里多高。 */
      const line = (x) => {
        let y = 0,
          a = 1,
          f = 1 / wide;
        for (let o = 0; o < 5; o++) {
          y += a * (1 - Math.abs(Math.sin(x * f + seed * 2.1 + o * 1.9)));
          a *= 0.4;
          f *= 2.13;
        }
        return base - (y - 0.7) * tall;
      };
      c.beginPath();
      c.moveTo(LEFT, TOP + BACK_HEIGHT);
      for (let x = LEFT; x <= LEFT + BACK_WIDTH; x += 4) c.lineTo(x, line(x) + (rnd() - 0.5) * 1.4);
      c.lineTo(LEFT + BACK_WIDTH, TOP + BACK_HEIGHT);
      c.closePath();
      c.fillStyle = linear(c, 0, base - tall, 0, base + 190, [
        [0, top],
        [0.42, top],
        [1, foot],
      ]);
      c.fill();
    }
  });
/** 月面：月海和环形山，跟着圆转。 */
const moonFace = () =>
  part("moon", RADIUS + 4, (c) => {
    disc(c, 0, 0, RADIUS);
    c.clip();
    // 月海：几片大的连成一弯，偏在一边，边是噪声咬出来的。转的时候一眼看得出。
    const seas = [
      [-112, -80, 60, 1],
      [-6, -128, 40, 0.8],
      [78, -98, 40, 0.95],
      [146, -34, 34, 0.75],
      [92, 26, 42, 0.9],
      [-170, 34, 34, 0.75],
      [-96, 92, 36, 0.7],
      [20, 130, 20, 0.5],
    ];
    const face = plot(2 * RADIUS, 2 * RADIUS, (i, j) => {
      const x = i - RADIUS,
        y = j - RADIUS,
        rough = fbm(x * 0.016 + 40, y * 0.016 + 12, 5),
        fine = fbm(x * 0.06 + 5, y * 0.06 + 31, 4);
      let near = 0,
        deep = 0;
      for (const [a, b, r, d] of seas) {
        const g = Math.exp(-((x - a) ** 2 + (y - b) ** 2) / (r * r * 1.5));
        near += g;
        deep += g * d;
      }
      const sea =
          step(0.52, 0.8, near * 0.78 + (rough - 0.5) * 1.5 + 0.12) *
          (deep / (near + 1e-6)) *
          (0.42 + rough * 0.4 + fine * 0.5),
        light = (fine - 0.5) * 26;
      return [
        lerp(255, 190, sea) + light,
        lerp(247, 162, sea) + light,
        lerp(222, 122, sea) + light,
        255,
      ];
    });
    c.drawImage(face, -RADIUS, -RADIUS);
    const rnd = random(61);
    for (let i = 0; i < 46; i++) {
      const a = rnd() * TAU,
        d = Math.sqrt(rnd()) * 232,
        x = Math.cos(a) * d,
        y = Math.sin(a) * d,
        r = 2 + rnd() * rnd() * 12;
      blob(c, x, y, r * 1.7, r * 1.7, "255,252,236", 0.55, 0.4);
      c.beginPath();
      c.arc(x, y, r, 0.2, 2.4);
      c.lineWidth = 1.5;
      c.strokeStyle = "rgba(150,108,56,.13)";
      c.stroke();
    }
    grain(c, 0.07, "multiply", 9);
  });
/** 月亮上的光和暗，钉住不转。 */
const moonLight = () =>
  part("moon-light", RADIUS + 4, (c) => {
    disc(c, 0, 0, RADIUS);
    c.clip();
    c.fillStyle = radial(
      c,
      0,
      0,
      90,
      RADIUS + 2,
      [
        [0, "rgba(255,250,226,.32)"],
        [0.6, "rgba(255,240,200,0)"],
        [1, "rgba(206,146,70,.5)"],
      ],
      -30,
      -40,
    );
    c.fillRect(-RADIUS, -RADIUS, 2 * RADIUS, 2 * RADIUS);
  });
/** 一根梅枝：主干从右边伸进来，横过月亮的下沿；小枝往上挑，枝上开花。 */
const branch = () =>
  band("branch", -345, 335, (c) => {
    const rnd = random(47),
      buds = [],
      extra = [];
    /** 画一根枝：沿着中线的点 [x, y, 粗细]，按粗细描出两边。 */
    const ink = (pts) => {
      /** 第 i 个点那里，垂直于枝的方向。 */
      const side = (i) => {
        const [qx, qy] = pts[Math.min(i + 1, pts.length - 1)],
          [ox, oy] = pts[Math.max(i - 1, 0)];
        return Math.atan2(qy - oy, qx - ox) + Math.PI / 2;
      };
      /** 一侧的边，q 是离中线多远，负的是另一侧。 */
      const edge = (q) => (_, i) => {
        const [x, y, w] = pts[i],
          b = side(i);
        c.lineTo(x + (Math.cos(b) * w * q) / 2, y + (Math.sin(b) * w * q) / 2);
      };
      c.fillStyle = "#070a18";
      c.beginPath();
      pts.forEach(edge(1));
      pts
        .map((_, i) => i)
        .toReversed()
        .forEach((i) => edge(-1)(0, i));
      c.closePath();
      c.fill();
      c.strokeStyle = "rgba(255,226,170,.28)";
      c.lineWidth = 2;
      c.beginPath();
      pts.forEach(edge(0.7));
      c.stroke(); // 月光擦出来的一道边
    };
    /** 从 x、y 长出一根小枝，朝 a，再分岔。梅的小枝是硬拐的。 */
    const twig = (x, y, a, thick, long, deep) => {
      const n = Math.max(4, Math.round(long / 11)),
        pts = [[x, y, thick]],
        knee = 3 + Math.floor(rnd() * 3),
        up = rnd() < 0.5 ? -1 : 1;
      for (let i = 1; i <= n; i++) {
        if (i % knee === 0) a += up * (i % (2 * knee) ? 1 : -1) * (0.2 + rnd() * 0.3);
        x += Math.cos(a) * 11;
        y += Math.sin(a) * 11;
        const w = Math.max(thick * (1 - (i / n) * 0.8), 2.2);
        pts.push([x, y, w * (0.86 + rnd() * 0.28)]);
        if (deep < 1 && i > 3 && i % knee === 1 && rnd() < 0.6)
          twig(x, y, a - up * (0.6 + rnd() * 0.4), w * 0.62, long * 0.45, deep + 1);
      }
      (deep ? extra : buds).push([x, y, 0.25 + rnd() * 0.75]);
      ink(pts);
    };
    // 主干经过的点，用平滑的曲线连起来
    const bones = [
      [680, -210],
      [610, -150],
      [500, -96],
      [420, 30],
      [300, 62],
      [196, 160],
      [64, 158],
      [-52, 226],
      [-190, 212],
      [-318, 272],
      [-402, 250],
    ];
    const spine = [];
    for (let i = 1; i < bones.length - 2; i++)
      for (let j = 0; j < 9; j++) {
        const u = j / 9,
          [p0, p1, p2, p3] = bones.slice(i - 1, i + 3);
        /** 曲线上的一点，d 是 0 就给左右，是 1 就给上下。 */
        const at = (d) =>
          0.5 *
          (2 * p1[d] +
            (p2[d] - p0[d]) * u +
            (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * u * u +
            (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * u ** 3);
        const far = (i - 1 + u) / (bones.length - 3);
        spine.push([
          at(0),
          at(1),
          lerp(58, 5, far ** 0.8) * (0.86 + rnd() * 0.26) + (j === 0 ? 5 * (1 - far) : 0),
        ]);
      }
    for (const [i, a, w, l] of [
      [16, -1.9, 17, 250],
      [25, -2.05, 15, 270],
      [31, 2.2, 12, 170],
      [38, -1.75, 10, 150],
      [50, -2.2, 7, 96],
      [12, 2.1, 15, 260],
    ])
      twig(spine[i][0], spine[i][1], a, w, l, 0);
    ink(spine);
    // 花只在枝梢，十朵以内，一种暗胭脂：是点缀，不抢月亮。
    buds.push(...extra.filter((_, i) => i % 2 === 0).slice(0, 10 - buds.length));
    for (const [x, y, q] of buds) {
      const r = 11 + q * 11,
        a0 = q * 20;
      if (q < 0.4) {
        disc(c, x, y, r * 0.7);
        c.fillStyle = "#8c1c36";
        c.fill();
        disc(c, x - 2, y - 3, r * 0.24);
        c.fillStyle = "#e0808e";
        c.fill();
        continue;
      }
      for (let i = 0; i < 5; i++) {
        const a = a0 + (i / 5) * TAU,
          px = x + Math.cos(a) * r * 0.6,
          py = y + Math.sin(a) * r * 0.6;
        disc(c, px, py, r * 0.55);
        c.fillStyle = radial(c, px, py, 0, r * 0.55, [
          [0, "#a3223f"],
          [0.7, "#8c1c36"],
          [1, "#6e1229"],
        ]);
        c.fill();
      }
      disc(c, x, y, r * 0.24);
      c.fillStyle = "#f0c878";
      c.fill();
    }
  });
/** 背景：夜空。 */
function back(c, s) {
  lay(c, nightBack(!s.moved), push(s.p, 0.02));
}
/** 月亮。被挪开时，它照在云上的光也跟着走。 */
function ball(c, s, k) {
  if (s.moved) {
    c.save();
    c.globalCompositeOperation = "screen";
    moonGlow(c);
    c.restore();
  }
  put(c, moonFace(), 0, 0, k, s.spin);
  put(c, moonLight(), 0, 0, k);
}
/** 挡在月亮前面的：远山、梅枝和落花。 */
function front(c, s) {
  lay(c, ridges(), push(s.p, 0.06), 10 - s.p * 14, 0);
  lay(c, branch(), push(s.p, 0.12), 60, 90);
  // 落花：顺着风走，只在月亮下方飘，不脏了那个圆。
  for (let i = 0; i < 9; i++) {
    const q = (i * 0.618) % 1,
      x = 420 - ((i * 331) % 880) - s.p * (50 + q * 50),
      y = 280 + ((i * 197) % 420) + s.p * (26 + q * 30),
      a = i * 2 + s.t * 5,
      w = 9 + q * 8;
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.beginPath();
    c.moveTo(0, -w);
    c.bezierCurveTo(w, -w, w * 0.8, w * 0.6, 0, w);
    c.bezierCurveTo(-w * 0.8, w * 0.6, -w, -w, 0, -w);
    c.fillStyle = q < 0.5 ? "#c0405a" : "#9c2440";
    c.fill();
    c.restore();
  }
}

export const moon = world([nightBack, ridges, moonFace, moonLight, branch], {
  back,
  ball,
  front,
});
