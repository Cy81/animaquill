// 第 6 场“开三个”：全片 56.0–65.6 秒，这里从 0 数。一个不够，开三个：配乐、搭台、上字幕一起干，人坐着喝茶，一场演唱会就搭起来了。
// times.js 时刻表；engine.js 怎么叠画面；stage.js 台子；lights.js 光、天、彩纸；crowd.js 人海；cast.js 人和龙怎么演；
// words.js 歌词；doodle.js 大屏上的画；desk.js 软件界面和三个绿点。画面只由时刻 t 决定，跳到哪一刻都对。
import * as THREE from "three";
import { createDragon } from "../../code/dragon/dragon.js";
import { clamp, ease, keys, lerp, noise, quake, seg } from "../../code/motion.js";
import { mix, proud, sit } from "../../code/ren.js";
import { boxOf, frame, thing } from "../../code/things.js";
import { createActor, drumming, fans, resting, restful, SEAT, sing, singing } from "./cast.js";
import { createCrowd } from "./crowd.js";
import { createDesk, seen } from "./desk.js";
import { createDoodle } from "./doodle.js";
import { createEngine } from "./engine.js";
import { createBeams, createDust, createPaper, createSky, swing } from "./lights.js";
import { createLitter, createRow } from "./near.js";
import { createHeap, fromLive, GONE, PEAK, START } from "./heap.js";
import { createStage, FLOOR_HEADS, HEADS } from "./stage.js";
import { BEAT, BUILD, DARK, DROPS, frozen, LIGHT, LINES, STOP, WISH } from "./times.js";
import { createWords } from "./words.js";

await Promise.all(
  ["900 100px 'Noto Sans SC'", "800 40px 'Noto Sans SC'"].map((f) =>
    document.fonts.load(f, `${aq.param("lyrics")}${aq.param("fill")}${aq.param("sign")}`),
  ),
);
const engine = createEngine(document.getElementById("world")),
  { shared } = engine,
  scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(40, 1080 / 1920, 0.1, 400),
  doodle = createDoodle(),
  stage = createStage(shared, doodle.map),
  sky = createSky(shared),
  beams = createBeams(shared),
  crowd = createCrowd(shared),
  dragon = await createDragon(),
  heap = createHeap(engine.renderer, dragon),
  row = createRow(),
  litter = createLitter(),
  lyrics = createWords(aq.param("lyrics")),
  desk = await createDesk(lyrics.lines);

/* 彩带炮和火花：几时、从哪、往哪喷 */
const NOSE = [8.02, 8.42, 8.82];
const paper = createPaper(shared, [
  ...[-1, 1].flatMap((s) => [
    {
      t: 3.22,
      at: [s * 2.3, 0.8, 1.2],
      dir: [-s * 0.3, 1.2, 0.45],
      count: 170,
      speed: 13,
      life: 3,
    },
    { t: 4.6, at: [s * 2.6, 4.4, 0], dir: [-s * 0.5, 0.1, 1], count: 30, speed: 8, life: 1.7 },
    {
      t: 6.42,
      at: [s * 2.4, 0.8, 1.3],
      dir: [-s * 0.15, 1.2, 0.7],
      count: 40,
      speed: 12,
      life: 1.5,
    },
    { t: 8.02, at: [s * 2.2, 0.8, 0.8], dir: [-s * 0.2, 1.2, 0.4], count: 80, speed: 11 },
  ]),
  {
    t: 4.3,
    over: 2.4,
    at: [0, 5, 2],
    area: [6, 0.5, 5],
    dir: [0, -1, 0],
    count: 70,
    speed: 0.6,
    spread: 1,
    life: 3,
  },
  ...NOSE.flatMap((t) =>
    [-0.12, 0.12].map((x) => ({
      t,
      over: 0.1,
      at: [x, 1.72, -0.35],
      dir: [x < 0 ? -0.8 : 1.8, 1.3, 0.3],
      count: 34,
      speed: 8,
      spread: 0.3,
    })),
  ),
  ...[-2.2, -1.5, 1.5, 2.2].flatMap((x) => [
    {
      t: 3.2,
      over: 0.5,
      at: [x, 0.65, 1.15],
      dir: [0, 1, 0],
      count: 60,
      speed: 6,
      spread: 0.12,
      spark: true,
    },
    {
      t: 8.0,
      over: 1.1,
      at: [x, 0.65, 0.9],
      dir: [0, 1, 0],
      count: 90,
      speed: 6,
      spread: 0.12,
      spark: true,
    },
  ]),
]);
/* 每样东西落地的灰 */
const LAND = {
  deck: [0, 0.05, 1.3],
  towerL: [-2.8, 0.05, 0],
  towerR: [2.8, 0.05, 0],
  roof: [0, 4.6, 0],
  wall: [0, 2.4, -2.9],
  boxL: [-2.2, 0.65, 0.9],
  boxR: [2.2, 0.65, 0.9],
  lamps: [0, 4.3, 0],
  drums: [0, 0.65, -0.3],
  mic: [0, 0.65, 2],
};
const dust = createDust(shared, [
  ...["deck", "towerL", "towerR", "boxL", "boxR", "drums"].map((name) => ({
    t: DROPS[name],
    at: LAND[name],
    wide: name === "deck" ? 5.5 : 1.4,
    count: name === "deck" ? 40 : 16,
  })),
  { t: 1.93, at: [SEAT[0], 0.05, SEAT[2]], wide: 1, count: 14 },
  { t: 3.62, at: [0, 0.65, 2], wide: 0.8, count: 14 },
]);

