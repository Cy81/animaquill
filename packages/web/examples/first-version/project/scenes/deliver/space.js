// 镜头和几个大东西怎么摆。都换到“镜头自己的空间”里：镜头在原点，朝 -z 看，x 向右、y 向上。
// 两样东西各有各的摆法：board 是编辑器那块板（开头一秒），mark 是标所在的空间（拔起以后，风暴也住在里面）。
import * as THREE from "three";
import { clamp, keys, lerp, noise, quake, smooth, smoother } from "../../code/motion.js";
import { MONITOR } from "../../code/editor.js";

/* ── 时刻 ── */
/** 时间轴上的格子一格一格拔起来。 */
export const LIFT_AT = 0.75;
/** 风暴刹住，同一拍陪衬的炸开，剩下的转进漩涡。 */
export const BREAK_AT = 1.5;
/** 碎片开始往里砸。 */
export const SLAM_AT = 2.46;
/** 咬合成标。 */
export const LOCK_AT = 2.625;
/** 标开始朝镜头冲过来。 */
export const RUSH_AT = 2.78;
/** 定版的标砸实。 */
export const LAND_AT = 3;

/* ── 尺寸 ── */
/** 咬合时镜头离标多远：只有从这里看，碎片才正好拼成标。 */
export const EYE = 16.7;
/** 标的 24 格在三维里多大，一格多大。 */
const MARK_SIZE = 10;
export const UNIT = MARK_SIZE / 24;
/** 编辑器的一个像素折合多少三维的长度。 */
export const PIXEL = 1 / 60;
/** 咬合以后标的 24 格在屏幕上多少像素。 */
const MARK_WIDTH = 940;
/** 标中间那个洞的正中，镜头从这里穿过去。 */
const HOLE = { x: (10.6 - 12) * UNIT, y: (12 - 12.4) * UNIT };
/** 一度是多少弧度。 */
const DEGREE = Math.PI / 180;
/** 三根轴。 */
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

/** 往里砸到几成：一路加速，咬合的那一刻最快。 */
export const slam = (t, end = LOCK_AT) => clamp((t - SLAM_AT) / (end - SLAM_AT)) ** 2.8;

/* ── 镜头 ── */
/** 镜头这一刻的焦距 f（像素），光轴落在屏幕的哪一点 x, y。 */
export function lens(t) {
  const quakes = [
    quake(t, LIFT_AT, { amount: 16, decay: 11, seed: 5 }),
    quake(t, BREAK_AT, { amount: 20, decay: 12, seed: 7 }),
    quake(t, LOCK_AT, { amount: 30, decay: 15, seed: 9 }),
  ];
  const calm = 1 - smooth((t - 2.84) / 0.14),
    wind = smooth((t - 0.95) / 0.2) * (1 - smooth((t - BREAK_AT + 0.05) / 0.05));
  const shake = (i) =>
    quakes.reduce((sum, each) => sum + each[i], 0) * calm + 9 * wind * noise(t * 5, 2 + 3 * i);
  let f = keys(t, [
    [0, 1250],
    [0.6, 940, smoother],
    [1.05, 860, smooth],
    [BREAK_AT, 900, smooth],
    [1.84, 1260, smoother],
    [SLAM_AT, 1190, smooth],
  ]);
  // 往里砸：碎片往中间收，镜头同时往前推，冲过头一成多，再弹回来
  const fit = (MARK_WIDTH * EYE) / MARK_SIZE;
  if (t > SLAM_AT) f = lerp(1190, fit * 1.15, slam(t));
  if (t >= LOCK_AT) {
    const since = t - LOCK_AT;
    f = fit * (1 + 0.15 * Math.exp(-since * 24) * Math.cos(since * 34) + 0.36 * since);
  }
  const y = keys(t, [
    [0, 960],
    [0.5, 980, smooth],
    [0.82, 960, smooth],
    [1.2, 610, smoother],
    [BREAK_AT, 610],
    [1.84, 1140, smoother],
    [2.12, 940, smooth],
    [SLAM_AT, 880, smooth],
    [LOCK_AT, 850, smooth],
  ]);
  return { f, x: 540 + shake(0), y: y + shake(1) };
}

