// 第 5 场“改了就见”（全片 40–56 秒）。
// 左边等，右边改；右边把左边挤走；然后一镜不停地飞，一句话换一个世界；一万条龙；叠成山。
// 时刻在 times.js，飞的路和镜头在 flight.js，每个世界的画法在 sky.js、worlds.js，下面的话框和面板在 panel.js，左半边在 wait.js。
import * as THREE from "three";
import { createDragon, ride } from "../../code/dragon/dragon.js";
import { clamp, ease, lerp, noise, quake, seg, spring } from "../../code/motion.js";
import { createMoon } from "../../code/moon.js";
import { mix, proud } from "../../code/ren.js";
import { createSay } from "../../code/say.js";
import { movable } from "../../code/stage.js";
import { boxOf, frame, thing } from "../../code/things.js";
import { createCrowd } from "./crowd.js";
import { createEngine } from "./engine.js";
import { bodyAt, cameraAt, headAt, scroll, spineAt } from "./flight.js";
import { lighten } from "./lighter.js";
import { createPanel, heat } from "./panel.js";
import { createDrift } from "./props.js";
import { createRider } from "./rider.js";
import { MOODS, SKY } from "./sky.js";
import { axis, createSwarm } from "./swarm.js";
import {
  FULL,
  GLOW,
  LATE,
  NINE,
  PUSH,
  SPLIT,
  STOP,
  SWARM,
  toyAt,
  TOYS,
  WIPE,
  WORLDS,
} from "./times.js";
import { createWait } from "./wait.js";
import { CANDY, INK, NEON, PIXEL, SAKURA, SNOW } from "./worlds.js";

const line = (id) => String(aq.param(id)).split(/\s+/).filter(Boolean);
await Promise.all(
  ['900 128px "Noto Sans SC"', '800 62px "Noto Sans SC"', '700 40px "AQ B612"'].map((font) =>
    document.fonts.load(font, "重新生成中失败，请试。第处0123456789%"),
  ),
);

/* ---------- 三维的东西 ---------- */
const engine = createEngine(document.getElementById("world")),
  scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(35, 1080 / 1920, 0.3, 400),
  dragon = await createDragon(),
  rider = createRider(),
  drift = createDrift(),
  swarm = createSwarm(),
  crowd = createCrowd(engine.stances);
// 龙和人各套一层，在预览里能单独拖
const dragonBox = new THREE.Group(),
  riderBox = new THREE.Group(),
  dragonThing = thing("dragon", "龙", { sparse: true }),
  riderThing = thing("ren", "人");
dragonBox.add(dragon.group);
riderBox.add(rider.group);
const skins = []; // 龙的每一个网格；第一次摆姿势以后才齐
const findSkins = () => {
  if (!skins.length) dragon.group.traverse((each) => each.isMesh && skins.push(each));
};
scene.add(dragonBox, riderBox, drift.mesh, swarm.group, crowd.group);

// 替身（crowd.js）用的镜头：飞着的从侧面看整条，叠着的凑近了看脸
const lens = new THREE.PerspectiveCamera(20, 2, 0.1, 100);

/* ---------- 世界 ---------- */
const color = (hex) => new THREE.Color(hex),
  tones = Object.fromEntries(
    Object.entries(MOODS).map(([name, m]) => [
      name,
      {
        ...m,
        top: color(m.top),
        mid: color(m.mid),
        low: color(m.low),
        lit: color(m.lit),
        dim: color(m.dim),
        glow: color(m.glow),
        land: color(m.land),
      },
    ]),
  );