/* 能在编辑器里单独挪的：唱歌的人、龙、歌词。各放在自己的一组里 */
const groups = Object.fromEntries(
    ["singer", "dragon", "lyrics", "sign"].map((id) => [id, new THREE.Group()]),
  ),
  things = {
    singer: thing("singer", "唱歌的人"),
    dragon: thing("dragon", "鼓手龙"),
    lyrics: thing("lyrics", "歌词"),
    sign: thing("sign", "举牌的"),
  };
const singer = createActor(1024),
  others = Array.from({ length: 5 }, () => createActor(512));
groups.singer.add(singer.mesh);
groups.dragon.add(dragon.group);
groups.lyrics.add(lyrics.group);
groups.sign.add(others[1].mesh); // 前排举牌子的那个
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: "#070512", transparent: true }),
);
ground.position.y = -0.01;
scene.add(
  sky.mesh,
  ground,
  stage.group,
  crowd.mesh,
  heap.group,
  ...Object.values(groups),
  ...others.filter((_, i) => i !== 1).map((o) => o.mesh),
  dust,
  paper,
  beams.group,
  litter.mesh,
  row.group,
);

/* 每一段的光：左边、右边、主灯、大屏的两种颜色、烟 */
const MOODS = {
  dusk: {
    a: "#ffb070",
    b: "#ffd9a0",
    key: "#ffd9a0",
    ledA: "#2a1b5c",
    ledB: "#4a2a80",
    haze: "#a05a78",
    dusk: [0.55, 0.4, 0.46],
  },
  work: {
    a: "#ffb35c",
    b: "#7f8cff",
    key: "#ffe0b0",
    ledA: "#2a1b5c",
    ledB: "#4a2a80",
    haze: "#2a1c50",
    dusk: [0.16, 0.13, 0.3],
  },
  one: {
    a: "#ff2f86",
    b: "#1fa8ff",
    key: "#ffe2b8",
    ledA: "#ff2a7a",
    ledB: "#3a1fa8",
    haze: "#3a1458",
    dusk: [0.05, 0.035, 0.11],
  },
  two: {
    a: "#ff8a1f",
    b: "#8f3dff",
    key: "#ffd8a8",
    ledA: "#8f3dff",
    ledB: "#ff8a1f",
    haze: "#3a1552",
    dusk: [0.07, 0.045, 0.13],
  },
  three: {
    a: "#14c8c0",
    b: "#5a5cff",
    key: "#dfe8ff",
    ledA: "#5a5cff",
    ledB: "#14c8c0",
    haze: "#141f58",
    dusk: [0.045, 0.05, 0.13],
  },
  four: {
    a: "#ff2f7d",
    b: "#ffae1f",
    key: "#ffe6bd",
    ledA: "#ffae1f",
    ledB: "#ff2f7d",
    haze: "#4a1444",
    dusk: [0.06, 0.035, 0.1],
  },
};
const moodAt = (t) =>
  t < BUILD
    ? "dusk"
    : t < DARK
      ? "work"
      : ["one", "two", "three", "four"][
          Math.max(
            0,
            LINES.findLastIndex((at) => t >= at),
          )
        ];

