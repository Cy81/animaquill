// 第 11 场《轮到你》，14.4 秒，全片最后一场，收在第一帧上，首尾相接能循环。
// 一、往回甩，再导出（film.js）→ 二、你脑子里那条龙（quiet.js 的戏，room.js 的光）→ 三、落版（title.js）→ 四、输入框，回到 code/first.js 的第一帧。
// 时刻都在 times.js；画面里的字在属性面板里改。
import * as THREE from "three";
import { createDragon } from "../../code/dragon/dragon.js";
import { createFirst } from "../../code/first.js";
import { createCursor } from "../../code/hands.js";
import { clamp, ease, keys, lerp, noise, seg, smoother, spring } from "../../code/motion.js";
import { movable } from "../../code/stage.js";
import { boxOf, frame, thing } from "../../code/things.js";
import { createFilm } from "./film.js";
import { lampAt, quiet } from "./quiet.js";
import { createActor, createRoom } from "./room.js";
import { createStudio, FULL } from "./studio.js";
import { T } from "./times.js";
import { createTitle } from "./title.js";

const picture = async (src) => {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
};
const canvas = Object.assign(document.createElement("canvas"), { id: "c" });
canvas.dataset.aqLayer = "back";
document.body.append(canvas);
const [cover, atlas, back, first, dragon] = await Promise.all([
  picture(aq.asset("film-cover")),
  picture(aq.asset("film")),
  picture(aq.asset("film-back")),
  createFirst(),
  createDragon(),
]);
const rens = thing("ren", "人"),
  loong = thing("dragon", "龙");
const [film, title] = await Promise.all([createFilm(atlas, back), createTitle(cover, rens, loong)]);

/* ---------- 三维 ---------- */
const studio = createStudio(canvas),
  scene = new THREE.Scene(),
  room = createRoom(studio.tri),
  actor = createActor(),
  near = new THREE.PerspectiveCamera(32, 1080 / 1920, 0.1, 100);
// 落版的底：还是那片深蓝紫的夜空，一点星星，上一场的火星慢慢往上飘
const SKY = `in vec2 vUv; out vec4 o; uniform float uT, uFar; uniform vec4 uRing;
#define C(r,g,b) pow(vec3(r,g,b)/255., vec3(2.2))
float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
void main(){ vec2 p = vec2(vUv.x * 1080., (1. - vUv.y) * 1920.); float y = p.y / 1920.;
  vec3 c = mix(C(12.,15.,46.), C(30.,24.,70.), smoothstep(.15, .85, y)); c = mix(c, C(58.,34.,78.), smoothstep(.72, 1.1, y));
  float clear = 1. - .85 * smoothstep(40., 90., p.x) * smoothstep(980., 760., p.x) * smoothstep(500., 560., p.y) * smoothstep(1060., 1000., p.y); // 字后面少放星星，免得像标点
  c += C(255.,120.,50.) * .05 * exp(-pow((y - 1.06) * 4.2, 2.));
  for (int k = 0; k < 2; k++) { float s = k == 0 ? 74. : 128.; vec2 g = (p + vec2(0., uFar * (k == 0 ? 900. : 1500.))) / s, i = floor(g); float r = h1(i + float(k) * 9.); if (r < .74) continue;
    vec2 at = .5 + (vec2(h1(i + 2.), h1(i + 5.)) - .5) * .8; float d = length(fract(g) - at) * s, big = .9 + 2.2 * pow(h1(i + 8.), 4.); c += vec3(.78,.84,1.) * clear * smoothstep(big + 1.1, big - .4, d) * (.25 + .55 * h1(i + 4.)) * (.75 + .25 * sin(uT * 2.2 + r * 300.)) * (1. - y * .6); }
  // 火星：一粒一粒，往上飘，左右晃，忽明忽暗
  for (int k = 0; k < 26; k++) { float n = float(k), a = h1(vec2(n, 1.)), b = h1(vec2(n, 2.)), z = .4 + 1.3 * h1(vec2(n, 3.)); float up = fract(b + uT * (.05 + .05 * a) * z);
    vec2 at = vec2(1080. * a + 46. * sin(uT * (.8 + b) + n), 2000. - 2100. * up); float d = length(p - at) / (3.2 * z); float glow = sin(uT * (3. + 4. * a) + n * 7.) * .3 + .7;
    c += (C(255.,190.,96.) * exp(-d * d) * 1.5 + C(255.,96.,30.) * .10 / (1. + d * d * .25)) * clear * glow * smoothstep(0., .1, up) * smoothstep(1., .55, up); }
  // 网址的点点上去：一圈暖白的光从那里荡开，圈里的夜空跟着蓝一点、星星亮一点
  float gone = length(p - uRing.xy) - uRing.z; c *= 1. + 1.3 * uRing.w * smoothstep(0., -200., gone); c += uRing.w * (vec3(1.,.9,.72) * .75 * exp(-pow(gone / 12., 2.)) + vec3(.34,.20,.95) * .16 * exp(-abs(gone) / 70.));
  o = vec4(c, 1.); }`;
