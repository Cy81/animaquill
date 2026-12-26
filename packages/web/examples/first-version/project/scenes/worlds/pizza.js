// 披萨的世界：红白格子的桌布上刚出炉的一张披萨，一片正被提起来。那个圆是披萨，跟着圆转。
import { clamp, lerp, random } from "../../code/motion.js";
import {
  TAU,
  RADIUS,
  keep,
  scenery,
  part,
  lay,
  put,
  push,
  world,
  radial,
  linear,
  disc,
  ring,
  fillAll,
  blob,
  discShadow,
  grain,
  lattice,
} from "./brushes.js";

/** 一片罗勒叶，尖朝上，长 size。 */
function basil(c, x, y, size, angle, tone = 0) {
  c.save();
  c.translate(x, y);
  c.scale(size / 100, size / 100);
  blob(c, 9, 14, 66, 62, "70,0,4", 0.5, 0.3); // 影子不跟着叶子转，总落在右下
  c.rotate(angle);
  /** 叶子的外形。 */
  const leaf = () => {
    c.beginPath();
    c.moveTo(0, 50);
    c.bezierCurveTo(-46, 26, -38, -28, 0, -54);
    c.bezierCurveTo(38, -28, 46, 26, 0, 50);
  };
  leaf();
  c.fillStyle = linear(c, -36, -20, 36, 20, [
    [0, `hsl(${112 + tone} 52% 44%)`],
    [0.49, `hsl(${116 + tone} 56% 30%)`],
    [0.51, `hsl(${116 + tone} 60% 23%)`],
    [1, `hsl(${120 + tone} 56% 34%)`],
  ]);
  c.fill();
  c.save();
  leaf();
  c.clip();
  c.rotate(-angle);
  blob(c, -14, -16, 34, 24, "226,255,170", 0.55);
  c.restore(); // 叶面鼓起来的光，总在左上
  c.strokeStyle = "rgba(206,240,160,.25)";
  c.lineWidth = 2.4;
  c.beginPath();
  c.moveTo(0, 50);
  c.lineTo(0, -44);
  c.stroke();
  c.lineWidth = 1.2;
  c.beginPath();
  for (const v of [-22, 0, 20]) {
    c.moveTo(0, v + 10);
    c.quadraticCurveTo(14, v, 24, v - 8);
    c.moveTo(0, v + 10);
    c.quadraticCurveTo(-14, v, -24, v - 8);
  }
  c.stroke();
  c.restore();
}
/** 一颗番茄，半径 r，蒂朝 angle。 */
function tomato(c, x, y, r, angle) {
  c.save();
  c.translate(x, y);
  discShadow(c, r * 0.2, r * 0.3, r * 0.98, r * 0.3, "80,0,0", 0.6);
  disc(c, 0, 0, r);
  c.fillStyle = radial(
    c,
    0,
    0,
    r * 0.1,
    r * 1.05,
    [
      [0, "#ff7a55"],
      [0.45, "#e8261c"],
      [0.85, "#a80d10"],
      [1, "#7c070c"],
    ],
    -r * 0.3,
    -r * 0.34,
  );
  c.fill();
  // 蒂：几片长短不一、往外卷的萼，压着一点影子，中间凹下去连着梗。
  blob(c, 0, 0, r * 0.5, r * 0.5, "96,4,6", 0.55, 0.1);
  for (const [ox, oy, shadow] of [
    [r * 0.05, r * 0.08, true],
    [0, 0, false],
  ]) {
    c.save();
    c.translate(ox, oy);
    c.rotate(angle);
    for (let i = 0; i < 6; i++) {
      const long = r * (0.4 + 0.2 * lattice[i * 7 + 3]),
        bend = r * (0.05 + 0.13 * lattice[i * 5 + 11]);
      c.rotate(TAU / 6);
      c.beginPath();
      c.moveTo(-r * 0.08, 0);
      c.quadraticCurveTo(-r * 0.12, -long * 0.5, bend, -long);
      c.quadraticCurveTo(r * 0.12 + bend * 0.3, -long * 0.45, r * 0.08, 0);
      c.fillStyle = shadow
        ? "rgba(90,2,6,.5)"
        : linear(c, -r * 0.1, 0, r * 0.12, -r * 0.05, [
            [0, "#6fb044"],
            [0.5, "#3c7f2a"],
            [1, "#24561c"],
          ]);
      c.fill();
    }
    c.restore();
  }
  disc(c, 0, 0, r * 0.1);
  c.fillStyle = radial(c, 0, 0, 0, r * 0.1, [
    [0, "#c9d49a"],
    [0.45, "#7c9a52"],
    [1, "#24481a"],
  ]);
  c.fill();
  blob(c, -r * 0.42, -r * 0.46, r * 0.3, r * 0.2, "255,255,255", 0.9);
  c.restore();
}
/** 红白格子的桌布，有布纹和几道软褶子。 */
const clothBack = () =>
  scenery("cloth", (c) => {
    fillAll(c, "#fff8ee");
    c.save();
    c.rotate(-0.24);
    const cell = 118;
    c.fillStyle = "rgba(214,8,22,.7)";
    for (let i = -16; i < 16; i += 2) {
      c.fillRect((i - 0.5) * cell, -1700, cell, 3400);
      c.fillRect(-1700, (i - 0.5) * cell, 3400, cell);
    }
    // 布纹：细细的经纬。
    const weave = keep("weave", 8, 8, (g) => {
      g.fillStyle = "rgba(90,0,0,.10)";
      g.fillRect(0, 0, 4, 4);
      g.fillRect(4, 4, 4, 4);
      g.fillStyle = "rgba(255,255,255,.22)";
      g.fillRect(4, 0, 4, 1);
      g.fillRect(0, 4, 4, 1);
    });
    c.fillStyle = c.createPattern(weave, "repeat");
    c.fillRect(-1700, -1700, 3400, 3400);
    c.restore();
    // 几道软的褶子。
    c.save();
    c.filter = "blur(26px)";
    for (const [x0, y0, x1, y1, w] of [
      [-700, -520, 700, -760, 46],
      [-700, 860, 700, 520, 54],
      [-640, 300, -260, 1200, 36],
    ]) {
      c.lineWidth = w;
      c.strokeStyle = "rgba(110,0,10,.26)";
      c.beginPath();
      c.moveTo(x0, y0 + 26);
      c.quadraticCurveTo(0, (y0 + y1) / 2 + 80, x1, y1 + 26);
      c.stroke();
      c.strokeStyle = "rgba(255,255,255,.24)";
      c.beginPath();
      c.moveTo(x0, y0 - 22);
      c.quadraticCurveTo(0, (y0 + y1) / 2 + 32, x1, y1 - 22);
      c.stroke();
    }
    c.restore();
    fillAll(
      c,
      linear(c, -500, -900, 500, 1100, [
        [0, "rgba(255,250,230,.3)"],
        [0.5, "rgba(255,240,220,0)"],
        [1, "rgba(120,0,10,.28)"],
      ]),
    );
    grain(c, 0.09);
  });
