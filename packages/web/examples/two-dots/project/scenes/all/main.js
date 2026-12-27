// 第 7 场“专业软件那一套”，12.8 秒。你一样一样考它，它秒答“有。”；越考越快；最后几百块真界面拼成一个大大的“有”。
// 时刻在 times.js。开头的唱片在 open.js；八问八答在 eight.js、eight2.js；快闪的十六样在 fast.js；最后拼字在 word.js；大字“有”是 you.js。
// 这个文件只管共用的东西：台子、镜头、“人”、箭头、小牌子、大字、数字，哪一段该出来哪一段收起。
import { createCursor, createKeys } from "../../code/hands.js";
import { clamp, ease, lerp, noise, quake, seg, spring } from "../../code/motion.js";
import { breathe, createShadow, createStage, movable, SPLIT } from "../../code/stage.js";
import { frame } from "../../code/things.js";
import { createActor } from "./actor.js";
import { show } from "./draw.js";
import { back, box, change, cut, HIT, HOME, keyframes, speed, spotIn } from "./eight.js";
import { captions, colour, sound } from "./eight2.js";
import { countUp, createFast, nameList } from "./fast.js";
import { createOpen } from "./open.js";
import { ASK, COUNT, EXPORT, FAST, PULL } from "./times.js";
import { createWord } from "./word.js";
import { createYou } from "./you.js";

const lines = (id) => String(aq.param(id)).split(/\s+/).filter(Boolean),
  asks = lines("asks"),
  lasts = lines("last");
await Promise.all(
  ["900 124px", "700 60px"].map((font) => document.fonts.load(`${font} "Noto Sans SC"`, "有剪辑")),
);

/* ---------- 台子 ---------- */
const stage = createStage(),
  view = box("left:-120px;top:-120px;width:1320px;height:1250px;overflow:hidden"), // 画面里的一切都在这里面，滤镜加在它身上
  inner = box("left:120px;top:120px;width:1080px;height:1130px"),
  far = box(""), // “人”身后的
  near = box(""), // “人”身前的
  yes = movable("yes", "有"),
  who = movable("ren", "人"),
  board = movable("panel", "界面"),
  text = movable("words", "功能名"),
  asking = movable("ask", "问题牌子"),
  big = createYou(),
  actor = createActor(),
  shadow = createShadow(),
  you = createCursor(),
  caps = createKeys();
stage.world.append(view);
view.append(inner);
yes.el.append(big.el);
who.el.append(shadow.el, actor.el);
inner.append(far, yes.el, who.el, near);
board.el.style.top = "0";
stage.panel.append(board.el);
const open = createOpen(lines("open")),
  word = await createWord(
    document.querySelector("#word"),
    lasts,
    ["brand", "what"].map((id) => String(aq.param(id))),
  );
document.body.append(stage.el, open.el, word.over);

/* ---------- 八问八答 ---------- */
const SHOTS = await Promise.all([
  cut(),
  speed(),
  back(),
  keyframes(),
  change(),
  colour(),
  sound(),
  captions(asks),
]);
for (const shot of SHOTS) {
  shot.own = [box("", ...shot.back), box("", ...shot.front), box("", ...shot.panel)];
  far.append(shot.own[0]);
  near.append(shot.own[1]);
  board.el.append(shot.own[2]);
  stage.over.append(...(shot.over ?? []));
}
const lamps = SHOTS[6].lamps;
big.el.append(lamps);
const fast = await createFast(far, near);
board.el.append(fast.column);

const tag = document.createElement("div"),
  name = document.createElement("div"),
  count = document.createElement("div"),
  seal = createYou({ dot: false });
const END = FAST.from + FAST.long * (FAST.count - 1) + EXPORT; // “导出”弹出来的时刻
const LINE = 66; // 那列名字一行多高
const roll = document.createElement("div"),
  shelf = document.createElement("div"),
  names = nameList(fast.names),
  upTo = countUp(names, fast.names),
  rolled = names.map((one, n) => {
    const el = document.createElement("div");
    el.textContent = one;
    el.style.top = `${n * LINE}px`;
    shelf.append(el);
    return el;
  });
roll.className = "roll";
roll.append(shelf);
tag.className = "ask";
name.className = "name";
count.className = "count";
stage.over.append(text.el, asking.el, caps.el, you.el);
text.el.append(roll, seal.el, name, count);
asking.el.append(tag);

const write = (el, words) => el.textContent !== words && (el.textContent = words);
const clear = () => {
  for (let i = 0; i < 6; i++) big.stroke(i);
};
let last = -1;
/** 哪一样在台上，别的收起来。 */
function only(index) {
  if (index === last) return;
  SHOTS.forEach((shot, i) => {
    for (const el of shot.own) show(el, i === index);
    if (i !== index) for (const el of shot.over ?? []) show(el, false);
  });
  last = index;
}
let split = 0;
const setSplit = (y) => {
  if (y === split) return;
  split = y;
  stage.split(y);
  view.style.height = `${y + 120}px`;
};

