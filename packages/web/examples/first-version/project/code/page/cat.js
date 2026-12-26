// “下一条视频”：一只橘猫把脸怼到镜头上。毛是一根一根画出来的（三万多根，每次都一样），只在打开时画一遍。
// 坐标是那一页自己的 1080 × 1920；给回几张画布，谁先谁后、怎么动由用的人定。
import { clamp, lerp, smooth, random, noise } from "../motion.js";

/** SVG 路径写成画布能填、能描的形状。 */
const shapeOf = (d) => new Path2D(d);
/** 一张空画布和它的画笔。读写都多，让它在处理器上画：没有显卡时快几十倍。 */
const sheet = (w, h) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d", { willReadFrequently: true })];
};
/** 两个颜色按 k 混。颜色都是 [红, 绿, 蓝]，0 到 255。 */
const mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], clamp(k)));
/** 颜色写成画布认得的样子。 */
const css = (c, a = 1) => `rgba(${c.map((v) => Math.round(clamp(v, 0, 255))).join(",")},${a})`;
/** 毛的几种颜色：浅黄、橘、条纹的锈红、嘴边的奶白、暗处的深棕。 */
const PALE = [255, 226, 178],
  GOLD = [246, 164, 82],
  RUST = [186, 84, 28],
  MILK = [255, 247, 234],
  DEEP = [92, 38, 16];
/** 一点到一道条纹（从 a 到 b）有多远，条纹沿着它越走越细。 */
const near = (x, y, ax, ay, bx, by) => {
  const vx = bx - ax,
    vy = by - ay,
    k = clamp(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy));
  return Math.hypot(x - ax - vx * k, y - ay - vy * k) / (1 - 0.55 * k);
};
/** 左右两只眼睛的正中。 */
export const EYES = [
  [338, 566],
  [742, 566],
];
/** 张嘴那张贴图的上沿。 */
export const MOUTH = 872;
/** 左右两只耳朵：贴图放在哪、多大，pivot 是绕着哪一点动。 */
export const EARS = [
  { x: 30, y: 0, w: 440, h: 520, pivot: [300, 430] },
  { x: 610, y: 0, w: 440, h: 520, pivot: [780, 430] },
];

/** 这一点的毛是什么颜色：底色、额头上的“M”、脸颊上的纹、嘴边的白。左右几乎对称。 */
function coat(x, y) {
  const u = Math.abs(x - 540) + 10 * noise(y / 60, 3),
    side = x < 540 ? 0 : 1;
  let c = mix(GOLD, PALE, 0.26 + 0.6 * noise(x / 130 + 4, 5) * noise(y / 110, 9));
  const stripes = [
    near(u, y, 0, 470, 0, 150) / 24,
    near(u, y, 62, 440, 84, 150) / 25,
    near(u, y, 138, 425, 196, 170) / 27,
    near(u, y, 232, 420, 318, 240) / 23, // 额头
    near(u, y, 306, 596, 470, 640) / 25,
    near(u, y, 296, 680, 470, 760) / 27,
    near(u, y, 262, 800, 440, 910) / 27, // 脸颊
  ];
  for (const d of stripes) c = mix(c, RUST, 0.86 * Math.exp(-d * d * 0.9));
  // 眼睛外面一圈浅的，鼻梁两边也浅
  const [ex, ey] = EYES[side],
    ring = Math.hypot((x - ex) / 150, (y - ey) / 138);
  c = mix(c, PALE, 0.75 * Math.exp(-(((ring - 1) / 0.2) ** 2)));
  c = mix(
    c,
    MILK,
    0.35 * Math.exp(-(((u - 60) / 40) ** 2)) * smooth((y - 520) / 100) * smooth((760 - y) / 90),
  );
  c = mix(c, MILK, smooth(1.35 - Math.hypot((u - 88) / 175, (y - 862) / 118)) * 1.25);
  c = mix(c, MILK, smooth(1.4 - Math.hypot(u / 170, (y - 985) / 90)));
  return c;
}

/** 这一点有多亮：光从左上的窗户来。 */
const shade = (x, y) =>
  1.1 -
  0.34 * smooth((x - 480) / 560) -
  0.42 * smooth((y - 880) / 340) -
  0.16 * Math.exp(-(((x - 540) / 420) ** 2)) * smooth((y - 700) / 160) * 0.6;

