// 镜头：先从正上方看着纸（和平面的海报一模一样），然后扎到地平线上；鸟每多十倍退一步；最后走近夜里的城。
import { clamp, ease, lerp, noise, quake, seg, smooth, spring } from "../../code/motion.js";
import { POSTER } from "../../code/poster.js";
import {
  AFTER_END,
  BACK,
  CELL,
  GRAB,
  LANDED,
  NIGHT,
  RETURNED,
  SLAM,
  SUNK,
  TENFOLD,
  TIP,
  footOf,
  toX,
} from "./plan.js";
import { glide } from "./curve.js";

/** 纸绕着海报上这一条竖线倒下去。 */
const PIVOT = 365;
/** 换上的那个词的正中，海报的像素：推近的时候盯着它。 */
export const WORD = [(POSTER.left + AFTER_END) / 2, POSTER.top + POSTER.pitch * 3.5];
/** 推到多近，那个词刚好占满画面宽。 */
const CLOSE = 2.24 * clamp((2 * CELL) / Math.max(AFTER_END - POSTER.left, 1), 0.2, 1.5);
/** 纸从这一刻起不再自己动，全交给倒下去的镜头。 */
export const LET_GO = 1.72;

/* ---------- 平着的时候：海报在屏幕上的位置 ---------- */
/** 推近了多少：拍点那一帧到八成，冲过头一点再弹回来。速度前后连着。 */
const push = (t) => {
  const since = t - SLAM,
    ahead = 0.105;
  if (since < -ahead) return 0;
  if (since < 0) return 0.8 * (1 + since / ahead) ** 1.5;
  return 1 - Math.exp(-20 * since) * (0.2 * Math.cos(20 * since) - 0.37 * Math.sin(20 * since));
};
/** 海报摆在哪：海报上的 (ox, oy) 落在屏幕的 (x, y)，放大 s 倍，转 r 度。 */
export function flat(t) {
  // 远：标占着整张纸
  const far = 0.88 * (1 + 0.012 * t);
  let p = { ox: 290, oy: 860, s: far, r: 0, x: 540 - 254 * far, y: 790 + 466 * far };
  if (t < 0.6) {
    // 从标的一笔里拉出来
    const q = ease.outQuint(clamp(t / 0.6)),
      inside = 12,
      s = Math.exp(lerp(Math.log(inside), Math.log(p.s), q)),
      k = (s - p.s) / (inside - p.s);
    p = { ...p, s, x: lerp(p.x, 540, k), y: lerp(p.y, 960, k), r: -11 * (1 - q) };
  }
  // 近：换上的词占满画面宽；再拉回来：整句话
  const [wordX, wordY] = onFlat(p, ...WORD),
    go = push(t),
    back = ease.inOutCubic(seg(t, BACK[0], BACK[1] + 0.03));
  const drift = Math.max(t - 0.8, 0),
    close = CLOSE * (1 + 0.17 * drift),
    whole = 0.95 + 0.03 * (t - 1.5);
  const into = Math.exp(lerp(Math.log(p.s), Math.log(close), go)),
    s = Math.exp(lerp(Math.log(into), Math.log(whole), back)),
    near = clamp((into - p.s) / (close - p.s));
  const after = 392 + (WORD[0] - 274) * whole; // 拉回来以后，字的左边总在同一个地方
  let x = lerp(lerp(wordX, 540, near), after, back),
    y = lerp(
      lerp(wordY, 1250, near) + 130 * drift * Math.min(drift / 0.1, 1),
      1492,
      ease.inOutCubic(seg(t, BACK[0] - 0.07, BACK[1] + 0.03)),
    );
  for (const [at, amount, seed] of [...LANDED.map((m, i) => [m, 3, 3 + i]), [SLAM, 9, 12]]) {
    const [qx, qy] = quake(t, at, { amount, decay: 15, freq: 26, seed });
    x += qx;
    y += qy;
  }
  return { ox: WORD[0], oy: WORD[1], s, r: p.r, x, y };
}
/** 海报上的一点落在屏幕哪里，p 是 flat 给的摆法。 */
export const onFlat = (p, px, py) => {
  const angle = (p.r * Math.PI) / 180,
    x = (px - p.ox) * p.s,
    y = (py - p.oy) * p.s;
  return [
    p.x + x * Math.cos(angle) - y * Math.sin(angle),
    p.y + x * Math.sin(angle) + y * Math.cos(angle),
  ];
};