const v = new THREE.Vector3(),
  /** 世界里的一点在画面的哪。 */
  onScreen = (p) => {
    v.set(...p).project(camera);
    return [((v.x + 1) / 2) * 1080, ((1 - v.y) / 2) * 1920];
  };
/** 镜头。from 在哪，at 看哪；low 是画面的中心往上挪多少像素（上面是预览、下面是面板的时候）。 */
function shoot(t, T) {
  let from,
    at,
    low = 0,
    roll = 0;
  const pump = t >= LIGHT && t < STOP ? Math.exp(-((t % BEAT) / BEAT) * 3.5) : 0;
  if (t < DARK) {
    const window = seg(t, 0.7, 0.98, ease.inOutCubic),
      drop = seg(t, BUILD, 1.96, ease.inOutCubic);
    from = [
      lerp(START[0], 0.1, window),
      lerp(lerp(START[1], PEAK[1] + 0.2, window), 0.86, drop) + 0.02 * window * noise(t * 1.4, 3),
      lerp(START[2] - 0.5 * ease.inQuad(seg(t, 0, 0.7)), 19, window) - 0.5 * seg(t, 2, 3),
    ];
    at = [from[0] * lerp(1, 0.5, window), from[1], 0]; // 第一帧和上一场的最后一帧对上
    low = 260 * window;
    const hits = Object.values(DROPS).map((h, i) =>
      quake(t, h, { amount: h === DROPS.deck ? 0.09 : 0.035, freq: 18, decay: 10, seed: i + 3 }),
    );
    for (const [x, y] of hits) {
      from[0] += x;
      from[1] += y;
    }
  } else if ((low = 100 + 330 * (1 - seg(t, 3.04, LIGHT, ease.inOutCubic))) && t < LINES[1]) {
    const k = ease.outCubic(clamp((t - LIGHT) / 1.6)),
      [qx, qy] = quake(t, LIGHT, { amount: 0.16, freq: 16, decay: 6 });
    from = [lerp(-0.9, 0.12, k) + qx, lerp(1.75, 1.32, k) + qy, lerp(12.5, 7.2, k) - pump * 0.12];
    at = [0, lerp(2.2, 1.42, k), 0];
    roll = lerp(-0.05, 0.015, k);
  } else if (t < LINES[2]) {
    const k = (t - LINES[1]) / 1.6;
    low = -40; // 时间轴收掉了，人往下放，落在画面中间
    from = [lerp(-1.1, 0.8, ease.inOutQuad(k)), lerp(1.0, 1.3, k), -1.75 + pump * 0.07];
    at = [lerp(0.04, 0.1, k), 1.2, 2.1];
    roll = lerp(0.05, -0.04, k);
  } else if (t < LINES[3]) {
    const k = (t - LINES[2]) / 1.6;
    low = 0;
    from = [lerp(-0.35, 0.3, k), lerp(0.62, 0.75, k), lerp(8.6, 7.9, ease.outQuad(k)) - pump * 0.1];
    at = [lerp(0.1, 0.05, k), lerp(1.75, 1.95, k), -3];
    roll = lerp(-0.03, 0.025, k);
  } else {
    const u = T - LINES[3],
      k = ease.outCubic(clamp(u / 1.2));
    from = [lerp(0.45, 0, k), lerp(1.6, 1.9, k), lerp(5.6, 4.6, k) - pump * 0.08];
    at = [0, 2.06, -1.2];
    roll = lerp(0.06, 0, k);
  }
  camera.position.set(...from);
  camera.up.set(Math.sin(roll), Math.cos(roll), 0);
  camera.lookAt(...at);
  camera.setViewOffset(1080, 1920, 0, low, 1080, 1920);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  return pump;
}

