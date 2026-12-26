// 封面，一张静止的画：输入框里打着“五彩斑斓的”，最后一个字“黑”是一整块黑色的液态金属。
// 先画两张底图：平面的输入框和品牌，大字的高度图；再按光线算出金属字，最后合在一起。
import { clamp } from "../../code/motion.js";
import { HEIGHT, WIDTH, frame, thing } from "../../code/things.js";
import { BOX, brandBox, drawAsk, drawBrand } from "./ask.js";
import { createGL } from "./gl.js";
import { MAP, glyphMap, loadGlyphs } from "./glyph.js";
import { REACH, filmTable } from "../../code/ink/oil.js";
import { BLUR, FINISH, SHRINK, TRACE, TRIANGLE } from "./shaders.js";

const box = thing("ask", "输入框");
const brand = thing("brand", "品牌");
const metal = thing("words", "大字");

/** 一个像素里算几份再平均。 */
const SHARES = 12;
/** 油膜的颜色表有多长。 */
const SHADES = 1024;
/** 参数“虹彩浓度”是 1 时，颜色推多浓。 */
const VIVID = 0.79;
/** 高度图盖住的那一块，着色器要的写法。 */
const PLACE = [MAP.x, MAP.y, MAP.w, MAP.h];

const { gl, program, texture, target, draw } = createGL(document.getElementById("stage"));
/** 每一遍用的着色器。 */
const pass = {
  trace: program(TRIANGLE, TRACE),
  shrink: program(TRIANGLE, SHRINK),
  blur: program(TRIANGLE, BLUR),
  finish: program(TRIANGLE, FINISH),
};
/** 金属字、近的光晕、远的光晕。 */
const image = target(WIDTH, HEIGHT),
  near = [target(WIDTH / 4, HEIGHT / 4), target(WIDTH / 4, HEIGHT / 4)],
  far = [target(WIDTH / 20, HEIGHT / 20), target(WIDTH / 20, HEIGHT / 20)];

/** 三张底图，各看各的参数：没变就用上一次的，变了才重做。 */
const made = {};
function keep(name, key, make) {
  if (made[name]?.key !== key) {
    if (made[name]) gl.deleteTexture(made[name].map);
    made[name] = { key, ...make() };
  }
  return made[name];
}
/** 大字的高度图。 */
function glyphOf(text) {
  const { data, top, box: where } = glyphMap(text);
  return { top, where, map: texture(MAP.w, MAP.h, data, gl.RGBA32F, gl.FLOAT) };
}
/** 油膜的颜色表。 */
const oilOf = (vivid) => ({
  map: texture(SHADES, 1, filmTable(SHADES, vivid), gl.RGBA32F, gl.FLOAT),
});
/** 输入框和品牌。 */
function flatOf(text, shine) {
  const g = new OffscreenCanvas(WIDTH, HEIGHT).getContext("2d", { willReadFrequently: true });
  box.draw(g, () => drawAsk(g, text, shine));
  brand.draw(g, () => drawBrand(g));
  const { data } = g.getImageData(0, 0, WIDTH, HEIGHT);
  return { map: texture(WIDTH, HEIGHT, new Uint8Array(data.buffer), gl.RGBA8, gl.UNSIGNED_BYTE) };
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

/** 金属字现在是按什么算的。 */
let traced = "";
/** 金属字：一个像素里抖开几份，叠在一起。最费的一步，东西变了才算。 */
function trace(glyph, oil, light, pull) {
  const key = JSON.stringify([glyph.key, oil.key, light, pull]);
  if (key === traced) return;
  traced = key;
  gl.bindFramebuffer(gl.FRAMEBUFFER, image.frame);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  for (let i = 0; i < SHARES; i++) {
    const jitter = [((i * 0.7548777 + 0.25) % 1) - 0.5, ((i * 0.5698403 + 0.25) % 1) - 0.5];
    draw(pass.trace, image, {
      ...pull,
      uGlyph: glyph.map,
      uOil: oil.map,
      uMap: PLACE,
      uTop: glyph.top,
      uReach: REACH,
      uLight: light,
      uJitter: jitter,
    });
  }
  gl.disable(gl.BLEND);
  glow(image.map, near, [1, 1.8]);
  glow(near[0].map, far, [1, 1.6]);
}

/** 大字被挪过时，画面上的一点挪之前在哪里：x、y 各由 x、y、1 乘出来。 */
function pullBack() {
  if (!metal.moved()) return { uMoved: 0 };
  const [a, b, c, d, e, f] = metal.matrix(),
    k = a * d - b * c;
  return {
    uMoved: 1,
    uPullX: [d / k, -c / k, (c * f - d * e) / k],
    uPullY: [-b / k, a / k, (b * e - a * f) / k],
  };
}

/** 一样东西挪过以后，框里的一点到了哪里。 */
function moved(what, x, y) {
  const [a, b, c, d, e, f] = what.matrix();
  return [a * x + c * y + e, b * x + d * y + f];
}
/** 大字映在输入框下沿的虹彩：离得远就淡，左右跟着字走。没有字就没有。 */
function glowOf(where) {
  if (!where) return { strength: 0, shift: 0 };
  if (!box.moved() && !metal.moved()) return { strength: 1, shift: 0 };
  const [left, top, right] = where,
    middle = (left + right) / 2,
    edge = moved(box, (BOX[0] + BOX[2]) / 2, BOX[3]),
    word = moved(metal, middle, top),
    apart = word[1] - edge[1] - (top - BOX[3]); // 比原来远了多少
  return {
    strength: clamp((1 - Math.abs(apart) / 300) * metal.value("scale") ** 0.5),
    shift: Math.round(word[0] - edge[0]),
  };
}

/** 换字以后字体到了几回，到一回底图就重做。 */
let fonts = 0;
/** 画一张。 */
function paint() {
  const words = String(aq.param("words")),
    text = String(aq.param("ask")),
    vivid = VIVID * aq.param("color");
  const glyph = keep("glyph", `${words}/${fonts}`, () => glyphOf(words)),
    oil = keep("oil", vivid, () => oilOf(vivid));
  box.at(BOX);
  brand.at(brandBox());
  if (glyph.where) metal.at(glyph.where);
  const shine = glowOf(glyph.where),
    flat = keep("flat", JSON.stringify([text, fonts, shine, box.css(), brand.css()]), () =>
      flatOf(text, shine),
    ),
    pull = pullBack();
  trace(glyph, oil, aq.param("light"), pull);
  draw(pass.finish, null, {
    ...pull,
    uImage: image.map,
    uNear: near[0].map,
    uFar: far[0].map,
    uFlat: flat.map,
    uGlyph: glyph.map,
    uMap: PLACE,
    uShare: 1 / SHARES,
  });
}

/** 画里要用的字，字体要先到。 */
const used = () => [String(aq.param("ask")), String(aq.param("words"))];
const load = ([ask, words]) =>
  Promise.all([
    document.fonts.load('900 100px "Noto Sans SC"', `${ask}AnimaQuill`),
    loadGlyphs(words),
  ]);
let wanted = used();
await load(wanted);

// 费的几步在打开时就做完；读一个点，等显卡真的画完，不算在第一帧里
paint();
gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
// 静止的画：和时刻无关。改了字、字体里这几个字还没到，就等到了再重画一遍
frame(() => {
  const now = used();
  if (now.join("\n") !== wanted.join("\n")) {
    wanted = now;
    void load(now).then(() => {
      fonts++;
      paint();
    });
  }
  paint();
});
