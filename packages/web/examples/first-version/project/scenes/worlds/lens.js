// 相机的世界：正对着机身上的镜头，光圈越收越小，星芒越射越长。那个圆是镜片，光圈的叶子跟着圆转。
import { clamp, lerp, ease, random } from "../../code/motion.js";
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
  conic,
  disc,
  ring,
  fillAll,
  arcFade,
  blob,
  discShadow,
  grain,
} from "./brushes.js";

/** 机身：紫色的皮革，上下夹着两块拉丝的金属。 */
const cameraBack = () =>
  scenery("camera", (c) => {
    fillAll(c, "#2b1450");
    // 皮革：一粒一粒的，只画亮边和暗边。
    const rnd = random(33);
    for (let i = 0; i < 48000; i++) {
      const x = LEFT + rnd() * BACK_WIDTH,
        y = TOP + rnd() * BACK_HEIGHT,
        r = 1.8 + rnd() * 3.2;
      c.fillStyle = "rgba(10,2,26,.5)";
      c.beginPath();
      c.ellipse(x + 1, y + 1.3, r, r * 0.8, rnd() * 3, 0, TAU);
      c.fill();
      c.fillStyle = `rgba(${96 + rnd() * 50},${56 + rnd() * 30},${160 + rnd() * 50},.34)`;
      c.beginPath();
      c.ellipse(x - 0.6, y - 0.8, r * 0.72, r * 0.55, rnd() * 3, 0, TAU);
      c.fill();
    }
    fillAll(
      c,
      linear(c, -500, -900, 500, 1100, [
        [0, "rgba(190,130,255,.24)"],
        [0.4, "rgba(20,4,50,.1)"],
        [1, "rgba(6,0,20,.8)"],
      ]),
    );
    /** 一块拉丝的金属，从 y0 到 y1。 */
    const plate = (y0, y1, list) => {
      c.fillStyle = linear(c, 0, y0, 0, y1, list);
      c.fillRect(LEFT, y0, BACK_WIDTH, y1 - y0);
      for (let i = 0; i < (y1 - y0) * 0.7; i++) {
        c.fillStyle = rnd() < 0.5 ? "rgba(255,255,255,.05)" : "rgba(0,0,0,.09)";
        c.fillRect(LEFT, y0 + rnd() * (y1 - y0 - 12), BACK_WIDTH, 1);
      }
    };
    const top = -404,
      low = 690;
    plate(TOP, top, [
      [0, "#0d0718"],
      [0.35, "#1f1732"],
      [0.72, "#40355c"],
      [0.93, "#5c507c"],
      [0.955, "#b9abd8"],
      [0.972, "#4a3f62"],
      [1, "#0a0414"],
    ]);
    plate(low, TOP + BACK_HEIGHT, [
      [0, "#0a0414"],
      [0.012, "#d8ccf0"],
      [0.03, "#584c78"],
      [0.4, "#221a36"],
      [1, "#0b0616"],
    ]);
    c.fillStyle = linear(c, 0, top, 0, top + 64, [
      [0, "rgba(4,0,14,.85)"],
      [1, "rgba(4,0,14,0)"],
    ]);
    c.fillRect(LEFT, top, BACK_WIDTH, 64);
    grain(c, 0.12);
  });
/** 镜筒：只比镜片大一圈，跟圆一样钉住，不跟着机身往前冲，圆才不会胀。 */
const lensBarrel = () =>
  part("lens-barrel", 420, (c) => {
    discShadow(c, 24, 44, 292, 90, "4,0,14", 0.95);
    /** 黑色金属的反光，从角度 a 开始绕一圈。 */
    const black = (a) =>
      conic(c, a, 0, 0, [
        [0, "#0c0a12"],
        [0.09, "#6d6880"],
        [0.16, "#17141f"],
        [0.42, "#08070c"],
        [0.55, "#3f3a50"],
        [0.62, "#100e16"],
        [0.86, "#08070c"],
        [1, "#0c0a12"],
      ]);
    for (const [r, a] of [
      [292, -2.7],
      [276, -2.4],
      [262, -2.2],
    ]) {
      disc(c, 0, 0, r);
      c.fillStyle = black(a);
      c.fill();
      c.lineWidth = 1.6;
      c.strokeStyle = "rgba(210,200,240,.4)";
      c.stroke();
    }
    for (let i = 0; i < 80; i++) {
      // 对焦环的滚花
      c.save();
      c.rotate((i / 80) * TAU);
      c.fillStyle = "rgba(0,0,0,.75)";
      c.fillRect(278, -6.5, 13, 13);
      c.fillStyle = "rgba(230,220,255,.24)";
      c.fillRect(278, -8, 13, 1.8);
      c.restore();
    }
    ring(c, 271, 267);
    c.fillStyle = conic(c, -2.5, 0, 0, [
      [0, "#5c0a18"],
      [0.1, "#e64a5a"],
      [0.2, "#7c1020"],
      [0.55, "#c22a3e"],
      [0.7, "#560814"],
      [1, "#5c0a18"],
    ]);
    c.fill();
  });
