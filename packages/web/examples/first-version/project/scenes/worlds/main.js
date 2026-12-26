// 一个圆，十六个世界：圆钉在画面上不动，世界跟着鼓点换，最后圆收成一个点。这里是一帧怎么画：
// 换到第几个世界、怎么从圆里炸开，圆和大字怎么跟着人挪。时间表和镜头在 timing.js，绕着圆转的弧在 arcs.js，
// 收尾在 finish.js，大字在 words.js，每个世界长什么样各有一个文件。
import { ease, lerp, seg } from "../../code/motion.js";
import { HEIGHT, WIDTH, frame, thing } from "../../code/things.js";
import { ARC, drawArcs } from "./arcs.js";
import { TAU } from "./kit.js";
import { drawFinish } from "./finish.js";
import {
  CENTER_X,
  CENTER_Y,
  LAST,
  LONG,
  OPENING,
  POINT,
  RADIUS,
  STARTS,
  ballAt,
  camera,
  openingAt,
  radiusAt,
  reachFrom,
  until,
} from "./timing.js";
import { drawWords, loadWords } from "./words.js";
import { loadLabel } from "./vinyl.js";
import { data, eye, gears, ink, pixel, saturn, sun, vinyl } from "./worlds.js";
import { WORLDS_B, warmB } from "./worlds-b.js";

/** 后一半世界；food 是披萨，ball 是篮球，toggle 是拨动开关。 */
const [watch, ball, lens, food, moon, toggle, wheel] = WORLDS_B;
/** 出场的顺序。前四个是拿它能做的四件事；快起来以后按明暗排，只上一道坡、下一道坡，最后走进全黑：一明一暗地快闪，人会难受。 */
const WORLDS = [
  sun,
  food,
  watch,
  vinyl,
  data,
  eye,
  pixel,
  ink,
  toggle,
  ball,
  moon,
  lens,
  gears,
  saturn,
  wheel,
];

/** 每个世界里的那个主角圆，影子、光和绕着它转的弧跟着它。 */
const round = thing("round", "圆", { round: true });
/** 前四拍的大字。 */
const words = thing("words", "大字");

/** 四个词，一个世界一个，用空格隔开；多出来的不用。 */
const labels = String(aq.param("labels") ?? "")
  .trim()
  .split(/\s+/)
  .filter(Boolean)
  .slice(0, LONG);
/** 圆一秒转多少弧度。 */
const turning = () => TAU / aq.param("turn");

/** 整个画面是一张画布。 */
const canvas = document.getElementById("stage");
/** 一个单位占几个像素。 */
const density = aq.view.pixelRatio ?? 1;
canvas.width = WIDTH * density;
canvas.height = HEIGHT * density;
const ctx = canvas.getContext("2d", { willReadFrequently: true });

/** 画圆和跟着它走的东西。圆被挪、缩放、转过，就一起变：先照镜头摆好，再在画面上挪。 */
function withRound(paint) {
  if (!round.moved()) {
    paint();
    return;
  }
  const placed = ctx.getTransform();
  ctx.save();
  ctx.setTransform(density, 0, 0, density, 0, 0);
  ctx.transform(...round.matrix());
  ctx.scale(1 / density, 1 / density);
  ctx.transform(placed.a, placed.b, placed.c, placed.d, placed.e, placed.f);
  paint();
  ctx.restore();
}
/** 圆现在在画面上哪里、放大了几倍。 */
const hubNow = () => ({
  x: CENTER_X + round.value("x"),
  y: CENTER_Y + round.value("y"),
  size: round.value("scale"),
});

/**
 * 画第 i 个世界。每个世界分三步，参数一样，互不留状态：back 是背景；ball 是圆和跟着它走的一切（影子、光、贴在它上面的
 * 东西），圆被挪动时整步一起挪；front（可以没有）是圆前面不跟着走的东西。
 * 世界还可以写 orbit：绕着圆转的弧用什么颜色；reach：选框是圆的几倍，圆比那圈弧大得多时用。
 * arcs 画那两段弧，世界自己决定夹在哪一层画，比如要被提起来的那片披萨挡住；不叫就画在最上面。
 */
function drawWorld(i, t, arcs) {
  const { zoom, roll } = camera(i, t);
  const from = STARTS[i];
  const [right, down] = [round.value("x"), round.value("y")];
  const s = {
    t,
    from, // 这个世界从第几秒开始
    p: (t - from) / (until(i) - from), // 演到了哪里，0 到 1
    spin: t * turning() - roll, // 圆转到的角度
    r: radiusAt(i, t) / zoom, // 世界在往前冲，圆不变大：镜头放大多少，圆就先缩回多少
    cx: CENTER_X,
    cy: CENTER_Y,
    W: WIDTH,
    H: HEIGHT,
    zoom,
    moved: round.moved(), // 圆有没有被挪过
    // 圆被挪开了多远、放大了几倍，按这个世界里的坐标算：背景里跟着它变的东西用（水里的倒影、照过去的光）
    hub: {
      dx: (right * Math.cos(roll) + down * Math.sin(roll)) / zoom,
      dy: (down * Math.cos(roll) - right * Math.sin(roll)) / zoom,
      size: round.value("scale"),
    },
    round: withRound, // back 和 front 里也有要跟着圆走的，包在这里面画
    between: arcs,
  };
  const { back, ball: hero, front } = WORLDS[i];
  ctx.save();
  ctx.translate(CENTER_X, CENTER_Y);
  ctx.rotate(roll);
  ctx.scale(zoom, zoom);
  ctx.translate(-CENTER_X, -CENTER_Y);
  back(ctx, s);
  withRound(() => hero(ctx, s));
  front?.(ctx, s);
  ctx.restore();
}

