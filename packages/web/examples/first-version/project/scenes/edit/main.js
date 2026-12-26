// 还能改吗？第 0 秒“每个字”：标缩回去，字滑回来，“接手”一拍换成“能改”。1.5 秒“每一帧”：句号被拎起来成了太阳，纸躺成平原，
// 字立成石碑。3 秒“每个细节”：改一个数，鸟多十倍。4.5 秒“都能改”：你把太阳拽下去，和 AI 一人一行点亮窗；最后摘一颗星，放回句号的位置，停住。
// 这里登记能挪的东西，把一层一层叠好，说一帧先画什么、后画什么。
import { lerp, ease, seg } from "../../code/motion.js";
import { frame, thing } from "../../code/things.js";
import {
  DAWN,
  DRAG,
  DUSK,
  GRAB,
  NIGHT,
  NOON,
  RETURNED,
  SUNK,
  SWAP,
  TENFOLD,
  bandAt,
} from "./plan.js";
import { follow } from "./move.js";
import { view } from "./camera.js";
import { createStones } from "./stones.js";
import { createSun } from "./sun.js";
import { createPaper } from "./paper.js";
import { drawLetters } from "./letters.js";
import { createWorld } from "./world.js";
import { CENTER, createTitle } from "./title.js";
import { createCounter } from "./counter.js";
import { createTrail } from "./trail.js";
import { TAPS, createHands } from "./hands.js";
import { createSeal } from "./seal.js";
import { FULL, div } from "./dom.js";

/* ---------- 能挪的东西 ---------- */
const things = {
  poster: thing("poster", "海报"),
  birds: thing("birds", "鸟群", { sparse: true }),
  sun: thing("sun", "太阳", { round: true, turn: false }),
  counter: thing("counter", "鸟的数量"),
  title: thing("title", "大字"),
  ai: thing("ai", "AI 的光标"),
  you: thing("you", "你的光标"),
};
/** 每样东西这一刻被挪了多少：跟着它的影子、连线、光标从这里算。 */
const moved = Object.fromEntries(Object.entries(things).map(([id, each]) => [id, follow(each)]));

/* ---------- 从后往前叠 ---------- */
const canvas = document.querySelector("canvas"),
  back = document.querySelector(".paper"),
  front = document.querySelector(".front");
const stones = createStones(moved.poster),
  sun = createSun(moved.sun, moved.poster, stones),
  paper = createPaper(back, things.poster, moved.poster, stones),
  letters = await drawLetters(paper.sheet),
  drawWorld = createWorld(canvas, {
    letters,
    sun,
    stones,
    flock: things.birds,
    flockMoved: moved.birds,
  });
/** 标题背后的一条黑。 */
const band = div("left:0;top:0;width:1080px;height:0;background:#171717", front),
  counter = createCounter(front, things.counter, moved.counter),
  drawTrail = createTrail(front, sun);
/** 最后天和城压暗一点，盖不到大字和光标。 */
const shade = div(`${FULL};background:#000`, front);

/** 四句大字各自怎么来、怎么走。 */
const title = createTitle(front, things.title, [
  {
    param: "say1",
    at: DRAG,
    from: 1.1,
    leave: [1.38, 1.478],
    gone: (t, _, [x, y]) => ({ x, y: y + bandAt(t) - bandAt(1) }), // 连着黑条整条推上去
  },
  {
    param: "say2",
    at: GRAB,
    lead: 0.045,
    dark: true,
    leave: [2.8, 2.97],
    gone: (t, p, [x, y]) => {
      // 被太阳吸进去
      const [sunX, sunY] = moved.title.back(sun.at(t), CENTER),
        q = p * p * (1.7 - 0.7 * p);
      return {
        x: lerp(x, sunX, q) + 90 * Math.sin(q * Math.PI),
        y: lerp(y, sunY, q),
        s: 1 - 0.96 * q,
        r: 50 * q,
      };
    },
  },
  {
    param: "say3",
    at: 3,
    from: 1.28,
    leave: [4.34, 4.44],
    gone: (t, _, [x, y]) => {
      // 原地一缩就没了
      const p = seg(t, 4.345, 4.435);
      return { x: lerp(x, 540, 0.22 * p * p), y, s: 1 - 0.22 * p * p, fade: 1 - seg(p, 0.15, 1) };
    },
  },
  { param: "say4", at: NIGHT, from: 1.28 },
]);
/** 大字跟着鼓一下的几刻。 */
const BEATS = [NOON, DUSK, ...TENFOLD, SUNK, ...TAPS.slice(1).map((tap) => tap.at), RETURNED];
/** 正午时太阳从大字底下经过，顶它一下。 */
const nudge = (t) =>
  moved.sun.moved || moved.title.moved ? 0 : 20 * Math.exp(-(((t - NOON) / 0.16) ** 2));
const drawHands = createHands(front, { things, paper, stones, sun, counter }),
  drawSeal = createSeal(front, moved.poster, stones);

/** 黑条的下沿：第一句被往下挪、放大了，黑条跟着垫到它下面。 */
function bandHeight(t) {
  const bottom = title.bottom(),
    lower = bottom === undefined ? 0 : moved.title.to([CENTER[0], bottom], CENTER)[1] - bottom;
  return Math.max(bandAt(t) + (t < SWAP ? Math.max(lower, 0) : 0), 0);
}

frame((t) => {
  for (const each of Object.values(moved)) each.read();
  // 海报先是平的一张纸，然后换成着色器画的
  const live = t >= SWAP,
    { box, center } = stones.boxAt(t);
  things.poster.at(box, center);
  paper.show(!live);
  canvas.style.visibility = live ? "visible" : "hidden";
  if (live) {
    const camera = view(t);
    drawWorld(t, camera);
    if (t >= GRAB && t < SUNK) {
      const { box: disc, center: middle } = sun.boxAt(t, t > DAWN ? camera.cy : Infinity);
      if (disc[3] > disc[1]) things.sun.at(disc, middle);
    }
  } else paper.draw(t);

  band.style.height = `${bandHeight(t)}px`;
  shade.style.opacity = 0.08 * seg(t, RETURNED, RETURNED + 0.1, ease.outQuad);
  counter.draw(t);
  drawTrail(t);
  title.draw(t, { nudge: nudge(t), beats: BEATS });
  drawHands(t);
  drawSeal(t);
});