/** 这一刻开着的光柱。 */
function lightsAt(t, T, shot, mood) {
  if (t < BUILD) return [];
  const list = [],
    beat = Math.exp(-((T % BEAT) / BEAT) * 3);
  if (t < DARK) {
    // 搭台时的工作灯
    if (t >= DROPS.lamps)
      HEADS.forEach(
        (from, i) =>
          i % 2 ||
          list.push({
            from,
            to: [from[0] * 1.2, 0, 2.5],
            color: "#ffd9a0",
            power: 0.35,
            wide: 0.5,
            flare: 0.25,
          }),
      );
    return list;
  }
  if (t < LIGHT) return list;
  const on = 1 - 0.12 * seg(t, STOP, STOP + 0.1),
    open = clamp((t - LIGHT) / 0.05),
    more = t >= WISH[2] ? 1 : 0,
    kick = more * Math.exp(-(t - WISH[2]) * 3);
  if (shot === 1) {
    // 从人海后面打回台上的，和台口往外扫的
    [-7, -4.2, -1.4, 1.4, 4.2, 7].forEach((x, i) =>
      list.push({
        from: [x, 6.4, 24],
        to: [x * 0.12 + 3.4 * swing(T, i, 2), 0.4, 2],
        color: i % 2 ? mood.a : mood.b,
        power: 0.75 + 0.5 * beat,
        narrow: 0.07,
        wide: 1.3,
        flare: 0.62,
      }),
    );
    [-3.2, -1.1, 1.1, 3.2].forEach((x, i) =>
      list.push({
        from: [x, 0.3, 9],
        to: [x * 1.6 + 5 * swing(T, i + 5, 1), 13, 13],
        color: i % 2 ? mood.b : mood.a,
        power: 0.7 + 0.4 * beat,
        narrow: 0.06,
        wide: 0.9,
        flare: 0.4,
      }),
    );
    return list;
  }
  HEADS.forEach((from, i) =>
    list.push({
      from,
      to: [from[0] * 1.5 + 4.2 * swing(T, i), -0.4 + 1.6 * swing(T, i + 3, 4) * (i % 2), 8.5],
      color: i % 2 ? mood.a : mood.b,
      power: open * on * (0.8 + 0.55 * beat) * (shot === 3 ? 0.65 : 1),
      narrow: 0.05,
      wide: 0.95,
      flare: 0.42,
    }),
  );
  FLOOR_HEADS.forEach((from, i) =>
    list.push({
      from,
      to: [from[0] * 2.1 + 2.6 * swing(T, i + 9, 2), 10, -1.5 + 2 * swing(T, i, 5)],
      color: i % 2 ? mood.b : mood.a,
      power: open * on * (0.85 + 0.6 * beat) * (shot === 2 ? 0.4 : 1),
      narrow: 0.06,
      wide: 0.8,
      flare: 0.38,
    }),
  );
  // “灯再亮点”：当场多亮一排金的
  if (more)
    HEADS.forEach(
      (from, i) =>
        i % 2 === 0 &&
        list.push({
          from: [from[0] * 1.08, 4.75, -0.1],
          to: shot === 0 ? [from[0] * 0.55, 0.6, 1.9] : [from[0] * 2.4, 1.2, 9],
          color: "#ffd48a",
          power: on * (shot === 0 ? 2.2 + 1.2 * kick : 0.35),
          narrow: 0.06,
          wide: shot === 0 ? 0.6 : 0.9,
          flare: 0.5 + 0.5 * kick,
        }),
    );
  for (const s of [-1, 1])
    list.push({
      from: [s * 4.6, 0.4, 2.2],
      to: [-s * (2 + 3 * swing(T, s + 3)), 9, -2],
      color: s > 0 ? mood.a : mood.b,
      power: open * on * 0.8,
      narrow: 0.1,
      wide: 1.2,
      flare: 0.5,
    });
  return list;
}

