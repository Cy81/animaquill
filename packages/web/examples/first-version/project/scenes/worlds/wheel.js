// 车轮的世界：夜里的隧道，一辆红色跑车往右冲。那个圆是前轮，越转越快，后面甩出火星。
import { lerp, ease, random } from "../../code/motion.js";
import {
  TAU,
  RADIUS,
  WIDTH,
  CENTER_X,
  LEFT,
  TOP,
  BACK_WIDTH,
  BACK_HEIGHT,
  keep,
  scenery,
  band,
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
  grain,
  vignette,
  lattice,
} from "./brushes.js";

/** 轮胎着地的高度。 */
const GROUND = 246;
/** 一道光：头圆而亮，尾巴越拖越细。 */
const streak = (color) =>
  keep(`streak${color}`, 512, 64, (c) => {
    /** 一道尾巴：从 from 开始变粗，最粗的一半是 half。 */
    const tail = (half, from, paint) => {
      c.beginPath();
      c.moveTo(from, 32);
      c.quadraticCurveTo(310, 32 - half, 466, 32 - half);
      c.quadraticCurveTo(486, 32 - half, 488, 32);
      c.quadraticCurveTo(486, 32 + half, 466, 32 + half);
      c.quadraticCurveTo(310, 32 + half, from, 32);
      c.fillStyle = paint;
      c.fill();
    };
    c.filter = "blur(6px)";
    tail(
      11,
      10,
      linear(c, 0, 0, 480, 0, [
        [0, `rgba(${color},0)`],
        [0.6, `rgba(${color},.5)`],
        [1, `rgba(${color},.8)`],
      ]),
    );
    c.filter = "blur(1.6px)";
    tail(
      3.4,
      90,
      linear(c, 90, 0, 480, 0, [
        [0, `rgba(${color},0)`],
        [0.6, `rgba(${color},.9)`],
        [1, "#fff"],
      ]),
    );
  });
/** 夜里的隧道和湿的路面。 */
const roadBack = () =>
  scenery("road", (c) => {
    fillAll(
      c,
      linear(c, 0, TOP, 0, GROUND, [
        [0, "#02040a"],
        [0.45, "#06142a"],
        [1, "#0f3a5c"],
      ]),
    );
    const rnd = random(90);
    c.save();
    c.globalCompositeOperation = "screen"; // 隧道的灯糊成一条一条
    for (let i = 0; i < 26; i++) {
      const y = -900 + i * 20 + rnd() * 16,
        w = 500 + rnd() * 600;
      blob(
        c,
        LEFT + rnd() * BACK_WIDTH,
        y,
        w,
        5 + rnd() * 26,
        ["40,120,210", "255,90,50", "255,190,110", "70,170,255"][i % 4],
        0.2 + rnd() * 0.3,
        0.1,
      );
    }
    c.restore();
    c.fillStyle = linear(c, 0, GROUND - 60, 0, TOP + BACK_HEIGHT, [
      [0, "#22384f"],
      [0.12, "#101d30"],
      [0.5, "#080d18"],
      [1, "#020308"],
    ]);
    c.fillRect(LEFT, GROUND - 60, BACK_WIDTH, BACK_HEIGHT);
    for (let i = 0; i < 900; i++) {
      const d = rnd() ** 1.6,
        y = GROUND + 6 + d * 820;
      c.fillStyle = rnd() < 0.5 ? `rgba(150,190,240,${0.03 + rnd() * 0.08})` : "rgba(0,0,0,.25)";
      c.fillRect(LEFT + rnd() * BACK_WIDTH - 300, y, 200 + rnd() * 700, 1 + d * 5);
    } // 路面被速度拉成横条
    c.save();
    c.globalCompositeOperation = "screen"; // 湿路面上车身的红、刹车的橙
    blob(c, 0, GROUND + 90, 900, 170, "255,24,20", 0.55);
    blob(c, 0, GROUND + 260, 330, 420, "255,110,30", 0.3);
    c.restore();
    c.fillStyle = linear(c, 0, 150, 0, GROUND + 70, [
      [0, "rgba(0,0,2,1)"],
      [0.55, "rgba(0,0,2,.96)"],
      [1, "rgba(0,0,2,0)"],
    ]);
    c.fillRect(LEFT, 150, BACK_WIDTH, GROUND - 80); // 车底的影子
    grain(c, 0.1);
    vignette(c, "0,0,4", 0.6, 620);
  });
