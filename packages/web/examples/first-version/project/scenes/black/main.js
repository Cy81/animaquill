// “要五彩斑斓的黑”：一池黑色的磁流体跟着低音开出一朵长满尖刺的花，重拍上一头扎进大字；光扫过去，虹彩从笔画里涌出来。
// 全部在着色器里算。一帧的画法：先从正上方拍一张高度图，再画刺和液面，然后缩小、景深、光晕、调色。
import { ease, lerp, seg, smooth } from "../../code/motion.js";
import { HEIGHT, WIDTH, frame, thing } from "../../code/things.js";
import { CENTER, CLIP, camera, onScreen } from "./camera.js";
import { createGL } from "./gl.js";
import { MAP, TOP, glyphMap } from "./glyphs.js";
import { loadFaces } from "../../code/ink/layout.js";
import { beatsAt, diveAt, lightAt, poolAt, strike, wakeAt } from "./light.js";
import { between, movedCamera, pullBack } from "./move.js";
import { REACH, filmTable } from "../../code/ink/oil.js";
import { BLUR, DEPTH, FINISH, SETTLE, SHRINK } from "./shaders-post.js";
import { POOL, POOL_HEIGHT } from "./shaders-pool.js";
import { SPIKE_HEIGHT, THORN, spikeVertex } from "./shaders-spike.js";
import { TRIANGLE } from "./shaders-common.js";
import { NUMBERS, USUAL, cone, spikes } from "./spikes.js";

const flower = thing("flower", "尖刺花");
const words = thing("words", "大字");
const lamp = thing("lamp", "灯", { round: true, turn: false });

/** 多少根刺：先是花，后来全进到字里。 */
const COUNT = 1000;
/** 每边多画几倍再缩小，刺尖才不闪。 */
const FINE = 2;
/** 从正上方拍的高度图有多大。 */
const ABOVE = [1024, 1300];
/** 油膜的颜色表有多长。 */
const SHADES = 1024;
/** 参数“虹彩浓度”是 1 时，颜色推多浓。 */
const VIVID = 1.3;
/** 灯没挪动时在画面的哪里：字的左上方。 */
const LAMP = [150, 300];
/** 灯的框，半边多长。 */
const LAMP_SIZE = 70;
/** 从花挪到字：这几秒里，两样都在，一起滑过去。 */
const DIVE_IN = [0.6, 0.7];

const { gl, program, table, target, buffer, shape, draw } = createGL(
  document.getElementById("stage"),
);

/** 每一遍用的着色器。 */
const pass = {
  pool: program(TRIANGLE, POOL),
  poolHeight: program(TRIANGLE, POOL_HEIGHT),
  settle: program(TRIANGLE, SETTLE),
  depth: program(TRIANGLE, DEPTH),
  shrink: program(TRIANGLE, SHRINK),
  blur: program(TRIANGLE, BLUR),
  finish: program(TRIANGLE, FINISH),
};

/** 刺的两个着色器，按字块是不是平常那么大各有一份，用到才编。 */
const spikePass = {};
function spikePassFor(usual) {
  if (!spikePass[usual]) {
    const { seen, above } = spikeVertex(usual);
    spikePass[usual] = { spike: program(seen, THORN), height: program(above, SPIKE_HEIGHT) };
  }
  return spikePass[usual];
}

/** 高度图、两倍大的画、缩回来的、过了景深的、近的光晕、远的光晕。 */
const heights = target(...ABOVE, { inner: gl.R16F, format: gl.RED }),
  big = target(WIDTH * FINE, HEIGHT * FINE, { deep: true }),
  image = target(WIDTH, HEIGHT),
  sharp = target(WIDTH, HEIGHT),
  near = [target(WIDTH / 4, HEIGHT / 4), target(WIDTH / 4, HEIGHT / 4)],
  far = [target(WIDTH / 20, HEIGHT / 20), target(WIDTH / 20, HEIGHT / 20)];

