// 炸开以后：镜头怎么走，“火”长多大，月亮、云、灯、烟花什么时候来，龙怎么飞。u 是炸了多久（秒）。
import * as THREE from "three";
import { createDragon } from "../../code/dragon/dragon.js";
import { boxOf, thing } from "../../code/things.js";
import { clamp, ease, lerp, noise, quake, random, seg, spring } from "../../code/motion.js";
import { BURSTS } from "./world/lights.js";
import { rope, T, track } from "./times.js";

const HITS = T.hits.map((at) => at - T.boom),
  SHRINK = T.shrink - T.boom;
/** 每一下砸下来的劲：1 往下收。 */
const slam = (u, sharp = 6) =>
  HITS.reduce(
    (sum, at, i) => sum + (u < at ? 0 : (0.6 + 0.2 * i) * Math.exp(-(u - at) * sharp)),
    0,
  );

/* ---------- “火” ---------- */
/** “它画”到“它活”中间，世界暗下来，只剩那一笔绿线最亮。 */
const hush = (u) => (u >= HITS[3] ? 0 : ease.outCubic(seg(u, HITS[1] - 0.05, HITS[1] + 0.22)));
/** 字有多高：从“人”那么大一口气长到四十，跟着镜头升高再往上蹿，每砸一下再高一点。 */
export const size = (u) =>
  lerp(5, 40, spring(u, { freq: 0.95, damping: 0.72 })) +
  track(u, [
    [1.8, 0],
    [4.8, 17],
    [6.4, 19],
    [SHRINK, 17],
  ]) +
  3.2 * slam(u, 4);

/* ---------- 镜头 ---------- */
const FAR = [
    [0, 10.96],
    [0.35, 52],
    [0.8, 82],
    [1.6, 99],
    [2.4, 115],
    [3.2, 139],
    [4.0, 177],
    [4.8, 214],
    [6.3, 250],
    [7.4, 288],
    [8.8, 298],
    [9.6, 312],
    [11.2, 340],
  ],
  HIGH = [
    [0, 2.4],
    [0.5, 4],
    [1.0, 8.4],
    [1.6, 13.6],
    [2.4, 14],
    [3.2, 14.8],
    [3.9, 19],
    [4.8, 47],
    [6.4, 63],
    [8.8, 66],
    [11.2, 84],
  ],
  ROUND = [
    [4.2, 0],
    [4.8, 0.13],
    [6.4, 0.46],
    [8.8, 0.6],
    [11.2, 0.72],
  ];
export function camera(u) {
  const a = track(u, ROUND),
    d = track(u, FAR) - 9 * slam(u, 7), // 每砸一下往前一冲
    free = 1 - seg(u, SHRINK, SHRINK + 1);
  const shake = [[0, 46], ...HITS.map((at, i) => [at, 16 + 8 * i])].map(([at, amount], i) =>
      quake(u, at, { amount, decay: i ? 8 : 4, seed: 3 + i }),
    ),
    [sx, sy, turn] = [0, 1, 2].map((k) => shake.reduce((sum, s) => sum + s[k], 0)),
    pass = Math.exp(-(((u - 1.06) / 0.16) ** 2)); // 龙擦过去，镜头被带得一歪
  return {
    a,
    eye: [
      Math.sin(a) * d + noise(u * 0.7, 3) * 0.5,
      track(u, HIGH) + noise(u * 0.8, 4) * 0.4,
      Math.cos(a) * d,
    ],
    at: [0, 0, 0],
    x: sx + noise(u * 0.5, 7) * 8 + pass * 40,
    y:
      track(u, [
        [0, 1548],
        [0.6, 1345],
        [1.6, 1300],
        [3.2, 1280],
        [4.8, 1340],
        [6.4, 1420],
        [7.3, 1500],
        [8.8, 1505],
        [11.2, 1490],
      ]) + sy,
    focus:
      track(u, [
        [0, 2059],
        [1.6, 2059],
        [3.2, 2300],
        [4.8, 2500],
        [8.8, 2560],
      ]) *
      (1 + 0.012 * Math.sin(u * 0.9)),
    roll:
      turn + (noise(u * 0.4, 9) * 0.7 - pass * 5 + 3.2 * Math.sin(seg(u, 4, 5.6) * Math.PI)) * free,
  };
}