/** 画一根毛：从 x、y 往 angle 长出去，bend 是弯多少。 */
function strand(g, x, y, angle, length, width, color, bend) {
  const c = Math.cos(angle),
    s = Math.sin(angle),
    nx = -s * bend,
    ny = c * bend;
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo(
    x + c * length * 0.55 + nx,
    y + s * length * 0.55 + ny,
    x + c * length + nx * 0.3,
    y + s * length + ny * 0.3 + length * 0.05,
  );
  g.stroke();
}

/** 头和胸口，眼睛只到虹膜，瞳孔另外画。 */
function paintHead() {
  const [canvas, g] = sheet(1080, 1500),
    roll = random(41);
  // 小于 1 就在脸里面
  const inside = (x, y) => {
    const dx = (x - 540) / (y < 600 ? 432 : 470),
      dy = y < 600 ? (y - 600) / 400 : (y - 600) / 500;
    return Math.abs(dx) ** 2.3 + Math.abs(dy) ** 2.2;
  };
  // 胸口的毛垫在下面
  g.lineCap = "round";
  g.fillStyle = "#a85a26";
  g.beginPath();
  g.ellipse(540, 1420, 520, 480, 0, 0, 7);
  g.fill();
  for (let i = 0; i < 5200; i++) {
    const x = 20 + 1040 * roll(),
      y = 1050 + 450 * roll(),
      c = mix(coat(x, 1010), MILK, 0.5 * Math.exp(-(((x - 540) / 210) ** 2)));
    strand(
      g,
      x,
      y,
      1.57 + (x - 540) / 900 + (roll() - 0.5) * 0.5,
      60 + 50 * roll(),
      2.6,
      css(
        c.map((v) => v * (0.42 + 0.3 * roll())),
        0.8,
      ),
      8 * (roll() - 0.5),
    );
  }
  // 下巴投在胸口的影子
  {
    const s = g.createRadialGradient(540, 1010, 60, 540, 1040, 520);
    s.addColorStop(0, "rgba(40,14,4,.85)");
    s.addColorStop(1, "rgba(40,14,4,0)");
    g.fillStyle = s;
    g.fillRect(0, 760, 1080, 740);
  }
  g.fillStyle = "#c8762f";
  g.beginPath();
  for (let a = 0; a < 6.29; a += 0.02) {
    const c = Math.cos(a),
      s = Math.sin(a),
      rx = s < 0 ? 432 : 470,
      ry = s < 0 ? 400 : 500;
    g.lineTo(
      540 + rx * 0.965 * Math.sign(c) * Math.abs(c) ** (2 / 2.3),
      600 + ry * 0.965 * Math.sign(s) * Math.abs(s) ** (2 / 2.2),
    );
  }
  g.fill();
  // 先画外圈，再往鼻子收：里面的毛压着外面的
  const hairs = [];
  while (hairs.length < 34000) {
    const x = 60 + 960 * roll(),
      y = 180 + 930 * roll();
    if (inside(x, y) < 1) hairs.push([x, y, Math.hypot(x - 540, (y - 690) * 0.95)]);
  }
  hairs.sort((a, b) => b[2] - a[2]);
  for (const [x, y, far] of hairs) {
    const flow =
      Math.atan2(y - 690 + (y > 690 ? 40 : 0), x - 540) +
      0.35 * noise(x / 70 + 9, 21) * noise(y / 70, 23) +
      (roll() - 0.5) * 0.42;
    const long = lerp(15, 50, smooth((far - 90) / 380)) * (0.7 + 0.6 * roll()),
      k = shade(x, y) * (0.74 + 0.42 * roll());
    let c = coat(x, y).map((v) => v * k);
    c = k < 0.8 ? mix(c, DEEP, (0.8 - k) * 0.6) : c;
    strand(g, x, y, flow, long, lerp(1.5, 2.9, roll()), css(c, 0.85), 7 * (roll() - 0.5));
  }
  // 眼睛
  for (const [i, [x, y]] of EYES.entries()) {
    const tilt = i ? 0.16 : -0.16,
      eye = (k = 1, dy = 0) => {
        g.beginPath();
        g.ellipse(x, y + dy, 118 * k, 106 * k, -tilt, 0, 7);
      };
    g.save();
    g.shadowColor = "rgba(50,18,4,.9)";
    g.shadowBlur = 34;
    g.fillStyle = "#150c08";
    eye(1.07);
    g.fill();
    g.restore();
    g.fillStyle = "#150c08";
    g.beginPath();
    const s = i ? -1 : 1;
    g.moveTo(x + s * 70, y + 78);
    g.quadraticCurveTo(x + s * 116, y + 84, x + s * 134, y + 104);
    g.quadraticCurveTo(x + s * 122, y + 60, x + s * 114, y + 16);
    g.fill(); // 眼角
    const iris = g.createRadialGradient(x - 8, y + 34, 10, x, y, 116);
    for (const [o, c] of [
      [0, "#f4f08a"],
      [0.35, "#cfdc4c"],
      [0.72, "#8fae2a"],
      [0.93, "#4b6614"],
      [1, "#24340a"],
    ])
      iris.addColorStop(o, c);
    g.save();
    eye();
    g.clip();
    g.fillStyle = iris;
    g.fillRect(x - 130, y - 120, 260, 240);
    for (let n = 0; n < 420; n++) {
      const a = roll() * 6.283,
        r0 = 40 + 22 * roll(),
        r1 = r0 + 20 + 46 * roll();
      g.strokeStyle =
        roll() < 0.5
          ? `rgba(255,255,190,${0.1 + 0.25 * roll()})`
          : `rgba(52,74,8,${0.1 + 0.28 * roll()})`;
      g.lineWidth = 1 + 1.6 * roll();
      g.beginPath();
      g.moveTo(x + r0 * Math.cos(a), y + r0 * Math.sin(a));
      g.lineTo(x + r1 * Math.cos(a + 0.05), y + r1 * Math.sin(a + 0.05));
      g.stroke();
    }
    const lid = g.createLinearGradient(0, y - 108, 0, y + 10);
    lid.addColorStop(0, "rgba(10,8,2,.85)");
    lid.addColorStop(1, "rgba(10,8,2,0)");
    g.fillStyle = lid;
    g.fillRect(x - 130, y - 120, 260, 140);
    g.restore();
    g.strokeStyle = "#150c08";
    g.lineWidth = 11;
    eye(1.02);
    g.stroke();
  }
  // 鼻子和嘴
  const nose = shapeOf(
      "M474 760Q540 734 606 760Q616 786 584 812Q556 836 540 838Q524 836 496 812Q464 786 474 760Z",
    ),
    skin = g.createRadialGradient(520, 764, 8, 540, 792, 84);
  skin.addColorStop(0, "#ffb9a6");
  skin.addColorStop(0.5, "#e98474");
  skin.addColorStop(1, "#a8483f");
  g.save();
  g.shadowColor = "rgba(80,26,10,.7)";
  g.shadowBlur = 16;
  g.shadowOffsetY = 6;
  g.fillStyle = skin;
  g.fill(nose);
  g.restore();
  g.fillStyle = "#4e1c18";
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(540 + s * 34, 798, 15, 9, s * -0.55, 0, 7);
    g.fill();
  }
  g.save();
  g.globalAlpha = 0.75;
  g.fillStyle = "#fff4ee";
  g.beginPath();
  g.ellipse(514, 760, 24, 6, -0.1, 0, 7);
  g.fill();
  g.restore();
  g.strokeStyle = "rgba(92,38,22,.95)";
  g.lineWidth = 8;
  g.beginPath();
  g.moveTo(540, 838);
  g.lineTo(540, 880);
  g.quadraticCurveTo(512, 936, 432, 918);
  g.moveTo(540, 880);
  g.quadraticCurveTo(568, 936, 648, 918);
  g.stroke();
  // 胡子
  g.fillStyle = "rgba(120,60,30,.6)";
  for (const s of [-1, 1])
    for (let r = 0; r < 3; r++)
      for (let k = 0; k < 4; k++) {
        g.beginPath();
        g.arc(540 + s * (112 + k * 34), 838 + r * 26 + k * 3, 4.2, 0, 7);
        g.fill();
      }
  for (const s of [-1, 1])
    for (let k = 0; k < 8; k++) {
      const y0 = 832 + (k % 4) * 22,
        x0 = 540 + s * (130 + 24 * (k % 3)),
        rise = -150 + k * 52;
      for (const [dy, w, c] of [
        [7, 5, "rgba(60,24,8,.22)"],
        [0, 3.6, "rgba(255,252,244,.94)"],
      ]) {
        g.strokeStyle = c;
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(x0, y0 + dy);
        g.quadraticCurveTo(
          x0 + s * 175,
          y0 + rise * 0.35 + dy,
          x0 + s * (350 - 14 * (k % 3)),
          y0 + rise + 50 + dy,
        );
        g.stroke();
      }
    }
  return canvas;
}

