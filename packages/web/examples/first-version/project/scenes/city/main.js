// 要震撼：时间轴的片段长成一座城。镜头贴着街道冲进去，播放头扫过全城，冲上天一看，楼顶拼出两个巨大的字，最后朝字缝里的黑楼扎下去。
import * as THREE from "three";
import { clamp, smooth, smoother, spring } from "../../code/motion.js";
import { frame, thing } from "../../code/things.js";
import {
  BEATS,
  GULP,
  LIFT,
  PULSES,
  RISE,
  ROOF,
  SLAM,
  WALL,
  WORD_Z,
  cameraAt,
  kick,
  travel,
} from "./camera.js";
import { WORD } from "./letters.js";
import { cameFrom, moveOf, pixelOf } from "./move.js";
import { CODE_FONT, NAME_FONT, NAME_TEXT } from "./signs.js";
import { createStage } from "./stage.js";

const letters = thing("word", "楼顶的大字");
const playhead = thing("playhead", "播放头");

/** 播放头缩放、转动绕着的地方：帽子和墙脚的正中。 */
const PLAYHEAD_CENTER = [540, 740];
/** 帽子的一半有多大，像素。 */
const CAP = 48;
/** 镜头从这一刻起往字缝里扎：挪开的字回到镜头正对的地方，最后一帧总是扎进黑楼里。 */
const DIVE = 2.7;
/** 从这一刻起，画面上只剩楼缝，看不出字了。 */
const TOO_CLOSE = 2.88;

/** 名字条的字和楼顶的字用同一种字体，一起取来。 */
const loadNames = (word) => document.fonts.load(NAME_FONT, word + NAME_TEXT);
await Promise.all([
  loadNames(aq.param("word")),
  document.fonts.load(CODE_FONT, "0123456789:"),
]).catch(() => {});

const stage = createStage(document.getElementById("stage"));
const { camera, city, post } = stage;
/** 着色器要的数。 */
const u = stage.uniforms;
/** 现在的城是照哪几个字盖的，和正在画哪一刻。 */
let built, now;

/** 字改了就重新盖城。字体里还没有这几个字，就等到了再盖、再画一次。 */
function useWord(word) {
  if (word === built) return;
  const first = built === undefined;
  built = word;
  if (first || document.fonts.check(NAME_FONT, word)) {
    stage.build(word);
    return;
  }
  const ready = () => {
    if (built !== word) return;
    stage.build(word);
    draw(now);
  };
  loadNames(word).then(ready, ready);
}

/** 世界里的一个点在画面上的哪里，-1 到 1。 */
const project = (x, y, z) => new THREE.Vector3(x, y, z).project(camera);

/** 摆镜头。 */
function aimCamera(t, view) {
  camera.position.set(view.x, view.y, view.z);
  camera.rotation.set(view.pitch, view.yaw, view.roll);
  camera.fov = view.fov;
  camera.near = clamp((view.y - ROOF) * 0.25, 0.12, 20);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  u.uTime.value = t;
  u.uCam.value.copy(camera.position);
  u.uRay.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
}

/** 全城的灯：哪里亮、哪里暗。 */
function lightCity(t, view) {
  u.uWall.value = WALL.z(t);
  u.uWallOn.value =
    smooth((t - WALL.at + 0.004) / 0.05) *
    (1 - 0.72 * smooth((t - 1.06) / 0.034)) *
    (1 - smooth((t - 1.1) / 0.036));
  u.uFront.value = 250 * (1 - clamp((t + 0.008) / 0.1)) ** 3.2;
  u.uEnd.value =
    (1 + 3.2 * Math.exp(-t * 7) + 0.45 * BEATS.reduce((s, b) => s + kick(t, b, 70, 6), 0)) *
    (1 - 0.6 * smooth((t - 0.76) / 0.15) * (1 - smooth((t - 1.12) / 0.1))) *
    (1 - smoother((t - 1.2) / 0.22));
  u.uHaze.value = 1 - 0.8 * smooth((view.up - 0.6) * 2.4);
  u.uRiver.value = smooth((t - 1.3) / 0.12) * (1 - smooth((t - 1.84) / 0.03));
  u.uTop.value = smoother((t - 1.35) / 0.34);
  // 飞起来以后看见的是一座亮灯的城，1.5 强拍全城的灯猛地一亮；字出来以前吸一口气暗下去
  u.uAloft.value = smooth((t - 1.34) / 0.12);
  u.uSky.value = smooth((view.up - 0.12) / 0.3) * u.uAloft.value;
  u.uGlare.value = 1 + 1.5 * kick(t, LIFT - 0.012, 120, 8);
  u.uSlam.value = smooth((t - SLAM + 0.014) / 0.018);
  u.uDim.value = 1 - 0.6 * smoother((t - 1.77) / 0.09) * (1 - u.uSlam.value);
  u.uSink.value = 1 - 0.62 * smooth((t - 2.72) / 0.14);
  u.uDive.value = smooth((t - 2.88) / 0.08);
  u.uThreads.value = 1 - smooth((t - 1.25) / 0.2);
}

