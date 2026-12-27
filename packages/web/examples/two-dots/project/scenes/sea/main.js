// 第 2 场“第二句话”：说一句“来个人，骑上去，从海底，飞到太空！”，说到哪，哪就成真。
// 时间都是这一场的秒。先看下面的 T（每件事在哪一刻），改节奏就改它。
import { hit } from "../../code/beat.js";
import * as THREE from "three";
import { createBubble } from "../../code/bubble.js";
import { createDragon } from "../../code/dragon/dragon.js";
import { clamp, ease, keys, lerp, noise, quake, seg, smooth, spring } from "../../code/motion.js";
import { air, createRen, crouch, GLYPH, mix, proud, STAND } from "../../code/ren.js";
import { createSay } from "../../code/say.js";
import { movable } from "../../code/stage.js";
import { boxOf, frame, thing } from "../../code/things.js";
import { distanceAt, frameOf, swim } from "./path.js";
import { createActor, HUG, ride } from "./person.js";
import { moved, riding } from "./riding.js";
import { createWindow } from "../../code/screen/window.js"; // 上一场那块屏，接着漂
import { EYE } from "./whale.js";
import { createWorld } from "./world.js";

const LINE = "来个人，骑上去，从海底，飞到太空！";
const T = {
  plop: 0.42, // 菜单啪嗒一下，立着落地
  tip: 0.58, // 愣了一会儿，倒了
  box: 0.72, // 话框顶上来
  loose: 0.98, // 窗口掉下去
  hop: 1.2, // “来个人”：人从句子里跳出来
  land: 1.4,
  rise: 1.36, // 黑里慢慢升起来一只大眼睛
  turn: 1.6, // 慢慢回头
  blink: 1.82, // 一起眨眼，再愣一会儿
  duck: 2.06, // “骑上去”：龙低头
  bump: 2.17, // 顶上天
  lamp: 2.3, // 龙冲出来，灯慢慢亮
  seat: 2.72, // 落在脖子上
  flood: 2.74, // “从海底”：水灌进来
  under: 3.06, // 全淹了
  whale: 3.6, // 鲸的眼睛正好经过
  up: 3.6, // “飞到太空”：抬头
  sweep: 4.15, // 话框被卷走
  out: 6.366, // 破水：比 6.4 那一拍早两帧，落拍的时候水已经炸开
};
/** 每个字打出来的时刻，和人声对着。 */
const TYPED = [
  0.78, 0.86, 0.94, 1.1, 1.62, 1.72, 1.82, 1.95, 2.42, 2.52, 2.62, 2.75, 3.16, 3.25, 3.34, 3.43,
  3.52,
];

/* ---------- 龙走多远 ---------- */
const SURF = 36.4, // 水面多高
  NECK = distanceAt(SURF - 0.35); // 破水那一刻，脖根走到哪
const RUN = T.out - T.up,
  BASE = (T.up - T.seat) * 2 + 2 * RUN;
/** 出水以后每一刻窜多快：猛地一下，慢半秒，再快起来。先按 1/240 秒一格加好，再查表。 */
const RATE = [
  [6.366, 38],
  [6.44, 32],
  [6.55, 2.2],
  [6.93, 2.2],
  [7.06, 19],
  [7.2, 26],
];
const RISEN = [0];
for (let i = 1; i <= 240; i++) RISEN.push(RISEN[i - 1] + keys(T.out + (i - 0.5) / 240, RATE) / 240);
const risen = (t) => {
  const x = clamp((t - T.out) * 240, 0, 239.999),
    i = Math.floor(x);
  return lerp(RISEN[i], RISEN[i + 1], x - i);
};
/** 水用的慢动作时间。 */
const slow = (t) => risen(t) / 10;
const gone = (t) => {
  if (t <= T.up) return (t - T.seat) * 2;
  if (t >= T.out) return NECK + risen(t);
  return (T.up - T.seat) * 2 + 2 * (t - T.up) + (NECK - BASE) * ((t - T.up) / RUN) ** 2.3;
};
const speed = (t) => (gone(t + 0.002) - gone(t - 0.002)) / 0.004;

/* ---------- 东西 ---------- */
const canvas = document.getElementById("world"),
  dragon = await createDragon(),
  actor = createActor(),
  win = await createWindow(),
  loong = thing("dragon", "龙", { turn: false }),
  man = movable("person", "人"),
  pair = riding(loong, man.thing), // 骑上去以后，拖龙，人跟着；拖人，只动人
  world = createWorld(canvas, [dragon.group, pair.group, win.group, win.loose]),
  say = createSay(),
  bubble = createBubble(),
  ren = createRen();

