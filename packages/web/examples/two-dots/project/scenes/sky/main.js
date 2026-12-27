// 第 3 场：从雷暴云里钻出来，冲上云海，一直飞进太空，再缩进软件的预览。一镜到底，7.2 秒。
// times.js 时刻  fly.js 龙和镜头  air.js 天和云  view.js 出画  rider.js 人  bits.js 雨、闪电、冰晶  desk.js 软件窗口
import * as THREE from "three";
import { createDragon } from "../../code/dragon/dragon.js";
import { clamp, ease, keys, lerp, noise, seg, smooth, spring } from "../../code/motion.js";
import { createSay } from "../../code/say.js";
import { movable } from "../../code/stage.js";
import { boxOf, frame, thing } from "../../code/things.js";
import { createBolt, createIce, createRain } from "./bits.js";
import { createDesk } from "./desk.js";
import { body, camera as follow, PLANET, world } from "./fly.js";
import { riding } from "./riding.js";
import { createSkyRider, drift, HUG, legsUp, mix, PROUD } from "./rider.js";
import { BAR, SPLIT, T } from "./times.js";
import { createView } from "./view.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const [dragon, desk] = await Promise.all([createDragon(), createDesk()]);
const view = createView(document.getElementById("sky"));
const rider = createSkyRider(),
  rain = createRain(),
  ice = createIce(),
  dragonThing = thing("dragon", "龙"),
  pair = riding(dragonThing, thing("ren", "人")), // 在预览里拖龙，人跟着；拖人，只动人
  dragonBox = new THREE.Group();
dragonBox.add(dragon.group);
pair.onDragon.add(rider.group);
view.scene.add(dragonBox, pair.group);
view.glow.add(rain.mesh, ice.mesh);

/** 三下闪电：在龙背后的哪里（离龙的原点）、多亮、枝杈从哪到哪。 */
const STRIKES = [
  { at: V(-7, 5, -15), power: 0.8, bolt: [V(-11, 24, -21), V(-5, -13, -15)] },
  { at: V(4, 2, -13), power: 1.45, bolt: [V(8, 25, -22), V(-1, -17, -14)] },
  { at: V(-3, 1, -9), power: 1.0, bolt: [V(-5, 12, -15), V(2, -8, -12)] },
].map((one, i) => ({ ...one, when: T.flash[i], line: createBolt(...one.bolt, 11 + i * 4) }));
for (const { line } of STRIKES) view.bolts.add(line.mesh);

const words = movable("words", "大字"),
  say = createSay();
words.el.append(say.el);
document.body.append(desk.el, words.el);
const { camera } = view;
const lines = [
  { at: T.say, until: T.seat + 0.1, text: String(aq.param("one")), size: 168, y: -30 },
  { at: T.shrink, until: 7.12, text: String(aq.param("two")), size: 108, y: -92 }, // 和 fix 的第一句一样高，不碰朝天的脚,
];

/** 一下闪电：两帧里亮起来，慢慢暗下去。 */
const strike = (t, at) =>
  t < at ? 0 : Math.min(1, (t - at) / 0.03 + 0.4) * Math.exp(-Math.max(0, t - at - 0.05) * 7.5);
/** 月亮在画面的哪里，半径多少像素。 */
const moonAt = (t) =>
  keys(t, [
    [1.6, [850, 520, 52]],
    [2.4, [838, 400, 52], ease.outCubic],
    [3.5, [856, 300, 50]],
    [4.6, [880, 260, 48]],
    [5.2, [905, 300, 60]],
    [6.1, [800, 330, 45]],
  ]);
/** 扎在背上：比坐着高多少、离龙的正中多近。 */
const DIVE = { lift: 0.08, near: 0.12 };
/** 抱得多紧。 */
const grip = (t) =>
  keys(t, [
    [0, 1],
    [T.burst + 0.35, 1],
    [T.burst + 0.75, 0],
  ]);

/** 往上冲的时候脸转过来，头也跟着正过来（不然是躺着的）：要绕着脸的朝向转多少弧度。 */
function upright({ up, way }, z) {
  const flat = (v) => v.addScaledVector(z, -v.dot(z)).normalize(),
    now = flat(V(...up(0))),
    want = flat(way.clone());
  return Math.atan2(now.clone().cross(want).dot(z), now.dot(want));
}

