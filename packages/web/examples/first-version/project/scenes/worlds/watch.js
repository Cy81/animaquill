// 手表的世界：墨绿的绸子上一块金表，一道灯光扫过去。那个圆是表盘和外圈，外圈和秒针跟着圆转。
import { clamp, lerp, random, spring } from "../../code/motion.js";
import {
  TAU,
  LEFT,
  TOP,
  BACK_WIDTH,
  BACK_HEIGHT,
  keep,
  scenery,
  piece,
  part,
  lay,
  put,
  push,
  world,
  radial,
  linear,
  conic,
  disc,
  ring,
  fillAll,
  arcFade,
  blob,
  discShadow,
  grain,
  vignette,
  plot,
} from "./brushes.js";

/** 抛光的金：绕一圈，一段亮一段暗。 */
const GOLD = [
  [0, "#6d4b16"],
  [0.07, "#f3d68a"],
  [0.15, "#a5782b"],
  [0.28, "#fff0bd"],
  [0.36, "#c79a45"],
  [0.45, "#7c561b"],
  [0.56, "#e9c56d"],
  [0.66, "#6a4814"],
  [0.78, "#f8e1a0"],
  [0.9, "#96692a"],
  [1, "#6d4b16"],
];
/** 墨绿的绸子：一张高度图打上光。绸子本来就是糊的，小图放大就够细。 */
const watchBack = () =>
  scenery("watch", (c) => {
    const w = 300,
      h = 510,
      near = 0.012; // 看坡度时往旁边挪多远
    /** 绸面在这一点多高：几道方向相近、互相推挤的长褶。 */
    const wave = (x, y) => {
      const bend = Math.sin(y * 1.15 + x * 0.7) * 0.62 + Math.sin(y * 2.3 - x * 1.6 + 2) * 0.2,
        u = x * 0.84 + y * 0.62 + bend;
      return (
        Math.sin(u * 3.1) * 0.5 +
        Math.sin(u * 6.3 + Math.sin(y * 1.7) * 1.2 + 1) * 0.2 +
        Math.sin(u * 11 + x * 2 + 4) * 0.05
      );
    };
    const ramp = [
      [2, 14, 10],
      [5, 42, 32],
      [14, 88, 66],
      [58, 158, 122],
      [206, 244, 214],
    ];
    const silk = plot(w, h, (i, j) => {
      const x = (i / w - 0.5) * 3.4,
        y = (j / w - 0.72) * 3.4,
        z = wave(x, y);
      const nx = (wave(x + near, y) - z) / near,
        ny = (wave(x, y + near) - z) / near,
        n = 1 / Math.hypot(nx, ny, 1.5);
      const lit = clamp((-nx * 0.62 - ny * 0.5 + 1.5 * 0.62) * n),
        shine = Math.max(0, (-nx * 0.42 - ny * 0.36 + 1.5 * 0.83) * n) ** 26;
      const v = clamp(lit * 0.62 + shine * 0.34 + z * 0.1, 0, 0.999) * 4,
        a = ramp[Math.floor(v)],
        b = ramp[Math.floor(v) + 1];
      return [0, 1, 2].map((q) => lerp(a[q], b[q], v % 1)).concat(255);
    });
    c.imageSmoothingQuality = "high";
    c.drawImage(silk, LEFT, TOP, BACK_WIDTH, BACK_HEIGHT);
    fillAll(
      c,
      linear(c, -500, -900, 420, 1000, [
        [0, "rgba(150,255,210,.1)"],
        [0.4, "rgba(0,20,14,.1)"],
        [1, "rgba(0,14,10,.62)"],
      ]),
    );
    grain(c, 0.12);
    vignette(c, "0,10,7", 0.78, 420);
  });
