// 第 1 场《画龙点睛》，8 秒。你说“画一条龙”，AI 一秒多画完，少了眼珠；你点两下，它活了，一嗓子吼开界面，从屏幕里冲出来。
// 先后都在 times.js 里；字在属性面板里改。
// 界面是网页（page.js、chat.js），龙和箭头画在最上面那张透明的画布上（screen.js、hud.js）；4.3 秒起界面换成三维里的一块屏（window.js）。
import { AdditiveBlending, Vector3 } from "three";
import { createDragon } from "../../code/dragon/dragon.js";
import { clamp, ease, keys, lerp, noise, quake, seg, smooth, spring } from "../../code/motion.js";
import { frame, thing } from "../../code/things.js";
import {
  burst,
  flare,
  ink,
  LIME,
  loadFont,
  puffs,
  ring,
  WHITE,
  words,
  wordsBox,
} from "../../code/screen/hud.js";
import { arrow, arrowBox } from "./arrow.js";
import { createPage } from "./page.js";
import { at, AWAY, createPath, flow, glide } from "../../code/screen/path.js";
import { createScreen } from "../../code/screen/screen.js";
import { T } from "../../code/screen/times.js";
import { createTrail } from "./trail.js";
import { createWindow, hole, windowAt } from "../../code/screen/window.js";

const LONG = 14; // 龙多长
const text = {
  where: aq.param("where"),
  short: aq.param("short"),
  ai: aq.param("ai"),
  you: aq.param("you"),
  brand: aq.param("brand"),
  what: aq.param("what"),
};
const screen = createScreen(document.getElementById("sky")),
  { scene, pixel } = screen,
  trail = createTrail();
/** 谁先做好，谁的着色器就先交给显卡去编译，不等别人：几个一起编，打开得快。 */
const compile = (group) => screen.renderer.compile(group, screen.camera, scene);
compile(trail.mesh);
const [page, dragon, win] = await Promise.all([
  createPage(T),
  createDragon().then((made) => (compile(made.group), made)),
  createWindow().then((made) => (compile(made.group), compile(made.loose), made)),
  loadFont(Object.values(text).join("")),
]);
scene.add(dragon.group, trail.mesh, win.group, win.loose);

/* ---- 龙走的路。at(像素, 像素, 深浅) 是正对屏幕看时的位置，深浅 3.3 就贴到镜头上了 ---- */
const BUTTON = [727, 1257]; // 发送按钮最后停的地方
const path = createPath([
  at(...BUTTON, 0.1), // 0
  at(1050, 960, 1.5), // 擦着镜头冲上去
  at(800, 290, 0.2),
  at(300, 250, -3),
  at(90, 640, -6),
  at(560, 900, -5), // 5
  at(980, 560, -1.5),
  at(620, 215, 0.3),
  at(110, 430, 1.15), // 又掠到镜头前面，大得吓人
  at(270, 900, 0.2),
  at(760, 980, -2.4), // 10
  at(960, 600, -5.5),
  at(620, 260, -9),
  at(300, 480, -9.5),
  at(390, 820, -6.5),
  at(800, 740, -4), // 15 收笔：往右一甩
  at(700, 560, -1.6),
  at(540, 610, 0.4), // 17 脸怼在镜头前，脖根在这里
  [0, 0.16, 1.3], // 18 吼
  [0.42, 0.08, 2.1],
  [1.12, 0.05, 3.5], // 20 从镜头右边擦过去，留出左边看窗口，别糊满整屏
  [1.2, 0.5, 5],
  [0, 1.25, 6.4], // 从头顶上绕到镜头后面
  [-1.35, 1.1, 4.9],
  [-0.66, 0.42, 3.0], // 从左边绕回来，扭头看你一眼
  [-1.3, 0.15, 1.1], // 25
  [-1.25, 0.6, -1.1], // 钻到窗口后面
  [0.5, 0.95, -1.7],
  [1.42, 0.42, -0.5],
  [1.0, -0.3, 1.3],
  [0.08, -0.26, 2.05], // 30 正对你，得意
  [-0.02, 0.0, 3.2], // 从观众脸前窜出去
  [0.62, 0.52, 4.8],
  [1.7, 1.5, 7.4],
  [4.4, 4, 13],
  [10, 9, 23], // 35
]);
const S = path.mark,
  BORN = S[3]; // 龙尾巴尖落在这里，前面那一截只是线