const layer = (parent, style = "") => {
  const el = document.createElement("div");
  el.style.cssText = `position:absolute;left:0;top:0;width:1080px;height:1920px;pointer-events:none;${style}`;
  parent.append(el);
  return el;
};
const words = movable("words", "大字"),
  card = movable("bubble", "话框", { turn: false });
pair.onDragon.add(actor.group);
const all = layer(document.body);
words.el.append(say.el);
all.append(words.el);
const float = layer(all, "transform-origin:540px 1370px");
float.append(bubble.el);
card.el.append(float);
man.el.append(ren.el);
all.append(card.el, man.el);

const V = (a) => (Array.isArray(a) ? a : a.toArray());
const add = (a, b, k = 1) => V(a).map((x, i) => x + V(b)[i] * k);
const between = (a, b, k) => V(a).map((x, i) => lerp(x, V(b)[i], k));
/** 眨一下：在 at 闭上，前后各 half 秒。 */
const wink = (t, at, half = 0.07) => clamp(1.25 - Math.abs(t - at) / half);

/** 脸朝 look、背朝 top 的头，要转多少，头顶才朝着 want。 */
function level(look, top, want) {
  const z = new THREE.Vector3(...look).normalize(),
    y = new THREE.Vector3(...top).projectOnPlane(z).normalize(),
    to = new THREE.Vector3(...want).projectOnPlane(z).normalize();
  return Math.atan2(new THREE.Vector3().crossVectors(y, to).dot(z), y.dot(to));
}

/* ---------- 龙 ---------- */
const FACE = [0.756, 0, 0.655]; // 黑里升起来的时候脸朝哪
function dragonAt(t) {
  const s = gone(t),
    f = frameOf(s),
    phase = Math.min(t, T.out) * 3.4 + Math.max(0, t - T.up) ** 2 * 1.1 + slow(t) * 4;
  // 游起来以后
  const free = swim(
      s,
      phase,
      keys(t, [
        [2.6, 1],
        [4.4, 0.7],
        [4.9, 0.22],
        [6.3, 0.22],
        [6.6, 0.75],
      ]),
    ),
    head = add(f.at, f.ahead, 0.46),
    sway = 0.5 * Math.sin(phase * 0.6);
  let look = add(
    add(add(head, f.ahead, 3), f.side, sway * 0.5),
    [0, 0, 1],
    t < 4.4 ? 0.9 * (1 - seg(t, 3.7, 4.4, smooth)) : 0,
  );
  // 出水：脸冲着镜头吼，再抬头往上
  if (t >= T.out) {
    const rise = seg(t, 6.92, 7.2, smooth);
    look = add(
      add(head, f.ahead, lerp(0.05 - 0.75 * seg(t, 6.62, 6.78, smooth), 2.6, rise)),
      [
        keys(t, [
          [T.out, -1.1],
          [6.5, -0.75],
          [6.66, 0.5, smooth],
          [6.92, 0.62],
          [7.1, 0, smooth],
        ]),
        0,
        1,
      ],
      lerp(1.9, 0.5, rise),
    );
  }
  // 出水以后一边往上一边转半圈，最后肚皮朝着镜头，和下一场接上
  const twist = -1.72 * seg(t, 6.93, 7.2, ease.inOutQuad),
    up = (u) => {
      const g = frameOf(s - u * 14);
      return g.up.applyAxisAngle(g.ahead, twist).toArray();
    };
  const roll =
    t >= T.out
      ? level(
          look.map((x, i) => x - head[i]),
          up(0),
          [0, 1 - seg(t, 6.95, 7.12), -seg(t, 6.95, 7.12)],
        )
      : 0.06 * sway;
  // 最后身子往右下甩，和下一场的弯一样
  const lash = seg(t, 6.9, 7.2, smooth),
    spine = lash
      ? (u) => add(free(u), [1, 0, 0], 0.24 * lash * Math.max(0, u * 14 - 0.6) ** 1.35)
      : free;
  const pose = { spine, up, head: { at: head, look, roll }, phase, s };
  if (t >= T.seat) return pose;
  // 黑里：从话框后面升起来，低一下头，往上一拱
  const y = keys(t, [
      [T.rise, -1.35],
      [T.turn + 0.12, 0, ease.outCubic],
      [T.duck, 0],
      [T.bump - 0.02, -0.36, ease.outQuad],
      [T.bump + 0.09, 0.55, ease.outQuad],
      [T.seat, 0.1],
    ]),
    here = [0, y + 0.012 * Math.sin(t * 5), 0],
    neck = add(here, FACE, -0.46),
    hang = (u) => {
      const q = u * 7,
        a = 1 - Math.exp(-q);
      return add(add(neck, FACE, -0.9 * a), [0, -1, -0.35], q - a);
    },
    k = seg(t, T.bump + 0.05, T.seat - 0.02, ease.inOutCubic);
  return {
    ...pose,
    spine: (u) => between(hang(u), free(u), k),
    head: { at: between(here, head, k), look: between(add(here, FACE, 3), look, k), roll: 0 },
  };
}

