// 大屏上的画：“不会画，也不怕”。白箭头（你）一笔一笔画一条丑丑的火柴龙，点上两只眼，它就跟着拍子扭起来。
import * as THREE from "three";
import { clamp, ease, lerp, spring } from "../../code/motion.js";
import { sungAt } from "./times.js";

const W = 1024,
  H = 690;
const BODY = Array.from({ length: 40 }, (_, i) => [
    300 + i * 14.5,
    400 + 74 * Math.sin(i * 0.34) + 8 * Math.sin(i * 2.3),
  ]),
  ring = (x, y, rx, ry, from = -1.2, wob = 6) =>
    Array.from({ length: 26 }, (_, i) => [
      x + Math.cos(from + (i / 24) * 6.4) * rx + wob * Math.sin(i * 1.9),
      y + Math.sin(from + (i / 24) * 6.4) * ry + wob * Math.cos(i * 2.3),
    ]);
/** 一笔一笔：[点, 颜色, 粗细]。歪歪扭扭是故意的。 */
const STROKES = [
  [ring(206, 372, 104, 88), "#6dffc0", 20],
  [BODY, "#6dffc0", 22],
  [
    [
      [164, 290],
      [138, 200],
      [96, 176],
    ],
    "#ffc24d",
    16,
  ],
  [
    [
      [240, 288],
      [262, 190],
      [308, 160],
    ],
    "#ffc24d",
    16,
  ],
  [
    [
      [118, 402],
      [138, 430],
      [160, 404],
      [182, 434],
      [206, 406],
      [230, 436],
      [254, 408],
      [278, 430],
    ],
    "#fff3d6",
    13,
  ],
  [
    [
      [112, 372],
      [58, 350],
      [44, 396],
      [20, 376],
    ],
    "#ffc24d",
    11,
  ],
  [
    [
      [420, 462],
      [404, 560],
      [372, 566],
    ],
    "#6dffc0",
    16,
  ],
  [
    [
      [500, 398],
      [508, 520],
      [474, 536],
    ],
    "#6dffc0",
    16,
  ],
  [
    [
      [656, 470],
      [650, 574],
      [616, 580],
    ],
    "#6dffc0",
    16,
  ],
  [
    [
      [742, 420],
      [756, 530],
      [722, 542],
    ],
    "#6dffc0",
    16,
  ],
  [
    [
      [868, 380],
      [930, 320],
      [914, 392],
      [984, 372],
      [922, 432],
      [872, 410],
    ],
    "#ff7a4d",
    16,
  ],
  [
    [
      [380, 326],
      [404, 266],
      [432, 324],
      [462, 262],
      [486, 330],
      [522, 280],
      [540, 344],
    ],
    "#ffc24d",
    13,
  ],
];
const far = STROKES.map(([p]) =>
    p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0),
  ),
  TOTAL = far.reduce((a, b) => a + b, 0);
/** 从 6.42 画到 7.16。 */
const DRAW = [6.42, 7.16];
const EYES = [sungAt(2, 3), sungAt(2, 4)];