/** 镜片上的反光：镀膜的几个色圈，和柔光箱的四格窗。 */
const lensGlass = () =>
  part("lens-glass", RADIUS + 4, (c) => {
    disc(c, 0, 0, RADIUS);
    c.clip();
    c.fillStyle = radial(c, 0, 0, 120, RADIUS, [
      [0, "rgba(6,0,24,0)"],
      [0.62, "rgba(6,0,24,.12)"],
      [1, "rgba(4,0,16,.9)"],
    ]);
    c.fillRect(-RADIUS, -RADIUS, 2 * RADIUS, 2 * RADIUS);
    c.globalCompositeOperation = "lighter";
    // 镀膜的反光：紫、青、琥珀，几个大小不一的淡圆，落在一条斜线上。
    for (const [x, y, r, color, a] of [
      [-104, -112, 132, "110,60,255", 0.22],
      [92, 100, 92, "20,200,220", 0.24],
      [134, 146, 46, "255,150,60", 0.4],
    ]) {
      c.fillStyle = radial(c, x, y, 0, r, [
        [0, `rgba(${color},${a * 0.35})`],
        [0.8, `rgba(${color},${a * 0.5})`],
        [0.95, `rgba(${color},${a})`],
        [1, `rgba(${color},0)`],
      ]);
      disc(c, x, y, r);
      c.fill();
    }
    // 柔光箱：顺着镜片弯的四格窗。
    c.filter = "blur(1.4px)";
    for (const [r0, r1] of [
      [206, 170],
      [164, 132],
    ])
      for (const [a0, a1] of [
        [-2.72, -2.28],
        [-2.23, -1.8],
      ]) {
        c.beginPath();
        c.arc(0, 0, r0, a0, a1);
        c.arc(-14, -14, r1 - 12, a1, a0, true);
        c.closePath();
        c.fillStyle = linear(c, -190, -190, -60, -60, [
          [0, "rgba(240,232,255,.85)"],
          [1, "rgba(160,130,255,.16)"],
        ]);
        c.fill();
      }
    arcFade(c, 224, 0.1, 1.3, 8, "255,150,190", 0.6);
  });