const paper = new THREE.Mesh(
  studio.tri,
  new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: FULL,
    uniforms: { uT: { value: 0 }, uFar: { value: 0 }, uRing: { value: new THREE.Vector4() } },
    fragmentShader: SKY,
    depthTest: false,
    depthWrite: false,
  }),
);
paper.frustumCulled = false;
paper.renderOrder = -10;
const actorBox = new THREE.Group(); // 拖“人”的时候整个挪
actorBox.add(actor.mesh);
scene.add(room.group, actorBox, paper, dragon.group);

/* ---------- 问你的那两句 ---------- */
const words = movable("ask", "问你的话");
const whispers = [
  ["ask1", 236],
  ["ask2", 366],
].map(([id, y]) => {
  const line = Object.assign(document.createElement("div"), { className: "whisper" });
  line.style.top = `${y}px`;
  line.append(
    ...[...aq.param(id)].map((c) =>
      Object.assign(document.createElement("span"), { textContent: c }),
    ),
  );
  words.el.append(line);
  return line;
});

/* ---------- 输入框里的灰字 ---------- */
const gray = Object.assign(document.createElement("div"), { className: "gray" });
gray.append(
  ...[...aq.param("invite")].map((c) =>
    Object.assign(document.createElement("span"), { textContent: c }),
  ),
);
first.bubble.card.append(gray);

const hand = createCursor(); // 指着卡片的箭头；开头那个在 film.js 里，最后一段用 first 自己的
document.body.append(words.el, title.el, film.el, first.el, hand.el);
const HOOK = first.hook.firstChild.style.cssText;

frame((t) => {
  /* ---------- 四、第一帧 ---------- */
  const ending = t >= T.box;
  first.el.style.display = ending ? "" : "none";
  if (ending) finale(t);

  /* ---------- 一、导出 ---------- */
  film.draw(t);

  /* ---------- 二、三：三维 ---------- */
  const inRoom = t > T.dark && t < T.draw,
    inTitle = t >= T.draw && t < T.fly + 0.26;
  words.el.style.display = inRoom ? "" : "none";
  canvas.style.visibility = inRoom || inTitle ? "" : "hidden";
  if (inRoom) night(t);
  if (inTitle) dragon.group.matrix.identity(); // 先按没拖动的算位置，画之前再挪
  title.draw(inTitle ? t : -1, dragon);
  if (inTitle) {
    room.group.visible = actor.mesh.visible = false;
    paper.visible = true;
    paper.material.uniforms.uT.value = title.still(t);
    paper.material.uniforms.uRing.value.set(...title.ring(t));
    paper.material.uniforms.uFar.value = seg(t, T.draw - 0.1, T.draw + 0.5, ease.outCubic); // 镜头甩上来，星星还往下滑一点
    dragon.light(title.light);
    studio.draw(scene, title.camera, { bloom: 0.1, vignette: 0.25, seed: Math.floor(t * 60) % 97 });
  }

  /* ---------- 箭头 ---------- */
  if (t > 9 && t < 11.4) {
    const [x, y] = title.spot;
    hand.go(
      t,
      [
        [9.1, 1200, 1900],
        [T.point, x, y],
        [11.02, x, y],
        [11.35, 1240, 1840],
      ],
      [],
      { quick: 0.4, scale: 1.25, label: false },
    );
  } else hand.draw({ x: 0, y: 0, show: 0 });
});