/** 表带的半宽，正好夹在表耳中间。 */
const STRAP_HALF = 150;
/** 鳄鱼皮的表带，上下两条，一直伸出画面。 */
const watchStrap = () =>
  piece("watch-strap", -240, TOP, 260, TOP + BACK_HEIGHT, (c) => {
    const rnd = random(19);
    /** 表带在这个高度的半宽：离表越远越窄。 */
    const half = (y) => STRAP_HALF - 16 * clamp((Math.abs(y) - 200) / 900);
    /** 上下两条表带的外形，往外放 grow。 */
    const shape = (grow = 0) => {
      c.beginPath();
      for (const side of [-1, 1]) {
        const end = side < 0 ? TOP - 20 : TOP + BACK_HEIGHT + 20;
        c.moveTo(-half(0) - grow, side * 150);
        c.lineTo(half(0) + grow, side * 150);
        c.lineTo(half(end) + grow, end);
        c.lineTo(-half(end) - grow, end);
        c.closePath();
      }
    };
    c.save();
    c.translate(22, 34);
    c.filter = "blur(20px)";
    shape(4);
    c.fillStyle = "rgba(0,10,6,.85)";
    c.fill();
    c.restore();
    shape();
    c.fillStyle = "#1c0b05";
    c.fill();
    c.save();
    shape(-2);
    c.clip();
    /** 一片鳞：中间的大而方，两边的碎，每一片都是一个小枕头。 */
    const scale = (x0, y0, x1, y1) => {
      const g = 2,
        w = x1 - x0 - g,
        h = y1 - y0 - g,
        tone = rnd() * 4;
      if (w < 4 || h < 4) return;
      c.beginPath();
      c.roundRect(x0 + g / 2, y0 + g / 2, w, h, Math.min(w, h) * 0.2);
      c.fillStyle = linear(c, x0, y0, x0 + w * 0.2, y1, [
        [0, `hsl(${21 + tone} 54% ${38 + tone}%)`],
        [0.12, `hsl(${19 + tone} 58% ${28 + tone}%)`],
        [0.7, `hsl(${17 + tone} 60% ${20 + tone}%)`],
        [1, `hsl(${15 + tone} 62% 11%)`],
      ]);
      c.fill();
    };
    for (let y = TOP - 10; y < TOP + BACK_HEIGHT;) {
      const tall = 62 + rnd() * 20,
        a = -52 + (rnd() - 0.5) * 18,
        b = 52 + (rnd() - 0.5) * 18;
      scale(-106, y, a, y + tall);
      scale(a, y + (rnd() - 0.5) * 8, b, y + tall);
      scale(b, y, 106, y + tall);
      for (const x of [-154, 106])
        for (let q = 0; q < 2; q++) scale(x, y + (q * tall) / 2, x + 48, y + ((q + 1) * tall) / 2);
      y += tall;
    }
    // 整条是鼓的：中间亮，两边落下去；贴着表壳的地方压在影子里。
    c.fillStyle = linear(c, -STRAP_HALF, 0, STRAP_HALF, 0, [
      [0, "rgba(10,2,0,.86)"],
      [0.12, "rgba(10,2,0,.3)"],
      [0.27, "rgba(255,214,168,.1)"],
      [0.35, "rgba(255,222,184,.26)"],
      [0.43, "rgba(255,214,168,.06)"],
      [0.86, "rgba(10,2,0,.42)"],
      [1, "rgba(10,2,0,.92)"],
    ]);
    c.fillRect(-STRAP_HALF, TOP, 2 * STRAP_HALF, BACK_HEIGHT);
    c.fillStyle = linear(c, 0, TOP, 0, TOP + BACK_HEIGHT, [
      [0, "rgba(10,2,0,.55)"],
      [0.2, "rgba(10,2,0,0)"],
      [0.62, "rgba(10,2,0,.1)"],
      [0.8, "rgba(10,2,0,.42)"],
      [1, "rgba(10,2,0,.8)"],
    ]);
    c.fillRect(-STRAP_HALF, TOP, 2 * STRAP_HALF, BACK_HEIGHT);
    blob(c, 6, 20, 330, 330, "8,2,0", 0.95, 0.62);
    c.restore();
    // 金线：一针一针，压出一点影子。
    for (const side of [-1, 1])
      for (let y = TOP; y < TOP + BACK_HEIGHT; y += 31) {
        if (Math.abs(y) < 170) continue;
        const x = side * (half(y) - 17);
        c.lineCap = "round";
        c.lineWidth = 6;
        c.strokeStyle = "rgba(8,2,0,.8)";
        c.beginPath();
        c.moveTo(x + 1.6, y + 2.4);
        c.lineTo(x + 1.6, y + 21.4);
        c.stroke();
        c.lineWidth = 4.6;
        c.strokeStyle = linear(c, x, y, x, y + 19, [
          [0, "#a3742c"],
          [0.4, "#ffe6a4"],
          [1, "#b07c30"],
        ]);
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x, y + 19);
        c.stroke();
      }
    // 灯只照表壳附近：往下的皮和金线沉进暗处，大字就站在这里
    c.globalCompositeOperation = "source-atop";
    c.fillStyle = linear(c, 0, 236, 0, 326, [
      [0, "rgba(4,3,2,0)"],
      [0.5, "rgba(4,3,2,.45)"],
      [1, "rgba(4,3,2,.68)"],
    ]);
    c.fillRect(-240, 236, 500, TOP + BACK_HEIGHT - 236);
  });