const moon = createMoon(engine.renderer);
const own = {
  sky: {
    ...moon.uniforms,
    uTop: { value: color(0) },
    uMid: { value: color(0) },
    uLow: { value: color(0) },
    uLit: { value: color(0) },
    uDim: { value: color(0) },
    uGlowC: { value: color(0) },
    uLand: { value: color(0) },
    uSun: { value: new THREE.Vector4() },
    uStars: { value: 0 },
    uMoon: { value: 0 },
    uCloud: { value: 1 },
    uHills: { value: 0 },
    uRim: { value: 1 },
    uTint: { value: 0 },
    uLift: { value: 0 },
    uFar: { value: 0 },
    uToyA: { value: new THREE.Vector4(0, -1, 0, 0) },
    uToyB: { value: new THREE.Vector4() },
    uFlash: { value: 0 },
  },
  neon: { uGlow: { value: 0 } },
};
const paints = {
  sky: engine.world(SKY, own.sky),
  snow: engine.world(SNOW),
  sakura: engine.world(SAKURA),
  ink: engine.world(INK),
  pixel: engine.world(PIXEL),
  neon: engine.world(NEON, own.neon),
  candy: engine.world(CANDY),
};
/** 从一套颜色走到另一套。 */
function dress(from, to, k) {
  const a = tones[from],
    b = tones[to],
    u = own.sky,
    blend = (x, y) => lerp(x, y, k);
  for (const [name, key] of [
    ["uTop", "top"],
    ["uMid", "mid"],
    ["uLow", "low"],
    ["uLit", "lit"],
    ["uDim", "dim"],
    ["uGlowC", "glow"],
    ["uLand", "land"],
  ])
    u[name].value.lerpColors(a[key], b[key], k);
  u.uSun.value.set(...a.sun.map((v, i) => blend(v, b.sun[i])));
  for (const [name, key] of [
    ["uStars", "stars"],
    ["uCloud", "cloud"],
    ["uHills", "hills"],
    ["uRim", "rim"],
    ["uTint", "tint"],
    ["uFar", "far"],
  ])
    u[name].value = blend(a[key], b[key]);
  u.uMoon.value = a.moon * (1 - k) + b.moon * k > 0.5 ? 1 : 0;
}
// 每个世界的光：[主光的颜色、多亮、轮廓光、天光、地上反的光]
const LIGHTS = {
  night: ["#dfe4ff", 1.05, "#c8e98c", "#5a62b8", "#1a1c40"],
  day: ["#fff6dc", 1.2, "#f4ffd8", "#9fd0ff", "#6fa050"],
  dusk: ["#ffc890", 1.2, "#ffd27a", "#b080c0", "#80405a"],
  many: ["#ffd2a0", 1.2, "#ffd27a", "#b080d0", "#803a5a"],
  swarm: ["#ffe0b0", 1.25, "#ffdf90", "#5a90b8", "#20406a"],
  snow: ["#fff0e4", 1.15, "#ffffff", "#b8d0ff", "#8fa8e0"],
  sakura: ["#fff0e0", 1.2, "#fff0f4", "#ffd0e0", "#e08ab0"],
  ink: ["#ffffff", 1.25, "#ffffff", "#c0c0c0", "#202020"],
  pixel: ["#ffffff", 1.2, "#ffffff", "#a0c0d0", "#304050"],
  neon: ["#ffffff", 1.2, "#ffffff", "#8080a0", "#101020"],
  candy: ["#ffffff", 1.15, "#ffffff", "#e0d0ff", "#c0a0c0"],
};
/** 每个世界空中飘的东西。 */
const DRIFT = {
  snow: { kind: 1, swirl: 0.2, size: 0.045, show: 0.42 },
  sakura: { kind: 2, swirl: 0.72, size: 0.08, show: 0.75 },
  candy: { kind: 4, swirl: 0.35, size: 0.085, show: 0.32 },
};
const WEAR = { snow: { cap: 1, scarf: 1 }, neon: { glasses: 1 } };

/* ---------- 盖在上面的 ---------- */
const wait = createWait(),
  waitPicture = new THREE.CanvasTexture(wait.canvas),
  words = movable("words", "大字"),
  say = createSay(),
  count = movable("count", "第几处"),
  countEl = document.createElement("div");
waitPicture.generateMipmaps = false;
waitPicture.minFilter = THREE.LinearFilter;
engine.finish.uLeft.value = waitPicture;
words.el.append(say.el);
say.el.style.filter = "drop-shadow(0 6px 22px #0b0f2aa0)";
countEl.style.cssText =
  "position:absolute;left:600px;top:176px;font:900 92px/1.1 var(--sans);color:#fff;white-space:nowrap;text-shadow:0 4px 26px #0009;transform-origin:0 60%";
count.el.append(countEl);
document.body.append(count.el);
const panel = await createPanel(line("worlds"), String(aq.param("note")));
document.body.append(words.el);
const ANSWER = PUSH + 0.14, // “改了就见。”开始往下砸
  HIT = ANSWER + 0.13;