/** 红色跑车的一段车身，正中的轮拱是挖空的。 */
const carBody = () =>
  band("car", -520, 216, (c) => {
    // 车往右开：左边是车门，轮拱鼓起来，往右压低成车头。
    /** 车身上沿的线，往下挪 dy。 */
    const top = (dy) => {
      c.bezierCurveTo(-420, -440 + dy, -270, -486 + dy, -30, -452 + dy);
      c.bezierCurveTo(210, -418 + dy, 420, -290 + dy, LEFT + BACK_WIDTH, -196 + dy);
    };
    /** 车身的外形。 */
    const shape = () => {
      c.beginPath();
      c.moveTo(LEFT, -392);
      top(0);
      c.lineTo(LEFT + BACK_WIDTH, 160);
      c.lineTo(LEFT, 160);
      c.closePath();
    };
    shape();
    c.fillStyle = linear(c, 0, -470, 0, 160, [
      [0, "#ff6a55"],
      [0.05, "#ff2f26"],
      [0.2, "#d8040f"],
      [0.4, "#6a000a"],
      [0.5, "#2c0008"],
      [0.56, "#7c000c"],
      [0.76, "#e80c18"],
      [1, "#3c0006"],
    ]);
    c.fill();
    c.save();
    shape();
    c.clip();
    // 隧道的灯顺着车身流过去：一道硬的，一道软的。
    c.filter = "blur(14px)";
    c.strokeStyle = "rgba(255,150,130,.8)";
    c.lineWidth = 40;
    c.beginPath();
    c.moveTo(LEFT, -340);
    top(52);
    c.stroke();
    c.filter = "blur(2.5px)";
    c.strokeStyle = "rgba(255,244,236,.96)";
    c.lineWidth = 9;
    c.beginPath();
    c.moveTo(LEFT, -356);
    top(36);
    c.stroke();
    // 腰线：上面亮、下面暗，一刀折过去。
    c.filter = "blur(1.5px)";
    c.lineWidth = 5;
    c.strokeStyle = "rgba(255,150,136,.85)";
    c.beginPath();
    c.moveTo(LEFT, -178);
    c.quadraticCurveTo(-420, -206, -300, -128);
    c.moveTo(296, -168);
    c.quadraticCurveTo(440, -160, LEFT + BACK_WIDTH, -96);
    c.stroke();
    c.filter = "none";
    // 前轮后面的出风口。
    c.beginPath();
    c.moveTo(-600, -96);
    c.lineTo(-388, -128);
    c.quadraticCurveTo(-352, -40, -366, 62);
    c.lineTo(-600, 40);
    c.closePath();
    c.fillStyle = linear(c, -600, 0, -350, 0, [
      [0, "#22252c"],
      [1, "#020204"],
    ]);
    c.fill();
    c.save();
    c.clip();
    c.lineWidth = 9;
    c.strokeStyle = "#5a0008";
    for (let i = 0; i < 5; i++) {
      c.beginPath();
      c.moveTo(-600, -66 + i * 32);
      c.lineTo(-340, -98 + i * 34);
      c.stroke();
    }
    c.restore();
    c.lineWidth = 4;
    c.strokeStyle = "rgba(255,150,140,.9)";
    c.beginPath();
    c.moveTo(-600, -98);
    c.lineTo(-388, -130);
    c.stroke();
    // 车头灯：一把细长的刀。
    c.beginPath();
    c.moveTo(372, -224);
    c.quadraticCurveTo(480, -196, 600, -150);
    c.lineTo(600, -112);
    c.quadraticCurveTo(480, -150, 372, -224);
    c.fillStyle = "#07090f";
    c.fill();
    c.filter = "blur(1px)";
    c.lineWidth = 9;
    c.strokeStyle = "#eaf6ff";
    c.beginPath();
    c.moveTo(392, -214);
    c.quadraticCurveTo(490, -182, 600, -136);
    c.stroke();
    c.filter = "none";
    c.globalCompositeOperation = "lighter";
    blob(c, 540, -160, 190, 100, "120,190,255", 0.5);
    c.globalCompositeOperation = "source-over";
    // 侧裙：碳纤维黑，沿上一线冷光。
    c.fillStyle = linear(c, 0, 108, 0, 160, [
      [0, "#1a1f29"],
      [1, "#010102"],
    ]);
    c.fillRect(LEFT, 108, BACK_WIDTH, 60);
    c.fillStyle = "rgba(180,214,255,.75)";
    c.fillRect(LEFT, 108, BACK_WIDTH, 2.5);
    c.restore();
    c.fillStyle = "#000002";
    c.fillRect(LEFT, 157, BACK_WIDTH, 59); // 车底
    // 轮拱：挖空，里面黑，边上一圈反光。
    disc(c, 0, -4, 300);
    c.save();
    c.clip();
    c.fillStyle = radial(c, 0, 0, 240, 300, [
      [0, "#000"],
      [0.7, "#050308"],
      [1, "#2a0408"],
    ]);
    c.fillRect(-300, -310, 600, 490);
    c.restore();
    c.lineWidth = 8;
    c.strokeStyle = linear(c, -300, -300, 300, 0, [
      [0, "#ffc4b8"],
      [0.35, "#ff3a34"],
      [1, "#5a000a"],
    ]);
    c.beginPath();
    c.arc(0, -4, 302, Math.PI - 0.36, 0.36);
    c.stroke();
  });