/** 表壳：四个表耳、表冠、一圈抛光的金。不转，光就钉在上面。 */
const watchCase = () =>
  part("watch-case", 320, (c) => {
    for (const sx of [-1, 1])
      for (const sy of [-1, 1]) {
        /** 一只表耳：从壳上长出来，往里收成一只角。 */
        const lug = () => {
          c.beginPath();
          c.moveTo(sx * 236, sy * 70);
          c.bezierCurveTo(sx * 232, sy * 150, sx * 214, sy * 214, sx * 190, sy * 262);
          c.quadraticCurveTo(sx * 183, sy * 276, sx * 170, sy * 277);
          c.quadraticCurveTo(sx * 153, sy * 277, sx * 153, sy * 260);
          c.lineTo(sx * 150, sy * 150);
          c.closePath();
        };
        c.save();
        c.translate(9, 13);
        lug();
        c.fillStyle = "rgba(0,8,5,.5)";
        c.fill();
        c.restore();
        lug();
        c.fillStyle = linear(
          c,
          150 * sx,
          0,
          226 * sx,
          0,
          sx < 0
            ? [
                [0, "#7a5418"],
                [0.3, "#d9ab54"],
                [0.62, "#fff2c6"],
                [0.8, "#c08f3c"],
                [1, "#6d4714"],
              ]
            : [
                [0, "#5c3c10"],
                [0.3, "#b98a3a"],
                [0.55, "#f7dc98"],
                [0.75, "#9a6c28"],
                [1, "#4a2f0c"],
              ],
        );
        c.fill();
        c.fillStyle = linear(c, 0, sy * 150, 0, sy * 277, [
          [0, "rgba(50,28,0,.6)"],
          [0.45, "rgba(50,28,0,0)"],
          [0.9, "rgba(255,246,214,.2)"],
          [1, "rgba(50,28,0,.5)"],
        ]);
        lug();
        c.fill();
        c.lineWidth = 1.6;
        c.strokeStyle = "rgba(255,244,206,.7)";
        c.stroke();
        c.lineWidth = 3;
        c.strokeStyle = "rgba(255,250,228,.8)";
        c.beginPath();
        c.moveTo(sx * 222, sy * 116);
        c.bezierCurveTo(sx * 214, sy * 170, sx * 200, sy * 214, sx * 178, sy * 256);
        c.stroke(); // 倒角上的一线光
      }
    // 表冠
    c.beginPath();
    c.roundRect(238, -19, 24, 38, 4);
    c.fillStyle = "#6a4816";
    c.fill();
    /** 表冠的外形。 */
    const crown = () => {
      c.beginPath();
      c.roundRect(258, -34, 42, 68, 9);
    };
    c.save();
    c.translate(6, 10);
    crown();
    c.fillStyle = "rgba(0,8,5,.5)";
    c.fill();
    c.restore();
    crown();
    c.fillStyle = linear(c, 0, -34, 0, 34, [
      [0, "#5c3c10"],
      [0.16, "#e6bf68"],
      [0.32, "#fff4cc"],
      [0.5, "#c4923e"],
      [0.8, "#7c561b"],
      [1, "#3b2508"],
    ]);
    c.fill();
    for (let i = -4; i <= 4; i++) {
      const y = 33 * Math.sin((i / 5) * 1.35);
      c.fillStyle = "rgba(48,26,0,.7)";
      c.fillRect(261, y - 1.5, 36, 3);
      c.fillStyle = "rgba(255,246,214,.5)";
      c.fillRect(261, y + 1.5, 36, 1.3);
    }
    // 壳
    discShadow(c, 10, 16, 250, 22, "0,8,5", 0.7);
    disc(c, 0, 0, 250);
    c.fillStyle = conic(c, -0.9, 0, 0, GOLD);
    c.fill();
    ring(c, 250, 243);
    c.fillStyle = linear(c, -180, -180, 180, 180, [
      [0, "#fffbe6"],
      [0.4, "#d8aa52"],
      [0.7, "#7c561b"],
      [1, "#e6bd66"],
    ]);
    c.fill();
    c.lineWidth = 1.6;
    disc(c, 0, 0, 242);
    c.strokeStyle = "rgba(60,34,0,.6)";
    c.stroke();
    disc(c, 0, 0, 233);
    c.fillStyle = "#2a1a05";
    c.fill();
  });