/** 桌布上散着的东西：[画法, x, y, 大小, 角度]。各自往外滚一点，像是披萨刚落桌震开的。 */
const GARNISH = [
  [tomato, -150, 590, 84, 1.3],
  [tomato, 398, -500, 118, 2],
  [basil, 40, 820, 160, 2.1],
  [basil, 372, 400, 150, 0.7],
  [basil, -392, -392, 170, -2.2, 4],
];
/** 桌布上的第 i 样，画好留着。 */
const scrap = (i) => {
  const [draw, , , size, angle, tone] = GARNISH[i];
  return part(`scrap${i}`, size * (draw === tomato ? 1.55 : 0.8), (c) =>
    draw(c, 0, 0, size, angle, tone),
  );
}; // 角度画在里面，影子才总落在右下
/** 离镜头最近的两样，虚的，跑得也最快：[画法, x, y, 大小, 角度, 色调]。 */
const CLOSEUP = [
  [tomato, -440, 640, 205, 0.4],
  [basil, 372, -672, 400, -0.9, 6],
];
/** 离镜头最近的第 i 样，糊好留着。 */
const blurred = (i) => {
  const [draw, , , size, angle, tone] = CLOSEUP[i],
    half = size * (draw === tomato ? 1.6 : 0.85) + 24;
  return part(`near${i}`, half, (c) => {
    c.filter = "blur(8px)";
    c.drawImage(
      part(`near-sharp${i}`, half, (g) => draw(g, 0, 0, size, angle, tone)),
      -half,
      -half,
      2 * half,
      2 * half,
    );
  });
};
/** 整张披萨：饼边、芝士、香肠片、橄榄、罗勒，切成八块。 */
const wholePizza = () =>
  part("pizza", RADIUS + 4, (c) => {
    const rnd = random(77);
    /** 一个不太圆的圆的路径，边上起伏 wob。 */
    const blobby = (x, y, r, wob, n = 26, phase = rnd() * 9) => {
      c.beginPath();
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * TAU,
          q = r * (1 + wob * (Math.sin(a * 3 + phase) * 0.5 + Math.sin(a * 5 + phase * 2) * 0.35));
        c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
      }
      c.closePath();
    };
    // 饼边：外圈正圆，鼓起来，烤出焦泡。
    disc(c, 0, 0, RADIUS);
    c.save();
    c.clip();
    c.fillStyle = radial(c, 0, 0, 186, RADIUS, [
      [0, "#8a3f0c"],
      [0.12, "#d98a34"],
      [0.45, "#f7c670"],
      [0.72, "#e39a42"],
      [0.92, "#a9581a"],
      [1, "#6f330b"],
    ]);
    c.fillRect(-RADIUS, -RADIUS, 2 * RADIUS, 2 * RADIUS);
    for (let i = 0; i < 120; i++) {
      const a = rnd() * TAU,
        d = 206 + rnd() * 38,
        r = 5 + rnd() * 15,
        dark = rnd() < 0.36;
      c.save();
      c.translate(Math.cos(a) * d, Math.sin(a) * d);
      c.rotate(a);
      blob(c, 0, 0, r * 1.2, r * 1.5, dark ? "64,24,4" : "255,222,150", dark ? 0.75 : 0.42, 0.2);
      c.restore();
    }
    c.restore();
    blobby(0, 0, 202, 0.022, 90);
    c.fillStyle = "#a81f0a";
    c.fill();
    blobby(0, 0, 194, 0.02, 90, 2);
    c.fillStyle = radial(c, 0, 0, 20, 196, [
      [0, "#ffdc78"],
      [0.7, "#ffd05a"],
      [1, "#f5a534"],
    ]);
    c.fill();
    c.save();
    c.clip();
    for (let i = 0; i < 150; i++) {
      const a = rnd() * TAU,
        d = Math.sqrt(rnd()) * 190,
        kind = rnd();
      blob(
        c,
        Math.cos(a) * d,
        Math.sin(a) * d,
        10 + rnd() * 30,
        8 + rnd() * 22,
        kind < 0.62 ? "255,244,196" : kind < 0.88 ? "248,156,44" : "206,84,18",
        0.6,
        0.15,
      );
    }
    c.restore();
    // 香肠片：外圈八片、里圈三片、正中一片。
    const slices = [
      ...Array.from({ length: 8 }, (_, i) => [
        (i / 8) * TAU + 0.39 + (rnd() - 0.5) * 0.08,
        140 + (rnd() - 0.5) * 12,
      ]),
      ...Array.from({ length: 4 }, (_, i) => [(i / 4) * TAU + 0.1, 62 + (rnd() - 0.5) * 8]),
    ];
    for (const [a, d] of slices) {
      const x = Math.cos(a) * d,
        y = Math.sin(a) * d,
        r = 35 + rnd() * 4;
      blob(c, x + 4, y + 7, r * 1.35, r * 1.35, "120,30,0", 0.75, 0.55);
      blobby(x, y, r, 0.03);
      c.fillStyle = radial(c, x, y, 0, r, [
        [0, "#d63a1c"],
        [0.6, "#c42a16"],
        [0.84, "#9c170e"],
        [0.93, "#d9502c"],
        [1, "#650d08"],
      ]);
      c.fill();
      for (let i = 0; i < 16; i++) {
        const b = rnd() * TAU,
          q = Math.sqrt(rnd()) * r * 0.76;
        disc(c, x + Math.cos(b) * q, y + Math.sin(b) * q, 1.2 + rnd() * 2.6);
        c.fillStyle = rnd() < 0.6 ? "rgba(255,170,120,.6)" : "rgba(90,6,4,.55)";
        c.fill();
      }
    }
    for (const [a, d, r] of [
      [0.02, 118, 15],
      [1.62, 126, 14],
      [3.2, 122, 15],
      [4.75, 116, 14],
      [2.4, 92, 13],
      [5.6, 88, 13],
    ]) {
      // 黑橄榄
      const x = Math.cos(a) * d,
        y = Math.sin(a) * d;
      disc(c, x + 2, y + 4, r);
      c.fillStyle = "rgba(110,30,0,.55)";
      c.fill();
      ring(c, r, r * 0.42, x, y);
      c.fillStyle = "#231a26";
      c.fill();
      c.beginPath();
      c.arc(x, y, r * 0.74, 3.4, 4.7);
      c.lineWidth = 2.4;
      c.strokeStyle = "rgba(255,255,255,.65)";
      c.stroke();
    }
    // 八刀切开。
    for (let i = 0; i < 4; i++) {
      c.save();
      c.rotate((i / 4) * Math.PI);
      c.fillStyle = "rgba(96,28,2,.75)";
      c.fillRect(-RADIUS + 3, -2.2, 2 * RADIUS - 6, 4.4);
      c.fillStyle = "rgba(255,236,180,.6)";
      c.fillRect(-RADIUS + 8, 2.2, 2 * RADIUS - 16, 1.8);
      c.restore();
    }
    basil(c, -10, -100, 74, 0.5);
    basil(c, 96, 44, 78, 2.3);
    basil(c, -92, 58, 76, -1.9);
  });
