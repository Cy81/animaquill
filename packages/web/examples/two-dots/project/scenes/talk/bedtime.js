// 睡前故事：小孩拿蜡笔画的。夜里，只有一盏小灯；小恐龙把被子拉到鼻子上，睡着，灯灭；黑里有一只眼睛又偷偷睁开。
// 蜡笔的画法是：一条线画两遍、每次都歪一点，再用纸的颗粒擦出白点。
// 一秒重画 10 次，东西也一格一格动，像一张张翻着的画；同一格只画一次，记着。
import { lerp, noise, random, seg, spring } from "../../code/motion.js";
import { isLive, PARTS, put } from "./parts.js";

const RATE = 10;
const BED = { pull: 0.35, shut: 0.85, off: 1.15, peek: 1.55, again: 2.05 };
const layer = Object.assign(document.createElement("canvas"), { width: 1080, height: 1920 }),
  c = layer.getContext("2d");
let shown = "",
  wobble = 0;
const grain = (() => {
  const g = Object.assign(document.createElement("canvas"), { width: 320, height: 320 }),
    q = g.getContext("2d"),
    r = random(5);
  for (let i = 0; i < 9000; i++) {
    q.fillStyle = `rgb(0 0 0 / ${0.25 + 0.6 * r()})`;
    const s = 1 + 2.2 * r() * r();
    q.fillRect(r() * 320, r() * 320, s * 1.5, s);
  }
  return g;
})();
/** 一条抖着的线。 */
function line(points, color, wide = 13, { close = false, rough = 1, seed = 1 } = {}) {
  c.strokeStyle = color;
  c.lineCap = c.lineJoin = "round";
  for (const [k, w, a] of [
    [0, 1, 0.92],
    [1, 0.42, 0.8],
  ]) {
    c.globalAlpha = a;
    c.lineWidth = wide * w;
    c.beginPath();
    points.forEach(([x, y], i) => {
      const s = seed * 17 + wobble * 5.3 + k * 2.1,
        px = x + noise(i * 0.31 + s, 1) * 5 * rough + (k ? noise(i * 0.7 + s, 3) * wide * 0.5 : 0),
        py = y + noise(i * 0.31 + s, 2) * 5 * rough + (k ? noise(i * 0.7 + s, 4) * wide * 0.5 : 0);
      if (i) c.lineTo(px, py);
      else c.moveTo(px, py);
    });
    if (close) c.closePath();
    c.stroke();
  }
  c.globalAlpha = 1;
}
/** 来回涂，留着缝。 */
function scribble(
  path,
  [left, top, right, bottom],
  color,
  { gap = 15, wide = 15, lean = 0.5, seed = 1, alpha = 0.9 } = {},
) {
  c.save();
  if (path) c.clip(path);
  c.strokeStyle = color;
  c.lineWidth = wide;
  c.lineCap = c.lineJoin = "round";
  c.globalAlpha = alpha;
  c.beginPath();
  const high = bottom - top;
  let i = 0;
  for (let x = left - Math.abs(high * lean); x < right + Math.abs(high * lean); x += gap, i++) {
    const j = noise(i * 0.9 + seed * 9 + wobble * 3.7, 6) * gap * 0.7,
      a = [x + j, bottom + 6],
      b = [x + high * lean + j, top - 6],
      [p, q] = i % 2 ? [b, a] : [a, b];
    if (i) c.lineTo(...p);
    else c.moveTo(...p);
    c.lineTo(...q);
  }
  c.stroke();
  c.restore();
}
const loop = (x, y, rx, ry = rx, n = 30) =>
  Array.from({ length: n }, (_, i) => [
    x + Math.cos((i / n) * 6.2832) * rx,
    y + Math.sin((i / n) * 6.2832) * ry,
  ]);
