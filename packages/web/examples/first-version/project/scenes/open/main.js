// 开头 3 秒：打字 → 整页像被划走一样滑上去，露出一只猫 → 最后一行大字把它一截一截砸回来 → 发送，满屏荧光绿，整句话停住念完
// → 裁成一格一格，落进时间轴变成片段 → 3、2、1 → 扎进 1 的笔画。
// 这里管一帧怎么画：摆镜头，摆每一样东西，把这一页画到大图上，再交给 feed.js 和猫、手指合到屏幕上。
import { clamp, ease, lerp, seg, smooth } from "../../code/motion.js";
import { boxOf, frame, thing } from "../../code/things.js";
import { THREE, burst, cover, dust, glow, lamps, light, slab } from "../../code/page/gfx.js";
import { createFeed } from "../../code/page/feed.js";
import { BOX } from "../../code/page/ui.js";
import { camera, carryPicture, ground, placeCamera } from "./camera.js";
import { SPARK, charging, createChat } from "./chat.js";
import { createEditor, wholeAt } from "./editor.js";
import { CHAT, cornersOf, fromChat, fromEditor } from "./space.js";
import { fingerAt, pageAt } from "./swipe.js";
import { CUT, FULL, LAST_CLIP, SENT, SWIPE } from "./times.js";
import { WORDS, pulls, tall, typed } from "./wish.js";
import { createWords, onScreen } from "./words.js";

/* ── 能挪的东西。输入框连着里面的字、光标、发送键和它们的光；发出去以后，字飞进时间轴，归时间轴 ── */
const input = thing("input", "输入框"),
  cat = thing("cat", "猫"),
  finger = thing("finger", "手指", { round: true }),
  preview = thing("preview", "预览"),
  timeline = thing("timeline", "时间轴");