/** 会转的外圈：墨绿的陶瓷，金的刻度和数字。 */
const watchBezel = () =>
  part("watch-bezel", 236, (c) => {
    ring(c, 231, 187);
    c.fillStyle = "#06231a";
    c.fill();
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = '700 33px "AQ B612", sans-serif';
    for (let i = 0; i < 60; i++) {
      c.save();
      c.rotate((i / 60) * TAU);
      c.fillStyle = "#f7dc94";
      if (i === 0) {
        c.beginPath();
        c.moveTo(-19, -226);
        c.lineTo(19, -226);
        c.lineTo(0, -193);
        c.closePath();
        c.fill();
      } else if (i % 10 === 0) c.fillText(String(i), 0, -208);
      else if (i % 5 === 0) {
        c.beginPath();
        c.roundRect(-3.6, -225, 7.2, 32, 2);
        c.fill();
      } else if (i % 10 !== 1 && i % 10 !== 9) {
        c.beginPath();
        c.arc(0, -209, 2.3, 0, TAU);
        c.fill();
      }
      c.restore();
    }
  });
/** 表盘：放射的拉丝、一圈刻度、表盘上的小字，还有陶瓷圈上钉住的光。 */
const watchDial = () =>
  part("watch-dial", 236, (c) => {
    ring(c, 231, 187);
    c.save();
    c.clip();
    c.fillStyle = conic(c, -0.9, 0, 0, [
      [0, "rgba(160,255,214,0)"],
      [0.1, "rgba(160,255,214,.3)"],
      [0.2, "rgba(160,255,214,0)"],
      [0.5, "rgba(0,0,0,.35)"],
      [0.62, "rgba(190,255,226,.36)"],
      [0.72, "rgba(0,0,0,.1)"],
      [1, "rgba(160,255,214,0)"],
    ]);
    c.fillRect(-240, -240, 480, 480);
    c.restore();
    disc(c, 0, 0, 188);
    c.fillStyle = conic(c, 0.6, 0, 0, GOLD);
    c.fill();
    disc(c, 0, 0, 181);
    c.save();
    c.clip();
    c.fillStyle = conic(c, -0.8, 0, 0, [
      [0, "#06281f"],
      [0.1, "#23946f"],
      [0.2, "#0a3a2d"],
      [0.38, "#0d4636"],
      [0.5, "#052019"],
      [0.62, "#279b75"],
      [0.74, "#0a3a2d"],
      [0.88, "#0c4334"],
      [1, "#06281f"],
    ]);
    c.fillRect(-190, -190, 380, 380);
    c.lineWidth = 0.7; // 放射的拉丝
    const rnd = random(8);
    for (let i = 0; i < 520; i++) {
      const a = rnd() * TAU;
      c.strokeStyle = rnd() < 0.5 ? "rgba(200,255,230,.08)" : "rgba(0,0,0,.14)";
      c.beginPath();
      c.moveTo(Math.cos(a) * 20, Math.sin(a) * 20);
      c.lineTo(Math.cos(a) * 184, Math.sin(a) * 184);
      c.stroke();
    }
    c.fillStyle = radial(c, 0, 0, 122, 182, [
      [0, "rgba(0,10,7,0)"],
      [1, "rgba(0,10,7,.8)"],
    ]);
    c.fillRect(-190, -190, 380, 380);
    c.restore();
    for (let i = 0; i < 60; i++) {
      c.save();
      c.rotate((i / 60) * TAU);
      if (i % 5) {
        c.fillStyle = "rgba(244,217,146,.85)";
        c.fillRect(-1.2, -176, 2.4, 9);
      } else {
        const w = i % 15 ? 11 : 17,
          h = i % 15 ? 34 : 42;
        c.fillStyle = "rgba(0,10,6,.6)";
        c.fillRect(-w / 2 + 3, -170, w, h + 4);
        c.fillStyle = linear(c, -w / 2, 0, w / 2, 0, [
          [0, "#fff3c8"],
          [0.48, "#e8c26a"],
          [0.52, "#8d6424"],
          [1, "#c99a45"],
        ]);
        c.fillRect(-w / 2, -173, w, h);
      }
      c.restore();
    }
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = "#f7dc94";
    c.font = '700 15px "AQ B612", sans-serif';
    c.letterSpacing = "2px";
    c.fillText("ANIMAQUILL", 1, 62);
    c.font = '400 10px "AQ B612", sans-serif';
    c.letterSpacing = "3px";
    c.fillText("AUTOMATIC", 1, 80);
  });
