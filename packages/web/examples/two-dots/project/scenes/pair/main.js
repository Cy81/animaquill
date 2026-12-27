// 对象（pair，全片 78.4–84.8，长 6.4 秒）：全片最大的笑点。
//   “对象？”→ 软件里真有“对象”（画面里的每样东西都叫对象），列表里多出一行“人 2”，它就有对象了。
//   “咖啡？”→ 没有，一盆冷水；能画，画出来是块纸板。
// 画面一层层叠：romance.js 的布景 → 龙 → 画布上画的人和小东西（props.js）→ 玫瑰、爱心 → code/post.js 的柔光。面板和字是上面的网页。
import * as THREE from "three";
import { createDragon } from "../../code/dragon/dragon.js";
import { createAi } from "../../code/hands.js";
import { chase, clamp, ease, keys, lerp, quake, seg, spring } from "../../code/motion.js";
import { crouch, mix, paintRen, STAND } from "../../code/ren.js";
import { blush, headPoint } from "../../code/person/face.js";
import { createPost } from "../../code/post.js";
import { createSay } from "../../code/say.js";
import { movable } from "../../code/stage.js";
import { frame, thing } from "../../code/things.js";
import { piece } from "../../code/ui.js";
import {
  bow,
  cup,
  drips,
  heart,
  leaf,
  loveEyes,
  paw,
  penAt,
  steam,
  umbrella,
  water,
  wind,
} from "./props.js";
import { backdrop, createHearts, createRoses } from "./romance.js";

/* ---------- 时刻表（秒）---------- */
const AT = {
  ask: 0.1, // “对象？”
  leaf: 0.55, // 冷风
  panel: 1.2, // 面板弹出，“……有。”
  two: 1.34, // 多一行“人 2”，光里长出人 2
  love: 1.84, // 变粉
  dragon: 2.0,
  slap: 2.45, // 龙捂脸
  peek: 2.95, // 从指缝里偷看
  steps: [2.18, 2.38, 2.58], // 一步一步挪
  hug: 2.75, // 靠上，成了“从”
  more: 3.2, // “咖啡？”
  brolly: 3.86, // 人 2 先撑开伞
  water: 4.0,
  draw: 4.86, // “能画。”
  paint: 5.16,
  sip: 5.36,
  bonk: 5.6,
};
const FLOOR = 1240,
  TALL = 520,
  WORDS = Object.fromEntries(
    ["ask", "yes", "more", "no", "draw"].map((id) => [id, String(aq.param(id))]),
  );

/* ---------- 立体的部分：镜头里一个单位正好 300 像素（在人站的那一层）---------- */
const canvas = document.querySelector("#picture"),
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: "high-performance",
  });
renderer.setPixelRatio(1);
renderer.setSize(1080, 1920, false);
const scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(30, 1080 / 1920, 0.5, 60),
  post = createPost(renderer);
camera.position.z = 3.2 / Math.tan(Math.PI / 12);
camera.updateMatrixWorld();
/** 画面上的一点在世界里的哪里，z 是多深。 */
const world = (x, y, z = 0) => {
  const k = (camera.position.z - z) / camera.position.z;
  return [((x - 540) / 300) * k, ((960 - y) / 300) * k, z];
};
const screen = (p) => {
  const q = p.clone().project(camera);
  return [(q.x + 1) * 540, (1 - q.y) * 960];
};
const dragon = await createDragon(),
  hearts = createHearts(),
  roses = createRoses();
/** 地平线以下挡住龙：它是从地后面升起来的。只挡，不画。 */
const horizon = new THREE.Mesh(
  new THREE.PlaneGeometry(20, 10),
  new THREE.MeshBasicMaterial({ colorWrite: false }),
);
horizon.position.set(0, world(0, FLOOR - 6, -0.1)[1] - 5, -0.1);
horizon.renderOrder = -5;
/** 人和小东西画在这张透明的画布上，贴在镜头前正好铺满。 */
const layer = Object.assign(document.createElement("canvas"), { width: 1080, height: 1920 }),
  ctx = layer.getContext("2d"),
  film = new THREE.CanvasTexture(layer);
film.colorSpace = THREE.SRGBColorSpace;
film.generateMipmaps = false;
film.minFilter = THREE.LinearFilter;
const sheet = new THREE.Mesh(
  new THREE.PlaneGeometry(3.6, 6.4),
  new THREE.MeshBasicMaterial({
    map: film,
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    toneMapped: false,
  }),
);
film.premultiplyAlpha = true;
sheet.renderOrder = 8;
scene.add(backdrop, horizon, dragon.group, sheet, hearts.mesh, roses.group);

/* ---------- 网页的部分：面板、字、绿点 ---------- */
const one = thing("ren", "人"),
  two = thing("ren2", "人 2"),
  coffee = thing("cup", "咖啡"),
  loong = thing("dragon", "龙"),
  panel = movable("panel", "对象面板"),
  text = movable("words", "大字"),
  say = createSay(),
  ai = createAi();