/* ── 编辑器那块板 ── */
/** 板子怎么摆：看着板上的哪一点 look，朝向 turn，那一点在哪 at。0 秒正对着预览，画面正好铺满。 */
export function board(t) {
  const lean = smoother((t - 0.03) / 0.62),
    down = smoother((t - 0.02) / 0.5),
    dive = Math.max(t - 0.92, 0);
  const near = (1250 * PIXEL) / (1080 / MONITOR.w), // 0 秒的距离
    out = clamp(t / 0.66),
    back = 1 + 1.3 * Math.sin(Math.PI * out) * (1 - out ** 4) * (1 - 0.35 * lean); // 先往外拉出来，再压到时间轴跟前
  // 停在开头那十几秒上，慢慢往回漂
  const look = [lerp(540, 478, lean) - 46 * smooth((t - 0.3) / 0.6), lerp(536, 1168, down)];
  const spin = 20 * lean + 5 * (t - 0.3) * lean,
    tilt = 42 * lean + 6 * clamp(t - 0.3, 0, 1) * lean + 26 * smooth(dive / 0.3);
  const turn = new THREE.Quaternion()
    .setFromAxisAngle(X, -tilt * DEGREE)
    .multiply(new THREE.Quaternion().setFromAxisAngle(Z, spin * DEGREE));
  const far = lerp(near, 5, lean) * back + 34 * dive * dive;
  return {
    look,
    turn,
    at: new THREE.Vector3(
      0,
      -60 * dive * dive,
      -far - 2.2 * smoother((t - LIFT_AT + 0.015) / 0.24),
    ),
  };
}
/** 板上的一点（编辑器的像素，抬起来 high 像素）在镜头空间的位置，写进 out。 */
export const onBoard = (place, x, y, high, out) =>
  out
    .set((x - place.look[0]) * PIXEL, (place.look[1] - y) * PIXEL, high * PIXEL)
    .applyQuaternion(place.turn)
    .add(place.at);
/** 同一块板给网页元素用的 matrix3d。整块板到了镜头后面就没有。 */
export function boardMatrix(place, { f, x, y }) {
  const near = -place.at.z;
  if (near <= 0.05) return undefined;
  const corner = onBoard(place, 0, 0, 0, new THREE.Vector3()),
    right = onBoard(place, 1, 0, 0, new THREE.Vector3()).sub(corner),
    down = onBoard(place, 0, 1, 0, new THREE.Vector3()).sub(corner);
  const column = (p) => [x * -p.z + f * p.x, y * -p.z - f * p.y, 0, -p.z].map((v) => v / near);
  const all = [...column(right), ...column(down), 0, 0, 1, 0, ...column(corner)];
  return `matrix3d(${all.map((v) => v.toFixed(9)).join(",")})`;
}

/* ── 标的空间 ── */
/** 朝标冲过去的路走了几成：先往后吸一口气，再越冲越快，过了定版那一刻还没停。 */
const rush = (t) => {
  const p = clamp((t - RUSH_AT) / (LAND_AT + 0.03 - RUSH_AT));
  return p ** 2 - 0.02 * Math.sin(Math.PI * clamp((t - RUSH_AT + 0.06) / 0.12));
};
/** 起步慢、中间快、到站干脆。 */
const swing = (p) => {
  const x = clamp(p);
  if (x <= 0 || x >= 1) return x;
  return x ** 2 / (x ** 2 + (1 - x) ** 2.4);
};
/** 风暴里朝哪边；侧看漩涡时从几度漂到几度。 */
const SIDE = { storm: -154, from: -58, to: -50 };
/**
 * 镜头绕着标转，写成标在镜头前面怎么摆：朝向 turn、位置 at。
 * 先甩到侧面看漩涡，再越转越快绕到正面；咬合那一刻正好摆正，冲过头一点点弹回来；最后迎面冲过来，从中间的洞里穿过去。
 */