/** 剑形的指针，一半亮一半暗。 */
function hand(c, angle, length, width, tail = 30) {
  for (const [ox, oy, shadow] of [
    [5, 9, true],
    [0, 0, false],
  ]) {
    c.save();
    c.translate(ox, oy);
    c.rotate(angle);
    for (const side of [-1, 1]) {
      c.beginPath();
      c.moveTo(0, tail);
      c.lineTo(side * width * 0.32, tail * 0.7);
      c.lineTo(side * width * 0.5, -length * 0.72);
      c.lineTo(0, -length);
      c.closePath();
      c.fillStyle = shadow ? "rgba(0,10,6,.5)" : side < 0 ? "#fff0bf" : "#a97a2e";
      c.fill();
    }
    c.restore();
  }
}
/** 灯照在上面的样子：同一样东西，亮得多。扫过来的那道光里露出来的就是它。 */
const lit = (key, from, tone) => {
  const base = from(),
    img = keep(`${key}-lit`, base.width, base.height, (c) => {
      c.filter = tone;
      c.drawImage(base, 0, 0);
    });
  img.left = base.left;
  img.top = base.top;
  return img;
};
/** 灯照着的绸子。 */
const silkLit = () => lit("watch", watchBack, "brightness(2.3) contrast(1.12)");
/** 灯照着的表带。 */
const strapLit = () => lit("watch-strap", watchStrap, "brightness(2.6) saturate(1.15)");
/** 灯照着的表壳。 */
const caseLit = () => lit("watch-case", watchCase, "brightness(1.5) contrast(1.1)");
/** 一颗星芒：四根细尖，中间一点白。 */
function glint(c, x, y, size, alpha, turn = 0) {
  if (alpha <= 0.01) return;
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.globalCompositeOperation = "lighter";
  c.globalAlpha = alpha;
  c.fillStyle = radial(c, 0, 0, 0, size * 0.5, [
    [0, "rgba(255,244,206,.9)"],
    [0.2, "rgba(255,226,150,.35)"],
    [1, "rgba(255,210,120,0)"],
  ]);
  c.fillRect(-size / 2, -size / 2, size, size);
  c.fillStyle = radial(c, 0, 0, 0, size, [
    [0, "rgba(255,255,250,1)"],
    [0.4, "rgba(255,240,200,.7)"],
    [1, "rgba(255,226,160,0)"],
  ]);
  for (let i = 0; i < 2; i++) {
    c.rotate(Math.PI / 2);
    const w = size * 0.028;
    c.beginPath();
    c.moveTo(-size, 0);
    c.quadraticCurveTo(-w * 2, -w, 0, -w * 2.4);
    c.quadraticCurveTo(w * 2, -w, size, 0);
    c.quadraticCurveTo(w * 2, w, 0, w * 2.4);
    c.quadraticCurveTo(-w * 2, w, -size, 0);
    c.fill();
  }
  c.restore();
}
/** 灯往哪个方向扫，也是表镜上反光斜着的角度。 */
const LAMP_ANGLE = 0.86;
/** 灯照亮的那条光从中间到边有多宽。 */
const LAMP_REACH = 430;
/** 灯这一刻扫到哪里，沿着它走的方向量。 */
const lampAt = (s) => lerp(-820, 1080, s.p);
/** 绸子这一刻放大多少。 */
const silkZoom = (s) => push(s.p, 0.1);
/** 表带这一刻放大多少：它近一点，和绸子错开，有远近。 */
const strapZoom = (s) => push(s.p, 0.04);

