// 第 10 场“最后一句”：“人”加两点，就是“火”。全片的顶点。
//   act.js 炸开以前那个“人”  busy.js AI 忙的那一阵  show.js 炸开以后的镜头、龙、烟花  software.js 最后露出来的软件  world/ 三维世界  times.js 时刻
import { Matrix4 } from "three";
import { createBubble } from "../../code/bubble.js";
import { createRing, dotsAt } from "../../code/dots.js";
import { createAi, createCursor } from "../../code/hands.js";
import { clamp, ease, seg } from "../../code/motion.js";
import { createSay } from "../../code/say.js";
import { frame, thing } from "../../code/things.js";
import { darkSet, helper, paintHero, place, poseAt } from "./act.js";
import { createBusy } from "./busy.js";
import { createEnough } from "./enough.js";
import { awake, camera, createDragons, rings, size, worldSet } from "./show.js";
import { createSoftware } from "./software.js";
import { T } from "./times.js";
import { createWorld } from "./world/world.js";

const world = createWorld(document.getElementById("world")),
  // 三件要等的事一起等
  [dragons, software] = await Promise.all([
    createDragons(world),
    createSoftware(aq.param("wish")),
    document.fonts.load(
      "900 200px 'Noto Sans SC'",
      "最后一句做好了就差两点火你说它画活全在这儿会话够了",
    ),
  ]),
  top = document.getElementById("top"),
  busy = createBusy(),
  enough = createEnough(aq.param("talk"), aq.param("enough")),
  bubble = createBubble(),
  circles = [createRing(), createRing()],
  you = createCursor(),
  ai = createAi(),
  say = createSay();
const big = document.createElement("div"); // 大字都在这一层，一起拖
big.style.cssText =
  "position:absolute;left:0;top:0;width:1080px;height:1920px;transform-origin:0 0";
big.append(enough.el, say.el);
top.append(software.el, busy.el, ...circles.map((c) => c.el), bubble.el, big, ai.el, you.el);
ai.el.children[1].style.opacity = 0; // 球在画布里画，它要能转到“人”身后；这里只要那块小牌子
for (const c of circles) c.el.style.filter = "drop-shadow(0 0 14px #fffa)";
say.el.style.textShadow = "0 6px 40px #0009, 0 0 120px #0006";

/** 能拖的：“人”（炸开以后就是那座“火”）和大字。龙在 show.js 里。 */
const hero = thing("hero", "人和火", { turn: false }),
  words = thing("words", "大字"),
  four = String(aq.param("four")).split(/\s+/);
const LINES = [
  { at: T.last, until: 2.1, text: aq.param("last"), size: 188, y: 10 },
  { at: T.made, until: 4.78, text: aq.param("made"), size: 216, y: 20 },
  { at: T.dots, until: 6.36, text: aq.param("dots"), size: 188, y: 10 },
  { at: T.fire, until: 12.7, text: aq.param("fire"), size: 290, y: -112 },
  ...four.map((text, i) => ({
    at: T.hits[i],
    until: i < 3 ? T.hits[i + 1] : 19.3,
    text,
    size: 216 + 28 * i,
    y: -30 - 8 * i,
  })),
  { at: T.here, until: 20.72, text: aq.param("here"), size: 184, y: -20 },
];

