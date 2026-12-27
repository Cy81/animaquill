// 龙怎么飞，镜头怎么跟。龙的脖根一直在原点附近，动的是它脚下的世界（world 给出这一刻在云层的哪里、世界缩了多少倍）。
// 身子是从脖根往后一节一节接出来的：只写每一节朝哪边（pitch 仰角、yaw 左右、roll 拧），所以怎么扭都不会拉长。
import * as THREE from "three";
import { clamp, ease, keys, lerp, noise, seg, smooth, smoother } from "../../code/motion.js";
import { T } from "./times.js";

const LENGTH = 14;
const JOINTS = 72;
const RAD = Math.PI / 180;
const at = (list) => (t) => keys(t, list);

/* ---------- 身子 ---------- */
/** 身子甩一下的快慢（每秒多少弧度），加起来是相位。 */
const beat = at([
  [0, 9.5],
  [T.burst, 8],
  [T.climb, 3.6],
  [3.4, 2.1],
  [4.6, 2.4],
  [T.shrink, 3.4],
]);
const PHASE = [0];
for (let i = 1; i <= 800; i++) PHASE.push(PHASE[i - 1] + beat(i / 100) / 100);
const phase = (t) => {
  const x = clamp(t * 100, 0, 799),
    i = Math.floor(x);
  return lerp(PHASE[i], PHASE[i + 1], x - i);
};
/** 整条身子朝哪：90 是笔直往上，0 是往右。前面先转，后面跟着。 */
const climb = at([
  [1.5, 90],
  [2.35, -6, ease.inOutQuad],
  [2.75, 4],
  [3.6, 40],
  [4.4, 30],
  [5.3, 2],
]);
const sway = at([
  [0, 26],
  [1.3, 30],
  [2.1, 16],
  [2.7, 20],
  [3.6, 62],
  [4.3, 48],
  [5.2, 16],
  [T.end, 17],
]);
const swing = at([
  [0, 26],
  [1.6, 22],
  [2.4, 14],
  [3.6, 46],
  [4.5, 30],
  [5.4, 10],
]);
/** 5 秒前后尾巴从左边绕回来，在人面前摇：curl 是绕回来多少。 */
const curl = (t) => smoother(seg(t, 4.35, 5.05)) * (1 - smoother(seg(t, 5.55, 6.2)));
const tail = (t, u) =>
  curl(t) *
  (-180 * smooth(seg(u, 0.45, 0.68)) -
    46 * smooth(seg(u, 0.87, 0.97)) +
    20 * seg(u, 0.84, 1) * Math.sin(t * 13 - u * 5));
/** 接破水时肚皮冲着镜头，拧过来露出背上的人；进了太空，从头拧到尾翻一圈。 */
const roll = (t, u) =>
  90 * (1 - smooth(seg(t, 0.04, 0.42 + u * 0.1))) + 360 * smoother((t - T.float - u * 0.55) / 1.15);

export function body(t) {
  const p = phase(t),
    from = new THREE.Vector3(0.06 * Math.sin(p * 0.5), 0.12 * Math.sin(p), 0),
    points = [from.clone()],
    ups = [];
  const now = from.clone();
  for (let i = 0; i <= JOINTS; i++) {
    const u = i / JOINTS,
      late = t - u * lerp(0.5, 0.7, seg(t, 2, 4)),
      loose = Math.min(1, 0.25 + u * 3),
      a =
        (climb(late) +
          sway(t) * loose * Math.sin(u * 7.4 - p + 0.6) * (1 - 0.7 * curl(t)) +
          tail(t, u)) *
        RAD,
      b = swing(t) * loose * Math.sin(u * 5.6 - p * 0.8 + 1.4) * RAD,
      way = new THREE.Vector3(Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)),
      up = new THREE.Vector3(-Math.sin(a), Math.cos(a), 0);
    ups.push(up.applyAxisAngle(way, -roll(t, u) * RAD));
    if (i < JOINTS) points.push(now.addScaledVector(way, -LENGTH / JOINTS).clone());
  }
  const read = (list) => (u) => {
    const x = clamp(u) * JOINTS,
      i = Math.min(JOINTS - 1, Math.floor(x));
    return list[i]
      .clone()
      .lerp(list[i + 1], x - i)
      .toArray();
  };
  const middle = points
    .reduce((sum, q) => sum.add(q), new THREE.Vector3())
    .multiplyScalar(1 / points.length);
  const lean = climb(t) * RAD;
  return {
    rise: new THREE.Vector3(-Math.sin(lean), Math.cos(lean), 0),
    spine: read(points),
    up: read(ups),
    points,
    middle,
    way: points[0].clone().sub(points[2]).normalize(),
  };
}