/** 灯照亮的那一层：先在一张半大的画布上摆好，只留灯照到的一条，再盖上来。 */
function lampLight(c, s, paint) {
  const at = lampAt(s),
    ux = Math.cos(LAMP_ANGLE),
    uy = Math.sin(LAMP_ANGLE),
    half = keep("watch-beam", BACK_WIDTH / 2, BACK_HEIGHT / 2, () => {}),
    g = half.getContext("2d");
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "copy";
  g.fillStyle = "rgba(0,0,0,0)";
  g.fillRect(0, 0, half.width, half.height);
  g.globalCompositeOperation = "source-over";
  g.scale(0.5, 0.5);
  g.translate(-LEFT, -TOP);
  paint(g);
  g.globalCompositeOperation = "destination-in";
  g.fillStyle = linear(
    g,
    ux * (at - LAMP_REACH),
    uy * (at - LAMP_REACH),
    ux * (at + LAMP_REACH),
    uy * (at + LAMP_REACH),
    [
      [0, "rgba(0,0,0,0)"],
      [0.22, "rgba(0,0,0,.1)"],
      [0.42, "rgba(0,0,0,.7)"],
      [0.5, "rgba(0,0,0,1)"],
      [0.6, "rgba(0,0,0,1)"],
      [0.68, "rgba(0,0,0,.45)"],
      [0.8, "rgba(0,0,0,.1)"],
      [1, "rgba(0,0,0,0)"],
    ],
  );
  g.fillRect(LEFT, TOP, BACK_WIDTH, BACK_HEIGHT);
  c.drawImage(half, LEFT, TOP, BACK_WIDTH, BACK_HEIGHT);
}
/** 大字后面压的一条暗带，上下化开。字不跟着镜头放大，带子也不跟。 */
function wordShade(c, s) {
  /** 画面上的高度换成这个世界里的。 */
  const y = (at) => at / s.zoom;
  c.fillStyle = linear(c, 0, y(290), 0, y(730), [
    [0, "rgba(0,9,7,0)"],
    [0.12, "rgba(0,9,7,.2)"],
    [0.26, "rgba(0,9,7,.58)"],
    [0.72, "rgba(0,9,7,.58)"],
    [0.87, "rgba(0,9,7,.2)"],
    [1, "rgba(0,9,7,0)"],
  ]);
  c.fillRect(LEFT, y(290), BACK_WIDTH, y(440));
}
/** 表带比画面长：挪开了也不露头，两头照着镜子接下去。 */
function longerStrap(c, zoom) {
  const strap = watchStrap(),
    gap = 200; // 正中这么高的一截被表壳挡着，没有皮
  c.save();
  c.scale(zoom, zoom);
  for (const [from, end] of [
    [-gap, TOP],
    [gap, TOP + BACK_HEIGHT],
  ]) {
    const long = Math.abs(end - from),
      top = Math.min(from, end),
      out = Math.sign(end);
    for (let i = 1; i <= 3; i++) {
      c.save();
      c.translate(0, end + out * (long * (i - 0.5) - i)); // 这一截的正中；每截叠住一点，接缝看不见
      c.scale(1, i % 2 ? -1 : 1);
      c.drawImage(
        strap,
        0,
        top - strap.top,
        strap.width,
        long,
        strap.left,
        -long / 2,
        strap.width,
        long,
      );
      c.restore();
    }
  }
  c.restore();
}

