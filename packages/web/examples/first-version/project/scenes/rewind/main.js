// 倒带的外壳，尽量轻：最上面一条是刻度、时间码和 ◀◀，中间全让给底下倒着放的画面。画面压暗，播放头是一道光，从右扫到左，扫到哪亮到哪。
// 开头接着上一个镜头，一问一答停够了，被一把拽走；撞停以后播放头原地熄掉，壳整体淡掉，第一帧里那根光标在句尾亮起来，它把画面照亮：下一遍的字从这里接着打。
import { clamp, lerp, random, smooth, spring } from "../../code/motion.js";
import { frame, thing } from "../../code/things.js";
import { FROM, STOP, speedAt, wound } from "./pace.js";
import { gradient, make, set } from "./svg.js";
import { OUT, createTalk, night } from "./talk.js";
import { CODE, createTimecode } from "./timecode.js";

const $ = (id) => document.getElementById(id);

/* ── 能挪的东西。前四样和「还是用第一版吧」里的同名，各是各的：那边挪过，这边要挪到一样的地方，切过来才接得上 ── */
const drawTalk = createTalk($("stage"), {
  past: thing("past", "改稿史"),
  bubble: thing("bubble", "气泡"),
  answer: thing("answer", "好的。"),
  sign: thing("sign", "署名"),
});
const ruler = thing("ruler", "刻度"),
  code = thing("code", "时间码"),
  arrows = thing("arrows", "倒带箭头"),
  playhead = thing("playhead", "播放头");

/* ── 样子 ── */
const RED = "#ff6a45";
const WHITE = "#f7f7f7";
/** 刻度从左到右，中心多高；从 0 到 FROM 秒，一秒一格。 */
const TRACK = { left: 84, right: 996, y: 178 };
/** 播放头照亮的一道，从它往左、往右各多宽；帽子从刻度往上多高，连描边。 */
const BEAM = { left: 36, right: 40 };
const CAP_UP = 35;
/** 两个三角的正中，离正中多远，半边多高（连描边）。 */
const ARROWS = { x: 902, apart: 46, half: 40 };
/** 底下的画面压多暗：倒着放的时候、停下以后（等光标亮起来）。 */
const DIM = 0.74;
const HUSH = 0.86;

/* ── 时刻 ── */
/** 壳跟在字的后面冲进来。 */
const START = OUT - 0.05;
/** 播放头开始熄、光标开始亮、底下的画面跟着亮。 */
const FADE = STOP + 0.012;
const LIT = STOP + 0.092;
const SHOWN = STOP + 0.15;

/* ── 建好每一样 ── */
const shell = $("shell"),
  shade = $("shade"),
  hood = $("hood"),
  scrim = $("scrim"),
  back = $("back"),
  front = $("front"),
  timecode = createTimecode($("code"));
const defs = make("defs", {}, front);
gradient(defs, "streak", [
  [0, "#fff", 0],
  [0.02, "#fff", 1],
  [0.14, "#fff", 0.45],
  [0.5, "#fff", 0.1],
  [1, "#fff", 0],
]);
gradient(defs, "wake", [
  [0, RED, 0.42],
  [0.16, RED, 0.13],
  [1, RED, 0],
]);

/** 速度光条：[y, 粗细]，只在上下两边，中间不挡。long 多长，start 从哪起，laps 倒完一共走几圈，bright 多亮。 */
const roll = random(12);
const streaks = [
  [40, 3],
  [78, 6],
  [118, 2],
  [452, 2],
  [590, 3],
  [1420, 2],
  [1506, 4],
  [1574, 2],
  [1650, 8],
  [1718, 3],
  [1786, 5],
  [1852, 2],
].map(([y, height]) => ({
  el: make("rect", { y, height, rx: 1, fill: "url(#streak)" }, back),
  long: 520 + roll() * 900,
  start: roll(),
  laps: 5 + roll() * 4,
  bright: (y > 480 && y < 1450 ? 0.35 : 0.7) * (0.6 + roll() * 0.4),
}));

const track = make("g", {}, back),
  ticks = Array.from({ length: FROM + 1 }, (_, i) =>
    make(
      "path",
      { "stroke-width": i % 5 ? 3 : 4, "stroke-linecap": "round", stroke: WHITE },
      track,
    ),
  );
const arrowPair = make("g", {}, back),
  triangles = [0, 1].map(() =>
    make(
      "path",
      { fill: WHITE, stroke: WHITE, "stroke-width": 12, "stroke-linejoin": "round" },
      arrowPair,
    ),
  );