/** 光圈有几片叶子。 */
const BLADES = 9;
/** 背景：相机的机身。 */
function back(c, s) {
  lay(c, cameraBack(), push(s.p, 0.07));
}
/** 整个镜头：镜筒、收拢的光圈叶片、镜片的反光，和从光圈里射出来的星芒。最后快门一响，闪一下。 */
function ball(c, s, k) {
  c.save();
  c.scale(k, k);
  put(c, lensBarrel());
  ring(c, 255, 244);
  c.fillStyle = conic(c, -2.7, 0, 0, [
    [0, "#3b3552"],
    [0.1, "#fff"],
    [0.2, "#4b4466"],
    [0.5, "#181422"],
    [0.6, "#b9aee0"],
    [0.7, "#221d30"],
    [1, "#3b3552"],
  ]);
  c.fill();
  disc(c, 0, 0, 247);
  c.clip();
  // 光圈后面的光。
  const shut = ease.inOutCubic(clamp(s.p * 1.08)),
    open = lerp(184, 58, shut);
  c.fillStyle = radial(
    c,
    0,
    0,
    0,
    200,
    [
      [0, "#fffbe6"],
      [0.22, "#ffdf8a"],
      [0.5, "#ff8a4a"],
      [0.78, "#ff3d7f"],
      [1, "#7a1fd0"],
    ],
    0,
    26,
  );
  c.fillRect(-RADIUS, -RADIUS, 2 * RADIUS, 2 * RADIUS);
  /** 光圈的开口是个九边形：第 i 个角在哪里。 */
  const corner = (i) => {
    const a = s.spin + (i / BLADES) * TAU,
      r = open / Math.cos(Math.PI / BLADES);
    return [Math.cos(a) * r, Math.sin(a) * r];
  };
  /** 从第 i 个角沿着边往外走，走到圆外的那一点。 */
  const ray = (i) => {
    const [x, y] = corner(i),
      [px, py] = corner(i - 1),
      d = Math.hypot(x - px, y - py);
    return [x + ((x - px) / d) * 420, y + ((y - py) / d) * 420];
  };
  // 每一片叶子从九边形的一条边一直铺到圆外，正好一片压一片。
  for (let i = 0; i < BLADES; i++) {
    const a = corner(i),
      b = corner(i + 1),
      ea = ray(i),
      eb = ray(i + 1),
      mid = s.spin + ((i + 0.5) / BLADES) * TAU;
    c.beginPath();
    c.moveTo(...a);
    c.lineTo(...b);
    c.lineTo(...eb);
    c.lineTo(...ea);
    c.closePath();
    // 自己的刃口亮，往里走进下一片的影子里；朝着光的几片整个亮一些。
    const lit = 0.5 + 0.5 * Math.cos(mid + 2.2),
      glow = lit * lit,
      ux = (ea[0] - a[0]) / 420,
      uy = (ea[1] - a[1]) / 420,
      x = (a[0] + ea[0] * 0.25) * 0.8,
      y = (a[1] + ea[1] * 0.25) * 0.8;
    c.fillStyle = linear(c, x, y, x - uy * 175, y + ux * 175, [
      [0, `hsl(${284 - lit * 44} 52% ${26 + glow * 46}%)`],
      [0.12, `hsl(${280 - lit * 40} 50% ${19 + glow * 36}%)`],
      [0.6, `hsl(268 48% ${12 + glow * 20}%)`],
      [1, `hsl(262 60% ${5 + glow * 7}%)`],
    ]);
    c.fill();
    c.beginPath();
    c.moveTo(...a);
    c.lineTo(...ea);
    c.lineWidth = 2.6;
    c.strokeStyle = `rgba(236,220,255,${0.3 + glow * 0.6})`;
    c.stroke();
    c.beginPath();
    c.moveTo(...a);
    c.lineTo(...b);
    c.lineWidth = 3.4;
    c.strokeStyle = "rgba(255,196,130,.95)";
    c.stroke();
  }
  c.globalCompositeOperation = "lighter";
  blob(c, 0, 0, open * 2.1, open * 2.1, "255,110,90", 0.5);
  c.globalCompositeOperation = "source-over";
  put(c, lensGlass());
  c.restore();
  // 星芒：九片叶子的光圈，收得越小，十八道光射得越长。它盖过镜筒，跟着叶片转。
  c.save();
  c.scale(k, k);
  c.rotate(s.spin);
  c.globalCompositeOperation = "lighter";
  for (let i = 0; i < 2 * BLADES; i++) {
    const long = lerp(120, i % 2 ? 330 : 520, shut),
      wide = lerp(2, i % 2 ? 4 : 6.5, shut);
    c.save();
    c.rotate((i / (2 * BLADES)) * TAU + Math.PI / BLADES);
    c.fillStyle = linear(c, 0, 0, long, 0, [
      [0, `rgba(255,236,190,${0.8 * shut})`],
      [0.3, `rgba(255,176,116,${0.5 * shut})`],
      [1, "rgba(255,80,140,0)"],
    ]);
    c.beginPath();
    c.moveTo(0, -wide);
    c.lineTo(long, 0);
    c.lineTo(0, wide);
    c.fill();
    c.restore();
  }
  blob(c, 0, 0, 400, 400, "255,110,70", 0.2 * shut);
  blob(c, 0, 0, 46, 46, "255,246,220", 0.6 * shut);
  // 快门一响：最后一两帧闪一下，只亮在镜头里和它周围一小圈。这时候全片正一路暗下去，不能整屏闪白。
  const flash = clamp((s.p - 0.7) / 0.3) ** 1.5;
  if (flash > 0) {
    // 提亮用减淡：皮革和金属亮起来，黑的还是黑的，不发灰
    c.globalCompositeOperation = "color-dodge";
    blob(c, 0, 0, 620, 620, "226,190,214", 0.4 * flash, 0.1);
    c.globalCompositeOperation = "lighter";
    blob(c, 0, 0, 300, 300, "255,244,226", 0.6 * flash, 0.08 + 0.12 * flash);
  }
  c.restore();
}

export const lens = world([cameraBack, lensBarrel, lensGlass], { back, ball });