/** 人这一刻的样子：姿势、眼神、看哪。 */
function mood(t) {
  if (t < T.burst + 0.4) {
    const peek = t > 0.98 && t < 1.28;
    return {
      pose: HUG,
      look: [peek ? 0.4 : -0.5, peek ? 0.5 : -0.2],
      mood: "wide",
      blink: t < 0.42 ? 0 : peek ? 0 : t < 1.28 ? 0.92 : t < 1.5 ? 0 : 0.92,
    };
  }
  if (t < T.float)
    return {
      pose: mix(PROUD, HUG, grip(t)),
      look: [lerp(0.7, -0.4, seg(t, 2.05, 2.25)), 0.6],
      mood: "wide",
      blink: seg(t, 2.6, 2.66) * (1 - seg(t, 2.68, 2.76)),
    };
  if (t < T.seat) {
    // 飘起来乱蹬，翻一个半跟头，最后头朝下
    const k = smooth(seg(t, T.float, T.float + 0.3)),
      down = smooth(seg(t, T.seat - 0.3, T.seat));
    return {
      pose: mix(mix(PROUD, drift(t * 1.3), k), legsUp(), down),
      look: [Math.sin(t * 3) * 0.6, 0.2],
      mood: "wide",
    };
  }
  // 扎在龙背上：蹬两下，停住，再蹬一下
  const kick = (at) => Math.sin(Math.PI * seg(t, at, at + 0.24)),
    you = seg(t, T.wink - 0.3, T.wink - 0.2) * (1 - seg(t, 5.8, 5.95)); // 倒着看你
  return {
    pose: legsUp(kick(4.98) + kick(6.62), kick(5.2)),
    look: [lerp(0.5, 0, Math.max(you, seg(t, 6.5, 6.6))), 0],
    mood: "wide",
    blink: Math.max(...[4.78, 5.62, 6.16, 6.98].map((at) => 1 - Math.abs(t - at) / 0.06), 0),
    wink: seg(t, T.wink, T.wink + 0.05) * (1 - seg(t, T.wink + 0.24, T.wink + 0.3)),
  };
}