/** 面板里一行多高、标题多高、放大几倍、上沿在哪。三行都要露在 y 1600 以上。 */
const [ROW, HEAD, PANEL, PANEL_TOP] = [21, 25, 3.9, 1270];
const list = document.createElement("div");
list.className = "objects";
list.dataset.theme = "dark";
list.innerHTML = `<div class="tab"><b>对象</b></div><div class="rows"><i class="wash"></i><i class="mark"></i></div>`;
{
  // 一行照搬关键帧面板里“人”那一行
  const from = await piece("keys-panel"),
    row = from.find('[role=treeitem][aria-label="人"][aria-level="2"]');
  for (const [i, name] of ["人", "人 2", "咖啡"].entries()) {
    const copy = row.cloneNode(true);
    copy.querySelector("[title]").textContent = name;
    copy.style.top = `${i * ROW}px`;
    copy.style.height = `${ROW}px`;
    copy.firstChild.style.height = `${ROW - 0.5}px`;
    list.querySelector(".rows").prepend(copy);
  }
}
const rows = [...list.querySelectorAll("[role=treeitem]")].toReversed(),
  [wash, mark, grown] = [
    list.querySelector(".wash"),
    list.querySelector(".mark"),
    list.querySelector(".rows"),
  ];
panel.el.append(list);
/** 人自己小声说的话：一个小白话框。 */
const whisper = Object.assign(document.createElement("div"), { className: "whisper" });
text.el.append(say.el, whisper);
document.body.append(panel.el, text.el, ai.el);

const SAYS = [
  { at: AT.panel + 0.08, until: AT.love + 0.08, text: WORDS.yes, size: 176 },
  { at: AT.water + 0.1, until: AT.draw - 0.1, text: WORDS.no, size: 176 },
  { at: AT.draw + 0.04, until: 9, text: WORDS.draw, size: 176 },
];
let whispered = "";
function drawWhisper(t, line, x, y, scale) {
  const u = t - line.at;
  whisper.style.display = u >= 0 && t < line.until ? "" : "none";
  if (u < 0 || t >= line.until) return;
  if (whispered !== line.text) {
    whispered = line.text;
    whisper.replaceChildren(
      ...[...line.text].map((c) =>
        Object.assign(document.createElement("span"), { textContent: c }),
      ),
    );
  }
  [...whisper.children].forEach((c, i) => {
    const k = spring(u - i * line.step, { freq: 4, damping: 0.55 });
    c.style.opacity = clamp((u - i * line.step) / 0.05);
    c.style.transform = `translateY(${((1 - k) * 26).toFixed(1)}px) scale(${lerp(0.6, 1, k).toFixed(3)})`;
  });
  const come = spring(u, { freq: 3.4, damping: 0.6 }),
    go = seg(t, line.until - 0.12, line.until);
  whisper.style.opacity = 1 - go;
  whisper.style.transform = `translate(${x}px,${y}px) scale(${(scale * lerp(0.5, 1, come)).toFixed(4)})`;
}

/* ---------- 镜头 ---------- */
/** 推多近、看着哪里：开头贴着它，面板一弹退开，最后慢慢凑过去看它喝咖啡。 */
const zoomAt = (t) =>
  chase(
    t,
    [
      [0, 1.62],
      [AT.panel, 1],
    ],
    { freq: 3.2, damping: 0.74 },
  ) +
  0.05 * seg(t, AT.hug, AT.water, ease.inOutQuad) * (t < AT.water ? 1 : 0) +
  0.2 * seg(t, AT.sip - 0.1, 6.4, ease.outCubic);
const lookAt = (t) =>
  t < AT.sip - 0.1 ? [540, lerp(1010, 1240, seg(t, AT.panel, AT.panel + 0.3))] : [440, 1130];

/**
 * 接上一场（all）的最后一帧：黑里只剩一个小小的“人”，叉着腿看你。第一帧和它同一个地方、一样大，然后镜头扑过去，0.32 秒到近景。
 * 数是照 all/word.js 收尾那一帧（12.783 秒）算的：脚下那一点、人的高、姿势。那边的镜头或者字的大小改了，这里跟着改。
 */
const JOIN = {
  x: 487.7,
  y: 591.8,
  h: 130.3,
  long: 0.32,
  pose: { ...STAND, fl: [-430, 0], fr: [430, 0], hip: [0, 560], top: [0, 900] },
};
/** 扑过去了几成；到了就一直是 1。 */
const rushed = (t) => seg(t, 0, JOIN.long, ease.inOutCubic);

/* ---------- 两个人 ---------- */
/** 挪到第几步了：一步一顿。 */
const stepped = (t) =>
  AT.steps.reduce((sum, at) => sum + spring(t - at, { freq: 3.4, damping: 0.7 }) / 3, 0);