/** 笔尖（后来是脖根）走了多远。 */
const tip = (t) => {
  if (t < T.face) return go(t);
  if (t < T.roar) return S[17] + 0.42 * Math.exp(-(t - T.face) * 8) * Math.sin((t - T.face) * 15);
  return out(t);
};
const go = glide([
    [T.send, S[0], 30],
    [0.58, S[3]],
    [0.8, S[7]],
    [1.0, S[10]],
    [1.24, S[14]],
    [T.face, S[17], 24],
  ]),
  out = glide([
    [T.roar, S[17]],
    [4.52, S[18] - 0.05],
    [4.76, S[18]],
    [4.9, S[20] - 0.3],
    [5.14, S[22]],
    [5.42, S[24] - 0.7],
    [5.66, S[25] - 0.5],
    [5.94, S[27] - 0.4],
    [6.3, S[29] + 0.1],
    [6.56, S[30] - 0.04],
    [7.52, S[30]],
    [8, S[30] + 18, 60],
  ]);

/** 看着谁：0 是路的前面，1 是镜头这边。绕回来的时候（5.5 秒）扭头瞥你一眼。 */
const facing = (t) =>
  t < 4.65
    ? seg(t, 1.36, 1.56, smooth)
    : t < 5.2
      ? 1 - seg(t, 4.76, 4.9, smooth)
      : t < 6
        ? 0.92 * seg(t, 5.3, 5.46, smooth) * (1 - seg(t, 5.68, 5.86, smooth))
        : seg(t, 6.12, 6.42, smooth) * (1 - seg(t, 7.52, 7.68, smooth));

/** 宣言的两下重音：0 到 1，砸下去马上收。 */
const beat = (t) =>
  t < T.ai
    ? 0
    : Math.exp(-(t - T.ai) * 6) * 0.7 * (t < T.you ? 1 : 0) +
      (t < T.you ? 0 : Math.exp(-(t - T.you) * 6));