/* ---------- 上一场留下的：窗口歪挂着，最后一张菜单飘下来 ---------- */
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
/** 上一场最后的镜头（eyes/main.js 的 eyeAt、seeAt、focalAt 在 8 秒的值），这里从它接着慢慢推近。那边改了，这里照着改。 */
const calm = (t) => ({
  eye: [
    0.03 + noise((t + 8) * 0.7, 21) * 0.05,
    0.32 + noise((t + 8) * 0.8, 22) * 0.05,
    lerp(5.2, 4.8, seg(t, 0, 1.3, ease.inOutQuad)),
  ],
  to: [0, 0.48, 0],
  focus: 1840,
});
function leftovers(t) {
  const on = t < T.rise - 0.03;
  win.group.visible = win.loose.visible = on;
  if (!on) return;
  // 窗口：接着上一场挨的那一尾巴往回荡（eyes/main.js 的 windowAt），0.98 秒“钉子”松了，往下掉
  const k = (1 - Math.exp(-(t + 0.16) * 3)) / 3,
    fall = Math.max(0, t - T.loose),
    slip = seg(t, T.loose - 0.16, T.loose, ease.inQuad),
    rock = 0.07 * Math.sin(t * 7) * smooth(t / 0.3);
  win.set(t + 8, {
    at: [
      0.7 * k - 0.6 * fall,
      0.16 + 0.2 * k - 0.05 * slip - 30 * fall * fall,
      -0.2 - 1.2 * k + 0.8 * fall,
    ],
    turn: [
      0.03 + 0.4 * k - 1.2 * fall,
      -0.12 - 1.5 * k - 1.2 * fall,
      0.06 - 1.5 * k + rock - 0.14 * slip - 2.2 * fall,
    ],
  });
  // 菜单：像树叶一样左右飘，越来越近；啪嗒，立着落地；愣一会儿，直挺挺倒下；再被话框拱飞
  const leaf = win.last,
    DEEP = 3,
    BOTTOM = 1530,
    tall = ((429 * 1.15) / 600) * (1840 / DEEP), // 它在画面上多高
    go = seg(t, 0, T.plop),
    sway = Math.sin(t * 11.5) * Math.sin(go * Math.PI) ** 0.6,
    flung = Math.max(0, t - T.box - 0.03),
    hop = 26 * Math.sin(seg(t, T.plop, T.plop + 0.1) * Math.PI),
    teeter =
      0.05 *
      Math.sin((t - T.plop) * 34) *
      seg(t, T.plop, T.plop + 0.03) *
      (1 - seg(t, T.tip - 0.06, T.tip)),
    down =
      seg(t, T.tip - 0.02, T.tip + 0.1, ease.inCubic) -
      0.13 * Math.sin(seg(t, T.tip + 0.1, T.tip + 0.2) * Math.PI),
    lie = -1.33 * down,
    from = leaf.position.clone(),
    spot = world.unproject(
      [
        540 + 170 * sway - 900 * flung,
        lerp(330, BOTTOM - (tall / 2) * Math.cos(lie), go < 1 ? go * 0.35 + 0.65 * go * go : 1) -
          70 * Math.abs(sway) -
          hop -
          2600 * flung +
          5200 * flung * flung,
      ],
      DEEP,
    ),
    near = ease.inOutQuad(clamp(go * 1.7)),
    turn = leaf.rotation;
  leaf.position.lerpVectors(from, spot, near);
  leaf.rotation.set(
    lerp(turn.x, -0.3 * (1 - go) - 0.25 * sway + lie - 7 * flung, near),
    lerp(turn.y, 0.5 * sway, near),
    lerp(turn.z, -0.4 * sway + teeter + 6 * flung, near),
  );
  leaf.material.uniforms.uBend.value = lerp(
    leaf.material.uniforms.uBend.value,
    0.35 * sway + 0.25 * Math.sin(seg(t, T.plop, T.plop + 0.12) * Math.PI),
    near,
  );
}