/** 小牌子：问的时候弹出来，“有。”砸下来时被撞飞。 */
function drawTag(u, words, at) {
  show(tag, !!at && u < HIT + 0.34);
  if (!at || u >= HIT + 0.34) return;
  write(tag, words);
  const k = spring(u, { freq: 5, damping: 0.45 }),
    v = Math.max(0, u - HIT + 0.02);
  tag.style.transform = `translate(${(at.x - 900 * v).toFixed(1)}px,${(at.y - 1500 * v + 4200 * v * v).toFixed(1)}px) rotate(${(lerp(12, -3, k) - 260 * v).toFixed(2)}deg) scale(${lerp(0.4, 1, k).toFixed(4)})`;
  tag.style.opacity = clamp(u / 0.03);
  asking.at([at.x, at.y, at.x + 80 + 124 * [...words].length, at.y + 172]);
}

/* ---------- 每一帧 ---------- */
function drawAsk(t) {
  const n = Math.min(7, Math.floor((t - ASK.from) / ASK.long + 1e-6)),
    u = t - ASK.from - n * ASK.long,
    shot = SHOTS[n];
  only(n);
  fast.draw(0, false);
  const s = shot.draw(u);
  setSplit(s.split ?? SPLIT);
  clear();
  big.set({ ...HOME, ...s.big });
  if (s.strokes) for (let i = 0; i < 6; i++) big.stroke(i, s.strokes(i));
  yes.at(s.big.show === false ? undefined : [60, 190, 900, 1040]);
  show(lamps, n === 6);
  if (n === 6) lamps.setAttribute("transform", big.face.getAttribute("transform"));
  // “人”：站在地上，或者站在“有”的那一横上
  const r = { ...s.ren };
  if (s.seat) {
    const [x, y] = big.spot(s.seat.on);
    r.x = lerp(r.x ?? x, x, s.seat.k);
    r.y = lerp(r.y ?? y, y, s.seat.k) - (s.seat.up ?? 0);
    if (s.seat.sway)
      r.rot =
        (r.rot ?? 0) + clamp((big.spot([951, 739])[1] - big.spot([50, 739])[1]) / 10, -30, 30);
  }
  drawRen(r, s.suit, s.ren.show !== false);
  drawTag(u, asks[n], s.tag && { ...s.tag, ...(s.tag.away ? { x: s.tag.x - 500 } : {}) });
  for (const el of [name, count, roll]) show(el, false);
  seal.set({ show: false });
  if (view.style.filter) view.style.filter = "";

  // 手
  const h = s.hand;
  if (h.show === 0) you.draw({ x: 0, y: 0, show: 0 });
  else if (h.byPiece) {
    const { p, x, y, scale, el, h: high } = h.byPiece,
      [cx, cy] = spotIn(p, el);
    you.go(
      u,
      [[0, x + cx * scale + 10, y + (cy + el.offsetHeight * (0.5 - high)) * scale]],
      h.clicks,
      { hold: [[0, HIT + 0.05]] },
    );
  } else if (h.follow) you.go(u, [[0, ...h.follow]], h.clicks ?? [], h);
  else you.go(u, h.stops, h.clicks ?? [HIT], h);
  caps.draw(u, shot.keys ? [shot.keys] : [], { x: 540, y: 1846, scale: 1.05 });

  // 镜头：换一样推一下，“有。”落下来一震
  const live = breathe(t, 0.8),
    come = ease.outCubic(clamp(u / 0.12)),
    push = Math.exp(-Math.max(0, u - HIT) * 9) * (u >= HIT ? 1 : 0);
  let [x, y, turn] = [live.x + (n % 2 ? 1 : -1) * 120 * (1 - come), live.y, live.turn];
  for (const [at, amount] of [[HIT, 34], ...(s.quakes ?? [])]) {
    const q = quake(u, at, { amount, decay: 11, seed: 3 + n });
    x += q[0];
    y += q[1] + (u > at ? amount * 0.5 * Math.exp(-(u - at) * 16) : 0);
    turn += q[2] * 0.7;
  }
  stage.camera({
    x,
    y,
    turn,
    zoom: 1.004 + 0.05 * (1 - come) + 0.045 * push + 0.012 * seg(u, HIT, ASK.long),
    at: [540, 800],
  });
  stage.paint({ bg: s.bg, floor: 0, glow: 0.13 });
  board.at([0, split, 1080, 1920]);
}