/** 这一刻以前最近的两下，没有就是 null。 */
const lastTwo = (list, t) => {
  const past = list.filter((at) => at <= t);
  return [past.at(-1) ?? null, past.at(-2) ?? null];
};

/** 冲击波：只算最近的两圈。每一圈是震中 z、半径、多强。 */
function pushWaves(t) {
  /** 一圈过了 s 秒还剩多强。 */
  const fade = (s) => Math.exp(-3.4 * s) * (1 - smooth((s - 0.6) / 0.15));
  lastTwo(BEATS, t).forEach((at, i) => {
    const s = t - at;
    if (at === null) u.uRing.value[i].z = 0;
    else
      u.uRing.value[i].set(
        -travel(at) - 45,
        74 * (1 - Math.exp(-4.4 * s)),
        (1 - Math.exp(-40 * s)) * fade(s),
      );
  });
  lastTwo([LIFT, ...PULSES], t).forEach((at, i) => {
    const s = t - at;
    if (at === null) u.uWave.value[i].z = 0;
    else if (at === LIFT)
      u.uWave.value[i].set(
        -travel(LIFT),
        4 + 420 * s,
        1.5 * fade(s) * (1 - smooth((t - 1.68) / 0.08)),
      );
    else
      u.uWave.value[i].set(
        WORD_Z,
        46 * (1 - Math.exp(-36 * s)) + 190 * s,
        (at === SLAM ? 1.5 : 1) * fade(s),
      );
  });
  lastTwo(PULSES, t).forEach((at, i) => u.uPulse.value.setComponent(i, at === null ? -1 : t - at));
}

/** 播放头：光墙在世界里往前推，帽子在屏幕上大小不变，墙到跟前时一起冲过头顶。 */
function placePlayhead(t, view) {
  const { wall, cap } = stage;
  wall.position.z = u.uWall.value;
  wall.visible = u.uWallOn.value > 0.001;
  const ahead = view.z - u.uWall.value,
    rush = Math.max(1, 16 / Math.max(ahead, 0.5)),
    foot = project(0, 0, u.uWall.value),
    root = project(0, 0.6 * Math.max(ahead, 0.5), u.uWall.value);
  const y = foot.y + (0.594 - foot.y) * rush,
    x = foot.x + ((y - foot.y) * (root.x - foot.x)) / (root.y - foot.y);
  const grown = rush * (0.4 + 0.6 * smooth((t - WALL.at) / 0.06));
  cap.visible = wall.visible && ahead > 0.5 && rush < 12;
  u.uCap.value.set(x, y, (CAP / 540) * grown, (CAP / 960) * grown);

  const move = moveOf(playhead, PLAYHEAD_CENTER);
  wall.material.depthTest = !move.moved; // 挪开了就不再被街边的楼挡住
  u.uPlayheadMoved.value = move.moved;
  if (move.moved) {
    u.uPlayheadMove.value.copy(move.clip);
    u.uPlayheadFrom.value.copy(cameFrom(move.clip, camera));
  } else u.uPlayheadMove.value.identity();
  if (!cap.visible) return;
  const [[capX, capY], [footX, footY]] = [pixelOf({ x, y }), pixelOf(foot)],
    half = CAP * grown;
  playhead.at(
    [Math.min(capX, footX) - half, capY - half, Math.max(capX, footX) + half, footY],
    PLAYHEAD_CENTER,
  );
}

/** 字这一刻多高：趴着，炸起来，每一下鼓再顶一下。和着色器里的一样。 */
function lettersHeight(t) {
  const grown = spring(t - RISE, { freq: 4.4, damping: 0.36 });
  return 2 + (ROOF - 2) * grown + 7.5 * (kick(t, PULSES[1], 60, 8) + kick(t, PULSES[2], 60, 8));
}

