// 龙和人在每一刻的样子。位置多半按画面说：在画面的哪个像素、离镜头多远（place 换成世界里的点）。
import * as THREE from "three";
import { createDragon } from "../../code/dragon/dragon.js";
import {
  clamp,
  ease,
  keys,
  lerp,
  noise,
  seg,
  smooth,
  smoother,
  spring,
} from "../../code/motion.js";
import { crouch, mix, STAND } from "../../code/ren.js";
import { DIVE, legsUp, oldBody, opened, OPEN } from "./open.js";
import { createRider } from "./rider.js";
import { T } from "./times.js";
import { FEET } from "./world/city.js";

/** 巨人多高，龙当围巾时放大几倍。 */
const GIANT = 70;
const SCARF = 8.6;
const LENGTH = 14;
/** 骑着：身子坐直，两条腿顺着龙的脖子往前、往下搭。lean 是往后仰多少。 */
const ride = (lean = 0, tall = 0) => ({
  ...STAND,
  hip: [0, 120],
  top: [-26 - 130 * lean, 408 + 46 * tall - 34 * lean],
  fl: [640, -215],
  fr: [600, -90],
  bl: 0.5,
  br: 0.5,
  flatl: 0,
  flatr: 0,
  far: 1,
});
const e = ease;

/* ---------- 龙平飞、俯冲：头走一条线，身子跟着头走过的路 ---------- */
// 头在哪：[秒, [画面 x, 画面 y, 多远]]
const HEAD = [
  [0, [800, 690, 6.3]],
  [1.15, [800, 690, 6.3]],
  [1.5, [860, 670, 6.1], e.outCubic],
  [2.6, [800, 700, 6.3]],
  [T.pull, [795, 715, 6.3]],
  [T.full - 0.1, [770, 830, 10.5], e.inOutCubic],
  [T.lazy, [800, 800, 9.4], e.linear],
  [8.3, [700, 400, 17], e.inOutQuad],
  [9.3, [420, 380, 19], e.inOutQuad],
  [9.95, [-420, 900, 9], e.inQuad],
  [10.4, [-160, 1500, 4.6], e.linear],
  [10.85, [660, 1290, 5.4], e.linear], // 最后一圈灯亮到天边，它正好从镜头前掠过去
  [11.4, [830, 930, 7.4], e.linear],
  [11.95, [815, 745, 5.5], e.outQuad],
  [T.grow, [815, 745, 5.5]],
  [15.85, [6900, 1500, 5.4], e.inQuad],
];
// 身子往后拖多快、起伏多大、背比头低多少、尾巴往远处去多少：长大的月亮前面要让整条龙都在画面里，盘成 S
const TRAIL = [
  [0, [7.5, 0.55, 0.75, 0.25]],
  [T.pull, [7.5, 0.55, 0.75, 0.25]],
  [T.full - 0.2, [3.0, 1.5, 0.5, 0.1], e.inOutCubic],
  [T.lazy, [3.0, 1.5, 0.5, 0.1]],
  [8.4, [4, 1.2, 0.3, 0.1]],
  [9.9, [2.4, 0.9, 0.1, 0.0]],
  [11.2, [2.4, 0.6, 0.3, 0.1]],
  [11.95, [7, 0.42, 1.12, 0.3]],
  [16, [7, 0.42, 1.12, 0.3]],
];
const OMEGA = 4.4;
const eye = ([px, py, far], [sx, sy] = [0, 0]) => [
  ((px - 540 - sx) / 1500) * far,
  ((960 + sy - py) / 1500) * far,
  -far,
];