frame((t) => {
  const shape = body(t),
    w = world(t),
    storm = 1 - seg(t, T.burst - 0.02, T.burst + 0.3),
    night = seg(t, T.burst - 0.15, T.burst + 0.25),
    flashes = STRIKES.map((one) => strike(t, one.when) * one.power),
    flash = Math.max(...flashes) * storm,
    space = w.space,
    dusk = 1 - seg(t, 0.12, 0.5);

  /* ---------- 龙和人 ---------- */
  dragonBox.matrixAutoUpdate = false;
  dragonBox.matrix.identity();
  dragonBox.updateMatrixWorld(true);
  pair.reset();
  const neck = shape.points[0],
    glance = seg(t, 6.35, 6.5) * (1 - seg(t, 6.9, 7.1)), // 回头瞄它一眼
    aside = seg(t, 5.7, 6.2) * (1 - glance);
  const facing = Math.max(
      glance,
      (0.35 + 0.6 * smooth(seg(t, 0.8, 1.1))) * (1 - smooth(seg(t, T.burst - 0.1, T.burst + 0.35))),
      0.62 * seg(t, 2.9, 3.4) * (1 - seg(t, 4.5, 5)),
    ), // 脸转过来对着观众多少
    face = neck
      .clone()
      .addScaledVector(shape.way, lerp(6, 2.4, facing))
      .add(V(-3 * glance, 0.8 * glance + 0.5 * aside, lerp(1.6, 7, facing) + 3.2 * aside)); // 最后在预览里脸往外侧一点，露出眼睛
  dragon.set({
    spine: shape.spine,
    up: shape.up,
    head: {
      look: face.toArray(),
      roll:
        upright(shape, face.clone().sub(neck).normalize()) *
        clamp(facing * 1.1) *
        (t < T.climb ? 1 : 0),
    },
    jaw:
      0.75 * seg(t, 0.72, 0.84) * (1 - seg(t, 1.1, 1.3)) +
      0.12 * (0.5 + 0.5 * Math.sin(t * 5)) * night,
    eyes: {
      left: 1,
      right: 1,
      look: [lerp(0.1, -0.8, glance), 0.1],
      mood: t < T.burst ? "fierce" : t < T.climb + 0.3 || t > 6.3 ? "wide" : "happy",
      blink: seg(t, 5.85, 5.91) * (1 - seg(t, 5.93, 6)),
    },
    mane: lerp(1.5, 0.6, space),
    legs: t * lerp(1.6, 0.4, night),
    t,
  });
  const back = lerp(0.13, 0.112, seg(t, 4.65, 5.1)), // 坐得比 dragon 的 seat 靠后一点，别让鬃挡住
    seat = V(...shape.spine(back)).addScaledVector(
      t < T.float ? V(...shape.up(back)) : shape.rise,
      0.22,
    );
  const shot = follow(t, shape, seat);
  view.aim(shot);
  // 三种光揉在一起：晚霞 → 雷暴 → 月夜
  const tint = (red, dark, moonlit) =>
    new THREE.Color(dark)
      .lerp(new THREE.Color(red), dusk)
      .lerp(new THREE.Color(moonlit), 1 - storm);
  dragon.light({
    key: [lerp(3, -3, storm), 6, lerp(5, -4, storm)],
    keyColor: tint("#ffc6a0", "#b9c4ff", "#dbe6ff"),
    keyPower: lerp(lerp(0.95, 1.1, space), 0.12 + 0.6 * dusk, storm),
    rim: "#c8e98c",
    rimPower: lerp(1, 0.45 + 0.35 * flash, storm),
    sky: tint("#5a4270", "#17163a", "#5a6db8"),
    ground: tint("#a05060", "#06060f", "#4a5cae"),
    // 闪电在背后，龙就压成一条暗的剪影
    fog: "#0a0a22",
    fogFrom: 0,
    fogTo:
      camera.position.distanceTo(neck) /
      (0.001 + storm * (1 - dusk) * Math.min(0.3 + 0.6 * flash, 0.8)),
  });
  const right = V(1, 0, 0).applyQuaternion(camera.quaternion),
    high = V(0, 1, 0).applyQuaternion(camera.quaternion),
    near = V(0, 0, 1).applyQuaternion(camera.quaternion),
    lean = Math.atan2(-shape.rise.dot(right), shape.rise.dot(high));
  // 飘起来：慢慢升高，翻一个半跟头，头朝下扎下来，弹两弹
  const u = seg(t, T.float, T.seat),
    up =
      Math.sin(Math.PI * lerp(ease.inOutQuad(u), u, u)) * 1.55 +
      (t > T.seat
        ? 0.34 *
          Math.abs(Math.sin((t - T.seat) * 13)) *
          Math.exp(-(t - T.seat) * 6) *
          (1 - seg(t, 4.9, 5))
        : 0),
    turn = 3 * Math.PI * ease.inOutQuad(seg(u, 0.06, 0.97)),
    tall = lerp(1.45, 1.22, u),
    land = t > T.seat ? Math.exp(-(t - T.seat) * 7) * Math.cos((t - T.seat) * 26) : 0,
    m = mood(t),
    shiver = t < T.burst + 0.3 ? noise(t * 34, 5) * 0.03 : 0;
  // 绕着身子的正中翻：mid 是正中离脚多高。扎下来以后头顶埋进背里一点点，两只眼睛露着
  const mid = tall * 0.5 * (1 - 0.22 * land * u),
    base = seat
      .clone()
      .addScaledVector(shape.rise, DIVE.lift * u)
      .addScaledVector(near, lerp(0.24, DIVE.near, u));
  rider.set({
    at: base
      .clone()
      .addScaledVector(high, up + shiver + mid - mid * Math.cos(turn))
      .addScaledVector(right, mid * Math.sin(turn) - 0.5 * Math.sin(Math.PI * u) ** 2),
    h: tall,
    rot: lean + turn + shiver,
    squash: 1 - 0.22 * land,
    camera,
    light: [
      lerp(0.8, 0.32, storm) + 0.5 * dusk,
      lerp(0.84, 0.31, storm) + 0.3 * dusk,
      lerp(0.97, 0.52, storm) + 0.3 * dusk,
    ].map((c) => c * (1 - 0.3 * flash)),
    rim: [
      lerp(0.75, 1.6 * flash, storm),
      lerp(0.82, 1.7 * flash, storm),
      lerp(1, 2.4 * flash + 0.1, storm),
    ],
    way: [lerp(0.75, -0.6, storm), 0.7],
    ...m,
  });

  // 能在预览里单独拖：要在出画之前挪好
  const around = boxOf(shape.points.slice(0, 40), camera);
  if (around) dragonThing.at(around);
  dragonThing.carry(dragonBox, camera);
  // 人的框：骑着的时候矮，翻起来、扎着的时候是整个字
  const heart = base
      .clone()
      .addScaledVector(high, up + shiver + lerp(0.1 * tall, mid, u))
      .addScaledVector(right, -0.5 * Math.sin(Math.PI * u) ** 2),
    [wide, half] = [0.42 * tall, lerp(0.36, 0.52, u) * tall],
    him = boxOf(
      [
        [-1, -1],
        [1, 1],
      ].map(([x, y]) =>
        heart
          .clone()
          .addScaledVector(right, x * wide)
          .addScaledVector(high, y * half),
      ),
      camera,
    );
  if (him) pair.at(him);
  pair.carry(camera);

  /* ---------- 天、云、雨 ---------- */
  const scale = 2 ** w.octave,
    [mx, my, mr] = moonAt(t),
    eye = V(w.x, w.y, w.z).add(camera.position).divideScalar(scale),
    storming = 1 - smooth(seg(t, T.burst - 0.1, T.burst + 0.15));
  // 枝杈只亮两三帧，剩一点余光；龙的边跟着最亮的那一下
  const bolts = flashes.map(
    (k, i) =>
      k *
      11 *
      (1 - 0.9 * seg(t, STRIKES[i].when + 0.08, STRIKES[i].when + 0.16)) *
      (1 - seg(t, 1.42, 1.5)),
  );
  STRIKES.forEach((one, i) => one.line.set(bolts[i]));
  const [ex, ey] = view.project(STRIKES[flashes.indexOf(Math.max(...flashes))].at);
  rain.set({
    fall: 16 * t,
    eye: camera.position,
    long: 0.8 + 0.8 * flash,
    ink: [
      0.09 + 0.4 * dusk + 0.38 * flash,
      0.1 + 0.22 * dusk + 0.4 * flash,
      0.18 + 0.2 * dusk + 0.6 * flash,
    ].map((c) => c * storming * seg(t, 0, 0.1)),
  });
  ice.set({
    t,
    slide: 1.3 * t,
    ink: seg(t, T.burst + 0.1, T.burst + 0.8) * lerp(0.9, 0.55, seg(t, 5.6, 6.2)),
  });
  // 缩进预览：四边往里收，冲过头一点，再弹回来
  const k = spring(t - T.shrink - 0.04, { freq: 2.1, damping: 0.62 }),
    into = clamp(k, 0, 1),
    past =
      Math.max(0, k - 1) * 340 + 46 * Math.sin(Math.PI * seg(t, T.shrink + 0.04, T.shrink + 0.34));
  const box = [past, lerp(0, BAR, into) + past, 1080 - past, lerp(1920, SPLIT, into) - past];
  view.draw({
    uEye: eye.toArray(),
    uMoonAt: [mx, my, mr],
    uMoonShow: night,
    uSunAt: [335 - 100 * t, 1500 + 600 * t, 142],
    uMoon: view.ray(mx, my, w.bow).toArray(),
    bow: w.bow,
    uBoltOn: Math.max(...bolts) > 0.01 ? 1 : 0,
    uEdge: [ex / 1080, 1 - ey / 1920, 1.9 * flash],
    uBehind: w.octave > 0.05 ? 1 : 0,
    uKey: [0.1, 0.85, 0.32],
    uR: PLANET / scale,
    uZoom: w.octave % 1,
    uFlow: t,
    uDusk: dusk,
    uSpace: space,
    uStars: night * lerp(0.8, 1.15, space),
    uStorm: storming,
    uFlash: STRIKES.map(
      (one, i) =>
        new THREE.Vector4(one.at.x + w.x, one.at.y + w.y, one.at.z, flashes[i] * storming),
    ),
    uAxis: new THREE.Vector4(
      world(T.burst).x,
      1.5,
      camera.position.distanceTo(neck),
      Math.max(0, t - T.burst + 0.05) * (t < 3 ? 1 : 0),
    ),
    uShade: Array.from({ length: 14 }, (_, i) => {
      const [x, y, z] = shape.spine(i / 13);
      return new THREE.Vector4(x + w.x, y + w.y, z, 0.42 * (1 - 0.7 * (i / 13) ** 2));
    }),
    uShadeOn: seg(t, T.burst + 0.2, T.burst + 0.5) * (1 - seg(t, T.climb + 0.1, T.climb + 0.7)),
    uRect: box,
    uRound: 26 * clamp(past / 30),
    uSoft: 0.85 * smooth(seg(t, 4.75, 5.15)) * (1 - seg(t, T.shrink, T.shrink + 0.4)),
    uGlowK: lerp(0.16, 0.22, flash),
    uSeed: Math.floor(t * 30) % 97,
  });

  /* ---------- 字和窗口 ---------- */
  say.draw(t, lines);
  words.at(
    t >= T.say && t < T.seat
      ? [60, 200, 760, 420]
      : t >= T.shrink && t < 7.12
        ? [60, 130, 730, 280]
        : undefined,
  );
  desk.draw(t, k);
});
