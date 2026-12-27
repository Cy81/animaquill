// 第二段的戏：人和龙各在哪一刻做什么。位置单位是世界单位：龙头长 1，地面 y = 0，镜头在 +z 那边。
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
import { mix, STAND } from "../../code/ren.js";
import { BALLS } from "./room.js";
import { T } from "./times.js";

const LAMP = [-0.98, 2.26, 0.2];
const REN = { at: [-0.9, 0.02, -0.2], h: 2.5 };
/** 龙盘着的那一圈：中心、半径，脖子从左前方出来，身子往后绕一圈，尾巴收在左前面。 */
const COIL = { x: 0.95, z: -0.35, r: 1.42, from: 2.5, turns: 6.5, long: 10 };
const coil = (u) => {
  const a = COIL.from + u * COIL.turns,
    out = smooth((u - 0.72) / 0.28),
    r = COIL.r * (1 + 0.28 * out) + 0.12 * Math.sin(u * 9);
  return [
    COIL.x + Math.cos(a) * r - out * 0.55,
    0.23 * Math.sqrt(1 - u * 0.75) + 0.16 * Math.exp(-u * 16),
    COIL.z + Math.sin(a) * r * 0.95 + out * 0.45,
  ];
};
const v = (a, b, k) => a.map((x, i) => lerp(x, b[i], k));

/** 坐着面朝你：两条腿往前伸，看上去就是左右摊开。 */
const FACE = { ...STAND, hip: [0, 185], top: [0, 520], fl: [-335, 0], fr: [335, 0], bl: 0, br: 0 };
/** 侧着坐，看着龙。 */
const SIDE = {
  ...STAND,
  hip: [-70, 180],
  top: [-110, 510],
  fl: [200, 0],
  fr: [350, 10],
  bl: -0.12,
  br: -0.06,
};