function drawRen(state, suit, on = true) {
  show(who.el, on);
  if (!on) return who.at();
  // 站在字前面时，身后垫一圈深色的边，白的人才看得清
  actor.draw(
    state,
    suit ?? { layers: [{ fill: "#0000", stroke: "rgb(0 0 0 / .22)", width: 60, dx: 5, dy: 9 }] },
  );
  shadow.set({
    x: state.x,
    y: 1040,
    w: 430 * (state.h / 480),
    lift: 0,
    dark: state.shadow ?? 0,
    show: state.shadow ? 1 : 0,
  });
  who.at(actor.box());
}

function drawFast(t) {
  only(-2);
  setSplit(SPLIT);
  const s = fast.draw(t - FAST.from, true),
    { index: i, u } = s;
  big.set({ show: false });
  yes.at();
  drawRen({ shadow: 0, ...s.ren }, s.suit);
  const want = s.filter ?? "";
  if (view.style.filter !== want) view.style.filter = want;
  show(tag, false);
  caps.draw(0, []);
  you.draw({ x: 0, y: 0, show: 0 });
  // 功能名、右上角每次盖一个“有”、左上角的数
  for (const el of [name, count, roll]) show(el, true);
  // 大字、编号、旁边那列里亮着的名字，说的是同一样：最后定格在“52 导出”
  const { near: lit, number } = upTo(t - FAST.from),
    end = number === COUNT.to,
    k = spring(end ? t - END : u, { freq: 6, damping: 0.5 }),
    p = clamp((t - FAST.from) / (PULL - FAST.from));
  write(name, end ? names.at(-1) : s.name);
  name.style.transform = `translateX(${((1 - k) * 60).toFixed(1)}px) scale(${lerp(1.18, 1, k).toFixed(3)})`;
  write(count, String(number));
  shelf.style.transform = `translateY(${(LINE * (2.5 - lit)).toFixed(1)}px)`;
  rolled.forEach((el, n) => {
    const away = Math.abs(n + 1 - lit);
    show(el, away < 5);
    el.style.opacity = n + 1 === number ? 1 : Math.max(0, 0.62 - away * 0.11);
  });
  count.style.transform = `scale(${(1 + 0.16 * Math.exp(-((t * 15) % 1) * 3)).toFixed(3)})`;
  const land = clamp((u + 0.01) / 0.05);
  seal.set({
    x: 900,
    y: 330,
    h:
      270 *
      lerp(1.9, 1, ease.inQuad(land)) *
      (1 + 0.08 * (land < 1 ? 0 : 1 - spring(u - 0.04, { freq: 7, damping: 0.4 }))),
    rot: [-9, 7, -4, 11, -12, 5, 9, -7][i % 8],
    depth: 14,
    alpha: clamp(u / 0.02 + 0.3),
  });
  text.at([60, 150, 1000, 480]);
  // 镜头：左、右、上轮着推进来，越到后面越晃
  const come = Math.exp(-u * 26),
    wild = 4 + 12 * p;
  stage.camera({
    x: [90, 0, 50][i % 3] * come + noise(t * 9, 3) * wild,
    y: [0, -90, 90][i % 3] * come + noise(t * 8, 6) * wild,
    turn: (i % 2 ? 1 : -1) * (0.6 + p) * come,
    zoom: 1.006 + 0.05 * come + 0.012 * p,
    at: [540, 800],
  });
  stage.paint({ bg: "#252525", floor: 0, glow: 0 });
  board.at([0, SPLIT, 1080, 1920]);
}

frame((t) => {
  const opening = t < ASK.from,
    pulling = t >= PULL,
    small = pulling ? word.draw(t) : undefined;
  show(open.el, opening);
  show(word.over, pulling);
  show(stage.el, !pulling || !!small);
  if (opening) {
    const at = open.draw(t);
    open.el.append(you.el);
    you.draw({ ...at, press: t < 0.26 ? 1 : 0 });
    return;
  }
  if (you.el.parentNode !== stage.over) stage.over.append(you.el);
  if (!pulling) {
    if (stage.el.style.transform)
      Object.assign(stage.el.style, { transform: "", borderRadius: "", boxShadow: "" });
    if (t < FAST.from) drawAsk(t);
    else drawFast(t);
    return;
  }
  // 收尾：刚才满屏的东西照镜头缩成一小块，缩够小了就换成图里拍好的那一块
  if (small) {
    drawFast(t);
    stage.camera({ zoom: 1.03 });
    Object.assign(stage.el.style, {
      transformOrigin: "0 0",
      transform: small,
      borderRadius: "64px",
      boxShadow: "0 0 0 14px #c8d6f0, 0 60px 160px 20px #000a",
    });
  }
});
