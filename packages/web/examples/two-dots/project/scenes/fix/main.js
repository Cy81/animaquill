// 第 4 场：小地方，自己动两下；懒得动，框住说一句。改一下，画面同一帧跟着变，播放头一直在走。
// world/ 是天、月亮、云海和城，cast.js 是龙和人，window.js 是软件的窗口，times.js 是所有时刻。
import { createBubble } from "../../code/bubble.js";
import { createAi, createCursor, createKeys } from "../../code/hands.js";
import { createGlyph } from "../../code/glyphs.js";
import {
  clamp,
  ease,
  keys,
  lerp,
  noise,
  quake,
  seg,
  smooth,
  smoother,
  spring,
} from "../../code/motion.js";
import { createSay, createStamp } from "../../code/say.js";
import { movable } from "../../code/stage.js";
import { frame, thing } from "../../code/things.js";
import { createCast, slapAt, turnAt } from "./cast.js";
import { opened, OPEN } from "./open.js";
import { riding } from "./riding.js";
import { T } from "./times.js";
import { createWindow } from "./window.js";
import { WINDOW } from "./world/city.js";
import { createWorld } from "./world/world.js";

const e = ease,
  word = (id) => String(aq.param(id)).replaceAll("\\n", "\n");
const dragonThing = thing("dragon", "龙", { sparse: true }),
  renThing = thing("ren", "人"),
  pair = riding(dragonThing, renThing); // 拖龙，人跟着；拖人，只动人
const world = createWorld(document.getElementById("world")),
  [cast, app] = await Promise.all([createCast(world, pair), createWindow()]);

const say = createSay(),
  bubble = createBubble(),
  you = createCursor(),
  ai = createAi(),
  caps = createKeys(),
  tai = createStamp("太"),
  words = movable("words", "大字"),
  stamps = movable("stamps", "小章"),
  counts = movable("counts", "大数字"),
  moonThing = thing("moon", "月亮", { round: true, turn: false }),
  dotThing = thing("dot", "那一点", { round: true, turn: false });
words.el.classList.add("words");
words.el.append(say.el);
stamps.el.append(app.stamp, tai.el);
counts.el.append(app.tell);
// 箭头打哈欠时的嘴和闭着的眼
you.el
  .querySelector("svg")
  .insertAdjacentHTML(
    "beforeend",
    '<g data-yawn><ellipse cx="22" cy="44" rx="6" ry="9" fill="#111"/><path d="M12 28q4 4 8 1M25 32q4 4 8 1" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round"/></g>',
  );
const yawn = you.el.querySelector("[data-yawn]");
const [arrow, name] = you.el.querySelectorAll("svg, .tag");
const layer = document.createElement("div"),
  withRen = document.createElement("div"); // 贴着人的东西：在编辑器里挪了人，它们一起挪
withRen.style.cssText = "position:absolute;inset:0;transform-origin:0 0";
const giantTai = createGlyph("太", { fill: "#fff" }); // 最后拍在巨人身上的大字
giantTai.el.style.filter = "drop-shadow(0 0 30px #0b0f2a)";
withRen.append(giantTai.el, app.turnPick.el);
layer.append(
  withRen,
  app.lasso,
  app.pick.el,
  app.el,
  words.el,
  app.askBox,
  stamps.el,
  bubble.el,
  caps.el,
  counts.el,
  ai.el,
  you.el,
);
layer.style.cssText = "position:absolute;inset:0;overflow:hidden";
document.body.append(layer);