/* ---------- 镜头 ---------- */
const EYE_AT = [-0.005, 0.2, 0.234]; // 靠镜头那只眼睛
function cameraAt(t) {
  const s = gone(t),
    b = frameOf(s - 0.84).at.toArray(),
    shake = quake(t, T.bump, { amount: 0.05 }),
    hand = [noise(t * 0.6, 3) * 0.05, noise(t * 0.7, 5) * 0.05, 0];
  if (t >= T.out) {
    // 贴着水面，仰着看；最后和下一场的第一个镜头接上（sky/fly.js 的 camera）
    const f = frameOf(s),
      head = add(f.at, f.ahead, 0.46),
      q = quake(t, T.out, { amount: 0.34, decay: 6 }),
      k = seg(t, 6.93, 7.2, ease.inOutQuad),
      eye = [
        head[0] + lerp(-0.5, 0.6, k) + q[0],
        lerp(SURF + 0.95, head[1] - 4.2, k) + q[1],
        head[2] + lerp(4.3, 6.4, k),
      ];
    return {
      eye,
      to: add(head, [0, lerp(-0.35, -0.4, k), 0]),
      focus: lerp(1900, 1500, k),
      roll: lerp(2.5, -3, k) + q[2] * 8,
      place: [lerp(540, 610, k), lerp(830, 860, k)],
    };
  }
  if (t < T.rise - 0.03) return calm(t);
  const near = {
    eye: add(EYE_AT, [-0.05, -0.17, 1.5 - 0.1 * seg(t, T.rise, T.duck)]),
    to: add(EYE_AT, [-0.05, -0.17, 0]),
    up: [0, 1, 0],
    focus: 2770,
  };
  const sink = 1.1 * (1 - seg(t, T.bump + 0.3, T.under + 0.1, smooth));
  const beside = {
    eye: add(b, [
      0.5,
      0.25 + sink,
      keys(t, [
        [2.7, 5.9],
        [3.2, 7.2, smooth],
        [4, 9, smooth],
      ]),
    ]),
    to: add(b, [0.55, 0.2 + sink * 0.3, 0]),
    up: [0, 1, 0],
  };
  const low = { eye: add(b, [0.1, -2.1, 8.4]), to: add(b, [0, 1.15, 0]), up: [0, 1, 0] };
  const lag = keys(t, [
      [4.6, 3.6],
      [5.9, 3.3, smooth],
      [6.4, 5.4, ease.inQuad],
    ]),
    back = frameOf(s - 0.84 - lag),
    front = frameOf(s + 1.6),
    chase = {
      eye: add(back.at, back.up, 1.55),
      to: add(front.at, front.up, 0.25),
      up: frameOf(s - 1).up.toArray(),
    };
  const join = (a, c, k) => ({
    eye: between(a.eye, c.eye, k),
    to: between(a.to, c.to, k),
    up: between(a.up, c.up, k),
    focus: lerp(a.focus ?? 2059, c.focus ?? 2059, k),
  });
  let cam = join(near, beside, seg(t, T.bump, T.seat, ease.inOutCubic));
  cam = join(cam, low, seg(t, 3.75, 4.45, ease.inOutCubic));
  cam = join(cam, chase, seg(t, 4.5, 5.35, ease.inOutCubic));
  const rattle = 0.09 * seg(t, 5, 6.4) ** 2;
  cam.eye = add(add(cam.eye, hand, seg(t, 2.2, 2.7)), [
    shake[0] + rattle * noise(t * 17, 8),
    shake[1] + rattle * noise(t * 19, 9),
    0,
  ]);
  cam.roll = 5 * Math.sin(seg(t, 4.4, 5.6) * Math.PI);
  return cam;
}

/* ---------- 人在画面上的那一段：从句子里跳出来，站在话框上 ---------- */
const FRONT = 0.4; // 骑着的时候，人比脖子正中靠前多少
const SPOT = 372; // 站在话框上的哪里（左右）
const HIGH = 430; // 站着多高
const LEG = {
  ...STAND,
  hip: [40, 600],
  top: [-40, 860],
  fl: [-330, 0],
  fr: [640, 330],
  br: 0.6,
  flatr: 0,
};

const dim = (k) => `rgb(${[60, 74, 146].map((v) => Math.round(v * lerp(0.1, 1, k))).join(",")})`;