/** 二：安静的那一段。 */
function night(t) {
  dragon.group.matrix.identity();
  const now = quiet(t, near),
    light = seg(t, T.lamp - 0.06, T.lamp + 0.5, ease.outCubic) * (1 - 0.5 * now.away),
    show = seg(t, T.lamp - 0.04, T.lamp + 0.6, ease.outQuad);
  room.group.visible = actor.mesh.visible = true;
  paper.visible = false;
  dragon.light({
    fogFrom: 60,
    fogTo: 90,
    ...now.light,
    keyPower: now.light.keyPower * light,
    rimPower: now.light.rimPower * light,
  });
  dragon.set(now.dragon);
  actor.set({ ...now.ren, camera: near, lit: now.ren.lit * light });
  const nose = dragon.anchor("nose"),
    r = now.bubble;
  nose.x -= 0.1 + r * 0.55;
  nose.y -= r * 0.2;
  nose.z += r * 0.6;
  room.set({
    ...now.room,
    camera: near,
    light: now.room.light * light,
    show,
    bubble: { at: nose, r },
    popAt: nose,
  });
  // 能单独拖的：人、龙（鼻涕泡跟着龙）
  const [rx, ry, rz] = now.ren.at,
    wide = now.ren.h * 0.42,
    P = (x, y, z) => new THREE.Vector3(x, y, z);
  const renSeen = boxOf(
      [P(rx - wide, ry, rz), P(rx + wide, ry, rz), P(rx, ry + now.ren.h * 0.72, rz)],
      near,
    ),
    face = boxOf(
      ["nose", "hornL", "hornR", "neck"].map((name) => dragon.anchor(name)),
      near,
    );
  if (renSeen) rens.at(renSeen);
  if (face) loong.at([face[0] - 110, face[1] - 40, face[2] + 110, face[3] + 110]); // 鬃毛和下巴也算
  rens.carry(actorBox, near);
  loong.carry(dragon.group, near);
  loong.carry(room.snot, near);
  // 进度条缩成的那粒光，落进灯笼里
  const lamp = new THREE.Vector3(...lampAt).project(near),
    fall = seg(t, T.lamp - 0.14, T.lamp + 0.02, ease.inQuad),
    x = lerp(film.spark[0], (lamp.x * 0.5 + 0.5) * 1080, ease.inOutQuad(fall)),
    y = lerp(film.spark[1], (0.5 - lamp.y * 0.5) * 1920, fall);
  studio.draw(scene, near, {
    bloom: 0.16,
    vignette: 0.55,
    dim: 1,
    seed: Math.floor(t * 60) % 97,
    spark: [
      x,
      y,
      9,
      seg(t, T.dark + 0.06, T.dark + 0.16) * (1 - seg(t, T.lamp + 0.02, T.lamp + 0.3)) * 1.2,
    ],
  });
  /* 两句话，一个字一个字浮上来 */
  whispers.forEach((line, n) => {
    const at = n ? T.ask2 : T.ask1;
    [...line.children].forEach((c, i) => {
      const k = spring(t - at - i * (n ? 0.1 : 0.12), { freq: 1.7, damping: 0.85 }),
        out = seg(t, T.whip + i * 0.01, T.whip + 0.12 + i * 0.01, ease.inQuad);
      c.style.opacity = clamp(k * 1.3) * (1 - out);
      c.style.transform = `translateY(${((1 - k) * 26 - out * 160).toFixed(2)}px)`;
    });
  });
  words.at(t > T.ask1 ? [100, 236, 980, 490] : undefined);
}

