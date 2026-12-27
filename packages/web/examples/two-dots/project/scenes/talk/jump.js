// 讲解图：人能跳多高。物理是真的：起跳 3 米每秒，跳起来的高度 h = v² ÷ 2g。
// 地球 g = 9.8，跳 0.46 米，够不着篮筐；换到月球 g = 1.62，同样一跳是 2.78 米，脑袋比篮筐还高，停一停，一头扣进去。
import { clamp, ease, lerp, random, seg, smooth, spring } from "../../code/motion.js";
import { air, crouch, mix, paintRen, renPath, STAND } from "../../code/ren.js";
import { PARTS, put } from "./parts.js";

// 经一层函数拿路径：直接 new 的话，lint 会把 canvas 的 fill 当成数组的
const path2d = (d) => new Path2D(d);

const V = 3,
  EARTH = 9.8,
  MOON = 1.62,
  PX = 250, // 一米画成多少像素
  GROUND = 1240,
  H = 1.7 * PX, // 人高 1.7 米
  HOOP = GROUND - 3.05 * PX; // 篮筐高 3.05 米
const peak = (g) => (V * V) / (2 * g);
const JUMP = {
  go: 0.12,
  moon: 0.86,
  again: 0.94,
  fast: 3.1, // 月球上跳得慢，放快 3.1 倍
  hang: 0.24, // 到最高的地方停一停
  dunk: 0.2, // 一个倒栽葱，连球带头扣进筐里
};
const INK = "#eaf2ff", // 蓝图上的白线
  PAPER = "#0c2a66",
  DEEP = "#071c49",
  RED = "#ff5a3c",
  BLUE = "#4aa8ff";
const mono = (size) => `700 ${size}px "AQ B612", "Noto Sans SC", sans-serif`;
const height = (s, g) => Math.max(0, V * s - (g * s * s) / 2);
const STARS = (() => {
  const r = random(4);
  return Array.from({ length: 90 }, () => [r() * 1080, r() * 1150, 2 + 4 * r() * r(), r() * 6]);
})();

