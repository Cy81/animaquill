// 年终总结：会蹦的图表。四根柱子长了胳膊腿，跟着拍子跳；没精打采的上班族站在最高那根上，柱子一使劲，带着它顶穿标题、冲出屏幕。
import { BEAT } from "../../code/beat.js";
import { clamp, ease, lerp, noise, random, seg } from "../../code/motion.js";
import { crouch, mix, paintRen, STAND } from "../../code/ren.js";
import { inHead } from "../../code/person/face.js";
import { PARTS, put } from "./parts.js";
import { SKIN } from "./people.js";

const BARS = { squat: 0.86, shoot: 1.0, smash: 1.105 };
const BASE = 1330,
  ON_BEAT = 0.36, // 这一场第一拍在这个片子的第几秒
  INK = "#22071f",
  GOLD = "#ffd25e",
  LIMB = "#ffe9b8"; // 胳膊腿，深底上看得清
const COLS = [
  { x: 156, tall: 280, color: "#ff5fa2", dark: "#b81f6a", name: "一季度" },
  { x: 402, tall: 430, color: "#2fd0ff", dark: "#0b7fc4", name: "二季度" },
  { x: 648, tall: 350, color: "#a57bff", dark: "#6336d6", name: "三季度" },
  { x: 900, tall: 530, color: "#ff6a3d", dark: "#c22d10", name: "四季度" },
];
const WIDE = 176;
const r = random(9),
  PAPER = Array.from({ length: 150 }, () => [r(), r(), r(), r(), r()]),
  COLORS = ["#ff5fa2", "#2fd0ff", "#ffd25e", "#ffffff", "#4bf0a0", "#ff6a3d"];

/** 一根柱子：身子、脸、胳膊、腿。lift 离地多高，squash 压扁多少，lean 歪多少，cheer 举手。 */
function column(ctx, { x, color, dark }, tall, { lift, squash, lean, cheer, step, look, awe }) {
  const w = WIDE * (1 + squash * 0.22),
    h = tall * (1 - squash * 0.2),
    legs = 62 * (1 - squash * 0.45);
  ctx.save();
  ctx.translate(x, BASE - lift);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = LIMB;
  ctx.lineWidth = 15;
  for (const s of [-1, 1]) {
    // 腿和鞋
    const up = Math.max(0, s * step) * 40;
    ctx.beginPath();
    ctx.moveTo(s * 38, -legs - 4);
    ctx.quadraticCurveTo(s * (56 + up * 0.5), -legs * 0.5 - up * 0.4, s * 44, -8 - up);
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.ellipse(s * 54, -8 - up, 27, 14, 0, 0, 7);
    ctx.fill();
  }
  ctx.translate(0, -legs);
  ctx.transform(1, 0, -lean, 1, 0, 0);
  // 胳膊：甩起来，手是个圆
  for (const s of [-1, 1]) {
    const a = lerp(0.35 + 0.5 * step * s, -1.05 + 0.25 * step * s, cheer),
      ex = s * (w / 2 + 44),
      ey = -Math.min(h, 420) * 0.42 + Math.sin(a) * 46,
      hx = ex + s * 22,
      hy = ey + Math.sin(a) * 66;
    ctx.beginPath();
    ctx.moveTo(s * (w / 2 - 6), -Math.min(h, 420) * 0.46);
    ctx.quadraticCurveTo(ex + s * 6, ey, hx, hy);
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(hx, hy, 19, 0, 7);
    ctx.fill();
  }
  // 身子：正面，右边一条厚度，上面一道光
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.roundRect(-w / 2 + 14, -h - 14, w, h + 14, 26);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h, w, h, 26);
  ctx.fill();
  ctx.fillStyle = "rgb(255 255 255 / .28)";
  ctx.beginPath();
  ctx.roundRect(-w / 2 + 16, -h + 18, 20, Math.max(40, h * 0.55), 10);
  ctx.fill();
  // 脸
  const fy = -h + 96;
  ctx.fillStyle = "#fff";
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(s * 36, fy, 27, awe ? 36 : 30, 0, 0, 7);
    ctx.fill();
  }
  ctx.fillStyle = INK;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(s * 36 + look[0] * 11, fy + look[1] * 13, 14, 0, 7);
    ctx.fill();
  }
  ctx.beginPath();
  if (awe) ctx.ellipse(0, fy + 66, 17, 23, 0, 0, 7);
  else {
    ctx.moveTo(-30, fy + 48);
    ctx.quadraticCurveTo(0, fy + 100, 30, fy + 48);
    ctx.closePath();
  }
  ctx.fill();
  ctx.restore();
}