const says = [
  { at: 0, until: 0.74, text: line("ask").join("\n"), size: 188 },
  { at: ANSWER - 0.4, until: 6.38, text: line("answer").join("\n"), size: 222 },
  // 23 处：左右对比时十二处，满屏以后一句一处共九处，再加手动的两下（拖色温、开发光）。
  // 早一点出，“片子没停过”正好跟着 14 秒的人声
  {
    at: 13.72,
    until: 15.24,
    text: [String(aq.param("count")).trim(), ...line("never")].join("\n"),
    size: 158,
    y: -150, // 两行往上放，不盖住坐在下面的人
  },
];
/** “改了几处”那一行比下面那行小一号。 */
const COUNTED = [...String(aq.param("count")).trim()].length;

/** 右半边改到第几样了，和那一样是多久以前改的。 */
const toy = (n, t) => (t >= toyAt(n) && t < FULL + 0.3 ? t - toyAt(n) : -1);
const pop = (u, freq = 4) => (u < 0 ? 0 : spring(u, { freq, damping: 0.45 }));

/** 挤过来的那面墙在哪一列：0 是没有左半边。 */
function wall(t) {
  if (t < SPLIT - 0.12) return 0;
  if (t < PUSH) return 540 * spring(t - SPLIT + 0.12, { freq: 3.6, damping: 0.5 });
  return 540 * (1 - ease.inCubic(seg(t, PUSH, FULL)));
}

/** 龙、人、镜头这一刻的样子。 */
function pose(t) {
  const head = headAt(t);
  if (t < STOP) return { spine: spineAt(t, bodyAt(t), head), head, eyes: {}, jaw: 0, k: 0 };
  // 叠成山：身子盘成一堆，头搁在最上面，脸朝着镜头，眼睛转圈
  const k = ease.inOutCubic(seg(t, STOP + 0.05, STOP + 0.62)),
    fly = spineAt(Math.min(t, STOP + 0.3), bodyAt(t), head);
  const coil = (u) => {
    const a = 1.2 - u * 15,
      R = 0.62 + 0.95 * u;
    return [
      Math.sin(a) * R - 0.05,
      -0.55 - 1.9 * u + 0.1 * Math.sin(u * 40),
      Math.cos(a) * R - 0.7,
    ];
  };
  return {
    spine: (u) => {
      const a = fly(u),
        b = coil(u);
      return a.map((v, i) => lerp(v, b[i], k));
    },
    head,
    k,
  };
}