/** 披萨上的光和暗，钉住不转。 */
const pizzaLight = () =>
  part("pizza-light", RADIUS + 4, (c) => {
    disc(c, 0, 0, RADIUS);
    c.clip();
    c.fillStyle = linear(c, -190, -200, 190, 210, [
      [0, "rgba(255,250,220,.34)"],
      [0.45, "rgba(255,240,200,0)"],
      [1, "rgba(90,10,0,.42)"],
    ]);
    c.fillRect(-RADIUS, -RADIUS, 2 * RADIUS, 2 * RADIUS);
    c.fillStyle = radial(c, 0, 0, 196, RADIUS, [
      [0, "rgba(60,10,0,0)"],
      [0.9, "rgba(60,10,0,.1)"],
      [1, "rgba(60,10,0,.45)"],
    ]);
    c.fillRect(-RADIUS, -RADIUS, 2 * RADIUS, 2 * RADIUS);
  });
/** 被提起来的那一片：披萨身上从第一个角度到第二个角度的一角。 */
const CUT = [Math.PI / 2, Math.PI * 0.75];
/** 那一片往哪个方向拉出去：两条刀口的正中间。 */
const PULL_ANGLE = (CUT[0] + CUT[1]) / 2;
/** 那一片的外形，往外放 grow。 */
const wedge = (c, grow = 0) => {
  c.beginPath();
  const x = Math.cos(PULL_ANGLE) * -grow,
    y = Math.sin(PULL_ANGLE) * -grow;
  c.moveTo(x, y);
  c.arc(0, 0, RADIUS + 3, CUT[0] - grow / 200, CUT[1] + grow / 200);
  c.closePath();
};
/** 刀口：饼的断面是黄的饼心，芝士从上面挂下来，长短不一。side 是往哪一边挂。 */
function crumb(c, angle, side, seed, thick = 1) {
  const rnd = random(seed);
  c.save();
  c.rotate(angle);
  c.scale(1, side * thick);
  c.beginPath();
  c.moveTo(4, -1);
  c.lineTo(RADIUS - 6, -1);
  c.quadraticCurveTo(RADIUS + 1, 6, RADIUS - 8, 13);
  c.lineTo(12, 13);
  c.closePath();
  c.fillStyle = linear(c, 0, 0, 0, 14, [
    [0, "#ffdf9c"],
    [0.45, "#e9a953"],
    [1, "#8f4a12"],
  ]);
  c.fill();
  c.fillStyle = "rgba(150,28,8,.85)";
  c.fillRect(16, -1, RADIUS - 66, 3.5);
  c.beginPath();
  c.moveTo(6, -4);
  for (let x = 6; x < RADIUS - 52;) {
    const w = 9 + rnd() * 17,
      h = 5 + rnd() ** 2 * 17;
    c.bezierCurveTo(x + w * 0.1, h, x + w * 0.9, h, x + w, 1.5);
    x += w;
  }
  c.lineTo(RADIUS - 50, -4);
  c.closePath();
  c.fillStyle = linear(c, 0, -4, 0, 16, [
    [0, "#ffe27e"],
    [0.6, "#ffcb4e"],
    [1, "#f2a02c"],
  ]);
  c.fill();
  c.restore();
}
/** 缺了一角的披萨。 */
const rest = () =>
  part("pizza-rest", RADIUS + 4, (c) => {
    put(c, wholePizza());
    c.save();
    c.globalCompositeOperation = "destination-out";
    wedge(c);
    c.fill();
    c.restore();
    crumb(c, CUT[0], 1, 5);
    crumb(c, CUT[1], -1, 9);
  });