const stepping = (t) => AT.steps.map((at) => Math.sin(clamp((t - at) / 0.17) * Math.PI));
/** “从”的左边：右腿收短，像那一点。 */
const LEFT = {
  ...STAND,
  hip: [10, 660],
  top: [118, 922],
  fl: [-350, 0],
  fr: [205, 190],
  bl: 0.45,
  br: -0.35,
  flatr: 0,
};
/** “从”的右边：靠过去；k 是后脚翘起来多少。 */
const popped = (k) => ({
  ...STAND,
  hip: [-10, 658],
  top: [-138, 920],
  fl: [-320, 0],
  fr: [lerp(345, 430, k), lerp(0, 190, k)],
  bl: 0.45,
  br: lerp(-0.7, 0.3, k),
  flatr: 1 - k,
});

function person1(t) {
  let pose = STAND,
    look = [0, 0],
    mood = "plain",
    x = 540,
    lift = 0;
  if (t < AT.two) {
    // 不好意思：眼睛看别处，脚尖在地上画圈
    const shy = 1 - seg(t, AT.panel, AT.panel + 0.1),
      a = t * 8.2;
    pose = mix(
      STAND,
      {
        ...STAND,
        hip: [-46, 655],
        top: [-18 + 26 * Math.sin(t * 4.1), 930],
        fr: [345 + 70 * Math.cos(a), 34 + 20 * Math.sin(a)],
        br: 0.5,
        flatr: 0,
      },
      shy,
    );
    // 0.86 偷瞄你一眼，马上又挪开
    const glance = seg(t, 0.84, 0.9) * (1 - seg(t, 1.06, 1.12));
    look = [
      lerp(lerp(-0.95, 0.05, glance), 0, 1 - shy),
      lerp(lerp(0.5, -0.05, glance), -0.9, 1 - shy),
    ];
    mood = shy < 0.5 ? "wide" : "plain";
    // 刚接过来还是上一场的样子；镜头扑近的时候收腿、把眼睛挪开，眨一下眼换神情
    pose = mix(JOIN.pose, pose, rushed(t));
    const aside = seg(t, 0.16, 0.32);
    look = look.map((v) => v * aside);
    if (t < 0.34) mood = "wide";
  } else if (t < AT.love) {
    // 光一亮，往左一跳
    const u = t - AT.two,
      k = ease.outCubic(clamp(u / 0.24));
    x = lerp(540, 322, k);
    lift = 110 * Math.sin(clamp(u / 0.24) * Math.PI);
    pose = mix(
      mix(
        STAND,
        { ...STAND, fl: [-280, 60], fr: [240, 90], top: [-70, 925] },
        Math.sin(clamp(u / 0.24) * Math.PI),
      ),
      crouch(0.5),
      Math.max(0, 1 - spring(u - 0.24, { freq: 3.4, damping: 0.4 })) * (u > 0.24 ? 1 : 0),
    );
    look = [1, 0.05];
    mood = "wide";
  } else if (t < AT.water) {
    const s = stepping(t),
      near = seg(t, AT.hug - 0.12, AT.hug + 0.1, ease.inOutQuad);
    x = lerp(322, 398, stepped(t));
    pose = {
      ...STAND,
      top: [30 * (s[0] - s[1] + s[2]), 940 - 14 * (s[0] + s[1] + s[2])],
      fr: [330, 85 * (s[0] + s[2])],
      fl: [-330, 85 * s[1]],
    };
    pose = mix(pose, LEFT, spring(t - AT.hug + 0.04, { freq: 2.6, damping: 0.5 }));
    look = [lerp(1, 0.4, near), 0];
    mood = "wide";
    if (t > AT.hug + 0.05) mood = "happy";
    const turn = seg(t, AT.more - 0.08, AT.more + 0.06); // 转过来冲你挤眼
    if (turn > 0) {
      look = [lerp(0.4, -0.1, turn), 0];
      mood = "plain";
    }
    const heave = 0.5 + 0.5 * Math.sin((t - AT.hug) * 3.6);
    if (t > AT.hug) pose.top = [pose.top[0], pose.top[1] + 12 * heave];
  } else {
    // 浇透了：先被砸扁，再耷拉着；抬头看见咖啡，凑过去
    const u = t - AT.water,
      squash = clamp(u / 0.06) * Math.exp(-Math.max(0, u - 0.1) * 5),
      sulk = seg(u, 0.16, 0.4, ease.outCubic),
      perk = spring(t - AT.draw - 0.02, { freq: 2.6, damping: 0.6 });
    x = lerp(398, 226, seg(t, AT.draw - 0.36, AT.draw + 0.02, ease.inOutCubic));
    const shuffle = Math.sin(seg(t, AT.draw - 0.36, AT.draw + 0.02) * Math.PI * 4) * 60;
    pose = mix(
      {
        ...STAND,
        hip: [0, 600],
        top: [-70, 838],
        fl: [-300, Math.max(0, shuffle)],
        fr: [300, Math.max(0, -shuffle)],
        bl: 0.9,
        br: -1,
      },
      crouch(1.1),
      squash,
    );
    pose = mix(pose, { ...STAND, top: [40, 945] }, perk);
    look = [lerp(0, 0.9, perk), lerp(-0.7, lerp(-0.1, -0.3, perk), sulk)];
    mood = t < AT.water + 0.3 ? "shut" : perk > 0.3 ? "wide" : "sad";
    // 喝：往后一仰，伸过去，咚，弹回来，再贴上，美滋滋
    const windUp =
        seg(t, AT.sip - 0.12, AT.sip, ease.outQuad) * (1 - seg(t, AT.sip, AT.sip + 0.08)),
      reach = keys(t, [
        [AT.sip, 0],
        [AT.bonk, 1, ease.inCubic],
        [AT.bonk + 0.12, 0.72, ease.outCubic],
        [AT.bonk + 0.36, 0.86, ease.inOutQuad],
        [6.4, 0.9],
      ]);
    pose = mix(pose, { ...STAND, hip: [-60, 640], top: [-150, 900] }, windUp);
    pose = mix(
      pose,
      { ...STAND, hip: [30, 520], top: [396, 628], fl: [-300, 0], fr: [250, 0], bl: 0.7, br: -0.9 },
      reach,
    );
    if (t > AT.sip) mood = "shut";
    if (t > AT.bonk) mood = t < AT.bonk + 0.2 ? "dizzy" : "happy";
    if (t > AT.sip) look = [0.35, 0];
  }
  return { x, y: FLOOR - lift, h: TALL, pose, look, mood };
}
function person2(t) {
  const u = t - AT.two - 0.1,
    s = stepping(t),
    k = spring(u, { freq: 3, damping: 0.42 });
  let x = lerp(752, 684, stepped(t)),
    pose = {
      ...STAND,
      top: [-24 * (s[0] - s[1] + s[2]), 940 - 14 * (s[0] + s[1] + s[2])],
      fl: [-330, 85 * (s[0] + s[2])],
      fr: [330, 85 * s[1]],
    },
    look = [-1, 0.05],
    mood = "wide";
  if (t < AT.love - 0.1) {
    look = [lerp(0, -1, seg(t, AT.two + 0.28, AT.two + 0.34)), 0];
    mood = "plain";
  }
  pose = mix(
    pose,
    popped(Math.sin(seg(t, AT.hug + 0.06, AT.hug + 0.46) * Math.PI)),
    spring(t - AT.hug + 0.04, { freq: 2.6, damping: 0.5 }),
  );
  if (t > AT.hug + 0.05) mood = "happy";
  if (t > AT.more + 0.3) {
    // 听见“咖啡”，睁眼，慢慢扭头看它，再看天
    mood = "small";
    look = [
      lerp(-1, 0.2, seg(t, AT.brolly - 0.22, AT.brolly - 0.14)),
      lerp(0, 0.95, seg(t, AT.brolly - 0.22, AT.brolly - 0.14)),
    ];
  }
  if (t > AT.brolly - 0.1) {
    const away = seg(t, AT.brolly - 0.1, AT.water, ease.outCubic);
    x = lerp(684, 780, away);
    x = lerp(x, 852, seg(t, AT.draw - 0.4, AT.draw - 0.05, ease.inOutCubic));
    pose = mix(pose, STAND, away);
    look = [lerp(-0.85, 0.75, seg(t, 4.3, 4.36)), 0];
    if (t > AT.draw + 0.1) look = [-0.9, -0.2];
    // 最后斜眼看你：真拿它没办法
    if (t > AT.bonk + 0.25) look = [lerp(-0.9, 0, seg(t, AT.bonk + 0.25, AT.bonk + 0.31)), 0];
    mood = "small";
  }
  return {
    x,
    y: FLOOR,
    h: 492 * clamp(k, 0.01, 2),
    wide: lerp(1.25, 1, clamp(k, 0, 1.3)),
    pose,
    look,
    mood,
    seen: u > 0,
  };
}
/** 眨眼：几个时刻各眨一下。 */
const blinkAt = (t, moments) =>
  Math.max(...moments.map((at) => (Math.abs(t - at) < 0.07 ? 1 - Math.abs(t - at) / 0.07 : 0)));