/** 第 i 个世界从圆里往外炸开，里面是它，外面还是上一个。open 是开了多少。 */
function burstOpen(i, t, open, hub, arcs) {
  const edge = lerp(radiusAt(i, t) * hub.size, reachFrom(hub.x, hub.y), open);
  const circle = () => {
    ctx.beginPath();
    ctx.arc(hub.x, hub.y, edge, 0, TAU);
  };
  if (i) drawWorld(i - 1, t);
  else {
    ctx.fillStyle = "#171717";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }
  ctx.save();
  circle();
  ctx.clip();
  drawWorld(i, t, arcs);
  // 贴着边往里透一层光，冲击波有厚度
  const wave = ctx.createRadialGradient(hub.x, hub.y, edge * 0.55, hub.x, hub.y, edge);
  const glow = (!i ? 0.75 : i < LONG ? 0.15 : 0.05) * (1 - open);
  wave.addColorStop(0, "rgba(255,255,255,0)");
  wave.addColorStop(1, `rgba(255,255,255,${glow})`);
  ctx.fillStyle = wave;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.restore();
  // 换得快的几个，白圈要淡要细：它扫过哪里，哪里就多闪一下
  const bright = !i
    ? Math.min(1, (1 - open) * 4)
    : (i < LONG ? 0.85 : 0.32) * Math.min(1, (1 - open) * 1.6);
  circle();
  ctx.strokeStyle = `rgba(255,255,255,${bright})`;
  ctx.lineWidth = (!i ? 60 : i < LONG ? 34 : 18) * (1 - open) + 4;
  ctx.stroke();
}

/** 四分之一拍的世界来不及炸开，从圆上荡出去一圈光：每一下都是从圆里来的。 */
function drawRipple(i, t, hub) {
  const q = seg(t, STARTS[i] - 0.012, STARTS[i] + (i < LAST ? 0.07 : 0.045));
  if (q >= 1) return;
  ctx.beginPath();
  ctx.arc(hub.x, hub.y, RADIUS * lerp(1.1, 3.1, ease.outQuad(q)) * hub.size, 0, TAU);
  ctx.strokeStyle = `rgba(255,255,255,${0.26 * (1 - q) ** 1.4})`;
  ctx.lineWidth = lerp(14, 2, q);
  ctx.stroke();
}

/** 圆的选框：贴着绕它转的那圈弧，圆自己更大的世界贴着圆。收成点以后留一小块，还拿得住。 */
function placeRound(i, t) {
  const size = i < LAST ? radiusAt(i, t) * (WORLDS[i].reach ?? ARC) : Math.max(ballAt(t) * ARC, 40);
  round.at([CENTER_X - size, CENTER_Y - size, CENTER_X + size, CENTER_Y + size]);
}

/** 画第 t 秒。 */
function draw(t) {
  ctx.setTransform(density, 0, 0, density, 0, 0);
  let i = 0;
  while (i < LAST && t >= STARTS[i + 1] - 1e-6) i++;
  placeRound(i, t);
  const hub = hubNow();
  /** 在画面上画那两段弧，不跟着世界的镜头放大。 */
  const arcs = (r) =>
    drawArcs(ctx, {
      t,
      r,
      turn: turning(),
      own: WORLDS[i].orbit,
      density: density * hub.size,
    });
  let drawn = false;
  const between = () => {
    drawn = true;
    ctx.save();
    ctx.setTransform(density, 0, 0, density, 0, 0);
    withRound(() => arcs(radiusAt(i, t)));
    ctx.restore();
  };
  const open = openingAt(i, t);
  if (open < 1) burstOpen(i, t, open, hub, between);
  else drawWorld(i, t, between);
  if (i >= OPENING) drawRipple(i, t, hub);
  if (i < LAST) {
    if (!drawn) between();
    if (i <= LONG) drawWords(ctx, words, labels, t);
    return;
  }
  drawFinish(ctx, t, hub);
  const r = ballAt(t);
  if (r > 12) withRound(() => arcs(r));
}

// 先等字体，再把每个世界画一遍：贴图都在这时候做好，播放时切点上不会卡。
let ready = false;
let asked = 0;
frame((t) => {
  asked = Math.min(t, POINT); // 演完就停在最后那个点上
  if (ready) draw(asked);
});
/** 世界里印着的小字和数字用的字体：表盘、圆环图。 */
const PRINTED = ['400 10px "AQ B612"', '700 33px "AQ B612"'];
await Promise.all([
  loadWords(labels),
  loadLabel(),
  ...PRINTED.map((font) => document.fonts.load(font, "A0%").catch(() => {})),
]);
warmB();
for (let i = 0; i <= LAST; i++) drawWorld(i, STARTS[i] + 0.02);
ready = true;
draw(asked);
