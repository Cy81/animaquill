// 炸开以前：那束光底下的“人”。它做什么表情、看哪里、两点怎么落下去，都在这里；怎么上色在 world/dark.js。
import { strokePoints } from "../../code/glyphs.js";
import { clamp, ease, keys, lerp, noise, seg, spring } from "../../code/motion.js";
import { GLYPH, paintRen, STAND } from "../../code/ren.js";
import { BUSY, fly } from "./busy.js";
import { T, track } from "./times.js";
import { FIRE } from "./world/glyph.js";

/** “人”脚下在画面哪里，字多高。镜头一直在往前推，推到它占半个画面还多。 */
export const place = (t) => {
  const pull = seg(t, 9.36, T.boom, ease.inCubic);
  return {
    x: track(t, [
      [0, 540],
      [T.send, 540],
      [T.rings, 520],
      [T.right, 520],
      [T.boom, 540],
    ]),
    y: track(t, [
      [0, 1130],
      [1.3, 1262],
      [2.4, 1335],
      [3.0, 1372],
      [T.made, 1510],
      [T.left, 1540],
      [T.boom, 1548],
    ]),
    h:
      track(t, [
        [0, 330],
        [0.4, 440],
        [1.3, 640],
        [2.4, 760],
        [T.made, 890],
        [T.left, 965],
        [T.boom, 1010],
      ]) *
      (1 - 0.07 * pull),
  };
};

/** AI 的绿点：忙的那一段在 busy.js；收了以后停在它身边，得意地一跳，走了。x、y、z 是字高的倍数，z 正的是在身后。 */
export function helper(t) {
  if (t < T.send || t > 4.75) return { x: 0, y: 0, z: 0, show: 0, since: 9 };
  const [x, y, z] = fly(t),
    hop = Math.max(0, Math.sin(seg(t, 4.06, 4.3) * Math.PI)) * 0.09,
    off = seg(t, 4.36, 4.75, ease.inCubic);
  return {
    x: x + off * 0.9,
    y: y + hop + off * 0.8,
    z,
    show: clamp((t - T.send) / 0.06) * (1 - off),
    since: t - T.made,
  };
}