const toPath = (points) => {
  const p = new Path2D();
  points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  p.closePath();
  return p;
};
const box = (points) => [
  Math.min(...points.map((p) => p[0])),
  Math.min(...points.map((p) => p[1])),
  Math.max(...points.map((p) => p[0])),
  Math.max(...points.map((p) => p[1])),
];
/** 先平涂一层浅的，再拿蜡笔来回涂，再描边。 */
function shapeOf(
  points,
  flat,
  wax,
  edge,
  { gap = 14, wide = 14, lean = 0.5, seed = 1, ink = 13 } = {},
) {
  const p = toPath(points);
  c.fillStyle = flat;
  c.fill(p);
  scribble(p, box(points), wax, { gap, wide, lean, seed });
  if (edge) line(points, edge, ink, { close: true, seed: seed + 30 });
}
const rect = (x, y, w, h, n = 6) => {
  const out = [];
  for (const [ax, ay, bx, by] of [
    [x, y, x + w, y],
    [x + w, y, x + w, y + h],
    [x + w, y + h, x, y + h],
    [x, y + h, x, y],
  ])
    for (let i = 0; i < n; i++) out.push([lerp(ax, bx, i / n), lerp(ay, by, i / n)]);
  return out;
};

function windowAt() {
  shapeOf(rect(96, 190, 360, 400), "#2b3a8c", "#3f55c4", null, { gap: 17, wide: 15, seed: 2 });
  // 月亮有脸
  const [mx, my] = [286, 372],
    moon = [
      ...Array.from({ length: 18 }, (_, i) => [
        mx + Math.cos(-1.9 + i * 0.262) * -108,
        my + Math.sin(-1.9 + i * 0.262) * 108,
      ]),
      ...Array.from({ length: 14 }, (_, i) => [
        mx - 14 + Math.cos(2.35 - i * 0.262) * -76 + 46,
        my + Math.sin(2.35 - i * 0.262) * 86,
      ]),
    ];
  shapeOf(moon, "#fff0a8", "#ffd84a", "#e8a92a", { gap: 12, wide: 12, seed: 5, ink: 10 });
  line(
    [
      [mx - 76, my - 22],
      [mx - 64, my - 32],
      [mx - 52, my - 22],
    ],
    "#8a5a10",
    8,
    { rough: 0.4, seed: 71 },
  );
  line(
    [
      [mx - 80, my + 24],
      [mx - 62, my + 40],
      [mx - 40, my + 34],
    ],
    "#8a5a10",
    8,
    { rough: 0.4, seed: 72 },
  );
  for (const [x, y, s] of [
    [380, 250, 20],
    [400, 480, 15],
    [140, 530, 13],
    [150, 240, 12],
  ]) {
    const k = s * (1.25 + 0.25 * Math.sin(wobble * 1.3 + x));
    line(
      [
        [x - k, y],
        [x + k, y],
      ],
      "#fff3b0",
      8,
      { rough: 0.3, seed: x },
    );
    line(
      [
        [x, y - k],
        [x, y + k],
      ],
      "#fff3b0",
      8,
      { rough: 0.3, seed: y },
    );
  }
  for (const [a, b] of [
    [
      [276, 190],
      [276, 590],
    ],
    [
      [96, 392],
      [456, 392],
    ],
  ])
    line([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], b], "#c98a4b", 20, { seed: a[0] });
  line(rect(96, 190, 360, 400), "#a9672b", 28, { close: true, seed: 3 });
}
const LAMP = [842, 610];
function lamp(on) {
  const swing = 6 * Math.sin(wobble * 0.7),
    [x, y] = [LAMP[0] + swing, LAMP[1]];
  line(
    [
      [LAMP[0], -20],
      [LAMP[0] + swing * 0.5, y * 0.4],
      [x, y - 120],
    ],
    "#8a5a34",
    11,
    { seed: 60 },
  );
  if (on) {
    // 一圈暖光，短短几道
    for (let i = 0; i < 7; i++) {
      const a = 0.4 + (i / 6) * 2.34,
        r = i % 2 ? 210 : 180;
      line(
        [
          [x + Math.cos(a) * 128, y + Math.sin(a) * 118],
          [x + Math.cos(a) * r, y + Math.sin(a) * r],
        ],
        "#ffc23c",
        15,
        { seed: 61 + i },
      );
    }
    shapeOf(loop(x, y + 12, 42), "#fff6c4", "#ffe066", "#f0a92c", { seed: 62, ink: 9 });
  } else shapeOf(loop(x, y + 12, 38), "#cfd2e6", "#b3b8d6", "#7c82a8", { seed: 62, ink: 9 });
  shapeOf(
    [
      [x - 44, y - 118],
      [x + 44, y - 118],
      [x + 100, y + 4],
      [x, y + 14],
      [x - 100, y + 4],
    ],
    "#ff9d7a",
    "#ff6b4a",
    "#c23a22",
    { seed: 63, ink: 11 },
  );
}
/** 被窝里的小恐龙，正脸。x、y 是脑袋正中。 */
function dino(u, x, y) {
  const breath = u > BED.shut ? 7 * Math.sin((u - BED.shut) * 6) : 0;
  y += breath;
  // 头顶一排软刺
  for (const [a, s] of [
    [-0.62, 60],
    [-0.3, 82],
    [0, 94],
    [0.3, 82],
    [0.62, 60],
  ]) {
    const [bx, by] = [x + Math.sin(a) * 218, y - Math.cos(a) * 196];
    shapeOf(
      [
        [bx - 36, by + 16],
        [bx + Math.sin(a) * s, by - Math.cos(a) * s],
        [bx + 36, by + 16],
      ],
      "#ffc78a",
      "#ff9430",
      "#d96a12",
      { gap: 11, wide: 11, seed: a * 10 + 9, ink: 10 },
    );
  }
  const head = Array.from({ length: 40 }, (_, i) => {
    const a = (i / 40) * 6.2832,
      low = Math.max(0, Math.sin(a));
    return [x + Math.cos(a) * (226 + 44 * low), y + Math.sin(a) * (206 + 22 * low)];
  });
  shapeOf(head, "#bfe89a", "#63bf4d", "#2c7a35", { gap: 17, wide: 15, seed: 12, ink: 15 });
  // 肚皮色的嘴巴一圈、鼻孔、腮红
  shapeOf(loop(x, y + 104, 150, 88), "#e6f6c8", "#c4e79a", null, { seed: 14, gap: 16 });
  for (const s of [-1, 1]) {
    c.fillStyle = "#2c7a35";
    c.beginPath();
    c.ellipse(x + s * 38, y + 62, 11, 16, s * 0.3, 0, 7);
    c.fill();
    const cheek = loop(x + s * 172, y + 58, 38, 28, 16);
    scribble(toPath(cheek), box(cheek), "#ff7d94", { gap: 9, wide: 10, seed: 20 + s });
  }
  line(
    [
      [x - 46, y + 120],
      [x - 20, y + 138],
      [x + 20, y + 138],
      [x + 46, y + 120],
    ],
    "#2c7a35",
    11,
    { seed: 23, rough: 0.6 },
  );
  // 眼睛：睁得溜圆 → 眼皮往下掉 → 闭上；关灯以后左边那只又睁开，往两边瞅
  const sleepy = seg(u, 0.55, BED.shut),
    peek = seg(u, BED.peek, BED.peek + 0.08) * (1 - seg(u, BED.again, BED.again + 0.08));
  for (const s of [-1, 1]) {
    const [ex, ey] = [x + s * 92, y - 44],
      open = Math.max(1 - sleepy, s > 0 ? peek : 0);
    if (open < 0.12) {
      line(
        [
          [ex - 46, ey + 4],
          [ex - 22, ey + 26],
          [ex + 22, ey + 26],
          [ex + 46, ey + 4],
        ],
        "#1f5a27",
        13,
        { seed: 40 + s, rough: 0.5 },
      );
      continue;
    }
    c.fillStyle = "#fff";
    c.fill(toPath(loop(ex, ey, 56, 60 * open)));
    line(loop(ex, ey, 56, 60 * open, 22), "#1f5a27", 11, { close: true, seed: 42 + s, rough: 0.6 });
    const look = peek > 0 && sleepy === 1 ? (u < BED.peek + 0.26 ? -20 : 22) : 0;
    c.fillStyle = "#1c2b1f";
    c.beginPath();
    c.ellipse(ex + look, ey + 6 * open, 27, 30 * open, 0, 0, 7);
    c.fill();
    c.fillStyle = "#fff";
    c.beginPath();
    c.arc(ex + look - 9, ey - 8 * open, 9 * open, 0, 7);
    c.fill();
  }
}
/** 拼布被子，top 是被沿。 */
const PATCH = ["#ff8fa8", "#ffd15c", "#8ec5ff", "#c3a1ff", "#ffb07a", "#9be0b4"],
  WAX = ["#ff5c84", "#ffb51f", "#4f9cf5", "#9a6bf0", "#ff8a42", "#4cc081"];