/** 背景：墨绿的绸子。表被挪开时，灯照在绸子上的光单独画在这里。 */
function back(c, s) {
  lay(c, watchBack(), silkZoom(s));
  if (s.moved) lampLight(c, s, (g) => lay(g, silkLit(), silkZoom(s)));
}
/** 整块表：影子、表带、表壳、转着的外圈、表盘、三根针，和从左上扫到右下的灯。时针和分针飞转，停在十点零八分。 */
function ball(c, s, k) {
  const dt = s.t - s.from,
    at = lampAt(s);
  /** 灯离这一点多近，0 到 1。 */
  const near = (x, y, wide) =>
    Math.max(0, 1 - Math.abs(x * Math.cos(LAMP_ANGLE) + y * Math.sin(LAMP_ANGLE) - at) / wide);
  c.save();
  c.scale(k, k);
  blob(c, 26, 40, 430, 430, "0,10,6", 0.8, 0.4);
  if (s.moved) longerStrap(c, strapZoom(s));
  lay(c, watchStrap(), strapZoom(s));
  put(c, watchCase());
  c.restore();
  lampLight(c, s, (g) => {
    if (!s.moved) lay(g, silkLit(), silkZoom(s));
    g.save();
    g.scale(k, k);
    if (!s.moved) blob(g, 26, 40, 430, 430, "0,10,6", 0.6, 0.4);
    lay(g, strapLit(), strapZoom(s));
    put(g, caseLit());
    g.restore();
  });
  if (!s.moved) wordShade(c, s);
  c.save();
  c.scale(k, k);
  put(c, watchBezel(), 0, 0, 1, s.spin);
  put(c, watchDial());
  // 两根针从前半圈飞过来，冲过头一点再停住；分针走一圈，时针走一格，和真表一样
  const rest = 1 - spring(dt + 0.045, { freq: 3.1, damping: 0.66 }),
    minute = 0.82 - rest * TAU * 0.8 + s.p * 0.05,
    hour = -0.96 - (rest * TAU * 0.8) / 12 + s.p * 0.02;
  const fast = clamp((rest - 0.02) / 0.5); // 飞得快的时候拖一片扇形的光
  if (fast > 0) {
    c.beginPath();
    c.moveTo(0, 0);
    const long = 1.5 * fast;
    c.arc(0, 0, 150, minute - Math.PI / 2 - long, minute - Math.PI / 2);
    c.closePath();
    c.fillStyle = conic(c, minute - Math.PI / 2 - long, 0, 0, [
      [0, "rgba(255,226,150,0)"],
      [long / TAU, `rgba(255,232,170,${0.5 * fast})`],
      [Math.min(long / TAU + 0.001, 1), "rgba(255,226,150,0)"],
      [1, "rgba(255,226,150,0)"],
    ]);
    c.fill();
  }
  hand(c, hour, 100, 26);
  hand(c, minute, 152, 20);
  for (const [ox, oy, color] of [
    [6, 11, "rgba(0,10,6,.45)"],
    [0, 0, "#ff8a3c"],
  ]) {
    // 秒针和圆一起转
    c.save();
    c.translate(ox, oy);
    c.rotate(s.spin + 2.4);
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(-3.2, 54);
    c.lineTo(3.2, 54);
    c.lineTo(1.4, -170);
    c.lineTo(-1.4, -170);
    c.fill();
    disc(c, 0, 44, 12);
    c.fill();
    c.restore();
  }
  disc(c, 0, 0, 14);
  c.fillStyle = conic(c, 0.3, 0, 0, GOLD);
  c.fill();
  disc(c, 0, 0, 5);
  c.fillStyle = "#3b2508";
  c.fill();
  // 表镜上的反光：灯照过来时一整条窗子一样的亮斜着过去，表镜看得出是鼓的
  c.save();
  disc(c, 0, 0, 231);
  c.clip();
  c.globalCompositeOperation = "screen";
  c.rotate(LAMP_ANGLE);
  for (const [off, w, a] of [
    [0, 120, 0.42],
    [104, 26, 0.26],
  ]) {
    const x = at * 0.92 + off;
    c.beginPath();
    c.moveTo(x - w / 2 - 26, -260);
    c.quadraticCurveTo(x - w / 2 + 34, 0, x - w / 2 - 26, 260);
    c.lineTo(x + w / 2 - 26, 260);
    c.quadraticCurveTo(x + w / 2 + 34, 0, x + w / 2 - 26, -260);
    c.closePath();
    c.fillStyle = linear(c, 0, -240, 0, 240, [
      [0, `rgba(235,255,244,${a})`],
      [0.55, `rgba(235,255,244,${a * 0.55})`],
      [1, `rgba(235,255,244,${a * 0.9})`],
    ]);
    c.fill();
  }
  c.restore();
  // 灯在抛光的壳边上滑过去的一段亮
  c.save();
  c.globalCompositeOperation = "lighter";
  const slide = lerp(-2.9, 1.3, s.p);
  for (const [r, w, a] of [
    [246, 6, 0.95],
    [237, 5, 0.6],
  ]) {
    arcFade(c, r, slide - 1.1, 1.3, w, "255,248,220", a);
    arcFade(c, r, slide + Math.PI - 0.8, 0.9, w, "255,226,160", a * 0.6);
  }
  c.restore();
  glint(c, -188, -214, 150, near(-188, -214, 260) ** 1.5, 0.2 + s.p * 0.5);
  glint(c, 279, -20, 170, near(279, -20, 260) ** 1.5, 0.1 + s.p * 0.5);
  glint(c, 176, 172, 130, near(176, 172, 220) ** 1.5, 0.3 + s.p * 0.4);
  c.restore();
}
/** 表被挪开时，大字后面的暗带留在原处，压在表的上面。 */
function front(c, s) {
  if (s.moved) wordShade(c, s);
}

export const watch = world(
  [watchBack, watchStrap, watchCase, watchBezel, watchDial, silkLit, strapLit, caseLit],
  { back, ball, front },
);