export function createDoodle() {
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H }),
    ctx = canvas.getContext("2d"),
    map = new THREE.CanvasTexture(canvas);
  return {
    map,
    draw(t) {
      ctx.fillStyle = "#1d1548";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#ffffff16";
      for (let x = 32; x < W; x += 64)
        for (let y = 25; y < H; y += 64) ctx.fillRect(x - 3, y - 3, 6, 6);
      ctx.save();
      ctx.translate(20, -40);
      ctx.scale(0.66, 0.66); // 画在左上角：右边留给凑过来看的龙，下面留给人
      const alive = spring(t - EYES[1], { freq: 2.4, damping: 0.5 }),
        beat = (t / 0.4) * Math.PI,
        // 活了以后：整条跟着拍子扭
        move = ([x, y]) => [
          x + alive * 16 * Math.sin(beat + y * 0.01),
          y + alive * (30 * Math.sin(beat * 2 - x * 0.012) - 14 * Math.abs(Math.sin(beat))),
        ];
      let left = TOTAL * ease.inOutQuad(clamp((t - DRAW[0]) / (DRAW[1] - DRAW[0]))),
        pen = STROKES[0][0][0];
      ctx.lineCap = ctx.lineJoin = "round";
      STROKES.forEach(([points, color, thick], i) => {
        if (left <= 0) return;
        ctx.strokeStyle = color;
        ctx.lineWidth = thick * 1.5;
        ctx.beginPath();
        ctx.moveTo(...move(points[0]));
        let rest = Math.min(left, far[i]);
        left -= far[i];
        for (let k = 1; k < points.length && rest > 0; k++) {
          const [a, b] = [points[k - 1], points[k]],
            d = Math.hypot(b[0] - a[0], b[1] - a[1]),
            f = Math.min(1, rest / d);
          pen = [lerp(a[0], b[0], f), lerp(a[1], b[1], f)];
          ctx.lineTo(...move(pen));
          rest -= d;
        }
        ctx.stroke();
      });
      const at = [
        [170, 338],
        [244, 334],
      ];
      at.forEach((p, i) => {
        if (t < EYES[i]) return;
        const k = spring(t - EYES[i], { freq: 5, damping: 0.4 }),
          [x, y] = move(p);
        ctx.fillStyle = "#fff";
        {
          ctx.beginPath();
          ctx.arc(x, y, 27 * k, 0, 7);
          ctx.fill();
        }
        ctx.fillStyle = "#17102e";
        {
          ctx.beginPath();
          ctx.arc(x + 9 * Math.sin(beat), y - 2, 14 * k, 0, 7);
          ctx.fill();
        }
      });
      // 活了以后冒心
      for (let i = 0; i < 4; i++) {
        const u = t - EYES[1] - 0.12 - i * 0.13;
        if (u < 0 || u > 0.7) continue;
        heart(
          ctx,
          330 + i * 120,
          230 - u * 210,
          34 * spring(u, { freq: 4, damping: 0.5 }) * (1 - clamp((u - 0.45) / 0.25)),
        );
      }
      // 你的箭头
      const goal =
          t < DRAW[1]
            ? pen
            : t < EYES[0] + 0.04
              ? at[0].map((v, k) =>
                  lerp(pen[k], v, ease.outQuad(clamp((t - DRAW[1] + 0.02) / 0.05))),
                )
              : at[1].map((v, k) =>
                  lerp(at[0][k], v, ease.inOutQuad(clamp((t - EYES[0] - 0.04) / 0.13))),
                ),
        go = clamp((t - EYES[1] - 0.1) / 0.3),
        tap = Math.max(...EYES.map((e) => Math.exp(-Math.abs(t - e) * 26)));
      ctx.save();
      ctx.translate(goal[0] + 380 * go * go, goal[1] + 520 * go * go);
      ctx.scale(2 * (1 - 0.2 * tap), 2 * (1 - 0.2 * tap));
      ctx.beginPath();
      for (const [x, y] of [
        [0, 0],
        [0, 62],
        [15.5, 47.5],
        [25.7, 71.2],
        [38.3, 65.8],
        [28.3, 42.5],
        [50, 42.5],
      ])
        ctx.lineTo(x, y);
      ctx.closePath();
      ctx.fillStyle = "#fff";
      ctx.strokeStyle = "#111";
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.fill();
      ctx.restore();
      ctx.restore();
      map.needsUpdate = true;
    },
  };
}
const heart = (ctx, x, y, r) => {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r / 30, r / 30);
  ctx.fillStyle = "#ff4f7b";
  ctx.beginPath();
  ctx.moveTo(0, 26);
  ctx.bezierCurveTo(-46, -8, -26, -40, 0, -18);
  ctx.bezierCurveTo(26, -40, 46, -8, 0, 26);
  ctx.fill();
  ctx.restore();
};