/* ---------- 镜头：在哪、地平线在画面第几行、往旁边转多少 ---------- */
const CAMERA = [
  [0, [0, 47, 40, OPEN.level, 0]],
  [1.1, [0, 47, 40, 880, 0], e.inOutCubic],
  [T.pull, [0, 47, 40, 880, 0]],
  [T.full - 0.1, [0, 47, 40, 1185, 200], e.inOutCubic],
  [T.lazy, [0, 47, 40, 1170, 190], e.linear],
  [8.7, [29, 17.5, -9, 590, 60], e.inOutCubic],
  [T.city, [29, 16.5, -19, 590, 60], e.inOutQuad],
  [10.8, [0, 52, 46, 640, 40], e.inOutCubic],
  [11.6, [0, 55, 30, 640, 40], e.linear],
  [12.1, [0, 50, 24, 600, 40], e.inOutQuad],
  [T.grow, [0, 50, 18, 600, 40], e.linear],
  [T.stand, [0, 13, 30, 1330, 60], e.inOutCubic],
  [T.end, [0, 13, 28.5, 1330, 60], e.linear],
];
/** 月亮在天上的位置，按地平线量：高多少像素、偏右多少（镜头不转的时候）。最后镜头仰起来，它升到巨人的脑袋后面。 */
const MOON = { x: 800, up: 550, r: 45 };
const bigger = (t) => {
  // 先试一把到三倍，再一口气拉到十二倍，松手时过头一点点
  const a = 3,
    k =
      t < T.first
        ? Math.exp(Math.log(a) * smoother(seg(t, T.pull, T.first - 0.05)))
        : Math.exp(
            lerp(Math.log(a), Math.log(12), e.inOutQuad(seg(t, T.first + 0.1, T.full - 0.1))),
          );
  return t < T.full - 0.1
    ? k
    : 12 * (1 + 0.012 * Math.exp(-(t - T.full + 0.1) * 5) * Math.sin((t - T.full + 0.1) * 18));
};
/** 灯一圈一圈往外亮，一拍一圈：[几秒, 亮到离第一扇窗多远]。最后一圈整条河亮到地平线。 */
const RINGS = [
  [T.city, 32],
  [10.0, 105],
  [T.phrase, 300],
  [10.8, 2400],
];
/** “小地方，自己动两下。”放多低：最低到 y 1420，躲开抖音底下那一条。 */
const SELF = 905;
/** 盖的小章：动一下盖一个。 */
const STAMPS = [
  { text: "1 下", at: T.right + 0.12, until: 2.35, x: 76, y: 400 },
  { text: "2 下", at: T.full, until: 7.1, x: 590, y: SELF + 185 }, // 挨着“小地方，”，底下是暗的云，看得清
];
/** 预览涨到满屏多少。 */
const fullness = (t) =>
  Math.max(
    smoother(seg(t, 4.75, 5.4)) * (1 - smoother(seg(t, T.lazy, T.lazy + 0.4))),
    smoother(seg(t, T.city, 10.05)) * (1 - smoother(seg(t, 11.55, 11.95))),
    smoother(seg(t, 14.95, 15.35)),
  );