/** 标题牌：两根绳子吊着；被顶穿以后四个字各飞各的。 */
function sign(ctx, u, text, kick) {
  const chars = [...text],
    out = u - BARS.smash,
    swing = 0.012 * Math.sin(u * 5);
  if (out < 0) {
    ctx.save();
    ctx.translate(540, 0);
    ctx.rotate(swing);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 7;
    ctx.beginPath();
    for (const s of [-1, 1]) {
      ctx.moveTo(s * 330, -40);
      ctx.lineTo(s * 330, 150);
    }
    ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.roundRect(-440, 140 + kick * 5, 880, 230, 34);
    ctx.fill();
    // 一圈小灯泡，一拍一换
    for (let i = 0; i < 30; i++) {
      const [a, b] =
        i < 11
          ? [-400 + i * 80, 158]
          : i < 22
            ? [-400 + (i - 11) * 80, 352]
            : [i % 2 ? -422 : 422, 158 + Math.floor((i - 22) / 2) * 48 + 24];
      ctx.fillStyle = (i + Math.floor(u / 0.2)) % 2 ? "#fff" : "#d98a1c";
      ctx.beginPath();
      ctx.arc(a, b + kick * 5, 9, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = INK;
    ctx.font = `900 172px "Noto Sans SC", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    chars.forEach((c, i) =>
      ctx.fillText(c, (i - (chars.length - 1) / 2) * 196, 260 + kick * (i % 2 ? -10 : 8)),
    );
    ctx.restore();
    return;
  }
  chars.forEach((c, i) => {
    // 每个字带着自己那块牌子飞出去，近的飞得猛
    const near = i / (chars.length - 1),
      vx = lerp(-520, -260, near) - 160 * near,
      x = 540 + (i - (chars.length - 1) / 2) * 212 + vx * out,
      y = 255 + (lerp(-420, -900, near) + 90 * i) * out + 1900 * out * out;
    if (y > 2000) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-(1.2 + 2.4 * near) * out * (i % 2 ? 1 : -1));
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(-108, -110);
    ctx.lineTo(96, -118);
    ctx.lineTo(80 + 26 * (i % 2), -20);
    ctx.lineTo(112, 104);
    ctx.lineTo(-92, 116);
    ctx.lineTo(-120, 20);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.font = `900 172px "Noto Sans SC", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(c, 0, 4);
    ctx.restore();
  });
}

export function drawBars(ctx, u, title) {
  const beat = (u - ON_BEAT) / BEAT,
    f = beat - Math.floor(beat),
    side = Math.floor(beat) % 2 ? 1 : -1,
    hop = Math.sin(clamp((f - 0.12) / 0.76) * Math.PI),
    flat = f < 0.12 ? 1 - f / 0.12 : f > 0.88 ? (f - 0.88) / 0.12 : 0,
    out = u - BARS.shoot,
    shake = u > BARS.smash ? 22 * Math.exp(-(u - BARS.smash) * 6) : 0;
  ctx.save();
  ctx.translate(shake * noise(u * 24, 1), shake * noise(u * 24, 2));
  /* 底：深紫红，几道金色的光从地上打上去，跟着拍子左右摆 */
  const wall = ctx.createLinearGradient(0, 0, 0, BASE);
  wall.addColorStop(0, "#23051f");
  wall.addColorStop(1, "#5d1048");
  ctx.fillStyle = wall;
  ctx.fillRect(-60, -60, 1200, 2040);
  const turn = (Math.floor(beat) % 2 ? 1 : -1) * lerp(1, -1, ease.outCubic(f)) * 0.16;
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 6; i++) {
    const x = 90 + i * 180,
      a = -Math.PI / 2 + (i % 2 ? turn : -turn) + (i - 2.5) * 0.05,
      beam = ctx.createLinearGradient(x, BASE, x + Math.cos(a) * 1500, BASE + Math.sin(a) * 1500);
    beam.addColorStop(0, "rgb(255 190 70 / .62)");
    beam.addColorStop(0.55, "rgb(255 160 50 / .20)");
    beam.addColorStop(1, "rgb(255 150 40 / 0)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(x, BASE + 10);
    ctx.lineTo(x + Math.cos(a - 0.085) * 1600, BASE + Math.sin(a - 0.085) * 1600);
    ctx.lineTo(x + Math.cos(a + 0.085) * 1600, BASE + Math.sin(a + 0.085) * 1600);
    ctx.fill();
  }
  ctx.globalCompositeOperation = "source-over";
  const stage = ctx.createLinearGradient(0, BASE, 0, 1920);
  stage.addColorStop(0, "#a3275c");
  stage.addColorStop(0.35, "#4c0d3a");
  stage.addColorStop(1, "#1d041a");
  ctx.fillStyle = stage;
  ctx.fillRect(-60, BASE, 1200, 800);
  ctx.fillStyle = GOLD;
  ctx.fillRect(-60, BASE, 1200, 9);
  ctx.font = `900 58px "Noto Sans SC", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = GOLD;
  ctx.globalAlpha = seg(u, 0.64, 0.74); // 等那句话收走了再出来
  for (const one of COLS) ctx.fillText(one.name, one.x + 6, BASE + 88);
  ctx.globalAlpha = 1;
  put(ctx, PARTS.sign, [100, 140, 980, 370], () => sign(ctx, u, title, hop));

  /* 四根柱子：前三根一直跳，第四根先蹲下去，再一口气长上去 */
  const squat =
      seg(u, BARS.squat, BARS.shoot - 0.02, ease.outCubic) *
      (1 - seg(u, BARS.shoot, BARS.shoot + 0.04)),
    grown = out < 0 ? 0 : ease.inQuad(clamp(out / 0.2)) * 1250 + Math.max(0, out - 0.2) * 900;
  let top = 0;
  put(ctx, PARTS.bars, [50, BASE - 630, 1010, BASE + 10], () =>
    COLS.forEach((one, i) => {
      const last = i === 3,
        busy = last && u > BARS.squat,
        amazed = u > BARS.squat + 0.04 && !last,
        jump = busy ? 0 : hop * (30 + 12 * i),
        squash = busy ? squat * 2.1 : flat * 0.7 - hop * 0.12,
        tall = one.tall + (last ? grown : 0);
      if (last) top = BASE - jump - 62 * (1 - squash * 0.45) - tall * (1 - squash * 0.2);
      ctx.fillStyle = "rgb(20 0 16 / .45)";
      ctx.beginPath();
      ctx.ellipse(one.x + 8, BASE + 8, 118 - jump * 0.6, 13, 0, 0, 7);
      ctx.fill();
      if (last && out > 0) {
        // 冲上去的速度线
        ctx.strokeStyle = "rgb(255 255 255 / .8)";
        ctx.lineCap = "round";
        ctx.lineWidth = 9;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const x = one.x + (k < 3 ? -1 : 1) * (128 + 26 * (k % 3)),
            y = lerp(1150, -500, (out * 3.2 + k * 0.31) % 1);
          ctx.moveTo(x, y);
          ctx.lineTo(x, y + 190);
        }
        ctx.stroke();
      }
      column(ctx, one, tall, {
        lift: jump,
        squash,
        lean: busy ? 0 : 0.09 * side * hop * (i % 2 ? 1 : -1),
        cheer: busy ? (out > 0 ? 1 : 0) : amazed ? 0.9 : hop,
        step: busy ? 0 : side * hop,
        look: amazed
          ? [clamp((900 - one.x) / 500), u > BARS.shoot ? -0.95 : 0]
          : busy && out < 0
            ? [0, 0.7]
            : [0, last && out > 0 ? -0.9 : 0],
        awe: amazed && u > BARS.shoot,
      });
    }),
  );

  /* 它站在最高那根上 */
  const h = 250,
    x = COLS[3].x,
    held = u > BARS.squat,
    pose = held
      ? out < 0
        ? mix(STAND, crouch(0.8), squat)
        : mix(
            crouch(0.9),
            { ...STAND, top: [0, 900], fl: [-280, 0], fr: [280, 0] },
            clamp(out / 0.3),
          )
      : { ...STAND, top: [30 * side * hop, 900 + 34 * hop], hip: [0, 640] },
    who = { x, y: top + 3, h, pose };
  if (who.y > -40)
    put(ctx, PARTS.worker, [x - 0.32 * h, who.y - 1.05 * h, x + 0.32 * h, who.y], () => {
      paintRen(ctx, {
        ...who,
        fill: SKIN.teal,
        mood: out > -0.06 ? "wide" : held ? "wide" : "sad",
        look: out > 0 ? [0, 0.9] : held ? [0, -0.9] : [-0.2, -0.4],
      });
      inHead(ctx, who, () => {
        // 领带被风吹起来
        const fly = clamp(out / 0.1);
        ctx.translate(4, 250);
        ctx.rotate(lerp(0.12 + 0.2 * side * hop, 0, fly));
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.moveTo(-26, 0);
        ctx.lineTo(26, 0);
        ctx.lineTo(15, 36);
        ctx.lineTo(42, 190);
        ctx.lineTo(0, 232);
        ctx.lineTo(-42, 190);
        ctx.lineTo(-15, 36);
        ctx.fill();
      });
    });

  /* 彩带、彩纸：顶穿的那一下从洞里喷，接着满天落 */
  const v = u - BARS.smash;
  if (v > 0)
    PAPER.forEach(([a, b, c, d, e], i) => {
      const burst = i < 100,
        s = burst ? v : v - 0.1 - 0.5 * e;
      if (s < 0) return;
      const ang = -Math.PI * (0.04 + 0.92 * a) + (burst ? Math.PI * 0.5 : 0),
        sp = 500 + 1300 * b,
        px = burst
          ? 860 +
            Math.cos(ang + Math.PI / 2) * sp * 0.9 * (1 - Math.exp(-s * 6)) * -0.6 +
            (a - 0.72) * 1100 * (1 - Math.exp(-s * 6))
          : a * 1080 + 50 * Math.sin(s * 4 + d * 20),
        py = burst
          ? 250 + (b - 0.5) * 1000 * (1 - Math.exp(-s * 6)) + 330 * s * s + 120 * s
          : -60 + (420 + 320 * c) * s,
        size = 18 + 24 * c;
      if (py > 1960) return;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(s * 5 * (d - 0.5) + a * 9);
      ctx.fillStyle = ctx.strokeStyle = COLORS[Math.floor(d * 6)];
      if (i % 6 === 0) {
        // 彩带，一扭一扭
        ctx.lineWidth = 12;
        ctx.lineCap = "round";
        ctx.beginPath();
        for (let k = 0; k <= 14; k++) ctx.lineTo(k * 10 - 70, 18 * Math.sin(k * 0.9 + s * 12));
        ctx.stroke();
      } else {
        ctx.scale(1, Math.cos(s * (7 + 8 * e) + b * 20));
        if (i % 3) ctx.fillRect(-size / 2, -size * 0.35, size, size * 0.7);
        else {
          ctx.beginPath();
          ctx.arc(0, 0, size * 0.42, 0, 7);
          ctx.fill();
        }
      }
      ctx.restore();
    });
  ctx.restore();
}