/** 镜头里的一条身子：给回 u → [x, y, z]（镜头的坐标）。 */
function trail(t) {
  const come = opened(t),
    shift = OPEN.shift.map((v) => v * (1 - come));
  const [wind, wave, drop, away] = keys(t, TRAIL),
    points = [],
    far = [0];
  for (let i = 0; i < 560; i++) {
    const back = i * 0.014,
      s = t - back,
      [x, y, z] = eye(keys(s, HEAD), shift),
      k = smooth(back / 1.1);
    points.push([
      x - wind * back,
      y -
        drop * smoother(back / 0.32) +
        wave * (0.12 + k) * Math.sin(OMEGA * s - 0.6) +
        0.05 * Math.sin(t * 3),
      z - away * wind * back * 0.4 + wave * 0.6 * k * Math.cos(OMEGA * s * 0.8),
    ]);
    if (i) far.push(far[i - 1] + Math.hypot(...points[i].map((v, n) => v - points[i - 1][n])));
    if (far[i] > LENGTH + 0.4) break;
  }
  const mine = along(points, far);
  if (come >= 1) return mine;
  const old = oldBody(t).at;
  return (u) => old(u).map((v, n) => lerp(v, mine(u)[n], come));
}
/** 一串点按走过的长短来取，u 从 0 到 1 走 LENGTH 那么长。 */
function along(points, far, from = 0, way = 1, length = LENGTH) {
  return (u) => {
    const want = from + way * u * length;
    let lo = 0,
      hi = far.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (far[mid] <= want) lo = mid;
      else hi = mid;
    }
    const k = (want - far[lo]) / (far[hi] - far[lo] || 1),
      a = points[lo],
      b = points[hi];
    return [0, 1, 2].map((n) => a[n] + (b[n] - a[n]) * k);
  };
}

/** 身子上哪一点（u）落在镜头左右的 x 上：找他站哪儿用。 */
function whereX(body, x) {
  let lo = 0.02,
    hi = 0.6;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    if (body(mid)[0] > x) lo = mid;
    else hi = mid;
  }
  return lo;
}

/* ---------- 围巾：从左后方飞来，绕着脖子转，龙沿着它钻。尾巴搭在左边肩膀后面，像围巾的一头 ---------- */
const RING = (a, y, x = 9.4, z = 7) => [Math.sin(a) * x, y, Math.cos(a) * z]; // a=0 在正前面，往右转
const TAIL = [-23, 57, -15];
const SCARF_PATH = (() => {
  const list = [[-170, 40, -40], [-90, 46, -34], [-52, 52, -26], TAIL, [-19, 51, -14]],
    before = list.indexOf(TAIL);
  // 后面 → 左 → 前面 → 右 → 后面 → 左 → 前面 → 右
  for (let a = -2.9; a < 7.3; a += 0.45)
    list.push(RING(a, 41.6 + (a + 2.9) * 0.32, 8.6 + 0.12 * a, 6.4 + 0.2 * a));
  list.push([17, 48.5, 11], [21, 54, 13]);
  const curve = new THREE.CatmullRomCurve3(
      list.map((p) => new THREE.Vector3(...p)),
      false,
      "centripetal",
    ),
    points = curve.getPoints(1200).map((p) => p.toArray()),
    far = [0];
  for (let i = 1; i < points.length; i++)
    far.push(far[i - 1] + Math.hypot(...points[i].map((v, n) => v - points[i - 1][n])));
  const tail = far[Math.round((before / (list.length - 1)) * 1200)];
  return { points, far, length: far.at(-1), body: (far.at(-1) - tail) / SCARF }; // body：龙要多长，尾巴尖才正好停在 TAIL
})();

/* ---------- 人 ---------- */
/** 他转了多少度，顺时针：一开始头朝下是 180，捏着钮转半圈到 0。手、框、面板上的数都照它。 */
export const turnAt = (t) => 180 * (1 - e.inOutQuad(seg(t, T.grab, T.right)));
/** 最后的大字拍上来的时候多大：1 是正好和它的身子对齐。 */
export const slapAt = (t) =>
  lerp(1.22, 0.97, clamp(spring(t - T.da, { freq: 4.6, damping: 0.62 }), 0, 1.2));
const blinks = (t, at) =>
  at.reduce((most, when) => Math.max(most, 1 - Math.abs(t - when) / 0.07), 0);