/** 蓝图：方格、尺子、篮架，全是白线。地球、月球同一张，只换左上角那颗星球和地面。 */
function paper(ctx, u, moon) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(-60, -60, 1200, 2040);
  const cell = PX * 0.2;
  for (const [every, color, wide] of [
    [1, "rgb(140 190 255 / .13)", 2],
    [5, "rgb(140 190 255 / .30)", 3],
  ]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = wide;
    ctx.beginPath();
    for (let x = 130 - 4 * cell; x < 1140; x += cell * every) {
      ctx.moveTo(x, -60);
      ctx.lineTo(x, 1980);
    }
    for (let y = GROUND + 15 * cell; y > -60; y -= cell * every) {
      ctx.moveTo(-60, y);
      ctx.lineTo(1140, y);
    }
    ctx.stroke();
  }
  if (moon)
    for (const [x, y, s, p] of STARS) {
      ctx.fillStyle = `rgb(255 255 255 / ${0.45 + 0.45 * Math.sin(u * 5 + p)})`;
      ctx.beginPath();
      ctx.arc(x, y, s, 0, 7);
      ctx.fill();
    }
  /* 地 */
  ctx.fillStyle = DEEP;
  ctx.fillRect(-60, GROUND, 1200, 800);
  ctx.fillStyle = INK;
  ctx.fillRect(-60, GROUND, 1200, 9);
  ctx.strokeStyle = "rgb(234 242 255 / .55)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  if (moon) {
    for (const [x, y, r] of [
      [190, 1330, 84],
      [560, 1440, 120],
      [930, 1330, 66],
      [800, 1600, 140],
      [250, 1650, 100],
    ]) {
      ctx.moveTo(x + r, y);
      ctx.ellipse(x, y, r, r * 0.3, 0, 0, 7);
      ctx.moveTo(x + r * 0.7, y + r * 0.1);
      ctx.ellipse(x, y + r * 0.05, r * 0.72, r * 0.16, 0, 0.2, 2.9);
    }
  } else
    for (let x = -40; x < 1180; x += 62) {
      ctx.moveTo(x, GROUND + 14);
      ctx.lineTo(x - 44, GROUND + 62);
    }
  ctx.stroke();
  /* 尺子：0 到 4 米 */
  ctx.fillStyle = INK;
  ctx.fillRect(86, GROUND - 4.2 * PX, 7, 4.2 * PX);
  ctx.font = mono(44);
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let i = 0; i <= 42; i++) {
    const y = GROUND - i * 0.1 * PX,
      long = i % 10 ? (i % 5 ? 14 : 24) : 40;
    ctx.fillRect(90, y - 2, long, i % 10 ? 3 : 6);
    if (i % 10 === 0 && i) ctx.fillText(i / 10, 70, y);
  }
  /* 篮架 */
  ctx.strokeStyle = INK;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.rect(958, HOOP - 90, 24, GROUND - HOOP + 90);
  ctx.rect(918, HOOP - 210, 26, 240);
  ctx.fillStyle = PAPER;
  ctx.fill();
  ctx.stroke();
}
/** 标题旁边的星球，也是白线画的。 */
function globe(ctx, moon) {
  ctx.strokeStyle = moon ? "#ffd85a" : INK;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(0, 0, 66, 0, 7);
  if (moon) {
    for (const [x, y, r] of [
      [-22, -18, 17],
      [24, 10, 12],
      [-8, 34, 9],
      [20, -34, 7],
    ]) {
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, 7);
    }
  } else {
    ctx.moveTo(-66, 0);
    ctx.lineTo(66, 0);
    ctx.moveTo(26, 0);
    ctx.ellipse(0, 0, 26, 66, 0, 0, 7);
    for (const s of [-1, 1]) {
      ctx.moveTo(-56, s * 35);
      ctx.lineTo(56, s * 35);
    }
  }
  ctx.stroke();
}
/** 篮筐和网。k 是球刚穿过去，网抖一下。 */
function hoop(ctx, k, front) {
  const [x, y, rx, ry] = [828, HOOP, 88, 17];
  ctx.lineCap = "round";
  if (!front) {
    ctx.strokeStyle = "#c93a20";
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, Math.PI, 0);
    ctx.stroke();
    return;
  }
  ctx.strokeStyle = "rgb(255 255 255 / .95)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * 2 - 1,
      low = 118 + 40 * k;
    for (const s of [-1, 1]) {
      ctx.moveTo(x + a * rx, y + ry * Math.sqrt(1 - a * a));
      ctx.quadraticCurveTo(
        x + a * rx * 0.8 + s * 16,
        y + low * 0.5,
        x + a * rx * (0.55 + 0.25 * k) + s * 14,
        y + low,
      );
    }
  }
  ctx.stroke();
  ctx.strokeStyle = RED;
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI);
  ctx.stroke();
}
function ball(ctx, x, y, turn) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.fillStyle = "#ff8a2b";
  ctx.strokeStyle = "#5b2208";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, 46, 0, 7);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-46, 0);
  ctx.lineTo(46, 0);
  ctx.moveTo(0, -46);
  ctx.lineTo(0, 46);
  ctx.moveTo(-30, -34);
  ctx.quadraticCurveTo(-4, 0, -30, 34);
  ctx.moveTo(30, -34);
  ctx.quadraticCurveTo(4, 0, 30, 34);
  ctx.stroke();
  ctx.restore();
}
/** 量高度的尺：两头一横，旁边一块牌子写着多少米。 */
function measure(ctx, x, m, k, color, big) {
  if (k <= 0) return;
  const top = lerp(GROUND, GROUND - m * PX, k);
  ctx.strokeStyle = color;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(x - 30, GROUND - 4);
  ctx.lineTo(x + 30, GROUND - 4);
  ctx.moveTo(x, GROUND - 4);
  ctx.lineTo(x, top);
  ctx.moveTo(x - 30, top);
  ctx.lineTo(x + 30, top);
  ctx.stroke();
  const label = `${(m * Math.min(1, k)).toFixed(2)} 米`;
  ctx.save();
  ctx.translate(x + 48, big ? GROUND - 120 : top - 10);
  ctx.scale(big ? 1 : 0.72, big ? 1 : 0.72);
  ctx.font = mono(82);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const w = ctx.measureText("0.00 米").width;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(0, -64, w + 56, 128, 20);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.fillText(label, 28, 4);
  ctx.restore();
}
/** 哪个星球、重力多大：右边中间。换星球的时候这块牌子翻个面。 */
function legend(ctx, u, moon) {
  const k = spring(u, { freq: 3.4, damping: 0.5 }),
    color = moon ? "#ffd85a" : INK;
  ctx.save();
  ctx.translate(690, 760);
  ctx.scale(1, k);
  ctx.save();
  ctx.translate(-152, -36);
  globe(ctx, moon);
  ctx.restore();
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = color;
  ctx.font = `900 138px "Noto Sans SC", sans-serif`;
  ctx.fillText(moon ? "月球" : "地球", -62, 14);
  ctx.font = mono(66);
  ctx.fillText(`g = ${moon ? MOON : EARTH}`, -218, 118);
  ctx.restore();
}