const shadow = (x, w, dark) => {
  ctx.fillStyle = `rgb(20 8 24 / ${dark})`;
  ctx.beginPath();
  ctx.ellipse(x, FLOOR + 6, w, w * 0.075, 0, 0, 7);
  ctx.fill();
};

/** 画布上的一块，算上镜头以后在画面的哪里。 */
const seen = ([left, top, right, low]) => {
  const m = ctx.getTransform();
  return [m.a * left + m.e, m.d * top + m.f, m.a * right + m.e, m.d * low + m.f];
};

function drawTwo(t) {
  const b = person2(t),
    wet = t >= AT.water;
  if (b.seen) {
    // 长出来的那团光
    const u = t - AT.two,
      glow = clamp(u / 0.1) * (1 - seg(u, 0.16, 0.5));
    shadow(b.x, 230, 0.32);
    if (t > AT.brolly - 0.04) {
      const open = spring(t - AT.brolly, { freq: 4, damping: 0.42 }),
        [ux, uy] = headPoint(b, 0, 0);
      umbrella(
        ctx,
        ux + 92,
        uy + 60,
        215,
        open,
        0.1 + 0.05 * Math.sin(t * 5) - 0.1 * Math.exp(-(t - AT.water) * 8) * (t > AT.water ? 1 : 0),
      );
    }
    two.at(seen([b.x - 0.5 * b.h, FLOOR - b.h * 1.12, b.x + 0.5 * b.h, FLOOR]));
    two.draw(ctx, () => {
      const who = { ...b, blink: blinkAt(t, [2.32, 4.5, 5.2]) };
      ctx.save();
      ctx.translate(b.x, 0);
      ctx.scale(b.wide, 1);
      ctx.translate(-b.x, 0);
      paintRen(ctx, { ...who, fill: "#fff1f4" });
      blush(ctx, who, spring(t - AT.love, { freq: 3, damping: 0.5 }) * (wet ? 0.6 : 1), b.look[0]);
      const fall = t - AT.two - 0.22; // 蝴蝶结从上面掉下来，扣一下
      if (fall > 0)
        bow(
          ctx,
          who,
          420 * (1 - clamp(fall / 0.14)) ** 1 * (1 - clamp(fall / 0.14)),
          fall > 0.14 ? Math.exp(-(fall - 0.14) * 12) * Math.cos((fall - 0.14) * 40) : -0.4,
          t,
        );
      ctx.restore();
    });
    if (glow > 0.01) {
      const r = lerp(120, 520, ease.outCubic(clamp(u / 0.4))),
        g = ctx.createRadialGradient(b.x, FLOOR - 250, 0, b.x, FLOOR - 250, r);
      g.addColorStop(0, `rgb(250 255 232 / ${glow})`);
      g.addColorStop(0.4, `rgb(214 244 160 / ${glow * 0.75})`);
      g.addColorStop(1, "rgb(200 233 140 / 0)");
      ctx.fillStyle = g;
      ctx.fillRect(b.x - r, FLOOR - 250 - r, r * 2, r * 2);
    }
  }
}
function drawOne(t) {
  const a = person1(t),
    wet = t >= AT.water;
  shadow(a.x, 240 - (FLOOR - a.y) * 0.4, 0.34 * seg(t, 0.1, 0.3));
  one.at(seen([a.x - 0.5 * a.h, a.y - a.h * 1.05, a.x + 0.5 * a.h, a.y]));
  one.draw(ctx, () => {
    const hearted = t > AT.love + 0.06 && t < AT.hug + 0.06,
      who = { ...a, blink: blinkAt(t, [0.34, AT.panel - 0.06, 4.7]) },
      wink = seg(t, AT.more + 0.16, AT.more + 0.24);
    paintRen(ctx, { ...who, fill: wet ? "#dfeaf2" : "#f7f7f7", eye: hearted ? null : "#141414" });
    if (hearted)
      loveEyes(ctx, who, spring(t - AT.love - 0.06, { freq: 4, damping: 0.45 }), a.look[0], t);
    blush(
      ctx,
      who,
      t < AT.love
        ? 0.55 * seg(t, 0, 0.3)
        : wet
          ? t > AT.bonk + 0.2
            ? spring(t - AT.bonk - 0.2, { freq: 3, damping: 0.5 })
            : 0
          : spring(t - AT.love, { freq: 3, damping: 0.5 }),
      a.look[0],
    );
    if (wink > 0 && !wet) {
      // 贼兮兮地挑两下眉毛
      const up = 16 * Math.abs(Math.sin((t - AT.more) * 9));
      const [ex, ey] = headPoint(who, 0, 34 - up);
      ctx.strokeStyle = "#141414";
      ctx.lineWidth = 9;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (const s of [-1, 1]) {
        ctx.moveTo(ex + s * 10, ey + (s > 0 ? 6 : 4));
        ctx.lineTo(ex + s * 34, ey - (s > 0 ? 6 : 2));
      }
      ctx.stroke();
    }
    if (wet) drips(ctx, who, t, AT.water + 0.18);
  });
  return a;
}

