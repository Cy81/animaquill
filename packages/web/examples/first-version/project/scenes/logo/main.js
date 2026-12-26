// LOGO 再大一点：一镜到底的“十的次方”。标越喊越大，把海报撞飞；镜头一路往后拉，海报、城市、星球、日食，
// 最后满屏的黑，从头到尾都是同一个标。
// 每一帧：rig.js 算出这一刻的世界，moves.js 把人拖过的算进去，uniforms.js 交给着色器，layers.js 是画的那几层，
// post.js 收尾。标、标题、标旁边的小字、太阳、星球都能拖开。
import * as THREE from "three";
import { clamp, lerp, seg, smooth } from "../../code/motion.js";
import { HEIGHT, WIDTH, frame, thing } from "../../code/things.js";
import { FADE, PULLS, stateAt } from "./rig.js";
import { arrange, placeThings } from "./moves.js";
import { createField } from "./mark.js";
import { createCards, drawPoster } from "./board.js";
import { Pass, bake, passMaterial, target } from "./bake.js";
import { createLayers } from "./layers.js";
import { setUniforms, uniforms } from "./uniforms.js";
import { castFragment, roofsFragment } from "./glsl-city.js";
import { LAYERS } from "./glsl-space.js";
import { Post } from "./post.js";

/** 能拖开的五样。 */
const things = {
  notes: thing("notes", "标旁边的小字"),
  title: thing("title", "海报大字"),
  planet: thing("planet", "星球", { round: true, turn: false }),
  mark: thing("mark", "标"),
  sun: thing("sun", "太阳", { round: true, turn: false }),
};

const renderer = new THREE.WebGLRenderer({
  canvas: document.getElementById("stage"),
  antialias: false,
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(1);
renderer.setSize(WIDTH, HEIGHT, false);
renderer.autoClear = false;
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

// 没有显卡、用处理器画的机器：贴图小一些、少取几份样，城和星球按一半大小画，构图和动作都一样
const gl = renderer.getContext(),
  info = gl.getExtension("WEBGL_debug_renderer_info");
const light = /swiftshader|llvmpipe|software|basic render/i.test(
  String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)),
);
/** 从正上方看城的那几张图多大。 */
const MAP_SIZE = light ? 768 : 2048;
/**
 * 每个着色器开头的开关。WAVE 是冲击波每秒跑多少米；TOWN_SIZE 是城那几张图多大；SLICES 是标的影子按厚度切几片；
 * STEPS、STRIDE 是顺着太阳找挡光的楼，走几步、每步远几倍；SHAFTS 是光柱取几份样；WIDE 是标挡天光时看几个方向。
 */
const QUALITY = `#define WAVE 2300.0
#define TOWN_SIZE ${MAP_SIZE}.0
${
  light
    ? `#define LIGHT