/** “人”这一刻的姿势和眼神。 */
function mind(t) {
  const ai = helper(t);
  // 看哪里：每一下都快快地转过去，再停住
  const look = keys(t, [
    [0, [0, -0.3]],
    [0.5, [0, -0.3]],
    [0.66, [0, 1], ease.outCubic], // 抬头看“最后一句”
    [1.4, [0, 1]],
    [1.54, [0.1, -1], ease.outCubic], // 话框
    [2.02, [0.1, -1]],
    [2.14, [0, 0.1], ease.outCubic],
    [4.02, [0, 0.1]],
    [4.1, [0, 0]],
    [4.2, [0, 0]],
    [4.3, [-1, -1], ease.outCubic], // 低头看自己左边
    [4.5, [-1, -1]],
    [4.6, [1, -1], ease.outCubic], // 再看右边
    [4.76, [1, -1]],
    [4.86, [0, 1], ease.outCubic], // 耸一下，朝上看镜头：没变啊
    [5.06, [0, 1]],
    [5.14, [-1, 0.15], ease.outCubic],
    [5.34, [-1, 0.15]], // 左边亮了一个圈
    [5.46, [1, 0.15], ease.outCubic],
    [5.6, [1, 0.15]], // 右边也亮了一个
    [5.7, [-1, 0.2], ease.outCubic],
    [5.9, [-1, 0.2]],
    [6.0, [1, 0.2], ease.outCubic],
    [6.12, [1, 0.2]], // 两个圈跳，左看右看
    [6.24, [0, 0.05], ease.inOutCubic], // 慢慢看向你
    [6.5, [0, 0.05]],
    [6.56, [-1, 0.2], ease.outCubic],
    [7.12, [-0.9, 0.1]], // 左边这一点！
    [7.26, [1, 0.15], ease.outCubic],
    [7.56, [1, 0.15]],
    [7.7, [0, 0.05], ease.outCubic],
  ]);
  const spun = t > BUSY.spin[0] && t < BUSY.spin[1];
  if (t > 2.5 && t < BUSY.stop) {
    // 眼睛追着绿点；转到身后就看不见了，停在最后看见它的那一边
    look[0] = clamp(ai.x * 2.2, -1, 1);
    look[1] = clamp((ai.y - 0.8) * 1.6, -1, 0.7);
    if (spun) look.splice(0, 2, 0.35 * Math.sin(t * 40), 0.2 * Math.cos(t * 40)); // 转晕了
  }
  // 被敲的两下：头一缩、身子一歪
  const [knock, shove] = BUSY.knocks.map((at) =>
    t < at ? 0 : Math.exp(-(t - at) * 11) * Math.cos((t - at) * 26),
  );
  const wink = (at, long = 0.13) =>
    t > at && t < at + long ? Math.sin(((t - at) / long) * Math.PI) : 0;
  let blink = Math.max(
    1 - seg(t, 0.12, 0.42),
    wink(1.0),
    knock > 0.3 ? 1 : 0,
    wink(4.12),
    wink(6.16),
    wink(7.9, 0.1),
    seg(t, 2.16, 2.22) * (1 - seg(t, 2.42, 2.46)),
    seg(t, 8.0, 8.06) * (1 - seg(t, 8.06, 8.1)),
  );
  const mood =
    t > 8.06
      ? "happy"
      : t > 6.48 && t < 7.1
        ? "wide"
        : spun
          ? "dizzy"
          : t > 2.43 && t < BUSY.knocks[1]
            ? "wide"
            : "plain";
  // 低头看自己：身子跟着往左歪、往右歪；然后整个人缩一下，又弹回来
  const bow = ease.inOutQuad(seg(t, 4.2, 4.32)) * (1 - ease.inOutQuad(seg(t, 4.72, 4.82))),
    side = lerp(-1, 1, ease.inOutQuad(seg(t, 4.48, 4.62))) * bow,
    shrug =
      t < 4.86
        ? ease.outQuad(seg(t, 4.76, 4.86))
        : Math.exp(-(t - 4.86) * 11) * Math.cos((t - 4.86) * 24),
    nod = Math.max(0, Math.sin(seg(t, 7.72, 7.94) * Math.PI)),
    jump = t > T.left + 0.1 ? Math.exp(-(t - T.left - 0.1) * 5) : 0,
    breath = Math.sin(t * 2.6) * 6;
  let pose = {
    ...STAND,
    hip: [
      side * 16 + jump * 26 * noise(t * 30, 3),
      660 + breath * 0.4 - nod * 40 - knock * 90 - bow * 8 - shrug * 22,
    ],
    top: [
      side * 84 + look[0] * 16 - shove * 130 + jump * 40 * noise(t * 30, 5),
      940 + breath - nod * 70 + look[1] * 8 + jump * 14 - knock * 150 - bow * 44 - shrug * 120,
    ],
    glyph: 1 - Math.max(clamp((t - 0.3) / 0.3) * (1 - seg(t, 8.05, 8.4)), 0),
  };
  if (t >= 8.4) pose = GLYPH;
  return { pose, look, blink: clamp(blink), mood };
}
/** 只要姿势：busy.js 拿去挡住身后的光。 */
export const poseAt = (t) => mind(t).pose;