export function mark(t) {
  let yaw =
    lerp(SIDE.storm, SIDE.from, swing((t - BREAK_AT) / 0.36)) +
    (SIDE.to - SIDE.from) * smooth((t - 1.72) / 0.38);
  yaw *= 1 - clamp((t - 1.96) / (LOCK_AT - 1.96)) ** 2.4;
  const come = smooth((t - BREAK_AT) / 0.28),
    side = come * (1 - smooth((t - 2.02) / 0.46)),
    face = come * (1 - clamp((t - 2) / (LOCK_AT - 2)) ** 2.4),
    since = Math.max(t - LOCK_AT, 0);
  yaw += 4 * Math.exp(-since * 16) * Math.sin(since * 40); // 接着转过来的速度
  const go = rush(t),
    aim = smooth((t - RUSH_AT + 0.04) / 0.18);
  const turn = new THREE.Quaternion()
    .setFromAxisAngle(Z, (-24 * side - 12 * clamp(go) ** 1.5) * DEGREE)
    .multiply(new THREE.Quaternion().setFromAxisAngle(X, 22 * face * DEGREE))
    .multiply(new THREE.Quaternion().setFromAxisAngle(Y, -yaw * DEGREE));
  const far =
    t < LOCK_AT
      ? keys(t, [
          [BREAK_AT, 18],
          [1.84, 11.4, smooth],
          [2.1, 11.2, smooth],
          [SLAM_AT, 11.4, smooth],
          [LOCK_AT, EYE, (p) => p ** 2.8],
        ])
      : EYE * (2.7 / EYE) ** go;
  const at = new THREE.Vector3(-HOLE.x * aim, -HOLE.y * aim, 0).applyQuaternion(turn);
  at.z = -far;
  return { turn, at };
}
/** 风暴刹住那一刻标的摆法：那时的镜头空间换回标的空间要用。 */
const stopped = mark(BREAK_AT);
export const toMark = { turn: stopped.turn.clone().invert(), at: stopped.at };

/* ── 在画面上占多大一块 ── */
/** 镜头空间里连成一圈的几个点，看得见的部分在画面上的框：[左, 上, 右, 下]。镜头后面的裁掉，全在后面就没有。 */
function boxOf(points, { f, x, y }) {
  const near = -0.05,
    seen = [];
  points.forEach((p, i) => {
    const next = points[(i + 1) % points.length];
    if (p.z <= near) seen.push(p);
    if (p.z <= near !== next.z <= near)
      seen.push(p.clone().lerp(next, (near - p.z) / (next.z - p.z)));
  });
  if (!seen.length) return undefined;
  const xs = seen.map((p) => x - (p.x * f) / p.z),
    ys = seen.map((p) => y + (p.y * f) / p.z);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
/** 一块长方形的四个角，转着圈排。 */
const corners = ([left, top, right, bottom]) => [
  [left, top],
  [right, top],
  [right, bottom],
  [left, bottom],
];
/** 编辑器里的一块（像素）在画面上的框。 */
export const boardBox = (place, area, view) =>
  boxOf(
    corners(area).map(([x, y]) => onBoard(place, x, y, 0, new THREE.Vector3())),
    view,
  );
/** 标的墨迹（24 格里的 [左, 上, 右, 下]）在画面上的框。 */
export const markBox = (place, ink, view) =>
  boxOf(
    corners(ink).map(([x, y]) =>
      new THREE.Vector3((x - 12) * UNIT, (12 - y) * UNIT, 0)
        .applyQuaternion(place.turn)
        .add(place.at),
    ),
    view,
  );