function quilt(u, top) {
  const edge = Array.from({ length: 19 }, (_, i) => {
    const x = -30 + i * 63,
      q = (x - 540) / 560;
    return [
      x,
      top +
        62 * q * q -
        24 * Math.cos(q * 3.2) +
        7 * Math.sin(i * 1.7 + (u > BED.shut ? u * 6 : 0)),
    ];
  });
  const whole = toPath([...edge, [1120, 1960], [-40, 1960]]);
  c.save();
  c.clip(whole);
  for (let j = 0; j < 5; j++)
    for (let i = 0; i < 5; i++) {
      const n = (i * 2 + j * 3) % 6,
        [x, y] = [-20 + i * 224, top - 70 + j * 214];
      c.fillStyle = PATCH[n];
      c.fillRect(x, y, 226, 216);
      scribble(toPath(rect(x, y, 224, 214, 1)), [x, y, x + 224, y + 214], WAX[n], {
        gap: 19,
        wide: 15,
        lean: (i + j) % 2 ? 0.7 : -0.7,
        seed: n + i * 3,
      });
      if ((i + j) % 3 === 0)
        for (const [a, b] of [
          [60, 60],
          [160, 70],
          [110, 150],
        ])
          shapeOf(loop(x + a, y + b, 20, 20, 10), "#fff", "#fff6e0", null, { seed: a });
      line(
        [
          [x, y],
          [x + 112, y + 3],
          [x + 224, y],
        ],
        "#fff8ea",
        8,
        { seed: i + j * 7 },
      );
      line(
        [
          [x, y],
          [x + 3, y + 107],
          [x, y + 214],
        ],
        "#fff8ea",
        8,
        { seed: i * 5 + j },
      );
    }
  c.restore();
  // 翻过来的白边
  const hem = [...edge.map(([x, y]) => [x, y]), ...edge.toReversed().map(([x, y]) => [x, y + 74])];
  shapeOf(hem, "#fffaf0", "#ffe9d2", "#d58a9a", { gap: 26, wide: 12, seed: 33, ink: 11 });
  // 两只小爪子抓着被沿
  for (const s of [-1, 1]) {
    const [px, py] = [540 + s * 218, top - 6];
    for (const a of [-38, 0, 38])
      shapeOf(loop(px + a, py + 40, 26, 34, 14), "#bfe89a", "#63bf4d", "#2c7a35", {
        gap: 10,
        wide: 10,
        seed: a + s * 5 + 50,
        ink: 9,
      });
    shapeOf(loop(px, py + 4, 66, 40, 18), "#bfe89a", "#63bf4d", null, {
      gap: 12,
      wide: 12,
      seed: 55 + s,
    });
  }
}