/* 落进去的那一点：先是一滴，拍扁、弹回来，再长成“火”的那一笔 */
const DOTS = ["left", "right"].map((side, i) => {
  const points = strokePoints(FIRE[i], 72).map(([x, y]) => [x / 949, y / 949]),
    mid = [i ? 0.34 : -0.313, 0.6135],
    c = points.reduce(([a, b], [x, y]) => [a + x / 72, b + y / 72], [0, 0]),
    turn = Math.atan2(points[0][1] - c[1], points[0][0] - c[0]),
    way = Math.sign(
      points.reduce(
        (sum, [x, y], k) => sum + x * points[(k + 1) % 72][1] - points[(k + 1) % 72][0] * y,
        0,
      ),
    );
  return { at: T[side], mid, points, turn, way };
});
const POP = 0.16; // 落下以后亮一会儿，再炸出一圈火星
const FALL = 0.13; // 从箭头尖掉到圈里要多久
function paintDot(ctx, { at, mid, points, turn, way }, t) {
  const u = t - at;
  if (u < 0) return;
  const fall = ease.inQuad(clamp(u / FALL)),
    y = mid[1] + 0.3 * (1 - fall),
    land = u - FALL,
    wobble = land > 0 ? 0.42 * Math.exp(-land * 8) * Math.cos(land * 34) : -0.3 * fall,
    r = lerp(0.05, 0.1, clamp(u / FALL)),
    become = spring(land - 0.16, { freq: 2.6, damping: 0.55 });
  ctx.beginPath();
  points.forEach(([px, py], k) => {
    const a = turn + (way * k * 2 * Math.PI) / 72;
    ctx.lineTo(
      lerp(mid[0] + Math.cos(a) * r * (1 + wobble), px, become),
      lerp(y + Math.sin(a) * r * (1 - wobble), py, become),
    );
  });
  ctx.fill();
}

/** 画那张小图：红是身子，绿是眼睛，蓝是两点。脚下是原点，字高是 1。 */
export function paintHero(ctx, t) {
  const { pose, look, blink, mood } = mind(t),
    become = seg(t, 8.35, 8.75);
  ctx.save();
  ctx.scale(1, -1);
  paintRen(ctx, {
    x: 0,
    y: 0,
    h: 1,
    pose,
    look,
    blink,
    mood: blink > 0.92 ? "shut" : mood,
    fill: "rgb(255 0 0)",
    eye: "rgb(255 255 0)",
  });
  ctx.restore();
  // “人”换成“火”的撇和捺，差别很小，盖上去就好
  if (become > 0) {
    ctx.fillStyle = `rgb(255 0 0 / ${become})`;
    for (const d of FIRE.slice(2)) {
      ctx.beginPath();
      for (const [x, y] of strokePoints(d, 120)) ctx.lineTo(x / 949, y / 949);
      ctx.fill();
    }
  }
  // 眼睛不能被新的笔画盖掉：一直弯弯地笑着，炸开以后由 world/volume.js 接着画，位置一样
  if (become > 0) {
    ctx.save();
    ctx.scale(1, -1);
    paintRen(ctx, {
      x: 0,
      y: 0,
      h: 1,
      pose,
      look,
      mood,
      fill: "rgb(0 0 0 / 0)",
      eye: "rgb(255 255 0)",
    });
    ctx.restore();
  }
  ctx.fillStyle = "rgb(0 0 255)";
  for (const one of DOTS) paintDot(ctx, one, t);
}

/** 这一刻 dark.js 要的量。 */
export function darkSet(t) {
  const flick =
      t < T.light
        ? 0
        : t < 0.3
          ? 0.55 + 0.45 * Math.sign(Math.sin(t * 90)) * (1 - seg(t, 0.1, 0.3))
          : 1,
    landed = DOTS.map(({ at }) => t - at - FALL),
    ai = helper(t);
  return {
    uT: t + 20,
    uBeam: clamp(flick) * lerp(1, 0.72, seg(t, 5, 6.4)) * (1 - seg(t, T.right, 8.4, ease.outQuad)),
    uGold: 0.15 * ease.outCubic(seg(t, 6.6, 7.6)) + 1.0 * ease.inOutQuad(seg(t, 8.12, 8.75)),
    uKindle: ease.inOutQuad(seg(t, T.kindle, 9.5)),
    uRise: 1.1 * Math.max(0, t - 8.5) ** 2,
    uFace: seg(t, 8.08, 8.25), // 眼睛从黑变成深褐红
    uPull: seg(t, 8.95, 9.57),
    uDots: landed.map((u, i) => [
      ...DOTS[i].mid,
      u < 0 ? -1 : u,
      u < 0
        ? 0
        : 0.75 -
          0.5 * Math.exp(-u * 22) +
          1.5 * Math.max(0, u - POP) * 40 * Math.exp(-Math.max(0, u - POP) * 14),
    ]),
    uAi: [ai.x, ai.y, ai.z, ai.show],
  };
}
