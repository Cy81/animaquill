// 篮球的世界：亮堂的木地板球场，球从正上方看下去。那个圆是篮球，缝跟着圆转。
import { random } from "../../code/motion.js";
import {
  TAU,
  RADIUS,
  LEFT,
  TOP,
  BACK_WIDTH,
  BACK_HEIGHT,
  scenery,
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
  discShadow,
  grain,
} from "./brushes.js";

/** 球场的木地板：木纹、中圈的两道弧、高窗照下来的光。 */
const courtBack = () =>
  scenery("court", (c) => {
    fillAll(c, "#eeb264");
    const rnd = random(21),
      wide = 76;
    for (let x = LEFT - 10; x < LEFT + BACK_WIDTH; x += wide) {
      let y = TOP - rnd() * 500;
      while (y < TOP + BACK_HEIGHT) {
        const long = 380 + rnd() * 420,
          tone = rnd();
        c.fillStyle = `hsl(${31 + tone * 6} ${78 + tone * 8}% ${60 + rnd() * 9}%)`;
        c.fillRect(x, y, wide, long);
        c.save();
        c.beginPath();
        c.rect(x, y, wide, long);
        c.clip();
        for (let i = 0; i < 16; i++) {
          // 木纹
          const gx = x + rnd() * wide,
            sway = (rnd() - 0.5) * 22;
          c.strokeStyle = `rgba(150,72,12,${0.06 + rnd() * 0.14})`;
          c.lineWidth = 0.8 + rnd() * 2.2;
          c.beginPath();
          c.moveTo(gx, y);
          c.bezierCurveTo(
            gx + sway,
            y + long * 0.3,
            gx - sway,
            y + long * 0.6,
            gx + sway * 0.4,
            y + long,
          );
          c.stroke();
        }
        c.restore();
        c.fillStyle = "rgba(110,48,4,.55)";
        c.fillRect(x, y, wide, 2.4);
        y += long;
      }
      c.fillStyle = "rgba(110,48,4,.5)";
      c.fillRect(x, TOP, 2.2, BACK_HEIGHT);
      c.fillStyle = "rgba(255,240,200,.35)";
      c.fillRect(x + 2.2, TOP, 1.6, BACK_HEIGHT);
    }
    // 中圈很大，只在上下露出两道弧，弧外是漆：球是画面里唯一一个完整的圆。漆是透着木纹的。
    c.save();
    c.globalCompositeOperation = "multiply";
    c.beginPath();
    c.rect(LEFT, TOP, BACK_WIDTH, BACK_HEIGHT);
    c.arc(0, 0, 760, 0, TAU, true);
    c.fillStyle = "#ffeede";
    c.fill();
    c.restore(); // 漆不能太深：前后两个世界的四角都亮，这里一暗就多闪一下
    c.strokeStyle = "rgba(255,236,206,.24)";
    c.lineWidth = 9;
    disc(c, 0, 0, 760);
    c.stroke();
    c.fillStyle = "#fffaf0";
    c.fillRect(LEFT, -13, BACK_WIDTH, 26);
    // 高窗的光，一格一格斜着落在地板上。
    c.save();
    c.globalCompositeOperation = "soft-light";
    c.rotate(-0.5);
    c.filter = "blur(16px)";
    c.fillStyle = "rgba(255,255,255,.95)";
    for (const [x, w] of [
      [-860, 150],
      [-670, 150],
      [250, 170],
      [460, 170],
      [670, 170],
    ])
      c.fillRect(x, -1500, w, 3000);
    c.restore();
    c.save();
    c.globalCompositeOperation = "multiply";
    fillAll(
      c,
      linear(c, -400, -900, 500, 1100, [
        [0, "#ffffff"],
        [0.45, "#fff0d6"],
        [1, "#f6bd80"],
      ]),
    );
    c.restore();
    grain(c, 0.1);
  });