function shoot(t) {
  const c = cameraAt(t);
  if (t > SWARM) {
    // 一万条：先猛地往后退，再绕着慢慢升；然后落到山顶跟前
    const back = ease.outCubic(seg(t, SWARM, SWARM + 0.5)),
      since = t - SWARM,
      down = ease.inOutCubic(seg(t, STOP, STOP + 0.62));
    const far = [1.4 - since * 0.9, 0.5 - since * 0.4, 11.5 + since * 3, 0, 0.75 + 0.15 * since, 0],
      near = [0.5, 0.9, 18.4 + 0.8 * (t - STOP), 0, -2, 0];
    for (let i = 0; i < 6; i++) c[i] = lerp(lerp(c[i], far[i], back), near[i], down);
  }
  let shake = [0, 0, 0];
  for (const [at, amount] of [
    [HIT, 0.34],
    [SWARM, 0.22],
    [STOP + 0.3, 0.16],
    [STOP + 0.5, 0.2],
    [STOP + 0.72, 0.26],
    [LATE, 0.42],
  ])
    shake = shake.map((v, i) => v + quake(t, at, { amount, freq: 16, decay: 7 })[i]);
  camera.position.set(c[0] + shake[0], c[1] + shake[1], c[2]);
  camera.lookAt(c[3] + shake[0], c[4] + shake[1] * 0.6, c[5]);
  camera.fov = 35 + 14 * ease.outCubic(seg(t, SWARM, SWARM + 0.4)) * (1 - seg(t, STOP, STOP + 0.6));
  const split = wall(t);
  camera.setViewOffset(1080, 1920, -split / 2, 0, 1080, 1920);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

const at3 = new THREE.Vector3(),
  tone = new THREE.Vector3();
/** 某个世界的光和小东西摆好，画一遍三维的，再用它的画法画到画面上。 */
function render(world, t, now) {
  const name =
      world.look === "sky"
        ? world.mood === "day"
          ? heat(t) > 0.5
            ? "dusk"
            : "day"
          : t >= STOP + 0.3
            ? "dusk"
            : t >= SWARM
              ? "swarm"
              : world.mood
        : world.look,
    [key, power, rim, sky, ground] = LIGHTS[name];
  dragon.light({
    key: [3, 5, 5],
    keyColor: key,
    keyPower: power,
    rim,
    rimPower: 1,
    sky,
    ground,
    fog: "#000000",
    fogFrom: 300,
    fogTo: 900,
  });
  const party = world.mood === "night" && toy(11, t) >= 0;
  drift.set({
    ...(party
      ? { kind: 3, swirl: 0.12, show: 0.4, size: 0.07 * Math.min(1, pop(toy(11, t))) }
      : (DRIFT[world.look] ?? { kind: 0 })),
    t,
    scroll: scroll(t),
    spine: now.spine,
  });
  rider.set({
    ...now.rider,
    wear:
      world.mood === "night"
        ? { glasses: pop(toy(2, t)), umbrella: pop(toy(10, t)) }
        : (WEAR[world.look] ?? {}),
  });
  if (world.look === "sky") {
    if (world.mood === "night")
      dress(
        "night",
        "dusk",
        toy(5, t) >= 0
          ? clamp(toy(5, t) / 0.05) * (toy(8, t) >= 0 ? 1 - clamp(toy(8, t) / 0.05) : 1)
          : 0,
      );
    else if (world.mood === "day") dress("day", "dusk", heat(t));
    else if (t < STOP) dress("many", "swarm", t >= SWARM ? 1 : 0);
    else dress("swarm", "peak", ease.inOutCubic(seg(t, STOP, STOP + 0.5)));
    if (world.mood === "night") {
      own.sky.uHills.value = 0;
      moon.uniforms.uMoonAt.value.set(lerp(690, 640, wall(t) / 540), 800, 450); // 左半边被占着时往左收一点，右边那条里还看得见大半个
    }
    const off = (n, last) =>
      toy(n, t) >= 0 && (last === undefined || toy(last, t) < 0) ? toy(n, t) : -1;
    own.sky.uToyA.value.set(
      world.mood === "night" ? clamp(off(1, 5) / 0.16) : 0,
      world.mood === "night" ? off(3, 8) : -1,
      world.mood === "night" && off(6) >= 0 ? off(6) + 0.55 : 0,
      world.mood === "night" ? clamp(off(8) / 0.12) : 0,
    );
    own.sky.uToyB.value.set(
      world.mood === "night" ? clamp(off(9, 11) / 0.06) : 0,
      0,
      world.mood === "night" ? clamp(off(0, 7) / 0.05) : 0,
      world.mood === "night" ? clamp(off(7) / 0.05) : 0,
    );
    if (t >= SWARM) {
      // 太阳就在漩涡的那一头
      tone.set(0, axis(-150), -150).project(camera);
      own.sky.uSun.value.x = 540 + 540 * tone.x;
      own.sky.uSun.value.y = lerp(960 - 960 * tone.y, 700, seg(t, STOP + 0.1, STOP + 0.6));
    }
    own.sky.uFlash.value = t >= SWARM && t < SWARM + 0.03 ? 1.1 : 0; // 只亮两帧
    own.sky.uLift.value =
      t >= SWARM ? 430 * (1 - 0.55 * ease.inOutCubic(seg(t, STOP, STOP + 0.5))) : 0;
  }
  own.neon.uGlow.value =
    t >= GLOW ? clamp((t - GLOW) / 0.03) * (1 + 0.5 * Math.exp(-(t - GLOW) * 7)) : 0;
  if (world.look === "pixel") {
    // 像素的眼睛是按位置单独摆的：缩成一格一格以后，照着原图取是认不出来的
    const spots = [
      dragon.anchor("eyeL"),
      dragon.anchor("eyeR"),
      ...rider.eyes(now.rider.pose, now.rider.look),
    ];
    spots.forEach((spot, i) => {
      const far = camera.position.distanceTo(spot);
      spot.project(camera);
      engine.shared.uEyes.value[i].set(
        540 + 540 * spot.x,
        960 - 960 * spot.y,
        960 / Math.tan((camera.fov * Math.PI) / 360) / far,
      );
    });
  }
  engine.actors(scene, camera);
  engine.paint(paints[world.look]);
}

/** 把替身的几个姿势画好，摆好。 */
function drawCrowd(t) {
  crowd.place(t, camera);
  const poses = crowd.poses(t);
  if (!poses.length) return;
  dragon.light({
    key: [3, 6, 6],
    keyColor: "#fff4e0",
    keyPower: 1.2,
    rim: "#ffe0a0",
    rimPower: 1,
    sky: "#c0c8e0",
    ground: "#604860",
    fog: "#000000",
    fogFrom: 300,
    fogTo: 900,
  });
  const shown = scene.children.map((each) => each.visible);
  dragonBox.matrixAutoUpdate = false;
  dragonBox.matrix.identity(); // 替身不跟着人拖的走
  dragonBox.matrixWorldNeedsUpdate = true;
  for (const each of scene.children) each.visible = each === dragonBox;
  poses.forEach(({ near, ...stance }, row) => {
    if (near) {
      lens.position.set(0.2, 0.9, 7.8);
      lens.lookAt(0, -0.1, 0);
    } else {
      lens.position.set(0.6, 1.4, 12.4);
      lens.lookAt(-2.75, 0.1, -0.5);
    }
    lens.updateMatrixWorld();
    dragon.set(stance);
    findSkins();
    lighten(skins, near ? undefined : 1);
    engine.double(scene, lens, row);
  });
  scene.children.forEach((each, i) => (each.visible = shown[i]));
}

/** 开场先把后面才出现的都画一遍（一万条、替身、小东西、每个世界），显卡在这里备好，不在换世界的那一帧卡一下。 */
function warm(t) {
  shoot(t);
  drawCrowd(t);
  swarm.set(t, camera);
  drift.set({
    kind: 1,
    swirl: 0,
    show: 1,
    size: 0.05,
    t,
    scroll: 0,
    spine: spineAt(t, bodyAt(t), headAt(t)),
  });
  const hidden = [];
  for (const each of scene.children)
    if (each !== dragonBox)
      each.traverse((one) => {
        if (!one.visible) hidden.push(one);
        one.visible = true;
      });
  engine.actors(scene, camera);
  for (const one of hidden) one.visible = false;
  engine.warm(Object.values(paints));
}
warm(SWARM + 0.5);

frame((t) => {
  const split = wall(t);
  shoot(t);
  drawCrowd(t);

  /* ---- 龙和人 ---- */
  const now = pose(t),
    beat = Math.max(...WORLDS.map((w) => (t >= w.at ? Math.exp(-(t - w.at) * 5) : 0))),
    big =
      toy(4, t) < 0
        ? 1
        : 1 +
          (0.18 + 0.5 * Math.exp(-toy(4, t) * 3)) * pop(toy(4, t), 3.4) * (1 - seg(t, PUSH, FULL)),
    piled = now.k,
    head = now.spine(0),
    crash = t > LATE ? Math.exp(-(t - LATE) * 6) : 0;
  const blink = (t * 0.55) % 1 < 0.035 ? 1 : 0,
    side = t > NINE && t < SWARM ? Math.sin((t - NINE) * 9) : 0;
  dragon.set({
    spine: now.spine,
    length: 14,
    head: {
      at:
        piled > 0
          ? [
              lerp(head[0] + 0.4, 0.55, piled),
              lerp(head[1] + 0.05, -0.32 + crash * 0.12, piled),
              lerp(head[2] + 0.2, 1.15, piled),
            ]
          : [head[0] + 0.4 * big, head[1] + 0.05 + 0.2 * (big - 1), head[2] + 0.2],
      look: [
        lerp(head[0] + 4.2, 1.2, piled),
        lerp(head[1] + 0.3 + 0.5 * Math.sin(t * 3.5), 0.2, piled),
        lerp(6.4, 9, piled),
      ],
      roll: 0.1 * Math.sin(t * 2.3) + piled * 0.22,
      scale: big,
    },
    jaw:
      piled > 0
        ? 0.35 * piled + 0.12 * Math.sin(t * 15) * piled
        : clamp(
            0.12 +
              0.75 * beat * (t > FULL ? 1 : 0.4) +
              (t > SWARM ? 0.7 * Math.exp(-(t - SWARM) * 1.6) : 0),
          ),
    eyes: {
      left: 1,
      right: 1,
      look: [side * 0.6, 0.1],
      blink,
      mood: piled > 0.6 ? "dizzy" : t > SWARM ? "wide" : beat > 0.5 && t > FULL ? "happy" : "plain",
    },
    mane: 1,
    legs: t * 1.6,
    t,
  });
  findSkins();
  // 霓虹的线是照着面描的，叠成山以后凑得近：这两段画全
  const neon = WORLDS.findLast((w) => t >= w.at).look === "neon";
  lighten(skins, t < STOP && !neon ? 0 : undefined);
  // 人在脖子上：换一次世界，被颠一下
  const bounce =
      Math.max(beat * 0.5 * (t > FULL ? 1 : 0), crash, t > SWARM ? Math.exp(-(t - SWARM) * 3) : 0) *
      Math.abs(Math.sin(t * 14)),
    pant = piled * (0.5 + 0.5 * Math.sin(t * 15));
  // 被撞上天，落下来就站着了：两条腿张开，得意
  const up = seg(t, LATE + 0.1, LATE + 0.3, ease.outCubic);
  // 坐在两只角后面、鬃的上头：换成别的镜头也不会被鬃挡住
  tone
    .copy(camera.position)
    .sub(at3.set(head[0], head[1], head[2]))
    .normalize();
  at3.set(head[0] - 0.42 * big, head[1] + 0.74 * big, head[2]).addScaledVector(tone, 0.72 * big);
  if (piled > 0)
    at3.lerp(
      tone.set(
        -0.25 + 0.6 * up,
        0.72 +
          0.03 * Math.sin(t * 15) * (1 - up) +
          (t > LATE ? 1.5 * Math.max(0, Math.sin(clamp((t - LATE) / 0.42) * 3.1416)) : 0) -
          0.42 * up,
        2.1,
      ),
      piled,
    );
  now.rider = {
    at: at3,
    h: lerp(1.3, 1.5, piled),
    pose:
      up > 0
        ? mix(ride(0.1), { ...proud(1), fl: [-330, 0], fr: [380, 0] }, up)
        : piled > 0.5
          ? {
              ...ride(0.1),
              hip: [0, 90 + pant * 8],
              top: [20 + 14 * pant, 350 + pant * 36],
              fat: 1 + pant * 0.05,
            }
          : ride(
              0.35 + 0.25 * Math.sin(t * 1.3) - bounce * 0.5,
              Math.sin(t * 9) * 0.5 + bounce * 3,
            ),
    rot: piled > 0 ? 0 : 0.1 * Math.sin(t * 3.5 + 0.6),
    look:
      t > NINE && t < SWARM
        ? [side, 0.2]
        : piled > 0.5
          ? t > LATE - 0.3 && t < LATE + 0.25
            ? [-1, 0.5]
            : [0.1, -0.2]
          : [0.7, 0.1 + 0.2 * noise(t, 6)],
    mood:
      t > LATE - 0.2 && t < LATE + 0.36
        ? "wide"
        : up > 0
          ? "happy"
          : piled > 0.5
            ? "sad"
            : t > SWARM || beat > 0.45
              ? "wide"
              : t > 11.2 && t < 12
                ? "happy"
                : "plain",
    blink: ((t + 0.4) * 0.62) % 1 < 0.04 ? 1 : 0,
    t,
    camera,
  };

  /* ---- 在预览里能拖：龙、人 ---- */
  const reach = [],
    half = piled > 0.5 ? 0.5 : 0.7;
  for (let u = 0; u <= 1.001; u += 0.1)
    for (const s of [-1, 1])
      reach.push(new THREE.Vector3(...now.spine(u)).add(new THREE.Vector3(s * half, s * half, 0)));
  const long = boxOf(reach, camera) ?? boxOf(reach.slice(0, 4), camera),
    tall = now.rider.h,
    pivot = boxOf([new THREE.Vector3(...head)], camera)?.slice(0, 2), // 龙绕着头缩放、转
    sat = boxOf(
      [
        [-0.45, -0.3],
        [0.45, 0.85],
      ].map(([x, y]) =>
        new THREE.Vector3(x * tall, y * tall, 0).applyQuaternion(camera.quaternion).add(at3),
      ),
      camera,
    );
  if (long && long[2] > split) dragonThing.at([Math.max(split, long[0]), ...long.slice(1)], pivot);
  dragonThing.carry(dragonBox, camera);
  // 人骑在龙上：龙怎么挪，人先跟着怎么挪，再加上人自己的
  if (sat && sat[2] > split) {
    const [a, b, c, d, e, f] = dragonThing.matrix(),
      corners = [
        [0, 1],
        [2, 1],
        [0, 3],
        [2, 3],
      ].map(([i, j]) => [a * sat[i] + c * sat[j] + e, b * sat[i] + d * sat[j] + f]),
      [xs, ys] = [corners.map((p) => p[0]), corners.map((p) => p[1])];
    riderThing.at(
      [Math.max(split, Math.min(...xs)), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
      [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2],
    );
  }
  riderThing.carry(riderBox, camera);
  riderBox.matrix.multiply(dragonBox.matrix);

  /* ---- 世界：换的那 0.15 秒里新旧都画 ---- */
  swarm.set(t, camera);
  const n = WORLDS.findLastIndex((w) => t >= w.at),
    world = WORLDS[n],
    u = t - world.at,
    wiping = n > 0 && u < WIPE;
  engine.shared.uT.value = t;
  engine.shared.uScroll.value = scroll(t);
  engine.shared.uShift.value = split / 2;
  const wipe = engine.shared.uWipe.value,
    radius = 2050 * ease.inQuad(clamp((u + 0.02) / WIPE));
  if (wiping) {
    wipe.set(...panel.from, radius, 1);
    render(WORLDS[n - 1], t, now);
    wipe.w = 2;
  } else wipe.w = 0;
  render(world, t, now);

  /* ---- 收尾 ---- */
  const f = engine.finish;
  if (split > 0.5) {
    wait.draw(t);
    waitPicture.needsUpdate = true;
  }
  // 被挤的时候，左边那块先压扁，再滑出去
  f.uSplit.value = split;
  f.uSlide.value =
    split -
    (t < PUSH
      ? 540 * Math.max(1, split / 540)
      : lerp(540, 330, ease.outQuad(seg(t, PUSH, PUSH + 0.14))));
  f.uWall.value = split > 0.5 ? 1 : 0;
  f.uRing.value.set(...panel.from, radius, wiping ? 1 : 0);
  const crisp = world.look === "ink" || world.look === "pixel";
  f.uSharp.value = crisp ? 1 : 0;
  f.uBloom.value = crisp
    ? 0
    : world.look === "neon"
      ? own.neon.uGlow.value * 0.42
      : t >= SWARM
        ? 0.35
        : world.look === "candy"
          ? 0
          : 0.3;
  engine.show();

  /* ---- 字 ---- */
  panel.draw(t, split);
  // 最要紧的一句：整行从大到小砸下来，落地时画面一震
  says[1].scale =
    1 +
    1.3 * (1 - ease.inQuad(seg(t, ANSWER, HIT))) -
    0.07 * Math.exp(-Math.max(0, t - HIT) * 12) * (t > HIT ? 1 : 0);
  say.draw(t, says);
  if (t >= says[2].at && t < says[2].until)
    [...say.el.querySelectorAll(".line span")]
      .slice(0, COUNTED)
      .forEach((each) => (each.style.fontSize = "120px"));
  // 字早早排好了再露出来：四个字一起落地，不是一个一个跳
  say.el.style.visibility = t > ANSWER - 0.41 && t < ANSWER ? "hidden" : "";
  const talking = says.some((s, i) => t >= (i === 1 ? ANSWER : s.at) && t < s.until);
  words.at(talking ? (t < says[2].at ? [50, 220, 1030, 670] : [50, 120, 1030, 450]) : undefined);
  const which = Math.floor((t - SPLIT) / 0.4 + 1e-4),
    counted = t >= SPLIT && t < PUSH + 0.12;
  countEl.style.display = counted ? "" : "none";
  if (counted) {
    const i = Math.min(which, TOYS.length - 1),
      k = Math.exp(-(t - toyAt(i)) * 11);
    countEl.textContent = `第 ${i + 1} 处`;
    countEl.style.transform = `translateX(${(split - 540).toFixed(1)}px) scale(${(1 + 0.2 * k).toFixed(4)})`;
    countEl.style.opacity = 1 - seg(t, PUSH, PUSH + 0.1);
  }
  count.at(counted ? [590, 170, 1040, 290] : undefined);
});