export function quiet(t, camera) {
  /* ---------- 镜头：很慢地推近，手持的一点点晃 ---------- */
  const push = smoother(seg(t, 2.1, 5.7)),
    away = seg(t, T.whip, T.draw, ease.inQuad);
  camera.fov = 32;
  camera.position.set(
    lerp(-0.25, 0.02, push) + noise(t * 0.5, 3) * 0.03,
    lerp(2.5, 2.15, push) + noise(t * 0.45, 5) * 0.03,
    lerp(10.6, 9, push),
  );
  const look = [lerp(-0.05, 0, push), lerp(1.72, 1.5, push) + away * 9, 0];
  camera.lookAt(...look);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const eye = camera.position.toArray();

  /* ---------- 龙：打呼噜 → 泡泡破了 → 抬头看人 → 转头看你 → 歪头 → 蹿出去 ---------- */
  const snore = 0.5 - 0.5 * Math.cos(((t - 2.1) / 0.85) * Math.PI), // 吸一口，呼一口
    asleep = 1 - seg(t, T.pop, T.pop + 0.05),
    up = spring(t - T.pop - 0.06, { freq: 1.5, damping: 0.62 }),
    toYou = smoother(seg(t, T.turn, T.turn + 0.62)),
    tilt = spring(t - T.tilt, { freq: 1.8, damping: 0.5 }),
    dip = seg(t, T.whip - 0.16, T.whip, ease.outQuad) * (1 - seg(t, T.whip, T.whip + 0.05)),
    bob = Math.sin(t * 2.1) * 0.02;
  const low = [0.5, 0.33 + 0.045 * snore * asleep, 0.98],
    high = [0.52, 0.98 + bob, 0.86];
  const headAt = v(low, high, up);
  headAt[1] -= 0.22 * dip;
  // 蹿出去：头沿着一条弧线往上、往镜头这边冲，身子一节节跟着
  const leap = seg(t, T.whip, T.whip + 0.34, ease.inQuad) * 15;
  const arc = (s) => [
    headAt[0] - 0.1 * s - 0.03 * s * s,
    headAt[1] - 0.35 * Math.sin(Math.min(1, s / 2) * Math.PI) + 0.05 * s * s,
    headAt[2] - 0.35 + s * 0.62,
  ];
  const spine = (u) => {
    const s = leap - u * COIL.long;
    if (s > 0) return arc(s);
    const c = coil(clamp(-s / COIL.long)),
      [nx, ny, nz] = arc(0),
      near = Math.exp(-(-s) * 1.5);
    const p = v(c, [nx, ny, nz], near);
    // 尾巴尖一搭一搭
    const tip = smooth((-s / COIL.long - 0.86) / 0.14);
    p[1] += tip * (0.06 + 0.34 * Math.max(0, Math.sin((t - 2.2) * 5.2)) ** 1.6 * (1 - toYou * 0.4));
    // 肚子跟着呼吸鼓
    p[1] += 0.03 * snore * smooth(-s / 2) * (1 - tip);
    return p;
  };
  const sleepLook = [0.1, -0.1, 4.4],
    renLook = [-2.6, 2.1, 2.2],
    youLook = [eye[0], eye[1] + 0.25, eye[2]];
  const seen = keys(t, [
    [T.pop + 0.06, 0],
    [T.pop + 0.5, 1, ease.inOutCubic],
  ]);
  let face = v(v(sleepLook, renLook, seen), youLook, toYou);
  if (leap > 0) face = v(face, arc(leap + 4), clamp(leap / 1.5));
  const blink = Math.max(
    asleep,
    1 - seg(t, T.pop + 0.05, T.pop + 0.2) * 0.62 - seg(t, T.pop + 0.34, T.pop + 0.5) * 0.38, // 先睁一条缝，再睁圆
    Math.exp(-(((t - T.pop - 0.62) / 0.05) ** 2)),
    Math.exp(-(((t - T.blinkDragon) / 0.055) ** 2)),
  );
  const mood =
    t > T.pop + 0.05 && t < T.pop + 0.3
      ? "wide"
      : t > T.tilt + 0.1 && t < T.whip
        ? "love"
        : "plain";

  // 耳朵：醒的那一下先抖两下，一歪头又竖起来
  const flick =
      t > T.pop - 0.25
        ? Math.exp(-(t - T.pop + 0.25) * 5) * Math.sin((t - T.pop + 0.25) * 38) * 0.7
        : 0,
    ear = [
      flick - 0.25 * asleep,
      0.6 * flick - 0.25 * asleep + 0.35 * tilt * (0.8 + 0.2 * Math.sin(t * 9)),
    ];

  /* ---------- 人：看着龙 → 被泡泡惊了一下 → 一起转过头 ---------- */
  const start = Math.exp(-Math.max(0, t - T.pop - 0.04) * 6) * (t > T.pop + 0.04 ? 1 : 0),
    turn = smoother(seg(t, T.turn - 0.06, T.turn + 0.5)),
    lean = spring(t - T.tilt + 0.06, { freq: 1.8, damping: 0.5 }),
    breath = Math.sin(t * 2.4) * 6;
  const pose = mix(SIDE, FACE, turn);
  pose.top = [pose.top[0] - 62 * lean + 16 * (1 - turn), pose.top[1] + breath + 26 * start];
  pose.hip = [pose.hip[0], pose.hip[1] + 4];
  const lookAt = keys(t, [
    [2.4, [0.85, -0.75]],
    [T.pop, [0.85, -0.75]],
    [T.pop + 0.08, [1, -0.5], ease.outCubic],
    [T.pop + 0.6, [0.95, -0.15], ease.inOutCubic],
    [T.turn, [0.95, -0.15]],
    [T.turn + 0.45, [0.08, 0.02], ease.inOutCubic],
  ]);
  const lamp = LAMP,
    dir = [-0.55, 0.75, 0.62];

  /* ---------- 挡光的一串球 ---------- */
  const balls = Array.from({ length: BALLS - 5 }, (_, i) => {
    const u = i / (BALLS - 6),
      p = spine(u);
    return [...p, Math.max(0.17, 0.25 * (1 - u * 0.8))];
  });
  balls.push(
    [...headAt.map((x, i) => x + [0, 0, -0.1][i]), 0.52],
    [REN.at[0], 0.5, REN.at[2], 0.3],
    [REN.at[0], 1.1, REN.at[2], 0.26],
    [REN.at[0] - 0.8 * turn, 0.12, REN.at[2], 0.3],
    [REN.at[0] + 0.85, 0.12, REN.at[2], 0.3],
  );

  const flame = 0.94 + 0.06 * noise(t * 5, 7);
  return {
    away,
    dragon: {
      spine,
      up: (u) =>
        leap > 0
          ? [0, 1, 0]
          : [0, 1 - 0.75 * smooth((u - 0.8) / 0.2), 0.9 * smooth((u - 0.8) / 0.2)], // 尾巴梢侧过来，看得见那团火
      length: COIL.long,
      head: {
        at: leap > 0 ? arc(leap) : headAt,
        look: face,
        roll: -0.3 * tilt * (leap > 0 ? 0 : 1) + 0.06 * (1 - up),
      },
      jaw: asleep * 0.1 * (1 - snore) + 0.1 * tilt + (leap > 0 ? 0.5 : 0),
      eyes: { blink: clamp(blink), mood, look: v(v([0, 0], [-0.2, 0.25], seen), [0, 0.05], toYou) },
      ears: ear,
      mane: 0.35 + 0.3 * up,
      legs: 0.15,
      t,
    },
    light: {
      key: [-0.7, 0.85, 0.75],
      keyColor: "#ffc98c",
      keyPower: 0.96 * flame,
      rim: "#ffcf86",
      rimPower: 0.85,
      sky: "#37305e",
      ground: "#6a3414",
    },
    ren: {
      at: REN.at,
      h: REN.h,
      pose,
      look: lookAt,
      blink: clamp(
        Math.exp(-(((t - T.blinkRen) / 0.055) ** 2)) + Math.exp(-(((t - 3.5) / 0.05) ** 2)),
      ),
      mood: start > 0.25 ? "wide" : "plain",
      light: dir,
      lit: flame,
    },
    room: { t, balls, lampAt: lamp, light: flame, pop: t - T.pop },
    /** 鼻涕泡多大：越鼓越大，最大的时候破。 */
    bubble: t < T.pop ? 0.04 + 0.3 * snore : 0,
  };
}
export const lampAt = LAMP;