/** 字的高度图、油膜的颜色表。 */
const glyphs = table(MAP.w, MAP.h),
  oil = table(SHADES, 1);
/** 每根刺站在哪。 */
const crowd = buffer(new Float32Array(COUNT * NUMBERS));
/** 一根刺的网格：看得见的细一点，拍高度图的粗一点。 */
const [spike, roughSpike] = [cone(10, 16), cone(3, 8)].map(({ points, faces }) =>
  shape(
    [
      [buffer(points), [2]],
      [crowd, [4, 3, 2], true],
    ],
    faces,
  ),
);

/** 整块字在液面上占哪里：正中 x、y，半宽，半高。没有字时是空的。 */
let block;
/** 现在用哪一份刺的着色器。 */
let thorns;
/** 换字：重算高度图，刺也重新排。 */
function setWords(text) {
  const made = glyphMap(text);
  glyphs.fill(made.data);
  gl.bindBuffer(gl.ARRAY_BUFFER, crowd);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, spikes(made, COUNT));
  block = made.block;
  thorns = spikePassFor(!block || block.every((v, i) => Math.abs(v - USUAL[i]) < 0.01));
}

/** 颜色表现在是按多浓算的。 */
let vivid;
/** 虹彩的浓淡变了才重算颜色表。 */
function setColor(want) {
  if (want === vivid) return;
  oil.fill(filmTable(SHADES, want));
  vivid = want;
}

/** 光晕：缩小，再横着、竖着糊几遍。 */
function glow(from, [a, b], steps) {
  draw(pass.shrink, a, { uImage: from, uStep: [1 / a.w, 1 / a.h] });
  for (const s of steps)
    for (const [src, to, axis] of [
      [a, b, [s, 0]],
      [b, a, [0, s]],
    ])
      draw(pass.blur, to, { uImage: src.map, uStep: [1 / a.w, 1 / a.h], uAxis: axis });
}