/** 大脸那一段：脑袋离开原位多少 [x, y, z]，和它看着的点。 */
const nudge = (t) => {
  if (t > 6)
    return [0, -0.05 * beat(t) + 0.02 * Math.sin((t - 6.4) * 4) * seg(t, 6.4, 6.8), 0.3 * beat(t)];
  if (t < T.face || t > 4.9) return [0, 0, 0];
  const sniff = noise(t * 17, 4) * 0.018 * smooth(seg(t, 1.8, 1.95)) * (1 - seg(t, 2.3, 2.36)),
    [x, y, z] = keys(t, [
      [1.74, [0, 0, 0]],
      [1.98, [-0.1, -0.07, 0.06], ease.inOutCubic],
      [2.1, [-0.11, -0.03, 0.08]],
      [2.28, [-0.12, -0.02, 0.04], ease.inOutCubic],
      [T.bump, [0.07, 0.01, 0.12], ease.inCubic],
      [2.44, [0.05, 0.01, 0.08]],
      [2.54, [-0.1, 0.08, -0.24], ease.outCubic],
      [2.9, [0, 0, 0], ease.inOutCubic],
      [4.18, [0, 0, 0]],
      [T.roar - 0.02, [0, 0.05, -0.3], ease.inOutCubic],
      [T.roar + 0.1, [0, 0, 0], ease.outCubic],
    ]),
    tap = (when) => (t < when ? 0 : Math.exp(-(t - when) * 9) * Math.sin((t - when) * 26)),
    dip = tap(T.left) + tap(T.right),
    alive = 0.012 * noise(t * 1.3, 8);
  return [x + sniff, y - 0.055 * dip + Math.abs(sniff) * 1.5 + alive, z - 0.09 * dip];
};
const lookAt = (t) => {
  if (t > 5) return [0.05, 0.3, 7];
  const [x, y] = keys(t, [
    [1.74, [0, 0]],
    [1.96, [-1.5, -0.6], ease.inOutCubic],
    [2.1, [-1.35, -0.3]],
    [2.3, [2.0, -0.3], ease.inOutCubic],
    [2.44, [1.9, 0]],
    [2.56, [-0.5, 0.7], ease.outCubic],
    [2.72, [0.35, 0.1], ease.inOutCubic],
    [2.95, [0, 0], ease.inOutCubic],
    [T.stare, [0, 0]],
    [T.roar + 0.08, [0, 0.12], ease.inOutCubic],
  ]);
  return [x, y - 0.12, AWAY + 0.5];
};
const tilt = (t) =>
  t < 5
    ? 0.2 * Math.sin((t - T.bump) * 19) * (t > T.bump ? Math.exp(-(t - T.bump) * 5) : 0) +
      keys(t, [
        [1.7, 0],
        [1.98, 0.16],
        [2.28, -0.12],
        [2.4, 0],
        [3.24, 0],
        [3.4, 0.13, ease.outCubic],
        [3.62, 0.1],
        [3.8, 0, ease.outCubic],
      ])
    : 0.1 * Math.sin((t - 6.4) * 2.6) * seg(t, 6.4, 6.8);

const eyesOf = (t) => {
  const pop = (when) => clamp(spring(t - when - 0.03, { freq: 4.4, damping: 0.42 }), 0, 1.2),
    round = seg(t, 3.29, 3.5, ease.inOutQuad) * Math.PI * 2,
    // 左眼先滴溜溜转一圈，再瞟旁边那只空的；右眼来了，两只一起发懵，乱看；眨一下，认出你了，瞳仁放大
    look = keys(t, [
      [3.5, [0, 0]],
      [3.55, [0.95, -0.05], ease.outCubic],
      [3.7, [0.95, -0.05]],
      [3.76, [-0.7, 0.45], ease.outCubic],
      [3.83, [-0.7, 0.45]],
      [3.9, [0.45, -0.35], ease.outCubic],
      [3.94, [0.45, -0.35]],
      [3.99, [0, 0], ease.outCubic],
      [7.48, [0, 0]],
      [7.54, [0.95, 0.05], ease.outCubic],
    ]),
    know = clamp(spring(t - 3.98, { freq: 3, damping: 0.5 }), 0, 1.3) * 0.18,
    shut = (when, wide = 0.055) => Math.max(0, 1 - Math.abs(t - when) / wide),
    decay = (when, k) => (t < when ? 0 : Math.exp(-(t - when) * k));
  return {
    left: t < T.left ? 0 : Math.min(1.2, pop(T.left) + know),
    right: t < T.right ? 0 : Math.min(1.2, pop(T.right) + know), // 满着是 1.2：又大又亮
    look: [look[0] + Math.sin(round) * 0.85, look[1] + (1 - Math.cos(round)) * 0.42],
    blink: Math.max(shut(3.96), shut(4.22, 0.05), shut(6.86)),
    mood:
      t >= T.bump && t < 2.78
        ? "dizzy"
        : t < 4.22
          ? "plain"
          : t < 6
            ? "fierce"
            : t >= 7.17
              ? "wide"
              : "plain",
    glow: Math.max(
      0.5 * decay(T.left, 6) * (t < T.right ? 1 : 0),
      0.5 * decay(T.right, 6),
      t > 4.22 && t < 6 ? 0.3 * seg(t, 4.24, 4.4) : 0,
      0.2 * decay(T.ai, 4),
      0.2 * decay(T.you, 5),
    ),
  };
};
const mouth = (t) =>
  keys(t, [
    [1.56, 0.1],
    [1.64, 0.22],
    [1.8, 0],
    [2.4, 0],
    [2.44, 0.42, ease.outCubic],
    [2.75, 0.16],
    [2.95, 0.02],
    [4.3, 0],
    [4.39, 0.12],
    [4.5, 1, ease.outBack],
    [4.78, 0.96],
    [5, 0.55],
    [5.6, 0.2],
    [6.4, 0.12],
    [6.6, 0.3],
    [7.18, 0.12],
    [7.24, 0.34, ease.outCubic],
    [7.5, 0.26],
    [7.57, 0.46, ease.outCubic],
    [7.75, 0.7],
  ]) + (t > 4.45 && t < 4.8 ? 0.05 * Math.sin(t * 160) : 0);