/** 一只耳朵，i 是 0 左、1 右。右边是左边翻过来的，背着光，暗一点。 */
function paintEar(i) {
  const { x: ox, y: oy, w, h } = EARS[i],
    [canvas, g] = sheet(w, h),
    roll = random(7 + i),
    flip = i ? -1 : 1;
  g.translate(-ox, -oy);
  g.lineCap = "round";
  const mirror = (x) => 540 + flip * (x - 540),
    outline = (d) => {
      const p = new Path2D();
      d.forEach((v, n) =>
        n
          ? p.quadraticCurveTo(mirror(v[0]), v[1], mirror(v[2]), v[3])
          : p.moveTo(mirror(v[0]), v[1]),
      );
      return p;
    };
  const shell = outline([
      [98, 500],
      [84, 230, 150, 66],
      [172, 40, 204, 64],
      [360, 170, 470, 330],
      [420, 480, 98, 500],
    ]),
    hollow = outline([
      [158, 470],
      [138, 260, 184, 140],
      [300, 220, 392, 350],
      [380, 470, 158, 470],
    ]);
  g.fillStyle = i ? "#b9601f" : "#d8803a";
  g.fill(shell);
  const pink = g.createLinearGradient(mirror(180), 120, mirror(320), 440);
  pink.addColorStop(0, i ? "#d98468" : "#ffb79a");
  pink.addColorStop(1, "#7c3324");
  g.fillStyle = pink;
  g.fill(hollow);
  for (let n = 0; n < 7000; n++) {
    const x = 80 + 400 * roll(),
      y = 50 + 450 * roll();
    if (!g.isPointInPath(shell, mirror(x) - ox, y - oy)) continue;
    const deep = g.isPointInPath(hollow, mirror(x) - ox, y - oy);
    if (deep && roll() < 0.8) continue;
    const c = deep ? MILK : mix(GOLD, RUST, 0.25 + 0.75 * smooth((190 - y) / 120)),
      k = (i ? 0.72 : 1.02) * (0.72 + 0.42 * roll());
    const a = deep
      ? -0.9 + 0.5 * roll()
      : -1.95 + 1.3 * smooth((x - 120) / 220) + (roll() - 0.5) * 0.4;
    strand(
      g,
      mirror(x),
      y,
      flip > 0 ? a : Math.PI - a,
      deep ? 60 + 60 * roll() : 18 + 24 * roll(),
      deep ? 2.2 : 2.6,
      css(
        c.map((v) => v * k),
        deep ? 0.55 : 0.85,
      ),
      5 * (roll() - 0.5),
    );
  }
  return canvas;
}