/** 液面上的几个点在画面上占多大一块：[左, 上, 右, 下]。 */
function boxOf(points, matrix) {
  const seen = points.map((point) => onScreen(matrix, point)),
    [xs, ys] = [0, 1].map((k) => seen.map((point) => point[k]));
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** 这一刻花、字、灯各在哪里。 */
function mark(t, matrix, { mound, stand }) {
  if (t < DIVE_IN[1]) {
    const tip = mound + 290 * smooth(t / 0.16) + 120 * strike(t, 0.36, 6),
      ring = [-1, 1].flatMap((x) => [
        [x * 470, -330, 0],
        [x * 420, 260, 40],
      ]);
    flower.at(boxOf([[0, 0, tip], ...ring], matrix), onScreen(matrix, [0, 0, 60]));
  }
  if (block && t >= DIVE_IN[0]) {
    const [x, y, w, h] = block,
      corners = [-1, 1].flatMap((i) =>
        [-1, 1].flatMap((j) => [0, 30 * stand].map((z) => [x + i * w, y + j * h, z])),
      );
    words.at(boxOf(corners, matrix), onScreen(matrix, [x, y, 0]));
  }
  const [x, y] = LAMP;
  lamp.at([x - LAMP_SIZE, y - LAMP_SIZE, x + LAMP_SIZE, y + LAMP_SIZE]);
}

/** 花或字被挪过，这一刻整池液体怎么挪；没挪过就没有。 */
function carried(t) {
  const p = seg(t, ...DIVE_IN, ease.inOutQuad);
  if (!(p < 1 && flower.moved()) && !(p > 0 && words.moved())) return undefined;
  return between(flower.matrix(), words.matrix(), p);
}

/** 灯：绕着画面正中转开了多少（弧度），挪近、放大就更亮。 */
function lampNow() {
  if (!lamp.moved()) return { angle: 0, power: 1 };
  const away = [LAMP[0] - CENTER[0], LAMP[1] - CENTER[1]],
    now = [away[0] + lamp.value("x"), away[1] + lamp.value("y")],
    angle = Math.atan2(away[1], away[0]) - Math.atan2(now[1], now[0]),
    closer = Math.hypot(...away) / Math.max(Math.hypot(...now), 1);
  return { angle, power: Math.min(Math.max(closer, 0.4), 2) ** 0.5 * lamp.value("scale") };
}

/** 画 t 秒的样子。 */
function paint(t) {
  setColor(VIVID * aq.param("color"));
  const cam = camera(t),
    pool = poolAt(t),
    dive = diveAt(t);
  mark(t, cam.matrix, pool);
  const move = carried(t),
    { angle, power } = lampNow(),
    wide = lerp(1, 0.56, seg(t, 0.6, 0.75)); // 高度图盖住多大一块
  const all = {
    ...lightAt(t, aq.param("light") * power, angle),
    ...(move && pullBack(move)),
    uMoved: Number(Boolean(move)),
    uT: t,
    uBeats: beatsAt(t),
    uMap: [MAP.x, MAP.y, MAP.w, MAP.h],
    uFoot: block ? block[1] - block[3] - 4 : 0, // 倒影从字的脚下一点点开始
    uGlyphs: glyphs.map,
    uMound: [pool.mound, 270, pool.stand, pool.flower],
    uAway: cam.away,
    uAim: cam.at.slice(0, 2),
    uWindow: [0, 60 * wide, 1000 * wide, 1270 * wide],
    uHeights: heights.map,
    uOil: oil.map,
    uReach: REACH,
    uCamera: move ? movedCamera(cam.matrix, move) : cam.matrix,
    uEye: cam.eye,
    uRight: cam.right,
    uTop: cam.top,
    uBack: cam.back,
    uLens: cam.lens,
    uClip: CLIP,
    uPixels: ABOVE,
    uCeiling: Math.max(pool.mound, 0) + Math.max(pool.stand, 0) * TOP,
  };
  // 从正上方拍的高度图：每个点留最高的
  gl.enable(gl.BLEND);
  gl.blendEquation(gl.MAX);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, heights.frame);
  gl.clearColor(-50, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  draw(pass.poolHeight, heights, all);
  draw(thorns.height, heights, all, roughSpike, COUNT);
  gl.disable(gl.BLEND);
  // 镜头里的刺和液面
  gl.bindFramebuffer(gl.FRAMEBUFFER, big.frame);
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 1e4);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  draw(thorns.spike, big, all, spike, COUNT);
  draw(pass.pool, big, all);
  gl.disable(gl.DEPTH_TEST);
  draw(pass.settle, sharp, { uImage: big.map });
  // 景深、光晕、调色
  const soft = Math.min(38, lerp(38, 7, cam.up) + 5 * smooth(dive * 1.4));
  draw(pass.depth, image, {
    uImage: sharp.map,
    uLens: [cam.focus, cam.open, soft, lerp(26, 150, soft / 38)],
  });
  glow(image.map, near, [1, 1.8]);
  glow(near[0].map, far, [1, 1.6]);
  draw(pass.finish, null, {
    uImage: image.map,
    uNear: near[0].map,
    uFar: far[0].map,
    uGlow: lerp(0.25, 0.42, wakeAt(t)) + 0.4 * strike(t, 1.115, 7) + 0.22 * strike(t, 1.49, 6),
    uShade: 0.55 * (1 - dive),
    uSeed: (t * 8.22) % 1,
  });
}

/** 想要的字，和现在是哪一刻。 */
let wanted = String(aq.param("words")),
  now = 0;
await loadFaces(wanted);
setWords(wanted);

frame((t) => {
  now = t;
  const text = String(aq.param("words"));
  if (text !== wanted) {
    // 换了字：等字体到了再换上去，重画这一帧
    wanted = text;
    void loadFaces(text).then(() => {
      if (text !== wanted) return;
      setWords(text);
      paint(now);
    });
  }
  paint(t);
});