export function drawJump(ctx, u) {
  const moon = u >= JUMP.moon,
    g = moon ? MOON : EARTH;
  ctx.save();
  ctx.lineCap = "butt";
  if (moon) {
    // 啪，换星球：整张图一弹
    const k = spring(u - JUMP.moon, { freq: 3.6, damping: 0.5 });
    ctx.translate(540, 900);
    ctx.scale(lerp(1.08, 1, k), lerp(1.08, 1, k));
    ctx.translate(-540, -900);
  }
  paper(ctx, u, moon);
  put(ctx, PARTS.star, [462, 640, 912, 900], () =>
    legend(ctx, moon ? u - JUMP.moon : u + 0.05, moon),
  );
  /* 人在哪：s 是离地以后真的过了几秒。月球上到了最高就停住，不往下算了 */
  const flight = (2 * V) / g,
    s = moon ? Math.min((u - JUMP.again) * JUMP.fast, flight / 2) : u - JUMP.go,
    p = clamp(s / flight),
    m = height(clamp(s, 0, flight), g),
    from = 330,
    x = from + (moon ? 330 * smooth(p) : 0),
    y = GROUND - m * PX,
    top = peak(g),
    still = moon ? u - JUMP.again - flight / 2 / JUMP.fast : -1, // 在最高处待了多久
    dive = still - JUMP.hang; // 扣下去多久了
  if (moon) {
    // 留一串影子，越往上越密
    for (let q = 0; q < Math.min(1, p) - 0.02; q += 0.09) {
      ctx.save();
      ctx.translate(from + 330 * smooth(q), GROUND - height(q * flight, g) * PX);
      ctx.scale(H / 949, -H / 949);
      ctx.fillStyle = "rgb(150 195 255 / .15)";
      ctx.fill(path2d(renPath(mix(air(0, 1), air(1, 1), Math.sin(q * Math.PI)))));
      ctx.restore();
    }
  }
  const grown = seg(p, 0, 0.5, (k) => 1 - (1 - k) ** 2);
  measure(ctx, 652, peak(EARTH), moon ? 1 : s > 0 ? grown : 0, BLUE, false); // 地球上这一点点高，到月球上留着比
  hoop(ctx, 0, false);
  /* 姿势 */
  const land = s - flight,
    ready = moon
      ? seg(u, JUMP.moon, JUMP.moon + 0.08) * (1 - seg(s, 0, 0.1))
      : seg(u, JUMP.go - 0.12, JUMP.go - 0.02) * (1 - seg(s, 0, 0.05));
  let pose = STAND;
  if (s < 0) pose = mix(STAND, crouch(1), ready);
  else if (land < 0) {
    pose = mix(
      air(0, 1),
      moon
        ? {
            ...air(1, 1),
            fl: [-380, 250 + 60 * Math.sin(u * 14)],
            fr: [360, 300 - 60 * Math.sin(u * 14)],
          }
        : {
            ...STAND,
            hip: [0, 700],
            top: [30, 1000],
            fl: [-130, 60],
            fr: [120, 20],
            flatl: 0,
            flatr: 0,
          },
      Math.sin(p * Math.PI) ** 0.6,
    );
  } else pose = mix(crouch(1), STAND, spring(land, { freq: 3.4, damping: 0.4 }));
  const who = { x, y, h: H, pose };
  let deep = 0; // 头进筐多深
  if (dive > 0) {
    // 翻个身，头朝下，从最高的地方一头扎进筐里，卡住，两条腿在外面乱蹬
    const k = ease.inQuad(clamp(dive / JUMP.dunk)),
      after = Math.max(0, dive - JUMP.dunk),
      kick = after ? 1 : k,
      bounce = after ? 26 * Math.exp(-after * 6) * Math.sin(after * 24) : 0,
      a = Math.PI * k, // 转过来多少
      mid = [
        lerp(x, 828, k),
        lerp(y - H / 2, HOOP - H / 2 + 74, k) - 90 * Math.sin(k * Math.PI) + bounce,
      ];
    deep = after ? 1 : 0;
    who.x = mid[0] - Math.sin(a) * (H / 2);
    who.y = mid[1] + Math.cos(a) * (H / 2);
    who.rot = 180 * k;
    who.pose = mix(
      pose,
      {
        ...STAND,
        fl: [-300 + 70 * Math.sin(u * 23), 40 + 60 * Math.cos(u * 23)],
        fr: [300 + 70 * Math.sin(u * 23 + 1.5), 40 - 60 * Math.cos(u * 23)],
        flatl: 0,
        flatr: 0,
      },
      kick,
    );
  }
  /* 球：地球上顶在头上，跳起来也够不着；月球上到了顶，球自己接着飘；扣的时候让头顶着进筐 */
  const hx = x + pose.top[0] * (H / 949),
    hy = y - pose.top[1] * (H / 949) - 44,
    float = Math.max(0, still),
    up = 62 * ease.outQuad(clamp(float / JUMP.hang));
  const tipY = who.y - H * Math.cos(((who.rot ?? 0) * Math.PI) / 180);
  const stare = seg(float, 0.05, 0.09); // 停住的时候低头一看：筐在下面！
  const draw = () =>
    paintRen(ctx, {
      ...who,
      fill: "#ffffff",
      look: moon
        ? [lerp(0.4, 0.9, stare), lerp(0.8, -0.9, stare)]
        : s < flight
          ? [0.7, 0.9]
          : [0.7, 0.8],
      mood: moon ? (dive > 0 ? "happy" : "wide") : land > 0 ? "sad" : "wide",
    });
  put(
    ctx,
    PARTS.ren,
    [who.x - 0.4 * H, Math.min(who.y, tipY), who.x + 0.4 * H, Math.max(who.y, tipY)],
    () => {
      draw();
      if (dive <= 0) ball(ctx, hx + 14 * float, hy - up, moon ? p * 9 + float * 2 : 0);
      else {
        const k = clamp(dive / JUMP.dunk),
          v = Math.max(0, dive - JUMP.dunk),
          low = GROUND - 46,
          fall = HOOP + 90 + 500 * v + 1700 * v * v,
          land1 = 0.42, // 落地
          y1 =
            v < land1
              ? Math.min(low, fall)
              : low - Math.abs(Math.sin((v - land1) * 9)) * 120 * Math.exp(-(v - land1) * 3);
        ball(
          ctx,
          lerp(hx, 828, ease.outQuad(k)) + 60 * v,
          v > 0 ? y1 : lerp(hy - up, HOOP + 90, ease.inQuad(k)),
          6 + dive * 14,
        );
      }
    },
  );
  const shook = Math.max(0, dive - JUMP.dunk);
  hoop(ctx, deep ? 0.75 + 0.5 * Math.exp(-shook * 5) * Math.cos(shook * 26) : 0, true);
  if (moon) measure(ctx, 216, top, grown, RED, true);
  if (land > 0 && land < 0.3 && !moon) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 9 * (1 - land / 0.3);
    ctx.beginPath();
    for (const a of [-1, 1])
      for (const b of [0.15, 0.5]) {
        const r = 0.5 * H + 90 * ease.outCubic(land / 0.3);
        ctx.moveTo(x + a * Math.cos(b) * r, GROUND - Math.sin(b) * r);
        ctx.lineTo(x + a * Math.cos(b) * (r + 44), GROUND - Math.sin(b) * (r + 44));
      }
    ctx.stroke();
  }
  ctx.restore();
}