/* ── 舞台 ── */
const renderer = new THREE.WebGLRenderer({
  canvas: document.getElementById("stage"),
  antialias: false,
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(1);
renderer.setSize(1080, 1920, false);
renderer.setClearColor(new THREE.Color().setRGB(0.063, 0.063, 0.063), 1);
const scene = new THREE.Scene(),
  add = (mesh) => (scene.add(mesh), mesh);

const shine = lamps(renderer),
  feed = createFeed(renderer, { cat, finger });
/** 最底下的一大块底板，被输入框盖住的地方挖掉。 */
const bed = add(slab({ w: 9000, h: 9000, fill: "#121212", order: 0, hole: true }));
bed.position.z = -30;
const editor = createEditor(scene),
  chat = createChat(scene);
/** 字出发的地方：输入框被挪到哪，它就在哪。 */
const typedIn = new THREE.Group();
const words = createWords(scene, camera, renderer, typedIn, editor.timeline);
/** 按下以后发送键上攒的一团光；浮在字前面的微尘；暗角；最后铺满的荧光绿；发送时荡开的荧光绿。 */
const core = add(glow({ order: 90 })),
  motes = add(dust(150, 87, [-270, -960, 12, 540, 900, 330])),
  vignette = add(cover("vignette", 88)),
  flood = add(cover("flood", 99)),
  green = add(burst(68));

/** 说好这一刻每样东西在哪里，把挪过的摆过去。off 是这一页在屏幕上挪了多少。 */
function carry(t, off) {
  for (const group of [typedIn, editor.preview, editor.timeline]) {
    group.matrixAutoUpdate = false;
    group.matrix.identity();
    group.matrixWorldNeedsUpdate = true;
  }
  if (t <= CUT) {
    // 画面里只有输入框：整个画面跟着它挪。满屏荧光绿的时候看得见的只有字
    const box = t < SENT ? [0, -140, CHAT.w, tall(t)] : WORDS,
      seen = boxOf(cornersOf(box, fromChat), camera);
    if (seen && (t < SENT || typed.length)) {
      const [left, top, right, bottom] = seen;
      const middle = [(left + right) / 2, (top + bottom) / 2 + off];
      input.at([left, top + off, right, Math.min(bottom, 1920) + off], middle); // 这一页的底边以外看不见
    }
    carryPicture(input, off);
    return;
  }
  const at = (what, corners) => {
    const box = boxOf(corners, camera);
    if (box) what.at(box);
  };
  const onEditor = ([x, y, w, h]) => cornersOf([x, y, x + w, y + h], fromEditor);
  if (t < LAST_CLIP + 0.055 && typed.length) {
    // 字还在路上：从输入框被挪到的地方出发
    at(input, cornersOf(WORDS, fromChat));
    input.carry(typedIn, camera);
  }
  if (t < FULL) {
    at(timeline, onEditor(BOX.line));
    at(preview, onEditor(BOX.mid));
  }
  preview.carry(editor.preview, camera);
  timeline.carry(editor.timeline, camera);
}

/** 荧光绿从发送键荡开，两帧铺满：从屏幕上哪里、荡开多远、要荡多远才铺满。 */
function waveAt(t) {
  const at = onScreen(SPARK, camera),
    far = Math.max(
      ...[0, 1080].flatMap((x) => [0, 1920].map((y) => Math.hypot(x - at[0], y - at[1]))),
    ),
    full = Math.max(2300, far + 60);
  return { at, full, reach: full * ease.outQuad(clamp((t - SENT + 0.03) / 0.052)) };
}

/** 画 t 这一刻。 */
function draw(t) {
  const sent = t - SENT,
    open = t - CUT,
    off = pageAt(t),
    whole = wholeAt(t);
  const away = placeCamera(t);
  carry(t, off);

  // 编辑器、输入框、字
  editor.pose(t, whole, { preview: preview.moved(), timeline: timeline.moved() });
  const key = chat.pose(t, whole);
  bed.u.uHole.value.set(...chat.covered());
  const wave = waveAt(t);
  words.pose(t, whole, wave);

  // 荧光绿、光团、微尘、暗角
  green.visible = sent > -0.03 && open < 0.04;
  green.u.uAt.value.set(...wave.at);
  green.u.uR.value = wave.reach;
  green.u.uHot.value = 0.55 * Math.exp(-Math.max(sent, 0) * 16);
  green.u.uI.value = 1 - smooth(open / 0.018);
  const charge = charging(t);
  core.visible = sent < 0;
  core.position.copy(key).setZ(10);
  core.u.uSize.value = 78 + 170 * charge;
  core.u.uI.value = 0.34 + 1.0 * charge;
  core.u.uHot.value = charge;
  motes.visible = sent < 0;
  motes.u.uT.value = t;
  motes.u.uFar.value = away;
  const full = smooth((t - 2.945) / (FULL - 2.945));
  flood.visible = full > 0;
  flood.u.uI.value = full;
  vignette.u.uI.value =
    (0.46 + 0.06 * smooth(open / 0.3)) *
    (green.visible ? 1 - 0.75 * green.u.uI.value * smooth(wave.reach / 1500) : 1) *
    (1 - full) *
    (1 - smooth((t - 2.75) / 0.15));

  // 先算光，再把这一页画到大图上
  light.uArea.value.set(...ground());
  if (sent < 0) words.drawMasks();
  shine();
  camera.layers.set(0);
  renderer.setRenderTarget(feed.page);
  renderer.autoClear = true;
  renderer.render(scene, camera);

  // 合到屏幕上：这一页、猫、手指，正砸下来的字和溅起的渣画在最上面
  const [keyX, keyY] = onScreen(key, camera),
    first = pulls[0],
    last = pulls.at(-1);
  feed.draw({
    t,
    off,
    bloom: (sent >= 0 && open <= 0 ? 0.05 : 0.22) * (1 - smooth((t - 2.6) / 0.2)),
    near:
      0.05 *
      seg(t, SWIPE + 0.06, first + 0.03, ease.outCubic) *
      (1 - smooth((t - (first + last) / 2) / 0.2)),
    look: lerp(-1, 0.7, seg(t, first, last)),
    scare: seg(t, first - 0.01, first + 0.09, ease.outCubic),
    meow: ease.outCubic(clamp((t - 0.97) / 0.07)) * (1 - smooth((t - 1.13) / 0.22)),
    touch: fingerAt(t, [keyX, keyY + off]),
    over: sent >= 0 ? null : () => drawAbove(off),
  });
}
const slide = new THREE.Matrix4(),
  shot = new THREE.Matrix4();
/** 镜头第 1 层的东西直接画到屏幕上，跟着这一页挪 off 像素。 */
function drawAbove(off) {
  shot.copy(camera.projectionMatrix);
  camera.projectionMatrix.premultiply(slide.makeTranslation(0, -off / 960, 0));
  camera.layers.set(1);
  renderer.render(scene, camera);
  camera.projectionMatrix.copy(shot);
  camera.layers.set(0);
}

frame(draw);