// 炸开以后才用到的，趁前面黑的时候准备：先交出去编译，隔一会儿再一帧做一件。只是提前热一热，不影响画面；直接跳到后面就当场做
const chores = [
  () => world.compile(),
  ...Array.from({ length: 40 }, () => undefined),
  ...world.chores(),
  ...dragons.chores(),
];
const hand = new Matrix4();
frame((t) => {
  if (t < T.kindle) chores.shift()?.();
  const before = t < T.boom,
    u = t - T.boom;
  let click, dots;
  // “人”这一刻在画面哪里：被人拖过就跟着走，光、倒影、两个圈都跟着
  const here = before ? place(t) : { x: 0, y: 0, h: 1 };
  if (before) {
    const { x, y, h } = here;
    hero.at([x - h * 0.5, y - h, x + h * 0.5, y]);
    if (hero.moved()) {
      const k = hero.value("scale");
      Object.assign(here, {
        x: x + hero.value("x"),
        y: y - h / 2 + hero.value("y") + (h * k) / 2,
        h: h * k,
      });
    }
    /* ---------- 一束光 ---------- */
    dots = dotsAt(here);
    world.dark({
      hero: { ...here, room: 2, paint: (ctx) => paintHero(ctx, t) },
      set: darkSet(t),
      look: { fade: 1 - 0.8 * seg(t, 9.47, 9.59, ease.inQuad) },
    });
  } else {
    /* ---------- 炸 ---------- */
    const cam = camera(u),
      set = worldSet(u, cam);
    world.aim(cam);
    dragons.set(u);
    const [cx, cy] = world.project([0, size(u) * 0.5, 0]),
      tall = world.project([0, 0, 0])[1] - world.project([0, size(u), 0])[1];
    hero.at([cx - tall / 2, cy - tall / 2, cx + tall / 2, cy + tall / 2]);
    set.uHand = hero.moved() ? hand.fromArray(hero.clip()).invert() : hand.identity();
    set.uRings = rings(u, [cx, cy], dragons.eyes());
    Object.assign(set, awake(u, dragons.eyes()));
    const flash = 0.7 * Math.exp(-u * 75); // 炸开那一下发亮，只有头两帧；当中一直看得见“火”
    set.uFlash = [flash, flash * 0.55, flash * 0.2];
    const small = software.picture(t);
    world.draw({
      cam,
      set,
      show: {
        lamps: t > T.hits[0],
        bursts: u > 1.5,
        motes: u > 1.6,
        crowd: u < 5.4,
        petals: u > 0.2,
      },
      look: { aberr: 0.005 + 0.05 * Math.exp(-u * 3), ...small },
    });
    if (t >= T.hits[2] - 0.55 && t < T.hits[3] + 0.1) click = dragons.eyes();
  }

  /* 话框、两个空圈 */
  bubble.draw(t, [
    {
      at: T.bubble,
      until: 3.1,
      text: aq.param("wish"),
      type: T.type,
      send: T.send,
      scale: 1.65,
      y: 1592,
    },
  ]);
  if (t < 3.2) {
    // 这一段里最亮的就是它：打一个字亮一下，按下发送整个亮起来
    const lit =
      T.type.reduce(
        (sum, at) => sum + (t < at ? 0 : 0.35 * Math.exp(-(t - at) * 7)),
        0.3 * seg(t, T.bubble, 1.7),
      ) + (t < T.send ? 0 : 0.9 * Math.exp(-(t - T.send) * 5));
    bubble.card.style.borderColor = `rgb(247 247 247 / ${Math.min(1, 0.35 + lit).toFixed(3)})`;
    bubble.card.style.boxShadow = `0 0 ${(60 + 60 * lit).toFixed(0)}px rgb(214 222 255 / ${Math.min(0.6, 0.55 * lit).toFixed(3)})`;
  }
  busy.draw(t, here, poseAt(t));
  enough.draw(t);
  circles.forEach((ring, i) => {
    const [x, y] = dots ? (i ? dots.right : dots.left) : [0, 0],
      at = i ? T.right : T.left,
      from = T.rings + i * 0.2,
      show = before ? seg(t, from, from + 0.1) : 0,
      swell = 1 + 0.5 * Math.exp(-(t - from) * 9) * Math.cos((t - from) * 22), // 亮起来的时候弹一下
      hop = T.hops.reduce((sum, h) => sum + Math.max(0, Math.sin(seg(t, h, h + 0.3) * Math.PI)), 0); // 两拍上各跳一下
    ring.draw(t, {
      x,
      y: y - 46 * hop,
      r: (dots?.r ?? 1) * (show ? swell : 1),
      show,
      pop: t >= at ? t - at : undefined,
      call: i ? seg(t, 6.8, 7.4) : seg(t, 5.6, 6.2),
    });
  });

  /* 你的箭头：发送、点左、点右；最后点龙的两只眼睛 */
  if (before) {
    const [bx, by] = t > 1.5 && t < 3.1 ? bubble.button() : [905, 1410],
      l = dots.left,
      r = dots.right;
    if (t < 3.4)
      you.go(
        t,
        [
          [1.55, 1010, 1780],
          [2.26, bx + 4, by + 6],
          [2.62, bx + 4, by + 6],
          [3.3, 1130, 1700],
        ],
        [T.send],
        { scale: 1.5, show: seg(t, 1.6, 1.75) * (1 - seg(t, 3.1, 3.3)) },
      );
    else
      you.go(
        t,
        [
          [5.7, 760, 1660],
          [6.3, l[0] + 4, l[1] - 6],
          [6.95, l[0] + 4, l[1] - 6],
          [7.62, r[0] + 4, r[1] - 6],
        ],
        [T.left, T.right],
        { scale: 1.7, quick: 0.62, show: seg(t, 5.7, 5.86) * (1 - seg(t, 8.06, 8.16)) },
      );
  } else if (click) {
    const [a, b] = click,
      h = T.hits[2];
    you.go(
      t,
      [
        [h - 0.55, 980, 1500],
        [h - 0.2, a[0], a[1]],
        [h + 0.1, a[0], a[1]],
        [h + 0.26, b[0], b[1]],
      ],
      [h, h + 0.4],
      {
        scale: 1.9,
        quick: 0.4,
        show: seg(t, h - 0.55, h - 0.45) * (1 - seg(t, h + 0.62, h + 0.76)),
      },
    );
  } else you.draw({ x: 0, y: 0, show: 0 });

  /* AI 绿点的小牌子：转到身后就藏起来 */
  {
    const h = helper(t),
      at = here;
    ai.draw(t, {
      x: at.x + h.x * at.h,
      y: at.y - h.y * at.h,
      since: h.since > 0 ? h.since : 9,
      scale: 1.25 * (1 - h.z * 0.2),
      show: h.show * clamp(1 - h.z * 5),
    });
  }

  say.draw(t, LINES);
  const line = LINES.findLast((one) => t >= one.at && t < one.until);
  const spot = enough.box(t) ?? (line && [50, 190, 1000, 560]);
  if (spot) words.at(spot);
  big.style.transform = words.css();
  software.draw(t);
});