/** 字被挪到了哪里：告诉着色器，也告诉编辑器。给回画面上怎么挪。 */
function placeLetters(t) {
  const center = pixelOf(project(0, ROOF, WORD_Z)),
    // 翻成俯看以后才有字的事：从收拢的那圈光起，就朝着挪过去的地方
    aloft = t > GULP.from - 0.08,
    move = moveOf(letters, center, aloft ? 1 - smoother((t - DIVE) / 0.2) : 0);
  u.uWordMoved.value = move.moved;
  if (move.moved) {
    u.uWordMove.value.copy(move.clip);
    u.uWordFrom.value.copy(cameFrom(move.clip, camera));
  }
  if (city.filling) city.filling.visible = move.moved && t >= RISE;
  if (city.box && t >= SLAM && t < TOO_CLOSE) {
    const [west, north, east, south] = city.box,
      height = lettersHeight(t);
    const corners = [
      [west, north],
      [east, north],
      [west, south],
      [east, south],
    ].map(([x, z]) => pixelOf(project(x, height, z)));
    const [xs, ys] = [0, 1].map((k) => corners.map((corner) => corner[k]));
    const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    letters.at(move.frame(box), center);
  }
  return move;
}

/** 只画看得见的几截。 */
function hideUnseen(view) {
  const south = view.z + 5 + view.y * 1.1,
    north = view.up < 0.02 ? view.z - 270 : -1e9;
  for (const band of city.bands)
    band.visible = band.userData.far < south && band.userData.near > north;
  for (const mirror of city.mirrors)
    mirror.visible = mirror.userData.far < view.z + 5 && mirror.userData.near > view.z - 150;
  city.clips.visible = u.uTop.value < 0.75;
  stage.threads.visible = u.uThreads.value > 0;
}

/** 合成要用的数：光从哪里来、多亮、鼓点上抖多开。 */
function lookAt(t, move) {
  const beat = BEATS.concat(PULSES).reduce((s, b) => s + kick(t, b, 70, 9), 0),
    slam = kick(t, SLAM, 160, 9),
    high = t > 1.6;
  const sun = project(camera.position.x, camera.position.y, camera.position.z - 400);
  // 字在画面上占多大（宽高的一半，按画面算）：放射的光从字的外缘起，不盖在字上
  const [heart, side, head] = [
    project(0, ROOF, WORD_Z),
    project(WORD.w / 2, ROOF, WORD_Z),
    project(0, ROOF, WORD_Z - WORD.h / 2),
  ].map((point) => (move.moved ? point.applyMatrix4(move.clip) : point));
  const core = high
    ? new THREE.Vector2(
        Math.hypot(side.x - heart.x, (side.y - heart.y) * 1.78) / 2,
        Math.hypot(head.y - heart.y, (head.x - heart.x) / 1.78) / 2,
      )
    : new THREE.Vector2(0, 0);
  const from = high ? heart : sun;
  return {
    sun: new THREE.Vector2(sun.x / 2 + 0.5, sun.y / 2 + 0.5),
    flare: 0.22 * u.uEnd.value + (t < 1.3 ? 0.8 * kick(t, 1.09, 40, 16) : 0),
    // 砸下去的时候，亮的地方往四面八方拉出光来
    from: new THREE.Vector2(clamp(from.x / 2 + 0.5, -1, 2), clamp(from.y / 2 + 0.5, -1, 2)),
    core,
    rays: high
      ? 0.55 * slam + 0.2 * (kick(t, PULSES[1], 90, 11) + kick(t, PULSES[2], 90, 11))
      : 0.4 * BEATS.reduce((s, b) => s + (b ? kick(t, b, 70, 9) : 0), 0),
    bloom: 0.95 + (high ? 0.15 : 0.4) * beat - 0.55 * u.uTop.value + 0.12 * slam,
    split: 0.0035 * beat * (high ? 0.5 : 1),
    light: 1 - smoother((t - 2.9) / 0.09) * 0.75,
  };
}

/** 画第 t 秒。 */
function draw(t) {
  now = t;
  useWord(aq.param("word"));
  const view = cameraAt(t);
  aimCamera(t, view);
  lightCity(t, view);
  pushWaves(t);
  placePlayhead(t, view);
  const move = placeLetters(t);
  if (move.moved || u.uPlayheadMoved.value) stage.letMove();
  hideUnseen(view);
  if (t < 1.6) post.reflect(stage.below, camera);
  post.render(stage.scene, camera, lookAt(t, move));
}

useWord(aq.param("word")); // 打开时就盖好，第一帧不用等
frame(draw);