frame((t) => {
  /* 界面：大字、话框 */
  const thud = quake(t, T.tip + 0.1, { amount: 9, decay: 12 });
  all.style.transform =
    t < T.seat ? `translate(${thud[0].toFixed(2)}px,${thud[1].toFixed(2)}px)` : "";
  say.draw(t, [{ at: -0.05, until: T.loose, text: String(aq.param("gone")), size: 168, y: -30 }]);
  words.at(t < T.loose ? [60, 190, 900, 400] : undefined);

  const wet = seg(t, T.flood + 0.1, T.under, smooth),
    swept = seg(t, T.sweep, T.sweep + 0.32, ease.inQuad);
  float.style.transform = `translate(${(-160 * swept).toFixed(1)}px,${(wet * (12 * Math.sin(t * 4.1) - 10) + 900 * swept + 16 * hit(t, T.land, 9) - 34 * hit(t, T.bump, 9)).toFixed(1)}px) rotate(${(wet * 1.4 * Math.sin(t * 3.1) - 24 * swept).toFixed(2)}deg)`;
  bubble.draw(t, [
    {
      at: T.box,
      until: T.sweep + 0.34,
      text: LINE,
      type: TYPED,
      send: 3.62,
      done: [
        ["来个人", T.hop],
        ["骑上去", 2.0],
        ["从海底", 2.8],
        ["飞到太空", 3.6],
      ],
    },
  ]);

  card.at(t > T.box && t < T.sweep + 0.3 ? [74, 1240, 1006, 1490] : undefined);

  /* 三维：镜头、窗口、龙 */
  const cam = cameraAt(t);
  world.look(cam);
  leftovers(t);
  const d = dragonAt(t),
    w = slow(t),
    v = speed(t),
    mode = t < T.flood ? "void" : t < T.under ? "flood" : t < T.out ? "sea" : "air";
  const dark = mode === "void",
    aloft = mode === "air";
  const lamp = seg(t, T.lamp, T.lamp + 0.4, smooth); // 整场只亮这一次：先只看得见眼睛，冲出来的时候慢慢亮，以后不再暗
  dragon.light(
    dark
      ? {
          key: [-3, 5, 7],
          keyColor: "#fff1da",
          keyPower: lerp(0.02, 1.05, lamp),
          rim: "#c8e98c",
          rimPower: lerp(0.06, 1.3, lamp),
          sky: dim(lamp),
          ground: "#0c1a24",
          fog: "#050608",
          fogFrom: 900,
          fogTo: 999,
        }
      : aloft
        ? {
            key: [-3, 2.2, 4],
            keyColor: "#ffe9c8",
            keyPower: 1.05,
            rim: "#ffdf8a",
            rimPower: 1.8,
            sky: "#7a78c8",
            ground: "#b8604a",
            fog: "#000",
            fogFrom: 900,
            fogTo: 999,
          }
        : {
            key: [1, 6, 2.6],
            keyColor: "#c9fff0",
            keyPower: 1.1,
            rim: "#c8e98c",
            rimPower: 1.25,
            sky: "#3fb0b8",
            ground: "#0c3a5c",
            fog: "#000",
            fogFrom: 900,
            fogTo: 999,
          },
  );
  const stare = [seg(t, 1.5, 1.7, smooth) * -0.55, -0.55 * seg(t, 1.45, 1.6, smooth)];
  dragon.group.visible = t >= T.rise - 0.03;
  // 先回到没拖过的样子，量出来的位置才准
  dragon.group.matrix.identity();
  dragon.group.updateMatrixWorld(true);
  dragon.set({
    ...d,
    length: 14,
    jaw: aloft
      ? keys(t, [
          [6.366, 0.5],
          [6.47, 1, ease.outCubic],
          [6.62, 1],
          [6.76, 0.42, smooth],
          [6.95, 0.38],
          [7.2, 0.2, smooth],
        ])
      : 0.05 + 0.1 * hit(t, T.bump, 9),
    eyes: {
      left: 1,
      right: 1,
      look: t < T.bump ? stare : [0, 0.1],
      blink: Math.max(wink(t, T.blink), wink(t, 3.4), wink(t, 4.9)),
      mood:
        t < T.duck
          ? "wide"
          : t < T.bump + 0.3
            ? "happy"
            : t > 4.8 && t < T.out
              ? "fierce"
              : aloft
                ? t < 6.98
                  ? "wide"
                  : "happy"
                : "plain",
      glow: 0.5 * (1 - lamp) * (dark ? 1 : 0),
    },
    mane: 1 + clamp(v / 20),
    legs: d.phase,
    t,
  });
  const riderOn = t >= T.bump,
    neck = frameOf(d.s - 0.4).at;
  if (dragon.group.visible)
    loong.at(
      boxOf(
        [
          dragon.anchor("nose"),
          dragon.anchor("hornL"),
          dragon.anchor("hornR"),
          dragon.anchor("neck"),
        ],
        world.camera,
      ) ?? [0, 0, 1, 1],
    );

  /* 人：先是字，跳到话框上；被顶飞以后进到三维里 */
  const letter = bubble.letter(2),
    out = letter && t >= 1.0;
  if (out) {
    // 句子里留一个人形的洞
    letter.style.color = "#0a0a0a";
    letter.style.webkitTextStroke = t < T.hop ? "2px #5a5a5a" : "2.5px #c8e98c";
  } else if (letter) letter.style.webkitTextStroke = "";
  const screen = (at) => {
    if (at >= T.bump)
      return { x: SPOT, y: 1254, h: HIGH, pose: { ...STAND, top: [70, 900] }, rot: 0 };
    const cardBox = bubble.card.getBoundingClientRect(),
      box = letter.getBoundingClientRect(),
      home = [box.left + 30.2, box.top + 73.6],
      top = cardBox.top + 6;
    // 动一动 → 跨出一条腿 → 跳
    const go = seg(at, T.hop - 0.02, T.land),
      stride = seg(at, 1.08, T.hop - 0.03, ease.outCubic),
      dip = seg(at, T.hop - 0.06, T.hop - 0.01) * (1 - seg(at, T.hop - 0.01, T.hop + 0.05)),
      size = lerp(lerp(58.8, 96, stride), HIGH, ease.outQuad(go)),
      x = lerp(home[0], SPOT, go),
      y = lerp(home[1], top, go) - 400 * 4 * go * (1 - go) * (0.55 + 0.45 * go);
    let pose = mix(GLYPH, LEG, stride);
    pose = mix(pose, crouch(0.8), dip);
    pose = mix(pose, air(0.5, 1), seg(at, T.hop - 0.01, T.hop + 0.08));
    const down = seg(at, T.land - 0.03, T.land + 0.03),
      squat = down * (1 - spring(at - T.land - 0.03, { freq: 4.2, damping: 0.5 }));
    pose = mix(pose, mix(STAND, crouch(1), clamp(squat, -0.2, 1)), down);
    pose = mix(
      pose,
      proud(1),
      seg(at, 1.45, 1.53, smooth) * (1 - seg(at, T.turn, T.turn + 0.1, smooth)),
    );
    const lean = seg(at, T.duck, T.bump - 0.02, ease.outQuad);
    pose = {
      ...pose,
      top: [pose.top[0] + 70 * lean + 40 * seg(at, T.turn, 1.75, smooth), pose.top[1] - 40 * lean],
    };
    const wiggle =
      at < T.hop ? 9 * Math.sin((at - 1) * 60) * Math.sin(seg(at, 1.0, 1.12) * Math.PI) : 0;
    return { x, y, h: size, pose, rot: wiggle - 16 * Math.sin(go * Math.PI * 2) };
  };
  ren.set({ show: false });
  if (out && !riderOn) {
    const p = screen(t),
      back = seg(t, T.turn, 1.75, ease.inOutCubic); // 回头：眼睛先滑过去，看着身后右上方那只大眼
    ren.set({
      ...p,
      show: true,
      look:
        t < T.land
          ? [Math.sin((t - 1) * 40) * 0.8 * (t < T.hop ? 1 : 0), 0]
          : [back * 1.25, back * 0.75 - 0.9 * seg(t, T.duck + 0.02, T.bump, smooth)],
      blink: Math.max(
        1 - seg(t, 1.02, 1.07),
        wink(t, T.blink),
        t > T.land - 0.05 && t < T.land + 0.05 ? 1 : 0,
      ),
      mood: t > 1.46 && t < T.turn ? "happy" : t > T.blink + 0.06 ? "wide" : "plain",
    });
    man.at(ren.box());
  }
  actor.group.visible = riderOn;
  if (riderOn) {
    const cameraDir = world.camera.position.clone(),
      seat = dragon.anchor("seat"),
      m = dragon.seat().elements,
      up = [m[4], m[5], m[6]],
      ahead = [m[0], m[1], m[2]],
      toward = cameraDir.sub(seat).normalize(),
      hug = aloft ? seg(t, 6.88, 7.04, smooth) : 0, // 最后趴下抱住
      at0 = seat.clone().addScaledVector(toward, 0.1); // 骑在脖子上的那一点
    const depth = world.depthOf(at0),
      px = cam.focus / depth,
      a = world.project(at0),
      b = world.project(at0.clone().add({ x: up[0] * 0.2, y: up[1] * 0.2, z: up[2] * 0.2 })),
      c = world.project(
        at0.clone().add({ x: -ahead[0] * 0.2, y: -ahead[1] * 0.2, z: -ahead[2] * 0.2 }),
      );
    const [ux, uy] = [b[0] - a[0], b[1] - a[1]],
      lu = Math.hypot(ux, uy) || 1,
      seen = clamp((((c[0] - a[0]) * -uy + (c[1] - a[1]) * ux) / lu / (0.2 * px)) * 1.5, -1, 1), // 尾巴在它的哪一边
      side = aloft ? -Math.max(0.4, Math.abs(seen)) : seen, // 出水以后一直朝左，和下一场接上
      upright = (Math.atan2(ux, -uy) * 180) / Math.PI;
    // 从话框上飞到脖子上：在画面里走一条抛物线，同时从近处退到龙那么远
    const k = seg(t, T.bump, T.seat),
      from = screen(T.bump),
      flying = 1 - k,
      land = spring(t - T.seat, { freq: 3.6, damping: 0.42 }),
      tall = 0.9;
    const near = smooth(seg(k, 0.55, 1)); // 镜头还在往后拉，脖子在画面外面，先朝画面里的一点飞，快到了再对准
    const spot = [
        lerp(from.x, lerp(640, a[0], near), k),
        lerp(from.y, lerp(1000, a[1], near), k) - 520 * 4 * k * (1 - k) * (1 - 0.25 * k),
      ],
      deep = lerp(0.62, depth, ease.inQuad(k)),
      high = lerp(from.h, tall * px, k) / (cam.focus / deep);
    const lean = 90 * noise(t * 1.4, 21),
      sit = ride(side * 0.18, lean),
      squash = t > T.seat ? 1 - land : 0,
      hold = seg(t, 2.95, 3.15, ease.outBack) * (1 - seg(t, 6.6, 6.66)), // 憋气，出了水才吐
      fuller = 0.62 + 0.38 * seg(t, 4.2, 6.2);
    let pose =
      k < 1
        ? mix(mix(from.pose, air(0.5, 1), seg(k, 0, 0.12)), sit, seg(k, 0.72, 0.98, smooth))
        : { ...sit, top: [sit.top[0], sit.top[1] - 110 * squash] };
    // 最后趴下，死死抱住
    if (aloft) pose = mix(pose, HUG, hug);
    actor.set({
      // 腿要搭在脖子外面，才看得出是个“人”：整张往镜头这边挪一点
      at:
        k < 1
          ? world.unproject(spot, deep).toArray()
          : at0
              .clone()
              .addScaledVector(toward, FRONT * (1 - hug))
              .toArray(),
      h: k < 1 ? high : tall,
      rot: k < 1 ? lerp(0, upright + 720, ease.inOutQuad(k)) : upright + 4 * Math.sin(t * 3),
      pose,
      look: k < 1 ? [0, 0] : [side * lerp(0.3, 1.8, hug), t > 3.45 && t < 3.9 ? 0.9 : 0.1],
      blink: Math.max(wink(t, 2.95), wink(t, 4.3), wink(t, 5.2)),
      mood:
        k < 1
          ? flying > 0.1
            ? "dizzy"
            : "wide"
          : t < 2.95
            ? "happy"
            : t > 3.45 && t < 3.95
              ? "wide"
              : t > 6.6 && t < 6.86
                ? "shut"
                : t > 5.3
                  ? "wide"
                  : "plain",
      puff: hold * fuller + 0.35 * seg(t, 6.44, 6.58) * (t < 6.6 ? 1 : 0),
      spout: t >= 6.6 ? (t - 6.6) / 0.42 : -1, // “噗”
      camera: world.camera,
      bright: dark ? 1.3 : aloft ? 1.18 : 1.25,
    });
  }

  if (riderOn) {
    // 坐到龙上以后也能拖：框是头和两条腿那一块
    const [x, y] = world.project(actor.group.position),
      px = (cam.focus / world.depthOf(actor.group.position)) * actor.tall,
      turn = (actor.rot * Math.PI) / 180,
      [cx, cy] = [x + 0.12 * px * Math.sin(turn), y - 0.12 * px * Math.cos(turn)];
    pair.at(
      [cx - 0.5 * px, cy - 0.5 * px, cx + 0.5 * px, cy + 0.5 * px],
      seg(t, T.bump, T.seat, smooth),
    );
    pair.carry(world.camera);
  }

  /* 鲸：从右往左慢慢过去，眼睛一直看着人 */
  const wx = frameOf(gone(T.whale) - 0.84).at.x - 0.5 - 3.3 * (t - T.whale) - EYE[0];
  world.set("whale", [wx, 2.9 + 0.2 * Math.sin(t * 0.9), -14.2]);
  world.set("lid", 0.12 + 0.88 * smooth(clamp(1.3 - Math.abs(t - 3.72) / 0.13)));
  world.set("stare", [clamp((neck.x - wx - EYE[0]) * 0.35, -1, 1), -0.9]);

  /* 人嘴里冒的泡：一串，冒出来以后自己往上走 */
  const aA = world.mouth.geometry.attributes.aA,
    aB = world.mouth.geometry.attributes.aB;
  for (let i = 0; i < 48; i++) {
    const born = 3.05 + i * 0.045 + (i % 7 < 3 ? 0 : 0.1),
      age = t - born,
      f = frameOf(gone(born) - 0.95),
      size = (0.02 + 0.055 * Math.abs(noise(i * 1.7, 3))) * clamp(age / 0.1);
    let at = V3(
        f.at.x + f.up.x * 0.75 - f.ahead.x * 0.15 + 0.1 * Math.sin(age * 7 + i) - age * 0.3,
        f.at.y + f.up.y * 0.75 + age * (1.1 + 0.6 * Math.abs(noise(i * 2.3, 8))),
        f.at.z + 0.22 + 0.1 * noise(i * 3.1, 4),
      ),
      big = age > 0 && t < 6.3 ? size : 0;
    if (big && pair.moved()) {
      // 龙或者人被拖开了，泡也从新地方冒
      at = world.unproject(pair.point(world.project(at)), world.depthOf(at));
      big *= pair.size();
    }
    aA.setXYZW(i, at.x, at.y, at.z, big);
    aB.setX(i, clamp(age / 0.05) * clamp(2.2 - age));
  }
  aA.needsUpdate = aB.needsUpdate = true;

  const ax = frameOf(gone(t) + 1).at,
    vortex = seg(t, 4.0, 5.2, smooth),
    head = moved(loong, world.project(dragon.anchor("neck"))),
    go = frameOf(d.s).ahead.multiplyScalar(-v * seg(t, 3.4, 4.2));
  const flash = keys(t, [
    [6.35, 0],
    [6.366, 0.4],
    [6.383, 0],
  ]);
  loong.carry(dragon.group, world.camera); // 龙身上的位置都量完了，才照拖的挪
  world.draw({
    mode,
    t,
    surf: SURF,
    rise: aloft ? 1 : seg(d.s, 6, NECK, smooth),
    axis: [ax.x, ax.z],
    open:
      (keys(t, [
        [4.2, 90],
        [5.2, 170],
        [5.9, 380, ease.inQuad],
        [6.36, 1300, ease.inQuad],
      ]) /
        2059) *
      Math.max(SURF - cam.eye[1], 0.5), // 水面那块光有多大：在画面上从一小块长到满屏
    s: d.s,
    v,
    spin: 1.6 * t + 1.9 * Math.max(0, t - 3.9) ** 2,
    turn: 1.6 + 3.8 * Math.max(0, t - 3.9),
    vortex,
    go: go.toArray(),
    w,
    h: 5.6 * (1 - Math.exp(-w * 11)) + 0.62 * Math.max(0, risen(t) - risen(6.93)),
    ceil: seg(t, 6.5, 7.15, smooth),
    halo: [
      noise((t + 8) * 0.7, 21) * 0.05,
      noise((t + 8) * 0.8, 22) * 0.05,
      seg(t, T.rise - 0.1, T.rise + 0.2, smooth),
    ],
    plain: 1 - seg(t, T.flood, T.under),
    flood: seg(t, T.flood, T.under, ease.inOutQuad),
    rush: [
      head[0] / 1080,
      1 - head[1] / 1920,
      aloft
        ? 0.05 * seg(t, 6.95, 7.2)
        : 0.13 * seg(t, 4.9, 6.4) ** 2 + 0.06 * Math.sin(seg(t, T.bump, T.seat) * Math.PI),
    ],
    head: [clamp(head[0] / 1080, 0.2, 0.8), clamp(1 - head[1] / 1920, 0.2, 0.8)],
    show: seg(t, 6.46, 6.58, ease.outBack),
    flash: [0.75, 1, 0.9, flash],
  });
});