/** 提起来的那一片，正面。 */
const slice = () =>
  part("pizza-slice", RADIUS + 24, (c) => {
    crumb(c, CUT[0], -1, 12, 0.6);
    crumb(c, CUT[1], 1, 15, 0.6);
    c.save();
    wedge(c);
    c.clip();
    put(c, wholePizza());
    c.restore();
  });
/** 那一片的侧面：一层层叠起来，看得出饼有多厚。 */
const sliceSide = () =>
  part("pizza-side", RADIUS + 24, (c) => {
    wedge(c, 2);
    c.lineJoin = "round";
    c.lineWidth = 10;
    c.fillStyle = c.strokeStyle = "#b4651f";
    c.fill();
    c.stroke();
  });
/** 那一片落下来的影子，糊好的。 */
const sliceShade = () =>
  part("pizza-shade", RADIUS + 90, (c) => {
    c.filter = "blur(24px)";
    wedge(c);
    c.fillStyle = "rgb(60,4,2)";
    c.fill();
  });
/** 一缕热气，糊好的。 */
const steam = () =>
  part("steam", 260, (c) => {
    c.filter = "blur(17px)";
    c.lineCap = "round";
    for (const [w, a] of [
      [54, 0.35],
      [24, 0.6],
    ]) {
      c.lineWidth = w;
      c.strokeStyle = `rgba(255,252,244,${a})`;
      c.beginPath();
      c.moveTo(0, 190);
      c.bezierCurveTo(-90, 90, 90, 10, 0, -80);
      c.bezierCurveTo(-46, -130, -10, -160, 16, -190);
      c.stroke();
    }
  });