/* ---------- 立体的时候：直接按画面来定 ---------- */
/** 时刻，最前一行一个字多大（像素），字的左边，脚的高低，地平线的高低，焦距。 */
const LOOK = [
  [1.5, 172, 176, 1700, 1455, 1050],
  [2.25, 164, 168, 1690, 1410, 1050],
  [2.7, 162, 152, 1666, 1366, 1050],
  [3.12, 136, 114, 1285, 1097, 1050],
  [3.4, 136, 114, 1283, 1095, 1060],
  [4.4, 137, 118, 1281, 1093, 1080],
  [4.7, 137, 236, 1284, 1104, 1130],
  [5.22, 135, 305, 1304, 1136, 1330],
  [5.32, 135.3, 304.5, 1304.4, 1136, 1332],
  [6.2, 137, 301, 1306, 1137, 1340],
];
/**
 * 这一刻的画面该是什么样：最前一行字多大（size）、左边和脚在哪、地平线在哪、焦距；
 * 倒推出来的镜头：离字多远（away）、多高（high）、对着世界里的哪一条竖线（at）。
 */
export function look(t) {
  const [wanted, left, foot, horizon, focal] = glide(t, LOOK);
  // 鸟每多十倍，往后退一步
  const back = TENFOLD.reduce(
    (all, at) =>
      all *
      (1 -
        0.022 * spring(t - at + 0.02, { freq: 3, damping: 0.55 }) * (1 - smooth((t - 4.55) / 0.6))),
    1,
  );
  const size = wanted * back;
  return {
    size,
    left,
    foot,
    horizon,
    focal,
    away: focal / size,
    high: (foot - horizon) / size,
    at: toX(POSTER.left) + (540 - left) / size,
  };
}
/** 真的镜头再往旁边让一点：前后几行就错开、有了视差。 */
const sway = (t) =>
  0.34 * Math.sin((t - 2.25) * 1.5) * smooth((t - 1.6) / 0.6) * (1 - smooth((t - 4.6) / 0.8)) +
  0.03 * Math.sin((t - 5.3) * 1.2) * smooth((t - 4.6) / 0.6);

/**
 * 不带晃动和震动的镜头，石碑照它来摆。pos 在哪，fwd 朝哪，up 哪边是上；f 是焦距，
 * R 离字多远，cx、cy 是正中落在屏幕哪里；tip 是倒下来了多少，0 是从正上方看，1 是站在平原上。
 */
export function still(t) {
  const now = flat(Math.min(t, LET_GO)),
    tip = spring(t - TIP, { freq: 1.75, damping: 0.82 }),
    l = look(t);
  const [px, py] = onFlat({ ...now, r: 0 }, PIVOT, footOf(3));
  const f = lerp(1500, l.focal, tip),
    R = Math.exp(lerp(Math.log(1500 / (CELL * now.s)), Math.log(l.away), tip)),
    pitch = (Math.PI / 2) * (1 - tip);
  const aim = [lerp(toX(PIVOT), l.at, tip), l.high * tip, 0],
    fwd = [0, -Math.sin(pitch), -Math.cos(pitch)],
    up = [0, Math.cos(pitch), -Math.sin(pitch)];
  return {
    pos: aim.map((v, i) => v - fwd[i] * R),
    fwd,
    up,
    f,
    R,
    cx: lerp(px, 540, tip),
    cy: lerp(py, l.horizon, tip),
    tip,
  };
}
/** 真的用来画的镜头：加上往旁边让、手持的晃、砸下来的震。 */
export function view(t) {
  let { pos, fwd, up, f, R, cx, cy, tip } = still(t);
  const aside = sway(t) * clamp(tip);
  pos[0] += aside + 0.015 * noise(t * 0.7, 5) * clamp(tip);
  pos[1] += 0.01 * noise(t * 0.8, 9) * clamp(tip);
  cx += (aside * f) / R;
  [
    [GRAB, 7],
    [TIP + 0.16, 8],
    ...TENFOLD.map((at, i) => [at, 9 + 6 * i]),
    [SUNK, 22],
    [RETURNED, 9],
  ].forEach(([at, amount], i) => {
    const [qx, qy] = quake(t, at, { amount, decay: 11, seed: 3 + i });
    cx += qx;
    cy += qy;
  });
  if (t > NIGHT) {
    // 太阳那一拽，镜头也被带下去一点
    const pulled = ease.outCubic(seg(t, NIGHT, SUNK));
    cy += 34 * Math.max(pulled - spring(t - SUNK, { freq: 2.6, damping: 0.6 }), -0.4);
  }
  return { pos, fwd, up, right: [1, 0, 0], f, R, cx, cy, tip };
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** 世界里的一点落在屏幕哪里，v 是 view 给的镜头。 */
export function project(v, point) {
  const from = point.map((x, i) => x - v.pos[i]),
    deep = Math.max(dot(from, v.fwd), 0.01);
  return [v.cx + (dot(from, v.right) / deep) * v.f, v.cy - (dot(from, v.up) / deep) * v.f];
}
/** 屏幕上的一点朝着世界哪个方向。 */
export function toward(v, [x, y]) {
  const d = v.fwd.map((k, i) => k * v.f + v.right[i] * (x - v.cx) - v.up[i] * (y - v.cy)),
    l = Math.hypot(...d);
  return d.map((k) => k / l);
}