/** 播放头：拖在右边的光、一竖、帽子。 */
const head = make("g", {}, front),
  wake = make("rect", { fill: "url(#wake)" }, head),
  line = make("path", { "stroke-width": 5, stroke: RED }, head),
  cap = make(
    "path",
    {
      d: "M-15 -32h30v24l-15 17l-15 -17z",
      stroke: RED,
      fill: RED,
      "stroke-width": 6,
      "stroke-linejoin": "round",
    },
    head,
  );
/**
 * 停下以后，第一帧里那根光标：上下两头和粗细。它在句尾原地亮起来，叠准底下画面里的那一根，再让给它。
 * 所以它不能挪，数字是照「一句话」（open）第 0 秒的画面写死的：那边的镜头、第一行字或者输入框挪了，这里要照着改。
 */
const CARET = { top: [1004.5, 645], low: [982, 914], width: 11 };
const caret = make(
  "path",
  {
    d: `M${CARET.top.join(" ")}L${CARET.low.join(" ")}`,
    "stroke-width": CARET.width,
    stroke: "#fff",
    "stroke-linecap": "round",
  },
  front,
);

/* ── 每一帧 ── */
/** 底下的画面压暗，播放头那一道留着亮，它挪到哪、歪成什么样，亮的就在哪。x 是播放头，dim、near 是别处和那一道压多暗。 */
function drawShade(x, dim, near) {
  let [middle, scale, turn] = [x, 1, 0];
  if (playhead.moved()) {
    // 渐变从画面的正中量起，沿着它的方向，换算出播放头在哪
    const [a, b, c, d, e, f] = playhead.matrix(),
      y = 960;
    scale = Math.hypot(a, b);
    turn = Math.atan2(b, a);
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)],
      long = Math.abs(1080 * cos) + Math.abs(1920 * sin);
    middle = (a * x + c * y + e - 540) * cos + (b * x + d * y + f - 960) * sin + long / 2;
  }
  const stop = (at, dark) => `rgba(8,8,8,${dark.toFixed(4)}) ${(middle + at * scale).toFixed(1)}px`;
  const half = lerp(dim, near, 0.35);
  shade.style.background = `linear-gradient(${90 + (turn * 180) / Math.PI}deg, ${[
    stop(-210, dim),
    stop(-120, half),
    stop(-BEAM.left, near),
    stop(BEAM.right, near),
    stop(130, half),
    stop(240, dim),
  ].join(", ")})`;
}

/** 刻度：播放头经过的地方长高，扫过以后暗下去。at 是播放头扫到的地方。 */
function drawTicks(at, speed) {
  ticks.forEach((el, i) => {
    const x = lerp(TRACK.left, TRACK.right, i / FROM),
      passed = smooth((x - at) / 26 + 0.5),
      close = Math.exp(-(((x - at) / 60) ** 2)),
      tall = (i % 5 ? 14 : 26) + 22 * close * speed;
    set(el, {
      d: `M${x.toFixed(2)} ${TRACK.y - tall / 2}v${tall.toFixed(2)}`,
      "stroke-opacity": lerp(0.85, 0.25, passed).toFixed(3),
    });
  });
}

/** ◀◀ 一前一后往左赶；撞停的那一下捏成 ‖。给回它们在画面的哪里。 */
function drawArrows(t, { w, speed, slam, on }) {
  const since = t - STOP,
    halt = since > 0 ? spring(since, { freq: 9, damping: 0.6 }) : 0,
    aside = 1080 * (1 - spring(t - START - 0.012, { freq: 6, damping: 0.76 })) - 30 * slam;
  const centers = triangles.map((el, i) => {
    const phase = (((w * 9 + t * 1.6 - i * 0.28) % 1) + 1) % 1,
      push = since > 0 ? 0 : Math.sin(phase * Math.PI) ** 2,
      left = lerp(-30, -5, halt),
      right = lerp(26, 5, halt),
      flat = Math.max(34 * halt, 0), // 左边那个尖，捏平了多高
      apart = ARROWS.apart * lerp(1, 0.62, halt);
    const x = ARROWS.x + (i * 2 - 1) * apart + aside - 18 * push * (0.4 + speed);
    set(el, {
      d: `M${left.toFixed(2)} ${(-flat).toFixed(2)}L${right.toFixed(2)} -34V34L${left.toFixed(2)} ${flat.toFixed(2)}Z`,
      transform: `translate(${x.toFixed(2)} ${CODE.middle})`,
      opacity: on.toFixed(4),
    });
    return [x + left - 6, x + right + 6];
  });
  return [centers[0][0], CODE.middle - ARROWS.half, centers[1][1], CODE.middle + ARROWS.half];
}