/** 球皮：一粒一粒的颗粒和四条缝，跟着圆转。 */
const ballSkin = () =>
  part("ball", RADIUS + 4, (c) => {
    disc(c, 0, 0, RADIUS);
    c.save();
    c.clip();
    c.fillStyle = "#f8761d";
    c.fillRect(-RADIUS, -RADIUS, 2 * RADIUS, 2 * RADIUS);
    const golden = Math.PI * (3 - Math.sqrt(5)); // 颗粒均匀长在球面上，越靠边越密
    for (let i = 0; i < 5200; i++) {
      const z = 1 - i / 5200,
        q = Math.sqrt(1 - z * z),
        a = i * golden,
        x = Math.cos(a) * q * RADIUS,
        y = Math.sin(a) * q * RADIUS,
        n = 0.4 + 0.6 * z;
      c.fillStyle = "rgba(120,36,0,.5)";
      disc(c, x + 0.9 * n, y + 1.1 * n, 2.1 * n);
      c.fill();
      c.fillStyle = "rgba(255,168,92,.62)";
      disc(c, x - 0.4 * n, y - 0.5 * n, 1.6 * n);
      c.fill();
    }
    /** 球微微侧着：把球面上的一点转过去。四条缝都是球面上的圆，所以看着是弯的。 */
    const tilt = ([x, y, z]) => {
      const a = 0.42,
        b = -0.3;
      const x1 = x * Math.cos(a) + z * Math.sin(a),
        z1 = -x * Math.sin(a) + z * Math.cos(a);
      return [x1, y * Math.cos(b) - z1 * Math.sin(b), y * Math.sin(b) + z1 * Math.cos(b)];
    };
    /** 球面上绕着 axis、张角 open 的一个圆，一串点。 */
    const circle = (axis, open) => {
      const len = Math.hypot(...axis),
        n = axis.map((v) => v / len),
        up = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      /** 和两个方向都垂直的方向。 */
      const cross = (p, q) => [
        p[1] * q[2] - p[2] * q[1],
        p[2] * q[0] - p[0] * q[2],
        p[0] * q[1] - p[1] * q[0],
      ];
      const u0 = cross(up, n),
        ul = Math.hypot(...u0),
        u = u0.map((v) => v / ul),
        v = cross(n, u),
        out = [];
      for (let i = 0; i <= 240; i++) {
        const a = (i / 240) * TAU,
          co = Math.cos(open),
          si = Math.sin(open);
        out.push(
          tilt([0, 1, 2].map((d) => n[d] * co + (u[d] * Math.cos(a) + v[d] * Math.sin(a)) * si)),
        );
      }
      return out;
    };
    const seams = [
      circle([0, 1, 0], Math.PI / 2),
      circle([1, 0, 0], Math.PI / 2),
      circle([1, 0, 0.32], 0.86),
      circle([-1, 0, 0.32], 0.86),
    ];
    c.lineCap = "round";
    for (const [ox, oy, w, color] of [
      [2.4, 3, 13, "rgba(255,176,104,.75)"],
      [0, 0, 12, "#1d0d07"],
    ])
      for (const line of seams)
        for (let i = 1; i < line.length; i++) {
          const [a, b] = [line[i - 1], line[i]];
          if (b[2] < 0 || a[2] < 0) continue;
          c.strokeStyle = color;
          c.lineWidth = w * (0.4 + 0.6 * b[2]);
          c.beginPath();
          c.moveTo(a[0] * RADIUS + ox, a[1] * RADIUS + oy);
          c.lineTo(b[0] * RADIUS + ox, b[1] * RADIUS + oy);
          c.stroke();
        }
    c.restore();
  });
/** 球上的光和暗，钉住不转。 */
const ballLight = () =>
  part("ball-light", RADIUS + 4, (c) => {
    disc(c, 0, 0, RADIUS);
    c.clip();
    c.fillStyle = radial(
      c,
      -20,
      -24,
      60,
      330,
      [
        [0, "rgba(90,18,0,0)"],
        [0.5, "rgba(90,18,0,.06)"],
        [0.76, "rgba(84,14,0,.46)"],
        [1, "rgba(44,4,0,.92)"],
      ],
      -80,
      -96,
    );
    c.fillRect(-260, -260, 520, 520);
    blob(c, -92, -116, 190, 150, "255,226,180", 0.62);
    blob(c, -104, -134, 62, 44, "255,255,246", 0.75);
    // 地板反上来的光，贴着右下的边。
    c.fillStyle = radial(c, -26, -30, 236, 290, [
      [0, "rgba(255,150,60,0)"],
      [0.55, "rgba(255,160,70,.0)"],
      [0.8, "rgba(255,176,90,.6)"],
      [1, "rgba(255,200,130,.75)"],
    ]);
    c.fillRect(-260, -260, 520, 520);
  });
/** 背景：球场的地板。 */
function back(c, s) {
  lay(c, courtBack(), push(s.p, 0.1));
}
/** 篮球和它落在地板上的影子。 */
function ball(c, s, k) {
  c.save();
  c.scale(k, k);
  const up = 1 + 0.35 * Math.exp(-6 * s.p); // 球弹起来一点，影子就远一点
  c.globalCompositeOperation = "multiply";
  c.save();
  c.translate(84 * up, 128 * up);
  c.rotate(0.98);
  c.scale(1.22, 1);
  discShadow(c, 0, 0, 232, 74, "104,30,0", 0.8);
  c.restore();
  c.globalCompositeOperation = "source-over";
  put(c, ballSkin(), 0, 0, 1, s.spin);
  put(c, ballLight());
  c.restore();
}

export const basketball = world([courtBack, ballSkin, ballLight], { back, ball });