/* ---------- 世界 ---------- */
export const PLANET = 4000; // 星球的半径，云层上面的单位
/** 龙的原点在云层的哪里：y=0 是云顶。lift 是进太空时升高了 2 的几次方倍，推近人脸的时候悄悄降回云海上面。 */
export function world(t) {
  const u = t - T.burst,
    lift = 8.3 * seg(t, T.climb, 4.4, ease.inOutQuad) * (1 - seg(t, 4.75, 5.55, ease.inOutCubic)),
    level =
      t < T.burst
        ? -56 + 56 * (t / T.burst) ** 0.8
        : lerp(8.2, 5.2, seg(t, 4.8, 5.5)) * (1 - Math.exp((-u * 26) / 8.2)),
    y = level * 2 ** lift;
  return {
    x: 5.5 * Math.max(0, t - 1.5),
    y,
    z: 0,
    octave: lift * 0.74, // 世界跟着缩小，云才总有细节
    space: smooth(seg(t, 2.6, 3.5)) * (1 - seg(t, 4.95, 5.35)),
    bow: 0.86 * Math.acos(PLANET / (PLANET + Math.max(0, y))), // 低着头看，弯弯的天边才在画面里
  };
}

/* ---------- 镜头 ---------- */
// 每一段是 { at 在哪, to 看着哪, f 焦距, x、y 看着的点落在画面的哪里, roll }，按时刻揉在一起
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const blend = (a, b, k) => ({
  at: a.at.clone().lerp(b.at, k),
  to: a.to.clone().lerp(b.to, k),
  f: lerp(a.f, b.f, k),
  x: lerp(a.x, b.x, k),
  y: lerp(a.y, b.y, k),
  roll: lerp(a.roll, b.roll, k),
});
export function camera(t, { middle, points }, seat) {
  const lead = (k) => points[0].clone().lerp(middle, k),
    shots = [
      // 接破水：在它下面一点，仰着看它往上冲
      [
        0,
        () => ({ at: V(0.6, -4.2, 6.4), to: V(0, -0.4, 0), f: 1500, x: 610, y: 860, roll: -3 }),
        ease.linear,
      ],
      // 第二下闪电：退远，整条剪影
      [
        0.74,
        () => ({ at: V(0.6, -3.4, 10.5), to: V(0, -1.9, 0), f: 1500, x: 540, y: 860, roll: 4 }),
        ease.inOutCubic,
      ],
      // 贴近看它抱着
      [
        1.15,
        () => ({ at: V(-0.7, 0.1, 5), to: V(0, -0.1, 0), f: 1500, x: 540, y: 860, roll: -7 }),
        ease.inOutCubic,
      ],
      // 冲出来：镜头被甩到上面，往后荡开
      [
        1.62,
        () => ({ at: V(-0.9, 1.6, 7), to: V(0, 0.3, 0), f: 1500, x: 600, y: 860, roll: -3 }),
        ease.inOutQuad,
      ],
      [
        2.35,
        () => ({
          at: lead(0.3).add(V(-0.6, 3.2, 11)),
          to: lead(0.3),
          f: 1400,
          x: 640,
          y: 960,
          roll: 1,
        }),
        ease.outCubic,
      ],
      // 太空：绕过去，整条龙铺满画面
      [
        3.5,
        () => ({
          at: lead(0.75).add(V(3, 2.6, 13)),
          to: lead(0.75),
          f: 1400,
          x: 530,
          y: 960,
          roll: -5,
        }),
        ease.inOutCubic,
      ],
      [
        4.6,
        () => ({
          at: lead(0.55).add(V(-1, 2, 12.5)),
          to: lead(0.6),
          f: 1450,
          x: 500,
          y: 960,
          roll: 2,
        }),
        ease.inOutQuad,
      ],
      // 人
      [
        5.2,
        () => ({
          at: seat.clone().add(V(-0.35, 0.42, 3.6)),
          to: seat.clone().add(V(-0.05, 0.3, 0)),
          f: 1500,
          x: 540,
          y: 980,
          roll: 2,
        }),
        ease.inOutCubic,
      ],
      [
        T.shrink,
        () => ({
          at: seat.clone().add(V(-0.3, 0.4, 3.35)),
          to: seat.clone().add(V(-0.05, 0.32, 0)),
          f: 1500,
          x: 540,
          y: 980,
          roll: 0,
        }),
        ease.linear,
      ],
      // 预览里：头在 760, 640，天边在 790
      [6.1, () => last(), ease.inOutCubic],
      [T.end, () => last(), ease.linear],
    ];
  let i = 1;
  while (i < shots.length - 1 && t >= shots[i][0]) i++;
  const [from, a] = shots[i - 1],
    [to, b, curve] = shots[i];
  const one = blend(a(), b(), curve(clamp((t - from) / (to - from))));
  const shake = 0.05 * (1 - seg(t, 1.5, 1.7)) + 0.006;
  one.at.add(V(noise(t * 9, 3) * shake * 2, noise(t * 11, 4) * shake * 2, 0));
  return one;
}
const last = () => ({
  at: V(0.35, 0.04, 6.8),
  to: V(0.35, 0.02, 0),
  f: 1500,
  x: 728,
  y: 660,
  roll: 0,
});