/** 画一刻。 */
function draw(t) {
  const T = frozen(t), // 台上的时间：9.2 以后不走了
    shot = Math.max(
      -1,
      LINES.findLastIndex((at) => t >= at),
    ),
    mood = MOODS[moodAt(t)],
    pump = shoot(t, T);
  const flash = t >= LIGHT ? Math.exp(-(t - LIGHT) * 3.2) : 0,
    wish = seg(t, WISH[2], WISH[2] + 0.1), // “灯再亮点”：先收着一点，一声令下亮上去，就留在那么亮
    lit = shot === 0 ? lerp(-0.14, 0.75, wish) : 0;
  shared.uT.value = T;
  shared.uEye.value.copy(camera.position);
  shared.uPower.value =
    t < DROPS.lamps
      ? 0.42
      : t < DARK
        ? 0.75
        : t < LIGHT
          ? 0
          : 0.95 + 0.18 * pump + 0.9 * flash + lit;
  for (const [name, key] of [
    ["uWashA", "a"],
    ["uWashB", "b"],
    ["uKey", "key"],
    ["uHaze", "haze"],
  ])
    shared[name].value.set(mood[key]);
  shared.uDusk.value.setRGB(...mood.dusk);
  shared.uHaze.value.multiplyScalar(t >= DARK && t < LIGHT ? 0.18 : t < BUILD ? 0.7 : 0.55);
  shared.uHazeK.value = t < BUILD ? 0.012 : shot === 1 ? 0.03 : 0.02;
  sky.aim(camera);
  sky.night.value = seg(t, 1.45, 1.8);
  sky.city.value = seg(t, 1.6, 1.9);
  ground.visible = t > 1.45;
  ground.material.opacity = seg(t, 1.45, 1.75);

  /* 山 */
  heap.group.visible = t < GONE;
  if (t < GONE) {
    heap.paint(t);
    heap.draw(t, camera);
  }

  /* 台子 */
  const work = t >= BUILD && t < DARK;
  if (shot === 2) doodle.draw(T); // 别的时候大屏上不放这张画
  stage.strip.value = t >= DARK && t < LIGHT ? 0 : t < DARK ? 0.35 : 0.9 + 0.5 * pump;
  stage.stripC.value.set(shot < 0 ? "#ffd27a" : mood.b);
  stage.led.uLedA.value.set(mood.ledA);
  stage.led.uLedB.value.set(mood.ledB);
  stage.led.uShow.value = t >= DARK && t < LIGHT ? 0 : t < DARK ? 0.4 : shot === 3 ? 0.55 : 0.8;
  stage.led.uPicK.value = shot === 2 ? 1 : 0;
  stage.draw(t, {
    hide:
      [["mic"], ["mic", "drums", "boxL", "boxR", "wall", "lamps"], ["mic", "drums"], ["mic"]][
        shot
      ] ?? [],
  });
  crowd.draw(T, camera, {
    front: shot === 1,
    clear: shot === 2 ? 3.1 : 1.9,
    dim: shot === 1 ? 0.5 : shot === 2 ? 0.5 : 1,
    hop: seg(T, LIGHT, LIGHT + 0.2),
  });

  /* 龙 */
  dragon.group.visible = shot !== 1 && !(t >= DARK && t < LIGHT); // 灯一灭，换到人海后面看
  if (shot !== 1) {
    let pose =
        t < LIGHT
          ? resting(t)
          : drumming(
              T,
              shot === 2
                ? { at: [1.0, 2.15, -1.3], slip: true }
                : shot === 3
                  ? { at: [0.3, 1.84, -1.3], hold: seg(t, STOP, STOP + 0.07, ease.outCubic) }
                  : {},
            ),
      eyes = pose.eyes,
      jaw = pose.jaw ?? 0;
    if (shot === 0) {
      eyes = { mood: "happy" };
      jaw = 0.15 + 0.3 * pump;
    }
    if (shot === 2) {
      // 先看画，再回头：喜欢得眼睛变成心
      const back = seg(t, 7.32, 7.52, ease.inOutCubic),
        look = [-1.6, 2.3, 0.2].map((p, i) => lerp(p, [0.3, 1.5, 6][i], back));
      pose.head.look = look;
      pose.head.roll += lerp(-0.1, 0.16, back);
      eyes = back > 0.6 ? { mood: "love" } : { mood: "wide", look: [-0.4, 0.3] };
      jaw = back > 0.6 ? 0.35 + 0.12 * pump : 0.05;
    }
    if (shot === 3) {
      const puff = Math.max(...NOSE.map((at) => (t < at ? 0 : Math.exp(-(t - at) * 9)))),
        up = seg(t, STOP + 0.02, STOP + 0.12, ease.outCubic);
      eyes =
        t < STOP
          ? { mood: puff > 0.45 ? "wide" : "happy", blink: puff > 0.8 ? 1 : 0 }
          : { mood: "happy" };
      jaw = t < STOP ? 0.12 + 0.35 * puff : 0.3;
      pose.head.look[1] += 0.9 * puff;
      pose.head.look = pose.head.look.map((p, i) => lerp(p, camera.position.getComponent(i), up)); // 填满了：看着镜头得意地笑
      pose.head.roll = (pose.head.roll ?? 0) + 0.1 * up;
    }
    dragon.set({
      spine: pose.spine,
      head: pose.head,
      jaw,
      eyes,
      mane: 1,
      legs: 25.6 + t * 0.4,
      t: T,
    });
    dragon.light(
      t < BUILD
        ? {
            key: [3, 5, 5],
            keyColor: "#ffc890",
            keyPower: 1.2,
            rim: "#ffd27a",
            sky: "#b080c0",
            ground: "#80405a",
            rimPower: 1,
            fogFrom: 300,
            fogTo: 900,
          }
        : work
          ? {
              key: [-0.3, 0.8, 0.7],
              rim: "#ffe0a0", // 和刚才山上那几条一样
              keyColor: "#ffe6c8",
              keyPower: 0.9,
              sky: "#2a3060",
              ground: "#1a1430",
              rimPower: 1,
              fog: "#1a1238",
              fogFrom: 20,
              fogTo: 80,
            }
          : {
              key: [0.15, 0.75, 0.75],
              keyColor: mood.key,
              rim: "#c8e98c",
              keyPower: 0.86 + 0.12 * pump + 0.3 * Math.max(0, lit),
              sky: mood.b,
              ground: mood.a,
              rimPower: 1.1,
              fog: mood.haze,
              fogFrom: 14,
              fogTo: 60,
            },
    );
  }

  /* 人 */
  if (t < LIGHT) {
    // 山顶坐着喘 → 屁股底下没了 → 掉进躺椅
    const fall = seg(t, 1.6, 1.93, ease.inQuad),
      puff = Math.abs(Math.sin(t * 6.5)),
      down = seg(t, 0.05, 0.25, ease.inOutCubic), // 上一场结尾他站着，这里腿一软坐下去
      still = fromLive([0.35, 0.3, 2.1]).map((p, i) =>
        lerp(p, PEAK[i] + [-0.62, 0.12, 0.55][i], down),
      ),
      sat = t >= 1.8,
      rest = restful(t),
      hang = clamp((t - 1.55) / 0.08);
    const look =
      t < 0.95
        ? [0, -0.25]
        : [
            keys(t, [
              [0.98, 0],
              [1.05, -0.6],
              [1.38, -0.6],
              [1.46, 0.6],
            ]),
            -0.7,
          ];
    if (t >= DARK) singer.set({ show: false });
    else if (!sat)
      singer.set({
        at: still.map((p, i) => lerp(p, [SEAT[0], 0.05, SEAT[2]][i], fall)),
        h: lerp(lerp(1.5, 1.25, seg(t, 0.12, 0.8)), 0.95, fall),
        pose: mix(
          { ...proud(1), fl: [-330, 0], fr: [380, 0] },
          {
            ...sit(1),
            hip: [0, 250 + 26 * puff],
            top: [30 - 60 * hang, 505 + 44 * puff],
            fl: [-300, 150 + 380 * hang],
            fr: [320, 150 + 420 * hang],
          },
          down,
        ),
        rot: 40 * Math.sin(fall * 3.1),
        look: hang > 0 ? [0, -0.8] : look,
        mood: hang > 0 ? "wide" : t < 0.16 ? "happy" : t < 0.8 ? "sad" : "wide",
        blink: Math.abs(t - 0.42) < 0.05 ? 1 : 0,
        tint: t < 1.4 ? undefined : [mood.a, mood.b],
        camera,
      });
    else
      singer.set({
        at: [
          SEAT[0],
          0.02 -
            0.05 * Math.exp(-(t - 1.93) * 9) * Math.cos((t - 1.93) * 30) * (t > 1.93 ? 1 : 0) +
            (t < 1.93 ? 0.9 * (1 - seg(t, 1.8, 1.93)) : 0),
          SEAT[2],
        ],
        h: 0.95,
        ...rest,
        mood: "happy",
        tint: [mood.a, mood.b],
        camera,
      });
    stage.spot.value.w = 0;
  } else {
    const s = sing(t);
    singer.set({
      at: [s.x, (s.ground ?? 0.6) + s.lift, s.z],
      h: shot === 3 ? 0.88 : shot === 1 ? 0.92 : 1,
      ...s,
      front: singing(s),
      tint: [mood.a, mood.b],
      camera,
      order: 9,
    });
    stage.spot.value.set(s.x, s.z, 0.55, 0.9 + 0.5 * pump);
  }

  /* 前排 */
  const near = Array(5).fill(null),
    put = (i, at, who, h = 0.72) =>
      (near[i] = {
        at: [at[0], at[1] + (who.lift ?? 0), at[2]],
        h,
        ...who,
        tint: [mood.a, mood.b],
        order: 5,
      });
  if (shot === 1) {
    const f = fans.flat(T);
    put(0, [-0.92, 0, 3.05], fans.high(T, 0.95), 0.85);
    put(1, [1.02, 0, 3.0], fans.sign(T, String(aq.param("sign"))), 0.82);
    put(2, [0.02 + 0.3, 0, 3.35], { ...f }, 0.8);
    put(
      3,
      [-0.12 + 0.12 * f.squeeze, 0, 3.4],
      {
        ...fans.sign(T + 0.2, ""),
        behind: undefined,
        look: [0.5, 0.4],
        mood: "happy",
        fill: "#9a6cff",
      },
      0.82,
    );
    put(
      4,
      [0.76 - 0.12 * f.squeeze, 0, 3.4],
      {
        ...fans.sign(T + 0.2, ""),
        behind: undefined,
        look: [-0.5, 0.4],
        mood: "happy",
        fill: "#2ec4b6",
      },
      0.82,
    );
  }
  if (shot === 2) put(0, [1.05, 0, 5.4], fans.high(T + 0.4, 0.75), 0.62);
  others.forEach((actor, i) => actor.set(near[i] ? { ...near[i], camera } : { show: false }));

  /* 光、歌词 */
  const list = lightsAt(t, T, shot, mood);
  beams.draw(list);
  lyrics.group.visible = t >= LIGHT;
  lyrics.draw(t, camera);
  row.draw(T, camera, shot === 1 || shot === 2);
  litter.draw(T, shot === 3);
  // 对着镜头最亮的两盏，在镜片上拖出光斑
  const eye = camera.position,
    hot = list
      .map((l) => {
        const d = v
            .set(...l.to)
            .sub(new THREE.Vector3(...l.from))
            .normalize(),
          to = eye
            .clone()
            .sub(new THREE.Vector3(...l.from))
            .normalize();
        return { l, k: Math.max(0, d.dot(to)) ** 14 * l.power };
      })
      .toSorted((a, b) => b.k - a.k);
  for (const [i, name] of [
    [0, "A"],
    [1, "B"],
  ]) {
    const one = hot[i],
      f = engine.finish;
    if (!one) {
      f[`uSun${name}`].value.set(0, 0, 0, 0);
      continue;
    }
    const [x, y] = onScreen(one.l.from),
      inside = clamp(1.3 - Math.hypot((x - 540) / 540, (y - 960) / 960) * 0.8);
    f[`uSun${name}`].value.set(x, y, 0, Math.min(1.2, one.k) * inside);
    f[`uSunC${name}`].value.set(one.l.color);
  }
  engine.finish.uSoft.value = 1 - seg(t, 1.45, 1.8);
  engine.finish.uBloom.value =
    t < BUILD
      ? lerp(0.6, 0.12, seg(t, 0, 0.8)) // 开头和上一场的光一样亮
      : 0.24 + 0.2 * flash;

  /* 登记能挪的东西在哪，挪过就跟着挪 */
  const box = (points) =>
      boxOf(
        points.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p))),
        camera,
      ),
    p = singer.mesh.position,
    mark = (id, b) => {
      if (b) things[id].at(b);
      things[id].carry(groups[id], camera);
    };
  mark(
    "singer",
    box([
      [p.x - 0.4, p.y - 0.7, p.z],
      [p.x + 0.4, p.y + 0.4, p.z],
    ]),
  );
  mark(
    "dragon",
    shot === 1
      ? undefined
      : box([
          dragon.anchor("nose"),
          dragon.anchor("hornL"),
          dragon.anchor("hornR"),
          dragon.anchor("neck"),
        ]),
  );
  const fan = others[1].mesh.position;
  mark(
    "sign",
    near[1]
      ? box([
          [fan.x - 0.4, fan.y - 0.5, fan.z],
          [fan.x + 0.4, fan.y + 0.55, fan.z],
        ])
      : undefined,
  );
  mark(
    "lyrics",
    t >= LIGHT
      ? shot === 1 || shot === 3
        ? [60, 150, 900, 630]
        : [56, 180, 1000, 350]
      : undefined,
  );

  engine.render(scene, camera, seen(t));

  /* 软件界面 */
  const falling = Object.entries(DROPS).findLast(([, at]) => t >= at - 0.1)?.[0] ?? "deck",
    before = Object.keys(DROPS)[Math.max(0, Object.keys(DROPS).indexOf(falling) - 1)],
    move = seg(t, DROPS[falling] - 0.1, DROPS[falling], ease.outCubic),
    side = (name) =>
      name === "deck"
        ? [0.9, 0.9, 1.3]
        : name === "wall"
          ? [-0.8 + 1.6 * seg(t, DROPS.wall, DROPS.wall + 0.15), 2.6, -2.9]
          : name === "roof" || name === "lamps"
            ? [1.4, 4.4, 0]
            : LAND[name],
    // 鼓和话筒在龙的脸后面：绿点停在脸的左上边，不挡脸
    aim = (name) =>
      name === "drums"
        ? [500, 640]
        : name === "mic"
          ? [420, 560]
          : name === "boxR"
            ? [880, 480]
            : onScreen(side(name)),
    [ax, ay] = aim(before),
    [cx, cy] = aim(falling),
    land = [lerp(ax, cx, move) + 20, Math.max(170, lerp(ay, cy, move) - 40)],
    wished = seg(t, WISH[1], WISH[2] - 0.02, ease.inOutCubic),
    lampAt =
      shot === 0
        ? [
            lerp(880 + 30 * Math.sin(t * 5), 850, wished),
            lerp(760 + 30 * Math.cos(t * 4), 400, wished),
            t >= WISH[2] ? t - WISH[2] : 9,
          ]
        : [850, 700, 9];
  desk.draw(t, {
    spot: (line, n) => lyrics.spot(t, line, n),
    land,
    lamp: lampAt,
    carry: things.lyrics.css(),
  });
}
// 开场先把每一段各画一遍：着色器编好、贴图传好，放到那里就不会顿一下
dragon.set();
engine.compile(scene, camera);
for (const t of [0.9, 1.7, 2.9, 3.3, 5, 6.5, 8.5]) {
  draw(t);
  document.body.getBoundingClientRect(); // 排一遍版，要用的字体这时就去取
}
await document.fonts.ready;
draw(0);
frame(draw);