/** 播放头：撞停以后原地熄掉；拖在右边的光只有倒带时有。alive、glowing 是两样各剩多少。 */
function drawHead(x, speed, alive, glowing) {
  // 挪过以后两头不能露出来，画长一点
  const more = playhead.moved() ? 20000 : 0;
  set(line, {
    d: `M${x.toFixed(2)} ${TRACK.y}V${1920 + more}`,
    opacity: alive.toFixed(4),
  });
  set(cap, { transform: `translate(${x.toFixed(2)} ${TRACK.y})`, opacity: alive.toFixed(4) });
  set(wake, {
    y: -more,
    height: 1920 + more * 2,
    width: (24 + 220 * speed).toFixed(2),
    transform: `translate(${x.toFixed(2)} 0)`,
    opacity: ((0.25 + 0.75 * speed) * glowing).toFixed(3),
  });
}

/** 速度光条：跟着倒带走，停了就熄。 */
function drawStreaks(t, w, speed, on) {
  for (const { el, long, start, laps, bright } of streaks) {
    const gone = ((start + w * laps + t * 0.5) % 1) * (1080 + long + 500);
    set(el, {
      x: (1280 - gone).toFixed(2),
      width: long.toFixed(1),
      opacity: (bright * on * smooth(speed * 1.6)).toFixed(3),
    });
  }
}

frame((t) => {
  drawTalk(t);
  const w = wound(t),
    speed = speedAt(t),
    since = t - STOP,
    enter = spring(t - START, { freq: 6, damping: 0.76 }),
    on = smooth((t - START) / 0.05);
  // 急停：整个往左冲过头再弹回来
  const slam = since > 0 ? Math.exp(-since * 15) * Math.sin(since * 42) : 0;
  // 壳淡掉；压暗的那一层亮起来
  const leave = 1 - smooth((t - STOP - 0.05) / 0.08),
    lift = 1 - smooth((t - SHOWN + 0.022) / 0.055);
  const swept = lerp(TRACK.right, TRACK.left, w),
    x = swept - 26 * Math.max(slam, 0) + 8 * Math.min(slam, 0),
    alive = on * (1 - smooth((t - FADE) / 0.038));

  // 说好每样东西在哪
  const shown = on * leave > 0.01,
    aside = 1080 * (1 - enter) - 46 * slam - 6 * speed;
  if (shown) {
    ruler.at([TRACK.left - 3, TRACK.y - 24, TRACK.right + 3, TRACK.y + 24]);
    code.at(timecode.box(aside));
  }
  const arrowBox = drawArrows(t, { w, speed, slam, on });
  if (shown) arrows.at(arrowBox);
  if (alive > 0.01) playhead.at([x - BEAM.left, TRACK.y - CAP_UP, x + BEAM.right, 1920]);
  $("slip").style.transform = code.css();
  for (const [el, what] of [
    [track, ruler],
    [arrowPair, arrows],
    [head, playhead],
  ])
    el.style.transform = what.css();

  shell.style.display = lift > 0 ? "" : "none";
  shade.style.opacity = lift.toFixed(4);
  back.style.opacity = leave.toFixed(4);
  const dim = lerp(DIM, HUSH, smooth(since / 0.03)) * (1 - night(t));
  drawShade(x, dim, lerp(dim, lerp(0.62, HUSH, smooth(since / 0.04)), on));
  scrim.style.opacity = (on * leave).toFixed(4);
  // 快停下时底下已经是第一帧，它顶上那行抬头正好在时间码后面：先盖黑，等时间码淡完，和整个画面一起亮
  hood.style.opacity = (smooth((t - STOP + 0.13) / 0.09) * lift).toFixed(4);

  timecode.count(t);
  timecode.place(aside, 4 * speed + 14 * clamp(1 - enter, -0.2, 1) - 10 * slam, on * leave);
  drawHead(x, speed, alive, on * (1 - smooth(since / 0.04)));
  set(track, { opacity: on.toFixed(4) });
  drawTicks(swept, speed);
  drawStreaks(t, w, speed, on);
  // 光标：等播放头熄完，在句尾亮起来，叠准了再让给底下的那一根
  const lit = smooth((t - LIT) / 0.03) * (1 - smooth((t - SHOWN - 0.008) / 0.03));
  set(caret, { opacity: lit.toFixed(4) });
});