#define SLICES 4
#define STEPS 7
#define STRIDE 2.0
#define SHAFTS 8
#define WIDE 2`
    : `#define SLICES 11
#define STEPS 38
#define STRIDE 1.14
#define SHAFTS 26
#define WIDE 4`
}
`;

// 海报、收尾、载入时烘的图、标的距离场
const poster = await drawPoster(),
  cards = createCards(poster.items, things);
const post = new Post(renderer, WIDTH, HEIGHT, light),
  rough = light && new Post(renderer, WIDTH / 2, HEIGHT / 2, light); // 用处理器画时，城和星球走这一份
const pass = new Pass(renderer),
  baked = bake(renderer, light),
  field = createField();

// 城从正上方看的三张图：楼多高、多高以上晒得到太阳、屋顶什么颜色
const heights = target(MAP_SIZE, { format: THREE.RedFormat, depthBuffer: true }),
  sunlitAbove = target(MAP_SIZE, {
    format: THREE.RGFormat,
    generateMipmaps: false,
    minFilter: THREE.LinearFilter,
  }),
  roofs = target(MAP_SIZE, { type: THREE.UnsignedByteType, anisotropy: light ? 1 : 8 });
Object.assign(uniforms, {
  uField: { value: field.map },
  uCloud: { value: baked.cloud },
  uGlobeClouds: { value: null },
  uHeights: { value: heights.texture },
  uSunlitAbove: { value: sunlitAbove.texture },
  uRoofs: { value: roofs.texture },
});
for (const i of [0, 1, 2]) {
  uniforms[`uLand${i}`] = { value: null };
  uniforms[`uLife${i}`] = { value: null };
}
const layers = createLayers(QUALITY, poster);
// 从高度图算影子、从正上方画屋顶的两遍
const castShadow = passMaterial(castFragment, uniforms, QUALITY),
  topDown = passMaterial(roofsFragment, uniforms, QUALITY);

/** 星球的图：有显卡时载入就烘好，没有时要用到才烘，光画城市的那几帧不用等它。 */
let globeReady = false;
function readyGlobe() {
  if (globeReady) return;
  globeReady = true;
  const { lands, lives, clouds } = baked.globe();
  uniforms.uGlobeClouds.value = clouds;
  lands.forEach((map, i) => {
    uniforms[`uLand${i}`].value = map;
    uniforms[`uLife${i}`].value = lives[i];
  });
}

/** 这一刻的世界，人拖过的也算进去了，数也交给了着色器。 */
function setMoment(t) {
  const now = arrange(stateAt(t), t, things),
    last = Math.min(t, PULLS[1]);
  setUniforms(t, now, arrange(stateAt(last), last, things));
  return now;
}
/** 从正上方看一遍城：高度图，和从它算出来的影子。楼还在动，所以每一帧都要。 */
function survey() {
  renderer.setRenderTarget(heights);
  renderer.setClearColor(0x000000, 1);
  renderer.clear();
  renderer.render(layers.fromAbove, post.camera);
  pass.draw(castShadow, sunlitAbove);
}
/** 拉远以后楼化进一张屋顶的图，照城里最后一刻画。标被拖开，楼让出来的地方就变了，要重画。 */
let roofsFor;
function readyRoofs() {
  const where = ["x", "y", "scale", "rotation"].map(things.mark.value).join(" ");
  if (roofsFor === where) return;
  roofsFor = where;
  setMoment(PULLS[1] - 0.002);
  survey();
  pass.draw(topDown, roofs);
}
readyRoofs();
if (!light) readyGlobe();

/** 太阳被盖住前，最后一点光从标的外沿漏出来：从日心往右上方走，走到轮廓上。 */
function lastLight({ disc, sunCell, pixels, turn }) {
  const way = [0.93, -0.37],
    [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const step = [way[0] * cos + way[1] * sin, way[1] * cos - way[0] * sin]; // 标自己的格子里往哪走
  let r = 20;
  while (
    r < 260 &&
    field.at(
      sunCell[0] + ((step[0] * r) / pixels) * 24,
      sunCell[1] - ((step[1] * r) / pixels) * 24,
    ) < 0
  )
    r += 0.5;
  r += 8;
  return [disc[0] + way[0] * r, disc[1] + way[1] * r];
}
/** 那一点光有多亮：天黑的一下闪出来，马上收掉。 */
const sparkAt = (t) =>
  t < 2.205
    ? 0
    : (1 - Math.exp(-(t - 2.205) * 48)) ** 2 *
      Math.exp(-Math.max(t - 2.255, 0) * 17) *
      (1 - seg(t, 2.3, 2.42));
/** 最后那点光：在哪个像素，多亮。 */
const star = new THREE.Vector3();

frame((t) => {
  readyRoofs();
  const s = setMoment(t),
    { distance, inCity, inSpace, dark, swallowed } = s;
  if (distance > 1450) readyGlobe();

  const near = distance < FADE[1]; // 楼还没化进地面
  layers.houses.visible = near && inCity > 0;
  layers.paper.visible = near;
  layers.letters.visible = t < 1.0;
  layers.dust.visible = inCity > 0 && distance < 5200;
  layers.world.visible = inCity > 0;
  layers.passing.visible = distance > LAYERS[0] && distance < LAYERS.at(-1) * 4.4;
  if (layers.letters.visible) layers.setCards(cards(t, s), s);
  placeThings(s, t, things);
  if (layers.houses.visible) survey();

  const spark = sparkAt(t);
  star.set(...(spark > 0.001 ? lastLight(s) : [0, 0]), spark);
  renderer.setClearColor(0xe8e8e8, 1);
  const model = smooth(inCity) * (1 - smooth(inSpace * 1.3)); // 像在拍模型：只在城里
  (rough && inCity > 0 && swallowed < 1 ? rough : post).render(layers.scene, {
    star,
    farBlur: 5.5 * model,
    nearBlur: 13 * model,
    bloom: smooth(seg(inSpace, 0.3, 0.9)) * (1 - seg(t, 2.94, 2.975)) * lerp(0.15, 0.2, dark),
    floor: lerp(1, 0.6, dark),
    grain: (1.6 / 255) * clamp(inCity * 4) * (1 - swallowed),
    edge: 0.1 * model + 0.16 * inSpace * (1 - dark) * (1 - swallowed),
  });
});