/* ---------- 每一帧 ---------- */
frame((t) => {
  const zoom = zoomAt(t),
    [lx, ly] = lookAt(t),
    [qx, qy] = quake(t, AT.water, { amount: 26 }).map(
      (v, i) => v + quake(t, AT.bonk, { amount: 16 })[i] + quake(t, AT.slap, { amount: 8 })[i],
    );
  // 开头从小小一个推到近景：大小按倍数匀着变，脚下那一点走直线
  const near = rushed(t),
    small = JOIN.h / TALL,
    size = small * (zoom / small) ** near,
    k = (size - small) / (zoom - small || 1),
    foot = [
      lerp(JOIN.x, 540 + (540 - lx) * (zoom - 1), k),
      lerp(JOIN.y, FLOOR + (FLOOR - ly) * (zoom - 1), k),
    ];
  const cam =
    near < 1
      ? new DOMMatrix()
          .translate(...foot)
          .scale(size)
          .translate(-540, -FLOOR)
      : new DOMMatrix().translate(qx, qy).translate(lx, ly).scale(zoom).translate(-lx, -ly);
  const pink = t < AT.water ? seg(t, AT.love, AT.love + 0.5, ease.outCubic) : 0,
    cold = seg(t, AT.water - 0.02, AT.water + 0.05),
    warm = seg(t, AT.paint, AT.paint + 0.3);

  /* 布景 */
  const bg = backdrop.material.uniforms,
    spotX = t < AT.two ? 540 : lerp(540, 545, seg(t, AT.two, AT.two + 0.2));
  bg.uT.value = t;
  bg.uPink.value = pink;
  bg.uCold.value = cold;
  bg.uLamp.value = seg(t, 0.1, 0.3);
  bg.uWarm.value = warm;
  bg.uSpot.value.set(
    spotX,
    FLOOR,
    (t < AT.two ? 1 : lerp(1, 1.5, ease.outCubic(clamp((t - AT.two) / 0.3)))) *
      lerp(1, 1.5, 1 - 1 / zoom),
  );

  /* 龙：升起来，瞪眼，捂脸，偷看；水一来沉下去 */
  const rise =
    spring(t - AT.dragon, { freq: 1.9, damping: 0.62 }) *
    (1 - seg(t, AT.water + 0.06, AT.water + 0.4, ease.inCubic));
  dragon.group.visible = rise > 0.002 && t > AT.dragon;
  if (dragon.group.visible) {
    const y = lerp(-4.6, 0.92, rise) + 0.04 * Math.sin(t * 2.2),
      sway = 0.06 * Math.sin(t * 1.9),
      scale = 2.3;
    dragon.set({
      t,
      length: 9,
      spine: (u) => [sway + 0.7 * Math.sin(u * 5 + t) * u, y - 0.1 - u * 2.6, -2.9 - u * 7],
      head: {
        at: [sway, y, -2.1],
        look: [sway * 3, y - 0.9 + 0.1 * Math.sin(t * 2), 9],
        roll: 0.05 * Math.sin(t * 1.7),
        scale,
      },
      jaw:
        t < AT.slap ? 0.5 * seg(t, AT.dragon + 0.12, AT.dragon + 0.24) : t > AT.water ? 0.55 : 0.12,
      eyes: {
        look: [
          lerp(-0.05, 0.1, seg(t, 3.3, 3.4)),
          t < AT.slap ? -0.5 : lerp(0.05, -0.35, seg(t, AT.peek + 0.3, AT.peek + 0.42)),
        ],
        mood: "wide",
      },
      mane: 0.7,
    });
    dragon.light({
      key: [-0.4, 0.9, 0.7],
      keyColor: wetColor(t, "#fff0ee", "#cfe2f2"),
      keyPower: 1,
      sky: wetColor(t, "#ff9ec2", "#3c4c60"),
      ground: wetColor(t, "#b0406c", "#1a2430"),
    });
  }
  if (dragon.group.visible) {
    const [ex, ey] = screen(dragon.anchor("eyeL")),
      [rx, ry] = screen(dragon.anchor("eyeR"));
    loong.at([
      Math.max(30, ex - 330),
      Math.max(150, ey - 420),
      Math.min(1050, rx + 330),
      Math.min(FLOOR, ry + 420),
    ]);
  }
  loong.carry(dragon.group, camera);
  hearts.set(t, AT.love + 0.02, AT.water);
  roses.set(t, AT.love + 0.05, AT.water);

  /* 画布上的人和小东西 */
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, 1080, 1920);
  ctx.setTransform(cam);
  if (dragon.group.visible) {
    const left = screen(dragon.anchor("eyeL")),
      right = screen(dragon.anchor("eyeR"));
    const cover =
        spring(t - AT.slap + 0.1, { freq: 3.2, damping: 0.6 }) *
        (1 - seg(t, AT.water, AT.water + 0.14)),
      gap = spring(t - AT.peek, { freq: 2.2, damping: 0.6 });
    loong.draw(ctx, () => {
      paw(ctx, ...left, -1, 98, cover, 0, t);
      paw(ctx, right[0], right[1] + 46 * gap, 1, 98, cover, gap * 1.25, t);
    });
  }
  drawTwo(t);
  /* 咖啡在两个人中间：挡着人 2，人凑过去的时候在它前面 */
  const drawn = seg(t, AT.draw, AT.draw + 0.36, ease.inOutQuad),
    cupAt = [566, FLOOR + 4],
    hitIt = t - AT.bonk,
    turn = hitIt < 0 ? 0 : 2 * Math.PI * ease.outCubic(clamp(hitIt / 0.62)),
    tip = hitIt < 0 ? 0 : 0.13 * Math.exp(-hitIt * 5) * Math.sin(hitIt * 26);
  if (drawn > 0) {
    if (t > AT.paint)
      shadow(
        cupAt[0],
        236 * Math.max(0.12, Math.abs(Math.cos(turn))),
        0.34 * seg(t, AT.paint, AT.paint + 0.1),
      );
    coffee.at(seen([cupAt[0] - 240, FLOOR - 340, cupAt[0] + 280, FLOOR + 10]));
    coffee.draw(ctx, () => {
      const hot =
        seg(t, AT.paint + 0.12, AT.paint + 0.3) * (hitIt < 0 ? 1 : 0.0 + seg(hitIt, 0.5, 0.75));
      cup(ctx, {
        x: cupAt[0],
        y: cupAt[1],
        draw: drawn,
        paint: ease.outCubic(seg(t, AT.paint, AT.paint + 0.18)),
        turn,
        lean: tip,
        s: 1 + 0.08 * Math.exp(-Math.max(0, t - AT.paint) * 9) * (t > AT.paint ? 1 : 0),
        t,
      });
      steam(ctx, cupAt[0], FLOOR - 312, t, hot);
    });
  }
  const me = drawOne(t);
  if (t < AT.panel + 0.3) {
    // 冷风；叶子飘过来，在脑门上贴一下，又被吹走
    wind(ctx, t, AT.leaf, AT.panel + 0.14);
    const [hx, hy] = headPoint(me, 0, 0),
      p = keys(t, [
        [AT.leaf, [60, 560]],
        [AT.leaf + 0.26, [hx - 34, hy + 30], ease.outQuad],
        [AT.leaf + 0.42, [hx - 10, hy + 22], ease.linear],
        [AT.panel + 0.2, [1300, 620], ease.inQuad],
      ]),
      stuck = seg(t, AT.leaf + 0.22, AT.leaf + 0.28) * (1 - seg(t, AT.leaf + 0.42, AT.leaf + 0.48));
    if (t > AT.leaf)
      leaf(
        ctx,
        p[0],
        p[1] + (1 - stuck) * 22 * Math.sin(t * 11),
        44,
        lerp(t * 7, 0.5 + 0.2 * Math.sin(t * 40), stuck),
        lerp(Math.cos(t * 10), 0.9, stuck) || 0.05,
      );
  }
  water(ctx, t, AT.water, 398, FLOOR - 540, FLOOR);
  if (hitIt > 0 && hitIt < 0.3) {
    // 咚：撞的那一点炸出几道线
    const r = 40 + 90 * ease.outCubic(hitIt / 0.3);
    ctx.strokeStyle = "#fff6df";
    ctx.lineCap = "round";
    ctx.lineWidth = 11 * (1 - hitIt / 0.3);
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = -2.9 + i * 0.44;
      ctx.moveTo(414 + Math.cos(a) * r, 880 + Math.sin(a) * r);
      ctx.lineTo(414 + Math.cos(a) * (r + 46), 880 + Math.sin(a) * (r + 46));
    }
    ctx.stroke();
  }
  for (const [i, at] of [AT.bonk + 0.3, AT.bonk + 0.5].entries()) {
    // 还是美滋滋：冒两颗小心
    const u = t - at;
    if (u > 0)
      heart(
        ctx,
        294 + i * 60 + 18 * Math.sin(u * 6),
        760 - 210 * u,
        58 * spring(u, { freq: 3, damping: 0.5 }),
        "#ff5c86",
        0.2 - i * 0.4,
      );
  }
  film.needsUpdate = true;

  /* 面板 */
  const come = spring(t - AT.panel, { freq: 3.2, damping: 0.6 }),
    third = spring(t - AT.paint, { freq: 3, damping: 0.6 }),
    second = spring(t - AT.two, { freq: 3, damping: 0.55 }),
    // “人 2”蹦出来：整个面板跟着一鼓，外圈亮一下
    pop = t < AT.two ? 0 : Math.exp(-(t - AT.two) * 6),
    scale = PANEL * (1 + 0.05 * pop * Math.cos((t - AT.two) * 18));
  list.style.display = t >= AT.panel ? "" : "none";
  list.style.opacity = clamp((t - AT.panel) / 0.06);
  list.style.transform = `translate(${520 - 125 + qx * 0.6}px,${lerp(PANEL_TOP + 124, PANEL_TOP, come) + qy * 0.6}px) scale(${(scale * lerp(0.7, 1, come)).toFixed(4)})`;
  list.style.boxShadow =
    pop > 0.01
      ? `0 0 0 ${(0.6 + 1.6 * pop).toFixed(2)}px rgb(200 233 140 / ${(0.3 + 0.7 * pop).toFixed(3)}), 0 0 ${(26 * pop).toFixed(1)}px rgb(200 233 140 / ${(0.8 * pop).toFixed(3)}), 0 14px 34px #000b`
      : "";
  grown.style.height = `${(ROW * (1 + clamp(second, 0, 1.2) + clamp(third, 0, 1.2))).toFixed(2)}px`;
  rows.forEach((row, i) => {
    const at = [AT.panel, AT.two, AT.paint][i],
      shown = i ? spring(t - at, { freq: 3.4, damping: 0.6 }) : 1;
    row.style.visibility = t >= at ? "" : "hidden";
    row.style.transform = `translateX(${((1 - shown) * 90).toFixed(2)}px) scale(${(i === 1 ? 1 + 0.22 * pop : 1).toFixed(4)})`;
  });
  const fresh = t < AT.paint ? 1 : 2,
    u = t - (fresh === 1 ? AT.two : AT.paint);
  mark.style.top = wash.style.top = `${fresh * ROW}px`;
  mark.style.height = wash.style.height = `${ROW - 0.5}px`;
  mark.style.opacity = u > 0 ? 1 : 0;
  wash.style.opacity = u > 0 ? 0.12 + 0.75 * Math.exp(-u * 4.5) : 0;
  mark.style.zIndex = wash.style.zIndex = 2;
  if (t >= AT.panel)
    panel.at([
      520 - 125 * PANEL,
      PANEL_TOP,
      520 + 125 * PANEL,
      PANEL_TOP + (HEAD + ROW * (t > AT.paint ? 3 : 2)) * PANEL,
    ]);
  else panel.at();

  /* 字 */
  say.draw(t, SAYS);
  const [hx, hy] = headPoint(me, 0, 0),
    at = cam.transformPoint(new DOMPoint(hx, hy));
  const grow = near < 1 ? size / zoom : 1; // 白话框跟着镜头一起变大；它高 144，绕左下角缩放
  if (t < AT.panel + 0.1)
    drawWhisper(
      t,
      { at: AT.ask, until: AT.leaf + 0.5, text: WORDS.ask, step: 0.13 },
      at.x + 110 * grow,
      at.y + 84 * grow - 144,
      grow,
    );
  else
    drawWhisper(
      t,
      { at: AT.more, until: AT.water + 0.02, text: WORDS.more, step: 0.12 },
      40,
      560,
      1,
    );
  // 小声说话的时候框跟着白话框走
  if (whisper.style.display !== "none")
    text.at(
      t < AT.panel + 0.1
        ? [at.x + 110 * grow, at.y - 60 * grow, at.x + 470 * grow, at.y + 90 * grow]
        : [40, 560, 400, 710],
    );
  else if (t < AT.love || t > AT.water) text.at([60, 230, 900, 440]);
  else text.at();

  /* 绿点：拿着笔画杯子 */
  const pen = penAt(drawn),
    done = AT.draw + 0.4,
    dot = keys(t, [
      [AT.draw - 0.3, [930, 1330]],
      [AT.draw, [cupAt[0] + penAt(0)[0], cupAt[1] + penAt(0)[1]], ease.inOutCubic],
    ]);
  const spot =
    t < AT.draw
      ? dot
      : t < done
        ? [cupAt[0] + pen[0], cupAt[1] + pen[1]]
        : [
            lerp(cupAt[0] + penAt(1)[0], 880, seg(t, done, done + 0.3, ease.outCubic)),
            lerp(cupAt[1] + penAt(1)[1], 790, seg(t, done, done + 0.3, ease.outCubic)),
          ];
  let p = cam.transformPoint(new DOMPoint(...spot));
  if (coffee.moved()) {
    // 杯子挪开了，笔也跟过去画
    const q = new DOMMatrix(coffee.matrix()).transformPoint(p),
      along = seg(t, AT.draw - 0.3, AT.draw) * (1 - seg(t, done, done + 0.3));
    p = { x: lerp(p.x, q.x, along), y: lerp(p.y, q.y, along) };
  }
  ai.draw(t, {
    x: p.x,
    y: p.y,
    show: seg(t, AT.draw - 0.3, AT.draw - 0.2) * (1 - seg(t, done + 0.2, done + 0.35)),
    busy: 1,
    since: t > done - 0.04 ? t - done + 0.04 : 9,
  });

  /* 柔光 */
  post.set({
    uT: t,
    uSoft: 0.2 * pink + 0.06 * warm,
    uBloom: lerp(0.5, 0.35, pink),
    uDark: lerp(0.42, 0.16, pink),
    uGray: 0.12 * cold * (1 - warm),
    uGrain: 0.028,
    uTint: [1, lerp(1, 0.985, pink), 1],
  });
  post.render(scene, camera);
});

/** 粉的时候用前一个颜色，水浇下来以后用后一个。 */
function wetColor(t, before, after) {
  return t < AT.water ? before : after;
}