function page(u) {
  wobble = Math.round(u * RATE);
  const dark = u >= BED.off;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = "source-over";
  c.fillStyle = "#fdeccb";
  c.fillRect(0, 0, 1080, 1920);
  scribble(null, [0, 0, 1080, 1300], "#ffd9a0", {
    gap: 38,
    wide: 24,
    lean: 0.35,
    seed: 2,
    alpha: 0.7,
  });
  put(c, PARTS.lamp, LAMP_BOX, () => lamp(!dark));
  // 床头、枕头
  shapeOf(
    [
      [120, 1500],
      [120, 860],
      [200, 760],
      [540, 690],
      [880, 760],
      [960, 860],
      [960, 1500],
    ],
    "#d99a5a",
    "#b9732f",
    "#7f4516",
    { gap: 20, wide: 16, lean: 0.1, seed: 6, ink: 16 },
  );
  shapeOf(
    loop(540, 1040, 400, 190, 40).map(([x, y], i) => [x, y + 10 * Math.sin(i * 1.3)]),
    "#ffffff",
    "#e6eefc",
    "#8fa6d6",
    { gap: 24, wide: 12, seed: 8 },
  );
  // 躺着，一口气把被子拉到鼻子上
  const pull = spring(u - BED.pull, { freq: 2, damping: 0.7 });
  put(c, PARTS.dino, DINO_BOX, () => dino(u, 540, 950 + 12 * pull));
  quilt(u, lerp(1190, 1052, pull));
  // 夜里：整张压成深蓝；灯亮着的时候，灯下面留一团暖的
  c.globalCompositeOperation = "multiply";
  if (dark) c.fillStyle = "#28347e";
  else {
    const glow = c.createRadialGradient(...LAMP, 40, LAMP[0] - 90, LAMP[1] + 150, 980);
    glow.addColorStop(0, "#fff2cf");
    glow.addColorStop(0.28, "#ffd59a");
    glow.addColorStop(0.5, "#b98a86");
    glow.addColorStop(0.74, "#453f86");
    glow.addColorStop(1, "#232c70");
    c.fillStyle = glow;
  }
  c.fillRect(0, 0, 1080, 1920);
  c.globalCompositeOperation = "source-over";
  windowAt(); // 窗外一直亮
  if (dark) {
    // 灯灭了：月光从窗里照进来，那只眼睛留亮
    c.globalCompositeOperation = "lighter";
    const beam = c.createLinearGradient(276, 590, 700, 1500);
    beam.addColorStop(0, "rgb(120 140 255 / .30)");
    beam.addColorStop(1, "rgb(120 140 255 / 0)");
    c.fillStyle = beam;
    c.beginPath();
    c.moveTo(110, 600);
    c.lineTo(446, 600);
    c.lineTo(1000, 1560);
    c.lineTo(380, 1560);
    c.fill();
    c.globalCompositeOperation = "source-over";
    if (u >= BED.peek && u < BED.again + 0.05) {
      put(c, PARTS.dino, DINO_BOX, () => {
        c.save();
        c.clip(toPath(loop(540 + 92, 950 + 12 - 44, 62, 66)));
        dino(u, 540, 962);
        c.restore();
      });
    }
    // 天花板上的夜光星星
    for (const [x, y, s] of [
      [560, 130, 26],
      [700, 250, 18],
      [980, 420, 24],
      [540, 330, 15],
      [1000, 170, 20],
      [80, 700, 18],
    ]) {
      const on = 0.6 + 0.4 * Math.sin(wobble * 0.9 + x),
        star = Array.from({ length: 10 }, (_, i) => [
          x + Math.sin(i * 0.6283) * s * (i % 2 ? 0.45 : 1) * 1.3,
          y - Math.cos(i * 0.6283) * s * (i % 2 ? 0.45 : 1) * 1.3,
        ]);
      c.globalAlpha = on;
      c.fillStyle = "#e6ff9a";
      c.fill(toPath(star));
      c.globalAlpha = 1;
    }
  }
  if (u >= BED.shut + 0.1 && !(u >= BED.peek && u < BED.again))
    for (let i = 0; i < 3; i++) {
      // 呼噜
      const v = ((u - BED.shut) * 0.8 + i / 3) % 1,
        [zx, zy, s] = [600 + v * 90 + 16 * Math.sin(v * 9), 690 - v * 330, 26 + 44 * v];
      c.globalAlpha = Math.sin(v * Math.PI);
      line(
        [
          [zx - s, zy - s],
          [zx + s, zy - s],
          [zx - s, zy + s],
          [zx + s, zy + s],
        ],
        "#cfd8ff",
        14,
        { seed: 80 + i, rough: 0.6 },
      );
    }
  // 纸的颗粒
  c.globalAlpha = 0.32;
  c.globalCompositeOperation = "destination-out";
  c.fillStyle = c.createPattern(grain, "repeat");
  c.fillRect(0, 0, 1080, 1920);
  c.globalAlpha = 1;
  c.globalCompositeOperation = "destination-over";
  c.fillStyle = dark ? "#3a478f" : "#6a5a86";
  c.fillRect(0, 0, 1080, 1920);
}
/** 灯和小恐龙各占哪一块，挪它们用。 */
const LAMP_BOX = [LAMP[0] - 110, LAMP[1] - 130, LAMP[0] + 110, LAMP[1] + 70],
  DINO_BOX = [270, 660, 810, 1200];
export function drawBedtime(ctx, u) {
  const n = Math.max(0, Math.floor(u * RATE + 1e-6));
  // 挪了灯或者小恐龙，同一格也得重画
  const key = [
    n,
    ...[PARTS.lamp, PARTS.dino].flatMap((one) => ["x", "y", "scale", "rotation"].map(one.value)),
    PARTS.lamp.moved() || PARTS.dino.moved() ? isLive() : "",
  ].join();
  if (key !== shown) page(n / RATE);
  shown = key;
  if (isLive()) {
    PARTS.lamp.at(LAMP_BOX);
    PARTS.dino.at(DINO_BOX);
  }
  const jolt = noise(n * 1.7, 9) * 3;
  ctx.drawImage(layer, -8 + jolt, -8 + jolt * 0.6, 1096, 1936);
}