frame((t) => {
  const full = fullness(t),
    shot = keys(t, CAMERA),
    push = 1 + 0.05 * smooth(seg(t, T.full, T.lazy)) * (1 - seg(t, T.lazy, 7.7));
  const near = seg(t, T.grow, T.grow + 0.5) * (1 - seg(t, 15.7, 16)),
    a = quake(t, T.step, { amount: 46, decay: 4.6, freq: 17 }),
    b = quake(t, T.right, { amount: 7, decay: 9, seed: 8 });
  const [cx, cy, cz, horizon, side] = shot;
  world.aim({
    at: [cx + noise(t * 0.4, 3) * 0.3, cy + noise(t * 0.5, 4) * 0.3, cz],
    horizon: horizon + noise(t * 0.45, 5) * 7,
    side,
    roll: noise(t * 0.4, 6) * 0.5 + near * 1.5 * noise(t * 9, 7),
    focus: 1500 * push,
    shake: [a[0] + b[0], a[1] + b[1], a[2]],
    shift: OPEN.shift.map((v) => v * (1 - opened(t))),
  });

  /* 月亮 */
  const grown = bigger(t),
    mx = MOON.x - side + noise(t * 0.3, 9) * 3,
    my = horizon - lerp(t < 1.1 ? horizon - 330 : MOON.up, 900, smoother(seg(t, T.grow, 16)));
  moonThing.at([
    mx - MOON.r * grown,
    my - MOON.r * grown,
    mx + MOON.r * grown,
    my + MOON.r * grown,
  ]);
  const [ma, mb, , , me, mf] = moonThing.matrix(),
    moon = moonThing.moved()
      ? [ma * mx + me, ma * my + mf, MOON.r * grown * Math.hypot(ma, mb)]
      : [mx, my, MOON.r * grown];
  const big = clamp(Math.log(grown) / Math.log(12));

  /* 灯：头一拍只有一扇窗，然后一拍亮一圈 */
  const wave = RINGS.reduce((far, [at, to]) => lerp(far, to, e.outCubic(seg(t, at, at + 0.38))), 0),
    lit = smooth(seg(t, T.city + 0.1, 11.0)),
    flicker =
      t < T.light ? 0 : t < T.light + 0.16 ? 0.35 + 0.5 * Math.round(((t - T.light) * 30) % 1) : 1;
  const dotMove = [
    ...pair.inside([dotThing.value("x"), dotThing.value("y")]),
    dotThing.value("scale"),
  ];
  const pose = cast.draw(t, { big, lit, moon, dotMove });
  // 人和龙能在编辑器里单独挪
  const feet = world.project([pose.at[0], pose.at[1], pose.at[2]]),
    tall = pose.h * feet[2];
  const turn = turnAt(t),
    k180 = (turn * Math.PI) / 180,
    middle = [feet[0] + Math.sin(k180) * tall * 0.5, feet[1] - Math.cos(k180) * tall * 0.5]; // 他的正中，转的时候绕着它
  const nose = world.project(cast.dragon.anchor("nose").toArray());
  dragonThing.at([
    nose[0] - nose[2] * 3.4,
    nose[1] - nose[2] * 0.9,
    nose[0] + nose[2] * 0.2,
    nose[1] + nose[2] * 1.1,
  ]);
  dragonThing.carry(cast.dragonBox, world.camera);
  pair.at([
    middle[0] - tall * 0.42,
    middle[1] - tall * 0.52,
    middle[0] + tall * 0.42,
    middle[1] + tall * 0.5,
  ]);
  pair.carry(world.camera);

  if (pose.dot) {
    // 框按没挪动时算：先把挪的、放大的减回去
    const [x, y] = world.project(pose.dot.at),
      [dx, dy, size] = pose.dot.on,
      r = pose.dot.r / size;
    dotThing.at(pair.box([x - dx - r, y - dy - r, x - dx + r, y - dy + r]));
  }

  const texts = [
    { at: 0, until: 1.12, text: word("back"), size: 112, y: -92 }, // 靠上、小一点，让朝天的两条腿整个露出来,
    { at: 2.4, until: 4.5, text: word("small") },
    { at: 5.6, until: 7.1, text: word("self"), y: SELF },
    { at: 7.2, until: 8.6, text: word("lazy") },
    { at: T.phrase, until: 11.75, text: word("frame") },
  ];
  const now = texts.find((x) => t >= x.at && t < x.until && x.y !== SELF);
  world.draw({
    now: t,
    seen: [110 - 130 * full, 1130 + 840 * full],
    old: 1 - opened(t, 0.95),
    flow: t + 0.6 * smooth(seg(t, T.lazy, 8.2)),
    moon,
    moonPow: lerp(0.35, 1, big) * lerp(1, 0.8, lit),
    part: smooth(seg(t, 7.3, 8.2)),
    wisp: seg(t, T.grow + 0.1, 15.7),
    wave,
    lit,
    pane: flicker,
    from: WINDOW,
    hop: t >= T.step ? t - T.step : -1,
    drop: t >= T.land ? (t - T.land) * 0.6 : -1,
    skim:
      t >= T.fly && pose.dot
        ? [pose.dot.at[0], pose.dot.at[2], 1 - seg(t, T.land, T.land + 0.25)]
        : undefined,
    scrim: now ? 0.62 * clamp((t - now.at) / 0.12) * clamp((now.until - t) / 0.12) : 0,
  });

  /* ---------- 窗口 ---------- */
  app.draw(t, {
    full,
    moon: grown,
    turn,
    asks: [
      {
        from: T.ctrlI,
        until: 9.5,
        about: "对象「城」",
        text: word("light"),
        type: T.saysLight,
        send: 9.14,
        at: [45, 905],
      },
      {
        from: 11.95,
        until: 12.75,
        about: "对象「人」",
        text: word("big"),
        type: T.saysBig + 0.03,
        send: 12.42,
        at: [45, 140],
      },
    ],
  });
  say.draw(t, texts);
  words.at(
    now || (t > 5.6 && t < 7.1)
      ? [60, now ? 230 + (now.y ?? 0) : SELF + 225, 900, now ? (now.y ? 290 : 520) : SELF + 515]
      : undefined,
  );

  /* 选中框：先是人，再是月亮，再是人 */
  const boxOfRen = (grow = 1) => [
    feet[0] - tall * 0.44 * grow,
    feet[1] - tall * 1.03,
    feet[0] + tall * 0.44 * grow,
    feet[1] + tall * 0.03,
  ];
  const moonBox = [moon[0] - moon[2], moon[1] - moon[2], moon[0] + moon[2], moon[1] + moon[2]];
  const ring = tall * 0.29,
    knob = (deg) =>
      pair.point([
        middle[0] + Math.cos((deg * Math.PI) / 180) * ring,
        middle[1] + Math.sin((deg * Math.PI) / 180) * ring,
      ]);
  const holding = seg(t, T.grab - 0.04, T.grab) * (1 - seg(t, T.right + 0.06, T.right + 0.14));
  withRen.style.transform = pair.css();
  app.turnPick.set({
    at: middle,
    w: tall * 0.44,
    h: tall * 0.53,
    r: ring,
    turn,
    hold: holding,
    show: t >= T.pickRen ? 1 - seg(t, 1.95, 2.08) : 0,
    since: t - T.pickRen,
  });
  if (t < T.pickMoon) app.pick.set(undefined);
  else if (t < 8)
    app.pick.set(moonBox, { show: 1 - seg(t, T.full + 0.1, T.full + 0.35), since: t - T.pickMoon });
  else if (t < 11)
    app.pick.set([44, 470, 1036, 1096], {
      show: t >= T.boxB ? 1 - seg(t, T.city, T.city + 0.15) : 0,
      since: t - T.boxB,
    });
  else
    app.pick.set(pair.box(boxOfRen(lerp(1, 1.2, seg(t, T.arm, T.arm + 0.12)))), {
      show: t >= T.pickBig ? 1 - seg(t, T.means, T.means + 0.2) : 0,
      since: t - T.pickBig,
    });

  /* 躺着拉的框：拉到一半歇口气 */
  const drag = keys(t, [
      [T.boxA, 0],
      [8.22, 0.45, e.outQuad],
      [8.3, 0.47],
      [T.boxB, 1, e.inOutQuad],
    ]),
    lasso = [255, 640, 255 + 570 * drag, 640 + 235 * drag];
  const lassoShow = t < T.boxA ? 0 : 1 - seg(t, T.boxB, T.boxB + 0.08);
  app.lasso.style.display = lassoShow > 0 ? "" : "none";
  app.lasso.style.cssText += `;opacity:${lassoShow};transform:translate(${lasso[0]}px,${lasso[1]}px);width:${lasso[2] - lasso[0]}px;height:${lasso[3] - lasso[1]}px`;

  /* 小章：动一下盖一个，“1 下”“2 下” */
  const mark = STAMPS.find((one) => t >= one.at && t < one.until);
  app.stamp.style.display = mark ? "" : "none";
  if (mark) {
    const slam = spring(t - mark.at, { freq: 4.6, damping: 0.5 });
    app.stamp.textContent = mark.text;
    app.stamp.style.opacity = 1 - seg(t, mark.until - 0.1, mark.until);
    app.stamp.style.transform = `translate(${mark.x}px,${mark.y}px) rotate(${(-7 - 12 * (1 - slam)).toFixed(2)}deg) scale(${lerp(1.9, 1, clamp(slam, 0, 1.2)).toFixed(4)})`;
  }
  stamps.at(
    mark
      ? [mark.x - 6, mark.y - 20, mark.x + 254, mark.y + 130]
      : t >= T.dot + 0.12 && t < T.undo
        ? [70, 200, 330, 460]
        : undefined,
  );
  tai.draw(t, { at: T.dot + 0.12, until: T.undo + 0.02, x: 190, y: 330, scale: 1.75 });
  // 巨人站成“大”，一个白的“大”拍在它身上（少的那一点不画）；绿的那一点落到河面上，才成了“太”，亮够了再淡掉
  const slap = slapAt(t);
  giantTai.set({
    x: feet[0],
    y: feet[1] + (slap - 1) * tall * 0.5,
    h: tall * slap,
    sx: 0.9,
    alpha: t < T.da ? 0 : 1 - smooth(seg(t, T.fade, T.fade + 0.2)),
    each: (i) => ({ alpha: i === 1 ? 0 : 1 }),
  });

  caps.draw(t, [{ at: T.ctrlI, keys: ["Ctrl", "I"], stay: 0.4 }], { x: 540, y: 850, scale: 0.9 });

  bubble.draw(t, [
    {
      at: T.means,
      until: 15.75,
      text: word("mean"),
      type: 0.42,
      send: T.grow - 0.05,
      done: [["变大！", T.grow]],
    },
  ]);

  /* ---------- 箭头 ---------- */
  const corner = [moonBox[0] - 2, moonBox[3] + 2],
    [ux, uy] = app.undoAt();
  const go = (stops) =>
    you.go(t, stops, [T.pickRen, T.pickMoon, T.undo], {
      quick: 0.36,
      hold: [
        [T.grab, T.right + 0.05],
        [T.pull, T.full - 0.05],
      ],
      scale: 1.45,
      show: 1,
    });
  you.el.style.opacity = "";
  let lying = 0; // 箭头躺倒多少  // 点中他，捏住左边的钮，从底下兜半圈到右边：钮在哪，箭头就在哪
  if (t < T.pull)
    go([
      [0, 1190, 1000],
      [0.4, 930, 960],
      [T.pickRen, ...pair.point(middle)],
      [T.grab, ...knob(turn)],
      [T.right + 0.1, ...knob(turn)],
      [1.75, 800, 990],
      [T.pickMoon, moon[0] - 8, moon[1] + 8],
      [T.pull - 0.1, ...corner],
    ]);
  else if (t < T.full + 0.25)
    you.draw({
      x: corner[0],
      y: corner[1],
      press: 1 - seg(t, T.full - 0.05, T.full + 0.1),
      scale: 1.45,
    });
  else if (t < 9.7) {
    // 松手以后慢慢蔫下去：瘫在面板边上，打个哈欠，躺着拉框
    const fall = spring(t - 7.3, { freq: 2.2, damping: 0.45 }),
      rest = [470, 1118],
      drop = smoother(seg(t, T.lazy, T.lazy + 0.32)),
      hold = smoother(seg(t, 7.92, T.boxA));
    const x0 = lerp(lerp(corner[0], 880, smoother(seg(t, 5.62, 5.95))), rest[0], drop),
      y0 = lerp(lerp(corner[1], 1450, smoother(seg(t, 5.62, 5.95))), rest[1], drop);
    const [sx, sy] = [967, 1045]; // 就地输入框的发送按钮
    const toSend = smoother(seg(t, 8.92, 9.13));
    const x = lerp(lerp(x0, lasso[2], hold), toSend ? sx : lasso[2], toSend),
      y = lerp(lerp(y0, lasso[3], hold), toSend ? sy : lasso[3], toSend);
    const press = hold * (1 - seg(t, T.boxB, T.boxB + 0.08)) + Math.exp(-Math.abs(t - 9.14) * 30);
    you.draw({
      x,
      y,
      press,
      since: t - 9.14 > 0 ? t - 9.14 : 9,
      scale: 1.45,
      show: 1 - seg(t, 9.55, 9.7),
    });
    const lie = fall * (1 - smoother(seg(t, 8.8, 9.0)));
    // 只有箭头自己躺倒，绕着尖转；“你”的名牌一直正着，挪到它底下
    lying = t >= 7.3 ? lie : 0;
    arrow.style.transform = `rotate(${(-98 * lying - 6 * press + 4 * Math.sin(t * 9) * hold * lying).toFixed(2)}deg)`;
  } else if (t < 12.9) you.draw({ x: 900, y: 1000, show: 0, scale: 1.45 });
  else
    go([
      [13.0, 860, 1640],
      [T.undo, ux, uy],
      [15.1, ux - 60, uy + 160],
    ]);
  arrow.style.transformOrigin = lying ? "6px 6px" : "";
  name.style.transform = lying
    ? `translate(${(-26 * lying).toFixed(1)}px,${(-36 * lying).toFixed(1)}px)`
    : "";
  if (t > 14.95) you.el.style.opacity = 1 - seg(t, 14.95, 15.15);
  const gape = seg(t, 7.45, 7.6) * (1 - seg(t, 7.95, 8.1));
  yawn.style.opacity = seg(t, 7.35, 7.45) * (1 - seg(t, 8.8, 8.9));
  yawn.firstChild.setAttribute("ry", (2 + 10 * gape).toFixed(2));
  yawn.firstChild.setAttribute("rx", (3 + 4.5 * gape).toFixed(2));

  /* 自己动的时候，箭头旁边跟着的大数字：和面板里那个数是同一个。spot 是它的正中 */
  const reads = app.reads(),
    half = reads.zoom.length * 24,
    tell = [
      {
        // 从人的左边兜到底下，再到右下角，一直在人和名牌的外面
        at: 0.62,
        until: T.right + 0.15,
        text: reads.turn,
        spot: pair.point([
          Math.max(middle[0] - 275 * Math.cos(Math.PI - k180), 118),
          middle[1] + 330 * (turn > 90 ? Math.sin(k180) : 1),
        ]),
      },
      {
        // 挨着箭头的左边，从人的头顶上过；拉到最后让到底下，大字从中间出来
        at: T.pull - 0.1,
        until: T.full - 0.05,
        text: reads.zoom,
        spot: [
          Math.max(corner[0] - 8 - half, 60 + half),
          corner[1] +
            keys(t, [
              [4.0, 100],
              [4.42, 25, e.inOutQuad],
              [4.7, 25],
              [5.2, 315, e.inOutQuad],
            ]),
        ],
      },
    ].find((one) => t >= one.at && t < one.until + 0.3);
  app.tell.style.display = tell ? "" : "none";
  if (tell) {
    const [x, y] = tell.spot;
    app.tell.textContent = tell.text;
    app.tell.style.opacity =
      clamp((t - tell.at) / 0.06) * (1 - smooth(seg(t, tell.until + 0.08, tell.until + 0.3)));
    app.tell.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) translate(-50%,-50%) scale(${lerp(0.6, 1, spring(t - tell.at, { freq: 4.6, damping: 0.55 })).toFixed(4)})`;
    counts.at([x - 110, y - 40, x + 110, y + 40]);
  } else counts.at();

  /* AI 的绿点：很认真地从左手拉到右手，再在下面点一下 */
  const k = tall / 949,
    hand = (x, y) => pair.point([feet[0] + x * k, feet[1] - y * k]);
  ai.go(
    t,
    [
      [12.42, 960, 1260],
      [12.7, ...hand(-470, 610)],
      [T.arm + 0.02, ...hand(470, 610)],
      [13.02, ...hand(330, 330)],
      [T.dot, ...hand(20, 150)],
      [13.5, ...hand(560, 120)],
      [15, ...hand(620, 200)],
    ],
    [T.arm, T.dot],
    { quick: 0.22, busy: 1, scale: 1.25, show: seg(t, 12.42, 12.5) * (1 - seg(t, 13.9, 14.1)) },
  );
});