/** 车轮里不转的：轮胎的光、刹车盘、卡钳。 */
const wheelBack = () =>
  part("wheel-back", RADIUS + 4, (c) => {
    disc(c, 0, 0, RADIUS);
    c.fillStyle = conic(c, -2.6, 0, 0, [
      [0, "#17181d"],
      [0.1, "#5b606c"],
      [0.2, "#1b1c22"],
      [0.5, "#0a0a0d"],
      [0.62, "#2f343d"],
      [0.72, "#0d0d11"],
      [1, "#17181d"],
    ]);
    c.fill();
    c.lineWidth = 5;
    disc(c, 0, 0, RADIUS - 2.5);
    c.strokeStyle = conic(c, -2.7, 0, 0, [
      [0, "#5c7390"],
      [0.1, "#e6f2ff"],
      [0.22, "#4a5c74"],
      [0.42, "#1c2430"],
      [0.55, "#ff6a3a"],
      [0.7, "#5a2018"],
      [0.85, "#34465c"],
      [1, "#5c7390"],
    ]);
    c.stroke(); // 胎肩的一圈光，圆的边要看得见
    for (const r of [240, 212]) {
      disc(c, 0, 0, r);
      c.lineWidth = 1.6;
      c.strokeStyle = "rgba(190,205,230,.22)";
      c.stroke();
    }
    disc(c, 0, 0, 200);
    c.fillStyle = "#050507";
    c.fill();
    disc(c, 0, 0, 134);
    c.fillStyle = radial(c, 0, 0, 50, 134, [
      [0, "#160400"],
      [0.6, "#5a1400"],
      [0.88, "#e85a10"],
      [0.95, "#ffb040"],
      [1, "#5a1a00"],
    ]);
    c.fill(); // 烧红的刹车盘
    c.fillStyle = "rgba(30,4,0,.6)";
    for (let i = 0; i < 40; i++)
      for (let j = 0; j < 3; j++) {
        const a = (i / 40) * TAU + j * 0.06,
          r = 80 + j * 21;
        disc(c, Math.cos(a) * r, Math.sin(a) * r, 3.4);
        c.fill();
      }
    c.beginPath();
    c.arc(0, 0, 176, 2.5, 3.72);
    c.arc(0, 0, 104, 3.72, 2.5, true);
    c.closePath();
    c.fillStyle = linear(c, -170, -60, -80, 90, [
      [0, "#fff06a"],
      [0.5, "#ffc400"],
      [1, "#a86a00"],
    ]);
    c.fill();
  });
