// 三秒到了，划不走。先是一张荧光绿的纸：“3秒到了”砸下来，手指又来推，顶死，弹回来，“划不走”盖上勾（page.js、rubber.js）；
// 钻进去是这个镜头自己的源代码，前面一句“没有一帧是拍的”（source.js、real.js）；
// 一道光扫过，代码变成画面，“全是AI写的”砸下来，最后卷进正中，长成圆（world.js）。
// 每一下的时刻都在 times.js。
import { thing, frame } from "../../code/things.js";
import { quake } from "../../code/motion.js";
import { AT, SCAN, knock } from "./times.js";
import { make, show } from "./svg.js";
import { FACE, linesOf } from "./type.js";
import { createRubber, pull, lift, slam } from "./rubber.js";
import { createPage, layTop } from "./page.js";
import { createReal, createBeam } from "./real.js";
import { createWorld, createWritten, createSun } from "./world.js";
import { createSource } from "./source.js";

/** 能挪的六样东西。 */
const things = {
  words: thing("words", "3秒到了"),
  finger: thing("finger", "手指", { round: true, turn: false }),
  hold: thing("hold", "划不走"),
  tick: thing("tick", "勾"),
  real: thing("real", "没有一帧是拍的"),
  written: thing("written", "全是AI写的"),
};

/** 页面上的几层：源代码、同一份代码被光照亮的样子、荧光绿的纸、画字的 SVG。 */
const $ = (id) => document.getElementById(id);
const stage = $("stage");
const code = $("code");
const hot = $("hot");
const lime = $("lime");
const rubber = createRubber(lime, things);

/** 这几段字，改了哪一段都要重新排。 */
const TEXTS = ["time_top", "time_bottom", "hold", "real", "written", "written_mark"];
const texts = () => Object.fromEntries(TEXTS.map((id) => [id, String(aq.param(id))]));
/** 字要等字体到了才量得准。 */
const fontsFor = (said) => [FACE, Object.values(said).join("")];
await document.fonts.load(...fontsFor(texts()));

/** 画面上的每一层，按从后到前的次序。 */
let layers;
/** 照这几段字把每一层搭好。 */
function build(said) {
  stage.replaceChildren();
  const defs = make("defs", {}, stage);
  defs.innerHTML = `<radialGradient id="halo"><stop offset="0" stop-color="#c8e98c" stop-opacity=".75"/><stop offset=".35" stop-color="#c8e98c" stop-opacity=".22"/><stop offset="1" stop-color="#c8e98c" stop-opacity="0"/></radialGradient>`;
  const top = layTop(said.time_top, said.time_bottom);
  rubber.write(top);
  layers = {
    real: createReal(stage, defs, linesOf(said.real), things.real),
    world: createWorld(stage, defs),
    beam: createBeam(stage, defs, hot),
    written: createWritten(stage, linesOf(said.written), said.written_mark, things.written),
    page: createPage(stage, defs, { top, hold: said.hold, rubber, things }),
    sun: createSun(stage),
  };
}

/** 每一砸，镜头跟着震多狠，往哪边沉：[时刻, 多狠, 左右, 上下]。 */
const HITS = [
  [AT.top, 30, 0, 1],
  [AT.bottom, 34, 0, -1],
  [AT.back, 40, 0, 1],
  [AT.tick, 26, 0.6, 0.8],
  [AT.real[0], 16, 0, -1],
  [AT.real[2], 24, 0, -1],
  [AT.home, 24, 0, 1],
  [AT.jam, 14, 0, -1],
  [AT.surge, 16, 0, -1],
  [AT.scan, 34, 0, 1],
  [AT.land, 16, 0, 1],
];
/** 这一刻镜头被震开多少。 */
function camera(t) {
  let [x, y, turn] = [0, 0, 0];
  HITS.forEach(([at, amount, right, down], i) => {
    // 先顺着砸的方向一沉，再散开
    const [a, b, c] = quake(t, at, { amount: amount * 0.7, decay: 11, seed: 3 + i });
    const sink = amount * knock(t, at, { freq: 6, decay: 13 });
    x += a + right * sink;
    y += b + down * sink;
    turn += c * 0.6;
  });
  return { dx: x, dy: y, turn };
}

/** 画第 t 秒。 */
function draw(t) {
  const { real, world, beam, written, page, sun } = layers;
  const shake = camera(t);

  // “3秒到了”，推不动，“划不走”，盖上勾
  const onPage = t < AT.through;
  const onLime = t < AT.back + 0.1;
  show(lime, onLime);
  show(page.layer, onPage);
  if (onPage) page.draw(t, shake, onLime);

  // 钻进去，是正在跑的这份源代码，和“没有一帧是拍的”
  const inCode = t > 1.4;
  show(code, inCode && t < SCAN[1]);
  show(real.layer, inCode && t < AT.scan);
  if (inCode) {
    real.draw(t, shake);
    beam.draw(t);
    flow(t, shake);
  } else {
    show(hot, false);
    show(beam.layer, false);
  }

  // 光扫过的地方，代码变成画面；最后卷成一点，长成圆
  world(t, shake);
  written(t);
  sun(t);
}

/** 背景里流过去的就是下面这些函数的源代码，排在前面的先看见。 */
const flow = createSource(
  [code.firstElementChild, hot.firstElementChild],
  [draw, pull, lift, slam, createRubber],
);

let built; // 现在画面上的字是照哪几段排的
let now = 0;
/** 字改了就重新排；新的字还没有字体，等它到了再排一次。 */
function arrange() {
  const said = texts();
  const mark = JSON.stringify(said);
  if (built === mark) return;
  built = mark;
  build(said);
  const font = fontsFor(said);
  if (!document.fonts.check(...font))
    document.fonts.load(...font).then(() => {
      if (built !== mark) return;
      build(said);
      draw(now);
    });
}

frame((t) => {
  now = t;
  arrange();
  draw(t);
});