/** 虚掉的房间：先画得很小，放大就是糊的。 */
function paintRoom() {
  const [small, s] = sheet(54, 96),
    wall = s.createLinearGradient(0, 0, 54, 96);
  wall.addColorStop(0, "#dfeaf2");
  wall.addColorStop(0.4, "#8fb3cf");
  wall.addColorStop(1, "#33536f");
  s.fillStyle = wall;
  s.fillRect(0, 0, 54, 96);
  s.fillStyle = "#ffffff";
  s.fillRect(-2, -4, 15, 34);
  s.fillStyle = "#f3fbff";
  s.fillRect(16, -4, 9, 34);
  s.fillStyle = "#6f94b1";
  s.fillRect(13, -4, 3, 36);
  s.fillStyle = "#47739a";
  s.fillRect(38, 0, 20, 60);
  s.fillStyle = "#e7b65a";
  s.fillRect(43, 12, 8, 10);
  s.fillStyle = "#274a63";
  s.fillRect(0, 56, 54, 40);
  const [canvas, g] = sheet(540, 960);
  g.imageSmoothingQuality = "high";
  g.filter = "blur(16px)";
  g.drawImage(small, -30, -30, 600, 1020);
  g.filter = "none";
  const roll = random(3);
  for (let i = 0; i < 9; i++) {
    g.fillStyle = `rgba(255,244,214,${0.08 + 0.16 * roll()})`;
    g.beginPath();
    g.arc(300 + 250 * roll(), 20 + 260 * roll(), 16 + 26 * roll(), 0, 7);
    g.fill();
  }
  return canvas;
}