/* ---- 镜头 ---- */
const HOME = [0, 0, AWAY];
// 冲出来时先往左让，再贴到它身子边上，顺着往后退到屏幕外面
const eyeAt = (t) =>
    flow(t, [
      [4.76, HOME],
      [4.86, [-0.52, 0.03, 3.4]],
      [5.08, [0.22, 0.04, 3.7]],
      [5.4, [0.06, 0.24, 4.9]],
      [5.8, [0, 0.3, 5.55]],
      [6.6, [0, 0.3, 5.5]],
      [8, [0.03, 0.32, 5.2]],
    ]),
  seeAt = (t) =>
    flow(t, [
      [4.76, [0, 0, 0]],
      [5.05, [0.12, 0.02, 0]],
      [5.4, [0, 0.3, 0]],
      [6.1, [0, 0.46, 0]],
      [8, [0, 0.48, 0]],
    ]),
  focalAt = (t) =>
    keys(t, [
      [4.76, 2000],
      [5, 1300, ease.inOutCubic],
      [5.3, 1300],
      [6.1, 1800, ease.inOutCubic],
      [7.6, 1840, ease.linear],
    ]);
/* ---- 你的箭头 ---- */
const START = 1.5; // 第一帧里的大小
const cursor = (t, button, eyes) => {
  const wait = [866, 1236 + 6 * noise(t * 1.2, 3)],
    leave = [700, 1350];
  let pos = button;
  pos = mixTo(pos, wait, seg(t, 0.52, 0.86, ease.inOutCubic));
  // 被它撞的那一下吓得一缩
  const jump =
    t > T.bump
      ? Math.exp(-(t - T.bump) * 7) * Math.sin(Math.min(1, (t - T.bump) * 9) * Math.PI)
      : 0;
  pos = [pos[0] - 60 * jump, pos[1] + 90 * jump];
  const lifted = (eye, when) => [
    eye[0],
    eye[1] - 74 * Math.sin(seg(t, when - 0.24, when, ease.inOutCubic) * Math.PI),
  ];
  pos = mixTo(pos, lifted(eyes[0], T.left), seg(t, 2.76, T.left - 0.06, ease.inOutCubic), 0.12);
  // 点完马上让开，不挡着那只刚活过来的眼睛；在另一只下面等一下，再点
  pos = mixTo(
    pos,
    [eyes[1][0] + 90, eyes[1][1] + 210],
    seg(t, T.left + 0.07, T.left + 0.24, ease.inOutCubic),
    -0.12,
  );
  pos = mixTo(
    pos,
    lifted(eyes[1], T.right),
    seg(t, T.right - 0.16, T.right - 0.03, ease.inOutCubic),
  );
  pos = mixTo(pos, leave, seg(t, T.right + 0.08, T.right + 0.3, ease.inOutCubic), 0.1);
  // 两只眼都盯过来了，悄悄往后退
  pos = [
    pos[0] +
      60 * seg(t, 4.12, 4.38, ease.inOutQuad) * 0.2 +
      noise(t * 30, 5) * 5 * seg(t, 4.12, 4.3),
    pos[1] + 50 * seg(t, 4.12, 4.38, ease.inOutQuad),
  ];
  const blown = Math.max(0, t - 4.47),
    press = (when) =>
      Math.max(
        t < when ? 1 - clamp((when - t) / 0.05) : 0,
        t >= when ? Math.exp(-(t - when) * 13) : 0,
      );
  return {
    x: pos[0] + 900 * blown,
    y: pos[1] - 900 * blown + 2600 * blown * blown,
    press: Math.max(
      0.6 * (1 - seg(t, 0, 0.12)) * (t < T.send ? 1 : 0),
      press(T.send),
      press(T.left) * 1.6,
      press(T.right) * 1.6,
    ),
    since: Math.min(
      ...[T.send, T.left, T.right].map((when) =>
        t >= when ? (t - when) * (when === T.right ? 2.4 : 1) : 9,
      ),
    ), // 点右眼那一圈散得快：箭头马上要经过发送按钮，别像是又点了它
    scale: lerp(START, 1.7, seg(t, 0.5, 0.9)) * (1 + 0.6 * blown * 3),
    turn: 900 * blown,
    show: t < 4.8 ? 1 : 0, // 吹出画面就没了
  };
};
const mixTo = ([ax, ay], [bx, by], k, bow = 0) => {
  const side = Math.sin(clamp(k) * Math.PI) * bow;
  return [lerp(ax, bx, k) - (by - ay) * side, lerp(ay, by, k) + (bx - ax) * side];
};