/** 四：软件的窗口合拢，输入框长出来，推到第一帧。 */
function finale(t) {
  const { bar, title: top, picture: view, over, panel, you, hook, el } = first;
  const letters = [...hook.children];
  const moved = [bar, view, over, panel];
  if (t >= T.rest) {
    // 从这里起就是第一帧：把动过的都放回去，交给 rest()
    for (const each of moved) each.style.transform = "";
    el.style.background = "#070707";
    gray.style.display = "none";
    for (const c of letters) c.style.cssText = HOOK;
    first.rest();
    return;
  }
  const close = spring(t - T.app, { freq: 2.5, damping: 0.78 }),
    far = smoother(seg(t, ...T.near));
  el.style.background = `rgb(7 7 7 / ${clamp((t - T.fly - 0.1) / 0.14).toFixed(3)})`;
  view.style.transform = "";
  view.style.opacity = clamp((t - T.fly - 0.08) / 0.16);
  panel.style.transform = `translateY(${((1 - close) * 900).toFixed(2)}px)`;
  bar.style.transform = `translateY(${((1 - close) * -160).toFixed(2)}px)`;
  const typed = T.type.filter((at) => t >= at - 0.001).length;
  const [bx, by] = first.pull(1 - far, t, {
    at: T.box,
    type: T.type,
    send: 99,
    scale: lerp(1.42, 1.86, far),
    y: lerp(1420, 1180, far),
  });
  top.el.style.transform = `translateY(${((1 - close) * -160).toFixed(2)}px) scale(2.9)`;
  // 灰字：请你说一句；一开始打字就让开
  gray.style.display = typed ? "none" : "";
  [...gray.children].forEach((c, i) => {
    const k = spring(t - T.box - 0.06 - i * 0.03, { freq: 3.4, damping: 0.7 });
    c.style.opacity = clamp(k * 1.4);
    c.style.transform = `translateY(${((1 - k) * 24).toFixed(2)}px)`;
  });
  // “别眨眼。”一个个砸下来；最后“眼”自己眨了一下
  hook.style.transform = "";
  hook.style.opacity = 1;
  letters.forEach((c, i) => {
    const u = t - T.hook[i],
      k = spring(u, { freq: 4.4, damping: 0.56 }),
      wink = i === 2 ? Math.exp(-(((t - 14.2) / 0.035) ** 2)) : 0;
    c.style.cssText = `${HOOK};opacity:${clamp(u / 0.04).toFixed(3)};transform-origin:50% 60%;transform:scale(${lerp(1.55, 1, k).toFixed(4)},${(lerp(1.55, 1, k) * (1 - 0.86 * wink)).toFixed(4)})`;
  });
  // 箭头：伸过来，点一下框，等字打完，压到发送上
  const spot = [bx + 6, by + 8],
    size = lerp(1.25, 1.5, far),
    into = [470, 1360],
    x = keys(t, [
      [T.box + 0.1, 1200],
      [T.box + 0.5, into[0], ease.outCubic],
      [T.type[0], into[0] + 20],
      [T.type[0] + 0.5, 760, ease.inOutCubic],
      [13.3, 790],
      [13.95, 0],
    ]),
    y = keys(t, [
      [T.box + 0.1, 1980],
      [T.box + 0.5, into[1], ease.outCubic],
      [T.type[0], into[1] + 30],
      [T.type[0] + 0.5, 1330, ease.inOutCubic],
      [13.3, 1300],
      [13.95, 0],
    ]),
    go = smoother(seg(t, 13.4, 14)),
    base = [t < 13.3 ? x : 790, t < 13.3 ? y : 1300],
    click = Math.exp(-Math.abs(t - T.box - 0.55) * 26),
    press = Math.max(click, 0.6 * seg(t, 14.18, 14.28));
  you.draw({
    x: lerp(base[0], spot[0], go) + noise(t * 0.8, 4) * 5 * (1 - go),
    y: lerp(base[1], spot[1], go) + noise(t * 0.9, 6) * 5 * (1 - go),
    press,
    since: t - T.box - 0.55,
    scale: size,
  });
}