export async function createCast(world, pair) {
  const dragon = await createDragon(),
    rider = createRider(),
    dragonBox = new THREE.Group();
  dragonBox.add(dragon.group);
  pair.onDragon.add(rider.group);
  world.cast.add(dragonBox, pair.group);
  const toWorld = (p) => new THREE.Vector3(...p).applyMatrix4(world.camera.matrixWorld).toArray();

  return {
    dragon,
    rider,
    dragonBox,
    /** s 是 main.js 算好的：{ big 月亮多大 0–1, lit 城多亮, moon, dotMove 在编辑器里把那一点挪了多少 [x, y, 大小] } */
    draw(t, s) {
      dragonBox.matrixAutoUpdate = false;
      dragonBox.matrix.identity();
      dragonBox.updateMatrixWorld(true);
      pair.reset();
      const wrapped = t >= T.scarf,
        camera = world.camera,
        lens = camera.position.toArray();
      // 前半秒两个都愣着；转正了以后他很得意
      const right = t >= T.right,
        standing = smoother(seg(t, 11.0, 11.5)),
        growing = t >= T.grow;

      /* 龙 */
      const giant = world.project(FEET);
      const come = opened(t);
      let spine, headLook, roll, jaw, mood, look, up;
      const between = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
      if (wrapped) {
        // 沿着路钻：先快后慢，最后头停在它脸旁边
        const go = e.outCubic(clamp((t - T.scarf) / 0.7)),
          at = lerp(12, SCARF_PATH.length, go),
          body = along(SCARF_PATH.points, SCARF_PATH.far, at, -1, SCARF_PATH.body * SCARF),
          jolt = t > T.step ? 2.2 * Math.sin((t - T.step) * 22) * Math.exp(-(t - T.step) * 5) : 0;
        spine = (u) => {
          const [x, y, z] = body(u),
            loose = smooth((u - 0.8) / 0.2);
          return [
            (FEET[0] + x + loose * 1.2 * Math.sin(t * 5 - u * 9)) / SCARF,
            (FEET[1] + y + jolt * (1 - u * 0.5) + loose * 1.6 * Math.sin(t * 4 - u * 7)) / SCARF,
            (FEET[2] + z) / SCARF,
          ];
        };
        dragon.group.scale.setScalar(SCARF);
        // 先得意地冲着你笑，那一点飞过来，再探头去看
        const turn = smoother(seg(t, 16.0, 16.26)),
          peer = smoother(seg(t, T.land - 0.22, T.land + 0.08));
        headLook = between(
          between([60, 60, 60], [lens[0] - 6, lens[1] + 14, lens[2]], turn),
          [FEET[0] - 6, 6, FEET[2] + 46],
          peer,
        );
        headLook = t < 16.05 ? undefined : headLook.map((v) => v / SCARF);
        roll = -0.16 * turn - 0.12 * peer;
        jaw =
          0.32 * turn * (1 - seg(t, T.step, T.step + 0.05)) +
          (t > T.step ? 0.75 * Math.exp(-(t - T.step) * 2) : 0);
        mood = t > T.step ? "wide" : "happy";
        look = [-0.35 * peer, -0.85 * peer];
      } else {
        const body = trail(t);
        spine = (u) => toWorld(body(u));
        dragon.group.scale.setScalar(1);
        const tip = body(0),
          front = toWorld([tip[0] + 6, tip[1] + 0.15, tip[2] + 1.6]), // 往前看，脸稍微侧向镜头
          person = toWorld([tip[0] - 1.6, tip[1] + 0.45, tip[2] + 2.3]),
          you = lens,
          moonward = toWorld([tip[0] + 2.4, tip[1] + 2.6, tip[2] + 1.5]),
          down = toWorld([tip[0] - 1.7, tip[1] - 1.05, tip[2] + 1.9]);
        // 看谁：0 前面，1 骑着的人，2 镜头，3 月亮，4 人脚边那一点
        const targets = [front, person, you, moonward, down];
        const mind = [
          [0, 0],
          [0.12, 1, 0.3],
          [T.right + 0.1, 0, 0.3],
          [5.95, 3, 0.7],
          [T.lazy - 0.05, 0, 0.5],
          [12.3, 1, 0.35],
          [13.42, 4, 0.36],
          [T.you - 0.1, 2, 0.24],
          [T.undo + 0.05, 1, 0.3],
          [T.means + 0.45, 0, 0.3],
        ];
        // 头一秒：背朝着镜头的上方，脸往外侧，和上一场一样，再慢慢变过来
        if (come < 1) {
          const high = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion).toArray(),
            { at: old, way } = oldBody(t),
            neck = old(0);
          up = () => between(high, [0, 1, 0], come);
          targets[0] = between(
            toWorld([neck[0] + way[0] * 6, neck[1] + way[1] * 6 + 0.5, neck[2] + way[2] * 6 + 4.8]),
            front,
            come,
          );
        }
        headLook = targets[0];
        for (const [when, who, time = 0.3] of mind)
          headLook = between(headLook, targets[who], smoother(seg(t, when, when + time)));
        roll =
          0.22 * smooth(seg(t, 0.15, 0.5)) * (1 - smooth(seg(t, T.right, T.right + 0.2))) +
          0.24 * smooth(seg(t, 13.5, 13.8)) * (1 - smooth(seg(t, T.undo, T.undo + 0.2)));
        // 咬月亮：慢慢张到最大，咔地合上
        const bite =
          e.inOutQuad(seg(t, 6.1, 6.7)) * (1 - e.inQuad(seg(t, T.bite - 0.04, T.bite + 0.03)));
        jaw = Math.max(
          bite,
          0.4 * seg(t, T.right, T.right + 0.08) * (1 - seg(t, 1.7, 2.0)),
          0.22 * seg(t, 0.35, 0.5) * (1 - seg(t, 1.1, 1.2)),
          0.7 * seg(t, 10.0, 10.2) * (1 - seg(t, 11.0, 11.4)),
          growing ? 0.8 : 0,
        );
        mood =
          t < T.right || (t > 13.5 && t < T.undo) || growing
            ? "wide"
            : t < 2.4
              ? "happy"
              : t > T.bite && t < T.lazy
                ? "sad"
                : t > 10 && t < 11.6
                  ? "happy"
                  : t > 12.8 && t < 13.2
                    ? "happy"
                    : "plain";
        look = t < T.right ? [-0.3 * seg(t, 0.2, 0.4), 0] : [0, 0];
      }
      const blink = clamp(
        Math.max(blinks(t, [0.72, 1.75, 3.1, 11.8, 12.6, 14.25, 14.29, 16.7]), 0),
      );
      const drawDragon = () =>
        dragon.set({
          spine,
          length: wrapped ? SCARF_PATH.body : LENGTH,
          up,
          head: { look: headLook, roll, scale: wrapped ? 1.7 : 1 },
          jaw,
          eyes: { left: 1, right: 1, look, blink, mood, glow: 0 },
          mane: growing ? 2 : lerp(1.5, 1.2, come),
          legs: 2.88 + t * 0.9,
          t: OPEN.now + t,
        });
      drawDragon();
      const moonAt = world.place(s.moon[0], s.moon[1], 400).toArray();
      dragon.light({
        key:
          t < 9.4
            ? between([2.65, 5.96, -1.8], [-6, 16, 8], come).map((v, n) => lens[n] + v)
            : [lens[0] + 3, lens[1] + 9, lens[2] + 9],
        keyColor: t < 9.4 ? "#dbe6ff" : "#ffe6c8",
        keyPower: lerp(0.95, 0.06, s.big * (1 - s.lit) * (1 - seg(t, 7.2, 8))),
        rim: s.big > 0.5 && s.lit < 0.5 ? "#dfe9ff" : "#c8e98c",
        rimPower: lerp(1, 2.2, s.big * (1 - seg(t, 7.2, 8))),
        sky:
          s.big > 0.5 && s.lit < 0.3 && t < 7.6
            ? "#1a2450"
            : new THREE.Color("#5a6db8").lerp(new THREE.Color("#3a4a86"), come),
        ground:
          s.lit > 0.2
            ? "#8a4a3a"
            : new THREE.Color("#4a5cae").lerp(new THREE.Color("#1c1838"), come),
        fog: "#2a1a4a",
        fogFrom: 200,
        fogTo: 900,
        moon: moonAt,
      });

      /* 人 */
      let at,
        h,
        pose,
        rot = 0,
        lookAt = [0, 0],
        face = "plain",
        shut = 0,
        dot = 0,
        dotAt = [0, 0],
        dotFlat = 0,
        dotFlash = 0,
        sx = 1,
        sy = 1;
      const size = lerp(
        keys(t, [
          [0, DIVE.tall],
          [1.1, 1.5, smoother],
          [2.1, 1.5],
          [2.45, 2.05, smoother],
        ]),
        1.5,
        standing,
      );
      if (!growing) {
        // 坐在脖子后面一点、靠镜头这边，别埋在鬃里
        const body = trail(t),
          standAt = whereX(body, -0.5),
          [px, py, pz] = body(lerp(0.112, 0.125, come)),
          sit = smoother(seg(t, 2.1, 2.45)),
          turn = (turnAt(t) * Math.PI) / 180;
        // 绕着自己的正中转。正了以后先站着得意一下，再一屁股坐下
        const place = toWorld([
          px - (size / 2) * Math.sin(turn),
          py +
            lerp(lerp(DIVE.lift, 0.2, come), 0.12, sit) +
            0.3 * Math.sin(Math.PI * sit) +
            (size / 2) * (1 - Math.cos(turn)),
          pz + lerp(DIVE.near, 0.42, come),
        ]);
        const u = t - T.right,
          pop = right ? Math.exp(-u * 6) * Math.sin(u * 26) : 0;
        // 往后仰着看月亮
        const lean = smoother(seg(t, T.pull, T.full)) * (1 - seg(t, 7.3, 7.9));
        pose = mix(
          mix(
            legsUp(Math.sin(Math.PI * seg(t, 0.32, 0.58))),
            STAND,
            seg(t, T.right - 0.1, T.right),
          ),
          ride(lean, 1),
          sit,
        );
        const stand = STAND,
          big = clamp(spring(t - T.arm, { freq: 3.6, damping: 0.42 }), 0, 1.4),
          flex = t > T.arm && t < T.dot + 0.2 ? Math.abs(Math.sin((t - T.arm) * Math.PI * 2.5)) : 0,
          room =
            smooth(seg(t, T.dot - 0.06, T.dot + 0.08)) *
            (1 - smooth(seg(t, T.undo + 0.05, T.undo + 0.25))), // 腿张开一点，给那一点让地方
          droop =
            smooth(seg(t, T.look, T.look + 0.3)) *
            (1 - smooth(seg(t, T.undo + 0.02, T.undo + 0.2)));
        const wide = {
          ...stand,
          arms: big,
          hl: [-430, 610 + 130 * flex - 40 * droop],
          hr: [430, 610 + 130 * flex - 40 * droop],
          top: [droop * 30, 940 - droop * 26 - room * 34],
          hip: [0, 660 - room * 34],
          fl: [-330 - 80 * room, 0],
          fr: [330 + 80 * room, 0],
        };
        pose = mix(pose, wide, standing);
        sx = 1 + 0.16 * pop;
        sy = 1 - 0.13 * pop + 0.05 * Math.exp(-Math.abs(t - T.arm) * 16);
        h = size;
        // 站着的时候往后挪到背上，正对着你；脚一直踩着背
        const back2 = body(standAt),
          onBack = toWorld([back2[0], back2[1] + 0.13, back2[2] + 0.4]);
        at = between(place, onBack, standing);
        rot = 2.5 * Math.sin(t * 3.1) * (1 - standing * 0.6) * come + 5 * pop + turnAt(t);
        // 眼睛：倒着看看龙，又看看你；正了以后得意；看月亮
        lookAt =
          t < T.right
            ? [-0.9 * smoother(seg(t, 0.12, 0.3)) * (1 - smoother(seg(t, 0.55, 0.7))), 0]
            : [
                keys(t, [
                  [1.3, 0.7],
                  [2.4, 0.7],
                  [2.7, -0.3],
                  [3.4, 0.1],
                  [T.full, -0.2],
                  [7.4, 0.3],
                  [8.4, 0.5],
                  [9.3, -0.4],
                  [10.2, 0.6],
                  [11.4, 0],
                  [12.35, 0],
                  [12.5, -0.9],
                  [12.75, 0.8],
                  [12.95, 0],
                ]),
                keys(t, [
                  [1.3, 0.1],
                  [2.5, 0],
                  [2.8, 0.9],
                  [T.full, 1],
                  [7.4, 0.2],
                  [8.2, -0.8],
                  [9.4, -0.8],
                  [10.2, 0.2],
                  [13.4, 0],
                  [13.62, -1],
                  [T.you - 0.1, -1],
                  [T.you + 0.08, 0],
                  [T.undo, 0],
                  [14.5, -0.7],
                  [14.75, 0.2],
                ]),
              ];
        face =
          t < T.right
            ? "wide"
            : t > T.right + 0.12 && t < 2.3
              ? "happy"
              : t > 4.4 && t < 6.9
                ? "wide"
                : t > 10.2 && t < 11.6
                  ? "happy"
                  : t > T.arm + 0.06 && t < T.dot
                    ? "happy"
                    : t >= T.dot && t < T.dot + 0.35
                      ? "wide"
                      : t > T.look && t < T.undo
                        ? "small"
                        : t > T.means + 0.3
                          ? "angry"
                          : "plain";
        shut = blinks(t, [0.72, 3.3, 7.6, 8.7, 12.1, 14.2, 14.7]);
        // “太”的那一点
        dot =
          t < T.dot
            ? 0
            : clamp(spring(t - T.dot, { freq: 3.2, damping: 0.4 }), 0, 1.4) *
              (1 - e.inBack(seg(t, T.undo, T.undo + 0.1)));
        dotAt = [0, 14 * Math.sin(Math.max(0, t - 13.6) * 5) * (t > 13.6 ? 1 : 0)];
        // 要长了：先蹲一下蓄力
        const dip = smooth(seg(t, 14.95, T.grow));
        if (dip > 0) pose = { ...mix(pose, crouch(1), dip * 0.85), arms: 1 - 0.3 * dip };
      } else {
        // “太”的那一点：从镜头右下角飞进来，一直贴着河面，越飞越远，落在两脚之间的河面上，压扁一下再弹回来
        // 先往中间拐，再往远处去：一直在脚的前面，不挨着腿
        const fly = seg(t, T.fly, T.land),
          hit = t - T.land;
        dot = t < T.fly ? 0 : lerp(0.36, 0.7, fly);
        dotAt = [
          lerp(250, -6, e.outCubic(fly)),
          -62 + 14 * Math.sin(Math.PI * fly),
          lerp(730, 40, Math.sin((fly * Math.PI) / 2) * 0.4 + fly * 0.6),
        ];
        dotFlat = hit > 0 ? 0.42 * Math.exp(-hit * 9) * Math.cos(hit * 30) : 0.18 * (1 - fly);
        dotFlash = hit > 0 ? 0.25 + Math.exp(-hit * 4) : 0.5;
        const u = t - T.grow,
          run = smoother(clamp(u / 0.75)),
          land = [540, giant[1]],
          far = Math.exp(
            lerp(Math.log(5), Math.log(GIANT * 1500) - Math.log(GIANT * giant[2]), run),
          ),
          tall = keys(u, [
            [0, 450],
            [0.08, 430],
            [0.34, 760, e.inOutQuad],
            [0.6, 1.1 * GIANT * giant[2], e.inOutQuad],
            [0.86, 0.975 * GIANT * giant[2], e.inOutQuad],
            [1.06, GIANT * giant[2], e.inOutQuad],
          ]);
        const x = lerp(400, land[0], run),
          y = lerp(1010, land[1], run);
        at = run >= 1 ? [...FEET] : world.place(x, y, far).toArray();
        h = run >= 1 ? tall / giant[2] : (tall * far) / 1500;
        const stretch = Math.exp(-u * 5) * Math.sin(u * 15) * 0.16;
        sx = 1 - stretch;
        sy = 1 + stretch;
        // 站定：看看围巾，抬脚，落地
        const lift =
            smoother(seg(t, T.lift, T.lift + 0.14)) *
            (1 - e.inCubic(seg(t, T.lift + 0.14, T.step))),
          sink = t > T.step ? Math.exp(-(t - T.step) * 5) * Math.cos((t - T.step) * 16) : 0,
          rising = clamp(1 - u / 0.7);
        const calm = {
            ...STAND,
            fl: [-215, 0],
            fr: [215, 0],
            arms: 1,
            hl: [-330, 385 + 14 * Math.sin(t * 3)],
            hr: [330, 385 - 14 * Math.sin(t * 3)],
          },
          joy = { ...STAND, arms: 1, hl: [-420, 900], hr: [420, 900], top: [0, 965] };
        // 踩下去以后就站成一个“大”；那一点落在脚前面，它低头看
        const nod = smoother(seg(t, T.land - 0.22, T.land + 0.08)),
          big = {
            ...STAND,
            arms: 1,
            fl: [-275, 0],
            fr: [275, 0],
            hl: [-345, 590 + 8 * Math.sin(t * 3)],
            hr: [345, 590 - 8 * Math.sin(t * 3)],
            top: [-24 * nod, 958 - 10 * nod],
          };
        pose = mix(
          mix(calm, big, smoother(seg(t, T.step - 0.1, T.step + 0.12))),
          joy,
          smooth(rising),
        );
        pose = mix(
          pose,
          {
            ...pose,
            hip: [-30, 705],
            top: [-10, 985],
            fr: [330, 215],
            br: 0.55,
            flatr: 0,
            hl: [-470, 700],
            hr: [450, 760],
          },
          lift,
        );
        if (sink)
          pose = mix(
            pose,
            { ...pose, hip: [0, 600], top: [0, 880], hl: [-420, 740], hr: [420, 740] },
            sink * 0.7,
          );
        rot = 1.2 * noise(t * 1.3, 4) + 3 * lift;
        lookAt = [
          keys(t, [
            [15.3, 0],
            [15.86, 0],
            [15.96, -0.7],
            [16.08, 0.9],
            [16.16, 0.9],
            [16.26, 0.2],
            [16.5, 0],
            [16.6, 0.8],
            [T.land, 0.1],
          ]),
          keys(t, [
            [15.3, 1],
            [15.86, 0],
            [15.96, -0.5],
            [16.16, -0.3],
            [16.26, -1],
            [16.42, -1],
            [16.5, -0.1],
            [16.62, -0.7],
            [T.land, -0.5],
          ]),
        ];
        face = t < 15.95 ? "happy" : t > T.step ? "wide" : "plain";
        shut = blinks(t, [15.98, 17.24]);
      }
      // 在编辑器里挪过、放大过那一点，就照着挪
      const depth = world.project(at)[2],
        size1 = h / 949,
        unit = (depth * size1) / (1 - (dotAt[2] ?? 9) * size1 * (depth / 1500)); // 它的一个单位在画面上几个像素
      dotAt = [dotAt[0] + s.dotMove[0] / unit, dotAt[1] - s.dotMove[1] / unit, dotAt[2] ?? 9];
      dot *= s.dotMove[2];
      const dark = s.big * (1 - s.lit) * (1 - seg(t, 7.3, 8.0));
      rider.set({
        at,
        h,
        pose,
        rot,
        sx,
        sy,
        look: lookAt,
        mood: face,
        blink: clamp(shut),
        camera,
        dot,
        dotAt,
        dotFlat,
        dotFlash,
        dotInk: growing ? "#a6e25a" : "#8ed146",
        fill: new THREE.Color("#eef2ff").lerp(new THREE.Color("#1a2246"), dark),
        round: growing ? seg(t, T.grow, T.stand) : 0,
        bright: lerp(
          lerp(1, 0.8, growing ? s.lit : 0) *
            (growing ? lerp(1, 1.12, seg(t, T.grow, T.stand)) : 1),
          0.5,
          dark,
        ),
        rim: s.lit > 0.4 && !growing ? "#ffd9a8" : "#dfe8ff",
        rimPower: growing ? 0.9 : lerp(0.25, 1.3, s.big),
        side: growing ? [0.35, 0.9] : [-0.5, 1],
        low: "#ff9a4a",
        lowPower: growing ? 0.5 * s.lit * seg(t, T.grow, T.stand) : 0,
        upright: growing ? smoother(clamp((t - T.grow) / 0.75)) : 0,
        eye: dark > 0.5 ? "#eaf1ff" : "#0b0c16",
        eyePower: 1,
      });
      return {
        at,
        h,
        dot:
          dot > 0.01
            ? { at: rider.dotPoint(dotAt).toArray(), r: 78 * dot * unit, on: s.dotMove }
            : undefined,
      };
    },
  };
}