const LINES = [
  {
    id: "where",
    name: "眼睛呢",
    text: text.where,
    from: T.where - 0.06,
    until: 2.74,
    y: 1210,
    size: 214,
  },
  {
    id: "short",
    name: "就差两点",
    text: text.short,
    from: T.short - 0.06,
    until: 3.72,
    y: 1210,
    size: 196,
  },
  {
    id: "ai",
    name: "宣言上句",
    text: text.ai,
    from: T.ai - 0.03,
    until: 99,
    y: 140,
    size: 216,
    slam: true,
    hot: { AI: LIME },
  },
  {
    id: "you",
    name: "宣言下句",
    text: text.you,
    from: T.you - 0.03,
    until: 99,
    y: 366,
    size: 216,
    slam: true,
    lit: ["点睛", T.you + 0.04],
  },
].map((line) => ({ ...line, thing: thing(line.id, line.name) }));

// 片名下面那行：软件叫什么、是什么
const BRAND = {
  from: 6.95,
  x: 60,
  y: 616,
  size: 56,
  text: [text.brand, text.what].filter(Boolean).join(" · "),
};
const loong = thing("dragon", "龙", { sparse: true }),
  mine = thing("arrow", "你的箭头", { turn: false }),
  brand = thing("brand", "名字");
/** 软件的名字和一句它是什么，轻轻浮出来，一直亮到这一场结束。 */
function drawBrand(ctx, t) {
  const k = seg(t, BRAND.from, BRAND.from + 0.5, ease.outCubic);
  ctx.save();
  ctx.font = `900 ${BRAND.size}px "Noto Sans SC", sans-serif`;
  ctx.letterSpacing = "2px";
  ctx.textBaseline = "alphabetic";
  ctx.globalAlpha = k;
  ctx.shadowColor = "#000c";
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = WHITE;
  brand.at([
    BRAND.x,
    BRAND.y,
    BRAND.x + ctx.measureText(BRAND.text).width,
    BRAND.y + BRAND.size * 1.2,
  ]);
  brand.draw(ctx, () => ctx.fillText(BRAND.text, BRAND.x, BRAND.y + BRAND.size + 18 * (1 - k)));
  ctx.restore();
}
/** 掠过镜头的那一阵把画面压暗一点：龙身和碎玻璃离得太近，不压的话一明一暗晃眼。吼的时候不压。 */
const shade = (t) =>
  keys(t, [
    [4.79, 0],
    [4.84, 0.28],
    [5, 0.22],
    [5.35, 0.17],
    [5.66, 0.14],
    [6.05, 0],
  ]);