/** 瞳孔，和眼睛里的高光：左上一个大圆点，右下一个小圆点。 */
function paintPupil() {
  const [p, g] = sheet(200, 200),
    d = g.createRadialGradient(100, 100, 40, 100, 100, 78);
  d.addColorStop(0, "#070504");
  d.addColorStop(0.86, "#070504");
  d.addColorStop(1, "rgba(7,5,4,0)");
  g.fillStyle = d;
  g.fillRect(0, 0, 200, 200);
  const [s, h] = sheet(240, 220);
  h.fillStyle = "rgba(255,255,255,.96)";
  for (const [x, y, r] of [
    [84, 66, 27],
    [158, 146, 11],
  ]) {
    h.beginPath();
    h.arc(x, y, r, 0, 7);
    h.fill();
  }
  return [p, s];
}

/** 喵的时候张开的嘴：上沿就是闭着时那道唇线，里面深，两颗小尖牙，一片舌头。 */
function paintMouth() {
  const [c, g] = sheet(260, 190),
    hole = shapeOf("M130 8Q112 52 44 48Q52 176 130 178Q208 176 216 48Q148 52 130 8Z");
  g.save();
  g.shadowColor = "rgba(70,24,8,.55)";
  g.shadowBlur = 10;
  g.fillStyle = "#3a1210";
  g.fill(hole);
  g.restore();
  g.save();
  g.clip(hole);
  const deep = g.createLinearGradient(0, 10, 0, 180);
  deep.addColorStop(0, "#1c0707");
  deep.addColorStop(1, "#5a1c1a");
  g.fillStyle = deep;
  g.fillRect(0, 0, 260, 190);
  const pink = g.createRadialGradient(122, 134, 6, 130, 160, 66);
  pink.addColorStop(0, "#ffa79a");
  pink.addColorStop(1, "#cf5a55");
  g.fillStyle = pink;
  g.beginPath();
  g.ellipse(130, 164, 56, 44, 0, 0, 7);
  g.fill();
  g.strokeStyle = "rgba(130,40,40,.5)";
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(130, 128);
  g.lineTo(130, 180);
  g.stroke();
  g.fillStyle = "#fffaf0";
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(130 + s * 32, 36);
    g.quadraticCurveTo(130 + s * 40, 70, 130 + s * 46, 82);
    g.quadraticCurveTo(130 + s * 58, 64, 130 + s * 60, 40);
    g.fill();
  }
  g.restore();
  g.lineCap = g.lineJoin = "round";
  g.strokeStyle = "rgba(92,38,22,.95)";
  g.lineWidth = 7;
  g.stroke(hole);
  return c;
}

/** 把整只猫画出来，给回每一层的画布。 */
export function paintCat() {
  const [pupil, spark] = paintPupil();
  return {
    room: paintRoom(),
    head: paintHead(),
    ears: [paintEar(0), paintEar(1)],
    pupil,
    spark,
    mouth: paintMouth(),
  };
}

/** 猫这一刻的样子。look：-1 往上看、1 往下看；scare：0 到 1，吓到了多少。给回整只猫挪多少、转多少、多大，两只耳朵转多少，瞳孔在哪、多大。 */
export function catPose(t, look, scare) {
  return {
    x: 7 * Math.sin(t * 3.1),
    y: -16 * look + 46 * scare,
    turn: 0.02 * Math.sin(t * 2.3 + 1),
    zoom: 1 - 0.05 * scare,
    ears: [-0.12 * scare + 0.05 * Math.max(0, Math.sin(t * 21)) ** 8 - 0.55 * scare, 0.67 * scare],
    pupil: { x: 5 * Math.sin(t * 3.1), y: 24 * look, s: 0.82 + 0.36 * scare },
  };
}