/** 辐条的外形，第一次用时算好留着。 */
let spokes;
/** 五组双辐条。 */
const rim = () => {
  if (spokes) return spokes;
  const path = new Path2D();
  for (let i = 0; i < 5; i++)
    for (const side of [-1, 1]) {
      const a = (i / 5) * TAU;
      /** 离轮心 r、偏开 da 的一点。 */
      const at = (r, da) => [Math.cos(a + da) * r, Math.sin(a + da) * r];
      path.moveTo(...at(38, side * 0.1));
      path.lineTo(...at(190, side * 0.235));
      path.lineTo(...at(190, side * 0.36));
      path.lineTo(...at(46, side * 0.62));
      path.closePath();
    }
  return (spokes = path);
};
/** 背景：隧道、路面、往后飞的光带，和往前一冲的车身。车轮挪开以后，露出来的是空的轮拱。 */
function back(c, s, k) {
  const z = push(s.p, 0.08),
    hues = ["90,190,255", "255,70,60", "255,190,90", "210,230,255"].map(streak);
  lay(c, roadBack(), z);
  /** 一片光带：从第 from 道起画 count 道，别的几个量都按这一道的远近 q（0 到 1）算。 */
  const rush = (from, count, y, thick, long, pace, alpha) => {
    for (let i = from; i < from + count; i++) {
      const q = (i * 0.61803) % 1,
        u = (i * 0.75488) % 1,
        l = long(q),
        span = WIDTH + 2 * l,
        x = -CENTER_X - l + ((((u * span - s.t * pace(q)) % span) + span) % span),
        h = thick(q) * 1.33;
      c.globalAlpha = alpha(q);
      c.save();
      c.translate(x + l, y(q));
      c.scale(-1, 1);
      c.drawImage(hues[i % 4], 0, -h / 2, l, h);
      c.restore();
    }
    c.globalAlpha = 1;
  };
  // 上面是隧道的灯，下面是路面的反光，越近越粗越快。
  c.globalCompositeOperation = "lighter";
  rush(
    0,
    26,
    (q) => -500 - q * 450,
    (q) => 16 + q * 90,
    (q) => 460 + q * 700,
    (q) => 3400 + q * 3400,
    (q) => 0.55 + q * 0.45,
  );
  rush(
    40,
    26,
    (q) => GROUND + 14 + q * q * 780,
    (q) => 8 + q * 110,
    (q) => 420 + q * 900,
    (q) => 3000 + q * 5200,
    (q) => 0.4 + q * 0.55,
  );
  c.globalCompositeOperation = "source-over";
  blob(c, 0, GROUND + 14, 560, 44, "0,0,0", 0.95, 0.3);
  c.save();
  c.scale(k, k);
  // 车身往前一冲：车头抬起来一点，压着轮子震。轮子钉在正中，动的是壳。
  c.save();
  c.translate(-20 + 40 * ease.outExpo(s.p), 3 * Math.sin(s.t * 90));
  c.rotate(-0.018 * ease.outCubic(s.p));
  lay(c, carBody(), 1 + (z - 1) * 0.25);
  c.restore();
  c.restore();
}
/** 车轮：轮胎、烧红的刹车盘、越转越快的辐条，和从着地的地方甩出来的火星。 */
function ball(c, s, k) {
  c.save();
  c.scale(k, k);
  put(c, wheelBack());
  // 最后一个世界，后面就是收缩：转速放开，越转越快。拖影有多宽，由这一刻的转速定。
  const spin = s.spin + 1.8 * s.p * s.p,
    smear = 0.28 + 0.4 * s.p;
  for (const a of [0, Math.PI]) arcFade(c, 226, spin + a - smear, 1.9 + smear, 9, "255,210,31", 1);
  [
    [216, 0.4, 0.75],
    [231, 2.6, 0.55],
    [243, 4.6, 0.7],
  ].forEach(([r, a, alpha]) => arcFade(c, r, spin * 1.3 + a, 1.2, 8, "255,255,255", alpha));
  // 辐条：二十份淡淡的拖影铺成一片，前面半实的一份。
  const path = rim();
  c.fillStyle = "#cfe0ff";
  c.globalAlpha = 0.045;
  for (let i = 20; i > 0; i--) {
    c.save();
    c.rotate(spin - (i / 20) * smear);
    c.fill(path);
    c.restore();
  }
  c.globalAlpha = 0.88;
  c.save();
  c.rotate(spin);
  c.fillStyle = conic(c, -spin - 2.5, 0, 0, [
    [0, "#c9d6ea"],
    [0.08, "#ffffff"],
    [0.2, "#77859c"],
    [0.4, "#2f3848"],
    [0.52, "#8f9fb8"],
    [0.6, "#e9f2ff"],
    [0.72, "#4b566a"],
    [0.9, "#8391a8"],
    [1, "#c9d6ea"],
  ]);
  c.fill(path);
  c.restore();
  c.globalAlpha = 1;
  ring(c, 204, 186);
  c.fillStyle = conic(c, -2.7, 0, 0, [
    [0, "#7f8ca2"],
    [0.1, "#ffffff"],
    [0.2, "#5d697d"],
    [0.45, "#1c222d"],
    [0.6, "#dfeaff"],
    [0.7, "#3b4454"],
    [1, "#7f8ca2"],
  ]);
  c.fill();
  disc(c, 0, 0, 46);
  c.fillStyle = conic(c, -2.4, 0, 0, [
    [0, "#50596a"],
    [0.1, "#f4f8ff"],
    [0.25, "#303847"],
    [0.6, "#b9c8e0"],
    [0.75, "#232935"],
    [1, "#50596a"],
  ]);
  c.fill();
  c.save();
  c.rotate(spin);
  c.beginPath();
  for (let i = 0; i < 6; i++) c.lineTo(Math.cos((i / 6) * TAU) * 27, Math.sin((i / 6) * TAU) * 27);
  c.closePath();
  c.fillStyle = "#d3040f";
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = "#ff9a90";
  c.stroke();
  c.restore();
  // 火星：从轮胎着地的地方往后甩。
  c.globalCompositeOperation = "lighter";
  c.lineCap = "round";
  for (let i = 0; i < 64; i++) {
    const q = lattice[i],
      u = lattice[i + 100],
      w = lattice[i + 200],
      life = (u + s.t * (3 + q * 2.6)) % 1,
      v = 620 + q * 1100,
      a = -0.02 - w * w * 0.7,
      now = life * 0.62;
    /** 这颗火星飞了 m 秒在哪里。 */
    const at = (m) => [
        -20 - Math.cos(a) * v * m,
        GROUND - 6 + Math.sin(a) * v * m * 0.8 + 520 * m * m,
      ],
      [x0, y0] = at(now),
      [x1, y1] = at(Math.max(now - 0.05 - q * 0.05, 0));
    c.lineWidth = (1 - life) * (1.5 + w * 4.5) + 0.6;
    c.strokeStyle = `rgba(255,${Math.round(lerp(240, 90, life))},${Math.round(lerp(200, 20, Math.min(life * 1.6, 1)))},${(1 - life) ** 1.4})`;
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x0, y0);
    c.stroke();
  }
  blob(c, -24, GROUND - 4, 150, 46, "255,150,50", 0.75);
  c.restore();
}

export const wheel = world([roadBack, carBody, wheelBack], { back, ball });