/** 画龙的时候每 0.1 秒弹出一样东西（爪、鬃、须、角），[时刻, 在身子的哪里：离尾巴多远]。 */
const POPS = [
  [0.74, 2.6],
  [0.84, 4.8],
  [0.94, 7.4],
  [1.04, 9.5],
  [1.14, 11.6],
  [1.24, 13.6],
].map(([when, far]) => [when, path.point(BORN + far)]);
const V = (p) => new Vector3(...p);
/** 龙自己带的那颗笔尖的星，底是黑的，放在透明的画布上会露出一个黑方块；这里用 hud 的 flare 代替。 */
const star = dragon.group.children.find((one) => one.material?.blending === AdditiveBlending);

/** 画这一刻。web 写 false 就只画画布，不碰网页那一层（开场前的试画用）。 */
const draw = (t, web = true) => {
  /* 界面：4.3 秒以前是网页，以后是三维里的那块屏 */
  const flying = t >= T.swap,
    punch = quake(t, T.face, { amount: 18, freq: 18, decay: 10 }),
    roar = t < T.roar ? 0 : clamp((t - T.roar) / 0.06) * (1 - seg(t, 4.75, 5.2)),
    shake = [noise(t * 28, 1) * 22 * roar, noise(t * 28, 2) * 22 * roar];
  if (web) {
    page.first.el.style.display = flying ? "none" : "";
    document.body.style.background = flying ? "#020308" : "#070707";
  }
  const button = flying || !web ? BUTTON : page.draw(t);

  /* 龙 */
  const s = tip(t),
    grown = clamp((s - BORN) / LONG),
    head = Math.max(s, BORN + LONG),
    off = nudge(t),
    face = facing(t),
    wave = t > 7.5 ? 1 : 0.75,
    side = (u) => {
      const a = path.ahead(head - u * LONG),
        b = path.up(head - u * LONG);
      return [b[1] * a[2] - b[2] * a[1], b[2] * a[0] - b[0] * a[2], b[0] * a[1] - b[1] * a[0]];
    },
    spine = (u) => {
      const along = head - u * LONG,
        p = path.point(along),
        w = 0.075 * wave * Math.min(1, u * 5) * Math.sin(along * 1.5 - t * 7),
        n = w ? side(u) : [0, 0, 0],
        near = Math.max(0, 1 - u / 0.13) ** 2;
      return [
        p[0] + n[0] * w + off[0] * near,
        p[1] + n[1] * w + off[1] * near,
        p[2] + n[2] * w + off[2] * near,
      ];
    };
  const neck = spine(0),
    way = path.ahead(head),
    aim = lookAt(t),
    target = [0, 1, 2].map((n) => lerp(neck[n] + way[n] * 3, aim[n], face)),
    far = Math.hypot(...target.map((v, n) => v - neck[n])),
    toward = target.map((v, n) => (v - neck[n]) / far);
  dragon.group.visible = t >= T.send && grown > 0.01;
  if (dragon.group.visible)
    dragon.set({
      spine,
      up: (u) => path.up(head - u * LONG),
      length: LONG,
      head: { at: neck.map((v, n) => v + toward[n] * 0.45), look: target, roll: tilt(t) * face },
      jaw: clamp(mouth(t), 0, 1.05),
      eyes: eyesOf(t),
      mane: t < 4.4 ? 0.8 : t < 5.6 ? 2 : 1,
      legs: t * 6,
      grow: grown,
      line: 1 - seg(t, 0.88, T.drawn, smooth),
      t,
    });
  if (star) star.visible = false;
  dragon.light(
    t < 4.4
      ? {
          key: [2.4, 4, 5],
          keyColor: "#fff4e0",
          keyPower: 1.1,
          rim: LIME,
          rimPower: 1.2,
          sky: "#3a4c86",
          ground: "#12302a",
        }
      : {
          key: [-3, 5, 7],
          keyColor: "#fff1da",
          keyPower: 1.15,
          rim: LIME,
          rimPower: 1.6,
          sky: "#3c4a92",
          ground: "#0c1a24",
          fog: "#05060f",
          fogFrom: 24,
          fogTo: 60,
        },
  );
  // 线从按钮里出来：按钮还跟着窗口在动，线头那一截跟着它
  const from = at(...button, 0.1),
    home = path.point(0);
  trail.set({
    path,
    t,
    from: t < 0.6 ? 0 : Math.max(lerp(0, s, seg(t, 0.6, 0.85, ease.outQuad)), s - 8),
    to: s,
    shift: (gone) => from.map((v, n) => (v - home[n]) * Math.max(0, 1 - gone / S[1]) ** 1.5),
    show: (t >= T.send ? 1 : 0) * (1 - seg(t, 1.42, 1.56)),
  });

  /* 镜头 */
  const idle = [noise(t * 0.7, 21) * 0.05, noise(t * 0.8, 22) * 0.05],
    free = seg(t, 5.2, 6);
  screen.aim(
    eyeAt(t).map((v, n) => v + (n < 2 ? idle[n] * free : 0)),
    seeAt(t),
    {
      focal: focalAt(t) * (1 + 0.035 * beat(t)),
      shake: flying ? shake : [-punch[0], -punch[1]],
      roll: keys(t, [
        [4.75, 0],
        [5.15, -0.13, ease.inOutCubic],
        [6.2, 0.02, ease.inOutCubic],
        [8, 0],
      ]),
    },
  );
  // 龙能拖：框按没挪动时的脸算
  dragon.group.matrix.identity();
  dragon.group.matrixWorldNeedsUpdate = true;
  if (dragon.group.visible) {
    const [x, y, big] = pixel(dragon.anchor("nose"));
    if (big < 6000) loong.at([x - big * 0.75, y - big * 0.8, x + big * 0.75, y + big * 0.7]);
  }
  loong.carry(dragon.group, screen.camera);
  const windowBack = win.set(t, windowAt(t));
  win.group.visible = win.loose.visible = flying;

  /* 眼睛、鼻子在屏幕上的哪里 */
  const L = pixel(dragon.anchor("eyeL")),
    R = pixel(dragon.anchor("eyeR")),
    nose = pixel(dragon.anchor("nose")),
    size = L[2] * 0.15 * loong.value("scale"); // 龙被缩放了，眼睛里的圈跟着
  if (!flying && web) {
    const pen = pixel(trail.head);
    page.shine(pen[0], pen[1], seg(t, 0.45, 0.6) * (1 - 0.65 * seg(t, 1.4, 1.7)));
  }
  const point = cursor(t, [button[0] + 6, button[1] + 8], [L, R]);
  if (point.show) mine.at(arrowBox(point), [point.x, point.y]);
  point.x += mine.value("x");
  point.y += mine.value("y");
  point.scale *= mine.value("scale");
  const early = t < T.send + 0.05; // 头几帧箭头还是网页的，和 first.rest() 一模一样
  if (web) page.first.you.draw({ ...point, scale: point.scale, show: early ? 1 : 0 });

  const speaking = LINES.filter((l) => t >= l.from && t < l.until);
  const dark = shade(t),
    // 从脸前窜出去那一下，字后面垫一片夜色，字才读得清
    behind = 0.6 * seg(t, 7.56, 7.62) * (1 - seg(t, 7.72, 7.84));
  const paint =
    early || (t >= 5 && !speaking.length && !dark)
      ? undefined
      : (ctx) => {
          if (dark) {
            ctx.fillStyle = `rgba(4,5,20,${dark})`;
            ctx.fillRect(0, 0, 1080, 1920);
          }
          if (behind) {
            const band = ctx.createLinearGradient(0, 0, 0, 860);
            band.addColorStop(0, `rgba(6,8,30,${behind})`);
            band.addColorStop(0.72, `rgba(6,8,30,${behind})`);
            band.addColorStop(1, "rgba(6,8,30,0)");
            ctx.fillStyle = band;
            ctx.fillRect(0, 0, 1080, 860);
          }
          if (t < 1.4) {
            const [x, y, big] = pixel(grown > 0 && grown < 1 ? dragon.anchor("tip") : trail.head);
            flare(ctx, { x, y, size: clamp(big * 1.1, 260, 760), k: 1 - seg(t, 1.02, 1.2) });
          }
          for (const [when, place] of POPS)
            if (t >= when && t < when + 0.3) {
              const [x, y, big] = pixel(V(place));
              burst(ctx, t - when, { x, y, size: clamp(big * 0.4, 50, 120) });
            }
          burst(ctx, (t - T.bump) * 0.8, { x: 1050, y: nose[1], size: 230, color: WHITE });
          puffs(ctx, t - 1.66, { x: nose[0], y: nose[1] + 20, size: nose[2] * 0.9 });
          puffs(ctx, t - 2.46, { x: nose[0], y: nose[1] + 20, size: nose[2] * 0.5 });
          for (const when of [T.ai, T.you])
            for (const [x, y, big] of [L, R])
              flare(ctx, {
                x,
                y,
                hole: big * 0.105,
                size: when === T.you ? 900 : 560,
                k: t < when ? 0 : Math.min(1, (t - when) / 0.04) * Math.exp(-(t - when) * 4.2),
              });
          for (const line of speaking) {
            line.thing.at(wordsBox(ctx, line));
            line.thing.draw(ctx, () => words(ctx, t, line));
          }
          if (t >= BRAND.from) drawBrand(ctx, t);
          if (t < 5) {
            ring(ctx, t, {
              x: L[0],
              y: L[1],
              r: size,
              born: t - T.short,
              pop: t >= T.left ? t - T.left : -1,
              call: 1,
            });
            ring(ctx, t, {
              x: R[0],
              y: R[1],
              r: size,
              born: t - T.short - 0.08,
              pop: t >= T.right ? t - T.right : -1,
              call: 1,
            });
            ink(ctx, t - T.left, { x: L[0], y: L[1], r: size });
            ink(ctx, t - T.right, { x: R[0], y: R[1], r: size });
            arrow(ctx, point);
          }
        };
  screen.render({
    paint,
    night: flying ? seg(t, 4.8, 5.1) * 0.999 + 0.001 : 0,
    inside: t >= T.swap && t < 5.7 ? 1 : 0,
    hole,
    windowBack,
    rush:
      t < 4.76
        ? 0.025 * roar
        : keys(t, [
            [4.76, 0.025],
            [4.92, 0.16, ease.inQuad],
            [5.15, 0.08],
            [5.45, 0, ease.outQuad],
          ]) +
          0.09 * seg(t, 7.62, 7.75) * (1 - seg(t, 7.8, 7.98)),
    from: [0.5, 0.56],
    shock:
      t >= T.roar && t < 5.2
        ? { since: t - T.roar, from: [nose[0], nose[1] + nose[2] * 0.25] }
        : undefined,
    aim: [idle[0], idle[1]],
    pulse: beat(t),
  });
};

// 开场前先悄悄画三遍：龙出来、第一句大字、撞碎界面。头一回画都慢（编译着色器、把贴图交给显卡），在这里慢过了，放的时候就不卡。
// 4.6 秒这一刻碎玻璃、菜单、面板都已经出来了；换别的时刻，要保证它们都在。
for (const t of [0.7, 2.1, 4.6]) draw(t, false);
frame((t) => draw(t));