/* ---------- 天上、海上的量 ---------- */
export function worldSet(u, cam) {
  const S = size(u),
    beat = Math.exp(-(((u / 0.4) % 1) + 0) * 3) * 0.35;
  return {
    uT: u + 30,
    uU: u,
    uSky: seg(u, 0.08, 1.1, ease.inOutQuad) * (1 - 0.5 * hush(u)),
    uMoon: [
      -cam.a * 0.94 + 0.012,
      track(u, [
        [0.15, -0.28],
        [1.9, 0.315],
        [3.2, 0.3],
        [4.8, 0.17],
        [6.4, 0.15],
        [8.8, 0.15],
        [11.2, 0.16],
      ]),
      track(u, [
        [0, 0.205],
        [3.2, 0.2],
        [6.4, 0.176],
        [8.4, 0.178],
        [8.9, 0.19],
      ]),
      1 - 0.93 * hush(u),
    ],
    uFire:
      (1 + 0.4 * Math.exp(-u * 12)) *
      (1 + 0.05 * Math.sin(u * 31) + 0.05 * Math.sin(u * 47 + 1)) *
      (1 + 0.22 * slam(u)) *
      (1 - 0.6 * hush(u)),
    uWave: track(u, [
      [0, 12],
      [0.25, 44],
      [0.6, 150],
      [1.0, 360],
      [1.6, 1300],
      [2.2, 6000],
    ]),
    uSize: S,
    uYaw: cam.a * 0.72,
    uFireAt: [0, S * 0.5, 0],
    uPump: beat * seg(u, 1.6, 2) + slam(u),
    uLevel: -2.6 * (1 - spring(u, { freq: 0.9, damping: 0.7 })),
    uSurge: slam(u) + Math.exp(-u * 2.5),
    uCloud: seg(u, 3.9, 5.7, ease.outQuad),
    uTop: 25,
    uFace: 1 - seg(u, 3.2, 3.8), // 眼睛一直看得见，等镜头退远了、小得看不清了才没
    uCalm: u < HITS[3] ? hush(u) : 1 - seg(u, HITS[3] + 0.05, HITS[3] + 0.42), // 光推过来以后才慢慢退掉，不然没亮回来的地方会泛红
    uLamps: Math.max(0, (u - HITS[0]) * 1.15),
    ...bursts(u),
  };
}
/** 冲击波：圆心、半径、多强。炸开那一圈最大；点一只眼睛一小圈；活过来那一圈从两只眼睛当中出去。centre 是“火”的正中在画面哪里。 */
export function rings(u, centre, eyes) {
  const one = (at, long, far, power, from = centre) => {
    const k = (u - at) / long;
    return k <= 0 || k >= 1
      ? [0, 0, 0, 0]
      : [from[0], from[1], far * ease.outQuad(k), power * (1 - k) ** 1.3];
  };
  if (u < HITS[2])
    return [
      one(0, 0.8, 2700, 1.25),
      one(0.16, 0.9, 2300, 0.45),
      one(HITS[1], 0.7, 1900, 0.35),
      [0, 0, 0, 0],
    ];
  return [
    one(HITS[2], 0.36, 420, 0.6, eyes[0]),
    one(HITS[2] + 0.4, 0.36, 420, 0.6, eyes[1]),
    one(HITS[3], 0.85, 2600, 1, between(eyes)),
    [0, 0, 0, 0],
  ];
}
const between = ([a, b]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
/** 点眼睛：点上的那只冒一颗星；“它活”的那一刻，光从两只眼睛往外推，推到哪里，哪里的月亮、城、烟花就亮回来。 */
export function awake(u, eyes) {
  const out = seg(u, HITS[3], HITS[3] + 0.42),
    star = (i) => {
      const since = u - HITS[2] - 0.4 * i,
        both = u >= HITS[3] ? 1.6 * Math.exp(-(u - HITS[3]) * 6) : 0;
      return since < 0 || u > HITS[3] + 0.8
        ? [0, 0, 1, 0]
        : [
            eyes[i][0],
            eyes[i][1],
            60 + 150 * Math.exp(-since * 9) + 60 * both,
            Math.max(both * 0.7, 0.9 * Math.exp(-since * 10)),
          ];
    };
  return {
    uReveal: [...between(eyes), 1900 * ease.inOutQuad(out), u >= HITS[3] && out < 1 ? 0.14 : 1],
    uFlares: [star(0), star(1)],
  };
}

/* ---------- 烟花 ---------- */
const TINTS = [
  [1, 0.16, 0.42],
  [0.2, 0.62, 1],
  [1, 0.55, 0.12],
  [0.62, 0.26, 1],
  [1, 0.32, 0.72],
  [0.25, 0.95, 0.85],
  [1, 0.8, 0.35],
];
const SHOTS = (() => {
  const roll = random(19),
    list = [];
  const add = (at, count) => {
    for (let i = 0; i < count; i++) {
      const when = at + i * 0.05 + 0.04 * roll(),
        a = -track(when, ROUND) + (i % 2 ? 1 : -1) * (0.05 + 0.24 * roll()),
        far = 90 + 170 * roll();
      list.push({
        at: when,
        p: [Math.sin(a) * far, 62 + 60 * roll() + far * 0.12, -Math.cos(a) * far],
        tint: [...TINTS[Math.floor(roll() * TINTS.length)], Math.floor(roll() * 3.2)],
      });
    }
  };
  for (let k = 0; k < 13; k++) add(1.6 + k * 0.4, k % 2 ? 1 : 2);
  HITS.forEach((at, i) => add(at, [3, 3, 4, 10][i]));
  for (let k = 0; k < 6; k++) add(9.4 + k * 0.3, 2);
  return list;
})();
function bursts(u) {
  const now = SHOTS.filter((s) => u >= s.at && u < s.at + 2.6).slice(-BURSTS);
  return {
    uBursts: now
      .map((s) => [...s.p, u - s.at])
      .concat(Array.from({ length: BURSTS - now.length }, () => [0, 0, 0, -1])),
    uTints: now.map((s) => s.tint),
  };
}

/* ---------- 龙 ---------- */
const SOME = 7; // 中等的龙有几条
const LONG = 14; // 龙自己的单位：头长 1，全长 14
const FLY = 12.5, // 飞的时候一个单位在世界里多大
  HUGE = 27; // 画在天上的时候
/** 俯冲、掠过镜头、绕回来、绕着“火”盘旋上天，最后飞进月亮里。 */
const WAY = (() => {
  const list = [
    [-90, 150, -420],
    [-46, 112, -230],
    [16, 72, -110],
    [34, 40, -20],
    [15, 17, 48],
    [-14, 11.5, 85],
    [-19, 17, 116],
    [2, 25, 134],
    [26, 22, 112],
    [44, 15, 62],
  ];
  for (let k = 0; k <= 15; k++) {
    const a = 0.55 - k * 0.98,
      r = 33 + k * 0.75;
    list.push([Math.cos(a) * r, 13 + k * 4.9, Math.sin(a) * r]);
  }
  const [x, y, z] = list.at(-1);
  list.push([x * 0.7 - 20, y + 16, z - 60], [-60, y + 22, -230], [-190, y + 10, -560]);
  return rope(list);
})();
const RUN = [
  [0.2, WAY.mark(0)],
  [0.74, WAY.mark(4) - 16],
  [1.0, WAY.mark(4) + 12],
  [1.5, WAY.mark(9)],
  [6.1, WAY.mark(25)],
  [6.9, WAY.length],
];

export async function createDragons(world) {
  // 绕着“火”飞的火龙，画在天上的大龙，再加几条中等的，绕着“火”往上盘
  const share = {};
  const [flyer, giant, ...some] = await Promise.all(
    Array.from({ length: 2 + SOME }, () => createDragon({ share })),
  );
  world.solid.add(...some.map((d) => d.group));
  // 两条要紧的龙各装一个盒子，在预览里能拖
  const [flyBox, giantBox] = [flyer, giant].map((d) => {
      const box = new THREE.Group();
      box.add(d.group);
      world.solid.add(box);
      return box;
    }),
    flyThing = thing("flyer", "飞龙"),
    giantThing = thing("giant", "大龙");
  // 画在天上的那一条：按画面上的位置定，再换到世界里。每个点是 [画面 x, 画面 y, 离镜头多远]，从尾巴到头
  const cam = camera(HITS[2] + 0.35);
  world.aim({ ...cam, roll: 0 });
  const out = (x, y, far) => {
    const v = new THREE.Vector3(x / 540 - 1, 1 - y / 960, 0.5)
      .unproject(world.camera)
      .sub(world.camera.position)
      .normalize();
    return v.multiplyScalar(far).add(world.camera.position).toArray();
  };
  const eye = world.camera.position.toArray(),
    HEAD = out(540, 706, 226),
    MIDDLE = out(540, 620, 330),
    coil = rope(
      [
        [660, 790, 252],
        [840, 850, 282],
        [1010, 720, 312],
        [985, 430, 330],
        [740, 190, 345],
        [400, 165, 352],
        [120, 340, 358],
        [50, 660, 356],
        [170, 930, 345],
        [90, 1190, 325],
        [-160, 1300, 300],
      ].map((p) => out(...p)),
    );
  const all = {
    /** 摆好这一刻的龙。only 只摆第几条（0 飞龙，1 大龙，2 起是中等的）：提前捏形状时用，不登记能拖的框。 */
    set(u, only) {
      const mine = (n) => only === undefined || only === n,
        sky = mine(1) && u >= HITS[1] - 1e-4;
      flyer.group.visible = mine(0) && u > 0.2 && u < 6.9;
      giant.group.visible = sky;
      some.forEach((one, i) => {
        one.group.visible = mine(i + 2) && u > 2 + i * 0.12 && u < HITS[1] + 0.3;
        if (!one.group.visible) return;
        const near = ease.outCubic(seg(u, 2 + i * 0.12, 4.6 + i * 0.12)), // 从天上盘下来
          S = 4.6 + 1.7 * (((i * 5) % 7) / 6);
        const path = (at) => {
          const a = i * 2.4 + at * (0.62 + 0.05 * (i % 3)),
            into = ease.inOutQuad(seg(at, HITS[0] + 0.2 + 0.03 * i, HITS[0] + 1.2 + 0.03 * i)), // “你说”以后一条条钻进“火”里，把天让给那一笔
            r = (36 + 3.6 * ((i * 3) % SOME) + 4 * Math.sin(at * 2.3 + i)) * (1 - into);
          return [
            Math.cos(a) * r,
            lerp(
              12 +
                ((i * 5) % SOME) * 5.4 +
                at * 1.4 +
                5 * Math.sin(at * 3.4 + i * 2) +
                150 * (1 - near),
              26,
              into,
            ),
            Math.sin(a) * r,
          ];
        };
        const now = u + 2.6 * ease.inQuad(seg(u, HITS[0], HITS[1] + 0.2)), // 往里钻的时候越来越快
          pace = 0.62 + 0.05 * (i % 3),
          back = (LONG * S) / Math.hypot((36 + 3.6 * ((i * 3) % SOME)) * pace, 14), // 身子有多长，就是它多久以前走过的路
          [x, , z] = path(now);
        one.set({
          spine: (k) => path(now - k * back),
          length: LONG * S,
          head: { scale: S },
          t: u + i * 3,
          legs: u * 2 + i,
          mane: 1.3,
          jaw: 0.35 + 0.3 * Math.sin(u * 2 + i * 1.7),
          eyes: { mood: i % 3 ? "plain" : "happy", glow: 0.4 },
        });
        one.light({
          key: [-x, 10, -z],
          keyColor: "#ffc890",
          keyPower: 1.15,
          rim: "#c8e98c",
          rimPower: 1.2,
          sky: "#3a3a80",
          ground: "#602818",
          fog: "#2a2350",
          fogFrom: 200,
          fogTo: 1100,
        });
      });
      if (flyer.group.visible) {
        const head = track(u, RUN);
        const spine = (k) => WAY.at(head - k * LONG * FLY);
        const roar = clamp((u - 0.72) / 0.12) * (1 - seg(u, 1.3, 1.7));
        flyer.set({
          spine,
          length: LONG * FLY,
          head: { scale: FLY },
          t: u * 1.5,
          jaw: Math.max(roar, 0.5 * seg(u, 2, 3)),
          legs: u * 1.6,
          mane: 1.4,
          fire: seg(u, 0.92, 1.4, ease.outQuad),
          eyes: { mood: "fierce", glow: 0.6 },
        });
        const seen = boxOf(
          Array.from({ length: 9 }, (_, i) => new THREE.Vector3(...spine(i / 8))),
          world.camera,
        );
        if (seen && only === undefined) flyThing.at(seen);
        flyThing.carry(flyBox, world.camera);
        flyer.light({
          key: [0.3, 0.7, 0.9],
          keyColor: "#ffd2a8",
          keyPower: 1.05,
          rim: "#c8e98c",
          rimPower: 1.25,
          sky: "#34306e",
          ground: "#5a2a18",
          fog: "#4a3478",
          fogFrom: 220,
          fogTo: 1000,
        });
      }
      if (sky) {
        const v = u - HITS[1],
          alive = u - HITS[3],
          left = clamp((u - HITS[2]) / 0.1),
          right = clamp((u - HITS[2] - 0.4) / 0.1),
          wave = (k) => Math.sin(k * 9 - u * 2.4) * 5 * k,
          lunge = alive > 0 ? 34 * spring(alive, { freq: 1.5, damping: 0.5 }) : 0,
          to = eye.map((e, i) => e - HEAD[i]),
          far = Math.hypot(...to),
          at = HEAD.map(
            (h, i) => h + (to[i] / far) * lunge + (i === 1 ? 1.6 * Math.sin(u * 2.2) : 0),
          ),
          full = coil.length;
        const spine = (k) => {
          const p = coil.at(k * full),
            near = Math.exp(-k * 9);
          return p.map((q, i) => q + (at[i] - HEAD[i]) * near + (i === 1 ? wave(k) : 0));
        };
        const gone = seg(u, SHRINK + 0.5, SHRINK + 1);
        giant.uniforms.uNeon.value
          .set("#c8e98c")
          .multiplyScalar(alive < 0 ? 2.6 : 1 + 1.6 * Math.exp(-alive * 6)); // 线稿的时候线要发光
        giant.set({
          spine,
          length: LONG * HUGE,
          t: u,
          mane: 1.2,
          legs: u * 0.5,
          up: (k) => (k < 0.06 ? [0, 1, 0] : coil.at(k * full).map((q, i) => q - MIDDLE[i])), // 鬃朝圈外，肚皮朝圈里
          head: {
            at,
            look: [eye[0], eye[1] + 6, eye[2]],
            scale: HUGE,
            roll: 0.06 * Math.sin(u * 1.7),
          },
          line: alive < 0 ? 1 : 1 - seg(alive, 0, 0.3),
          grow: Math.min(1, ease.inOutQuad(clamp(v / 0.66)) + 0.02),
          jaw:
            alive < 0.02
              ? 0
              : seg(alive, 0.02, 0.16, ease.outCubic) *
                (1 - seg(alive, 0.86, 1.2)) *
                (0.96 + 0.04 * Math.sin(u * 50)),
          eyes: {
            left,
            right,
            glow: alive < 0 ? 0.9 : 1.2 * Math.exp(-alive * 2),
            look: [0, 0],
            blink: Math.max(0, Math.sin(seg(alive, 1.5, 1.68) * Math.PI)),
            mood: alive > 0.05 && alive < 1.0 ? "fierce" : gone > 0 ? "happy" : "plain",
          },
        });
        const [hx, hy] = world.project(at),
          reach = 420 * (1 + lunge / 190);
        if (only === undefined) giantThing.at([hx - reach, hy - reach, hx + reach, hy + reach]); // 框套着头，身子跟着一起走
        giantThing.carry(giantBox, world.camera);
        giant.light({
          key: [Math.sin(cam.a) * 0.6 + 0.2, 0.35, Math.cos(cam.a)],
          keyColor: "#ffd9b0",
          keyPower: 1.1,
          rim: "#c8e98c",
          rimPower: 1.35,
          sky: "#3c3a86",
          ground: "#7a3018",
          fog: "#4a3478",
          fogFrom: 300,
          fogTo: 1600,
        });
      }
    },
    /** 每条龙第一次露面前要做的事，一件一件做：捏鳞和鬃，再在看不见的地方画一遍。 */
    chores: () =>
      [0.95, 7.9, ...some.map(() => 3.2)].map((u, only) => () => {
        world.aim(camera(u));
        all.set(u, only);
        world.rehearse();
      }),
    /** 两只眼睛在画面的哪里。 */
    eyes: () => ["eyeL", "eyeR"].map((name) => world.project(giant.anchor(name).toArray())),
  };
  return all;
}