/**
 * 芝士：五股，粗细不一。每一股有两条边，一条边从披萨刀口上的一点连到片上的一点：[哪条刀口, 披萨上离中心多远, 片上离尖多远]。
 * 后面是腰多细、腰在哪儿、往下垂多少、往旁边弯多少。第一股的两条边在两条刀口上，就是尖底下那一大片薄膜。
 */
const STRANDS = [
  [[0, 78, 84], [1, 64, 78], 25, 0.52, 20, 0],
  [[0, 172, 168], [0, 192, 186], 7, 0.42, 58, 16],
  [[1, 122, 116], [1, 190, 180], 17, 0.56, 44, -20],
  [[1, 72, 84], [1, 100, 108], 7.5, 0.4, 34, -6],
  [[0, 90, 92], [0, 150, 142], 14, 0.6, 36, 14],
];
/**
 * 一股拉开的芝士：根上宽、贴着刀口，中间收成腰，整股弯成一道弧。
 * p0、p1 是一条边的两头，q0、q1 是另一条边的两头；film 是连到尖底下的薄膜；thin 是腰多细，waist 是腰在哪儿，bx、by 是往哪边弯。
 */
function strand(c, p0, p1, q0, q1, film, thin, waist, bx, by) {
  /** 两点之间，走到 k 的地方。 */
  const mid = (a, b, k = 0.5) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
  // 中线的两头，和中线多长
  const start = mid(p0, q0),
    finish = mid(p1, q1),
    long = Math.hypot(finish[0] - start[0], finish[1] - start[1]) || 1;
  // 中线的方向、垂直的方向、腰在中线上的位置、弯过去以后腰的位置
  const along = [(finish[0] - start[0]) / long, (finish[1] - start[1]) / long],
    across = [-along[1], along[0]],
    hub = mid(start, finish, waist),
    bent = [hub[0] + bx, hub[1] + by];
  const facing = Math.sign((p0[0] - q0[0]) * across[0] + (p0[1] - q0[1]) * across[1]) || 1; // p 在中线的哪一边
  /** 整股的外形：wide 是占整股多宽，shift 是腰往左上挪多少，end 是两头收多少。 */
  const body = (wide, shift = 0, end = 1) => {
    /** 一条边，从 a 到 b；homeward 是倒着走回来。 */
    const edge = (a, b, side, homeward) => {
      const w = (side * facing * thin * wide) / 2 + shift,
        x = bent[0] + across[0] * w,
        y = bent[1] + across[1] * w,
        r0 = long * waist * 0.62,
        r1 = long * (1 - waist) * 0.62;
      const [s, e] = [mid(start, a, wide * end), mid(finish, b, wide * end)];
      if (homeward) {
        c.lineTo(e[0], e[1]);
        c.quadraticCurveTo(x + along[0] * r1, y + along[1] * r1, x, y);
        c.quadraticCurveTo(x - along[0] * r0, y - along[1] * r0, s[0], s[1]);
      } else {
        c.moveTo(s[0], s[1]);
        c.quadraticCurveTo(x - along[0] * r0, y - along[1] * r0, x, y);
        c.quadraticCurveTo(x + along[0] * r1, y + along[1] * r1, e[0], e[1]);
      }
    };
    c.beginPath();
    edge(p0, p1, 1, false);
    edge(q0, q1, -1, true);
    if (film) c.lineTo(0, 0);
    c.closePath();
  };
  const up = across[0] * -0.5 + across[1] * -0.86; // 光从左上来
  c.save();
  c.lineJoin = "round";
  c.save();
  c.translate(5, 11);
  body(1);
  c.fillStyle = "rgba(80,14,0,.34)";
  c.fill();
  c.restore();
  body(1);
  c.lineWidth = 3.5;
  c.strokeStyle = linear(c, start[0], start[1], finish[0], finish[1], [
    [0, "rgba(220,147,48,0)"],
    [0.12, "rgba(220,147,48,.15)"],
    [0.34, "rgba(220,147,48,1)"],
    [1, "rgba(220,147,48,1)"],
  ]);
  c.stroke(); // 根上不描边，和饼面化在一起
  c.fillStyle = linear(c, start[0], start[1], finish[0], finish[1], [
    [0, "#ffd468"],
    [0.22, "#ffe493"],
    [waist, "#fff0bd"],
    [0.8, "#ffe493"],
    [1, "#ffcf62"],
  ]);
  c.fill();
  body(0.62, up * thin * 0.1);
  c.fillStyle = "rgba(255,246,208,.6)";
  c.fill();
  body(0.2, up * thin * 0.2, 0.7);
  c.fillStyle = "rgba(255,255,250,.95)";
  c.fill();
  c.restore();
}
/** 背景：桌布，和散在上面、往外滚的番茄和罗勒。 */
function back(c, s) {
  lay(c, clothBack(), push(s.p, 0.07));
  const near = push(s.p, 0.17),
    roll = 1 - Math.exp(-5 * s.p);
  GARNISH.forEach(([, x, y], i) =>
    put(c, scrap(i), x * near, y * near, 1 + roll * 0.05, roll * (i % 2 ? 0.2 : -0.2)),
  );
}
/** 披萨和它的影子：一片被提起来，朝镜头拉近，芝士一根一根拉长，热气从底下冒出来。s.between 画的东西夹在披萨和提起来的那片中间。 */
function ball(c, s, k) {
  const dt = Math.max(s.t - s.from, 0);
  c.save();
  c.scale(k, k);
  c.globalCompositeOperation = "multiply";
  discShadow(c, 36, 62, 256, 70, "70,0,8", 0.92);
  c.globalCompositeOperation = "source-over";
  put(c, rest(), 0, 0, 1, s.spin);
  put(c, pizzaLight());
  s.between?.();
  // 先猛地一扯，然后一直往外拉，没停过
  const pull = 26 + 118 * (1 - Math.exp(-13 * dt)) + 150 * dt,
    lift = clamp(pull / 190, 0, 1.2),
    big = 1 + 0.2 * lift,
    way = s.spin + PULL_ANGLE,
    ux = Math.cos(way),
    uy = Math.sin(way);
  const lag = -0.1 * lift,
    turn = s.spin + lag; // 提起来的那片比披萨转得慢半拍
  /** 披萨上的一点：离中心 d，在 angle 那个方向。 */
  const from = (d, angle) => [d * Math.cos(s.spin + angle), d * Math.sin(s.spin + angle)];
  /** 提起来的那片上的一点：离尖 d。 */
  const to = (d, angle) => [
    ux * pull + big * d * Math.cos(turn + angle),
    uy * pull + big * d * Math.sin(turn + angle),
  ];
  put(
    c,
    sliceShade(),
    ux * pull * 0.8 + 30 + 34 * lift,
    uy * pull * 0.8 + 44 + 52 * lift,
    big,
    turn,
    0.72,
  );
  // 丝在片的底下：近披萨那头接在刀口上，另一头跟着片走
  const slim = 1 / (0.55 + 1.1 * lift); // 拉得越长越细，也越往下垂
  for (const [[s0, a0, b0], [s1, a1, b1], thin, waist, sag, bow] of STRANDS) {
    const drop = lift ** 1.4;
    strand(
      c,
      from(a0, CUT[s0]),
      to(b0, CUT[s0]),
      from(a1, CUT[s1]),
      to(b1, CUT[s1]),
      s0 !== s1,
      thin * slim,
      waist,
      -uy * bow * drop,
      ux * bow * drop + sag * drop,
    );
  }
  for (let y = 13; y > 0; y -= 3)
    put(c, sliceSide(), ux * pull + y * 0.35, uy * pull + y, big, turn);
  put(c, slice(), ux * pull, uy * pull, big, turn);
  // 热气往上走，越走越散
  c.save();
  c.globalCompositeOperation = "screen";
  for (const [x, delay, size, bend] of [
    [-70, 0, 1, 1],
    [66, 0.09, 0.8, -1],
    [4, 0.2, 1.1, 1],
  ]) {
    const q = ((dt + 0.16 + delay) / 0.5) % 1;
    c.save();
    c.translate(x * (1 + q * 0.5), 60 - 340 * q);
    c.scale(bend * size * (0.8 + q * 0.7), size * (0.8 + q * 0.5));
    c.globalAlpha = 0.5 * Math.sin(Math.PI * q);
    put(c, steam());
    c.restore();
  }
  c.restore();
  c.restore();
}
/** 离镜头最近的番茄和罗勒，虚的，挡在最前面。 */
function front(c, s) {
  const close = push(s.p, 0.26);
  CLOSEUP.forEach(([, x, y], i) => put(c, blurred(i), x * close, y * close, close));
}

export const pizza = world(
  [
    clothBack,
    wholePizza,
    pizzaLight,
    rest,
    slice,
    sliceSide,
    sliceShade,
    steam,
    ...GARNISH.map((_, i) => () => scrap(i)),
    ...CLOSEUP.map((_, i) => () => blurred(i)),
  ],
  { back, ball, front },
);
