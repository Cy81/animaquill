// 音乐断掉，品牌定版的灯先灭；开头那个巨大的输入框从下面冲上来，一字一字、很平静地打出最后一句。发送：字从框里揭下来，整块缩成上面一个大气泡，框沉下去，
// 发送键飞到正中变成一个点，亮、灭、亮，“好的。”当帧砸到位，和上面补齐的改稿史、底下的小署名同屏，完全停住。
// 这里管一帧怎么画：摆镜头，说好每样东西在哪，再叫别的文件各摆各的。说的话在 code/story.js，回话那一屏在 code/page/reply.js，和倒带共用。
import { lerp, smooth } from "../../code/motion.js";
import { frame, thing } from "../../code/things.js";
import { SOFT, THREE, cover, finish, lamps, light } from "../../code/page/gfx.js";
import {
  createReply,
  createWall,
  ground,
  middleOf,
  movedBy,
  onScreen,
} from "../../code/page/reply.js";
import { camera, carryPicture, placeCamera } from "./camera.js";
import { cutCard, drawCard } from "./card.js";
import { WIDTH, createChat, inChat, isHere, panelAt, sunk } from "./chat.js";
import { flightAt } from "./flight.js";
import { ENTER, LEAVE, font, tall } from "./typing.js";

/* ── 能挪的东西。输入框连着里面的字、光标、发送键和它们的光；“好的。”连着它前面那个闪的点。倒带里有同名的后四样 ── */
const input = thing("input", "输入框"),
  replies = {
    past: thing("past", "改稿史"),
    bubble: thing("bubble", "气泡"),
    answer: thing("answer", "好的。"),
    sign: thing("sign", "署名"),
  };

/* ── 舞台 ── */
await Promise.all(
  [700, 500].map((weight) =>
    document.fonts.load(`${weight} 40px "Noto Sans SC"`, "AnimaQuill 新对话 你的模型 · 自动"),
  ),
);
const renderer = new THREE.WebGLRenderer({
  canvas: document.getElementById("stage"),
  antialias: false,
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(1);
renderer.setSize(1080, 1920, false);
renderer.setClearColor(new THREE.Color().setRGB(11 / 255, 11 / 255, 11 / 255), 1);
const scene = new THREE.Scene(),
  show = finish(renderer, { scale: SOFT ? 1 : 1.5 }),
  shine = lamps(renderer, 540, 960);
const chat = createChat(scene, renderer),
  wall = createWall(),
  poseReply = createReply(scene, camera, font, replies),
  vignette = cover("vignette", 88);
scene.add(wall, vignette);

/** 输入框连着上面的标题，这一刻在画面的哪里。 */
function inputBox(t) {
  const down = sunk(t);
  return onScreen(camera, [0, down - 140, WIDTH, down + tall(t)]);
}
placeCamera(LEAVE);
/** 发送的那一刻输入框的中心：字和点从它挪到的地方出发，绕着这一点算。 */
const SENT_FROM = middleOf(inputBox(LEAVE));

/** 说好输入框在哪，把挪过的摆过去。发送以前画面里只有它，整个画面跟着它挪；发送以后只挪它自己。 */
function carryInput(t) {
  chat.group.matrixAutoUpdate = false;
  chat.group.matrix.identity();
  chat.group.matrixWorld.identity();
  chat.group.matrixWorldNeedsUpdate = true;
  const box = isHere(t) && inputBox(t);
  if (!box) return;
  input.at(box);
  if (t < LEAVE) carryPicture(input);
  else input.carry(chat.group, camera);
}

frame((t) => {
  const view = placeCamera(t),
    card = drawCard(t);
  carryInput(t);
  if (card) cutCard(t, panelAt(t), inChat(t));
  chat.pose(t, view.k);

  // 气泡、点、“好的。”。墙只在回话的那一屏；整个画面跟着输入框挪的时候，它的边会露出来，先不画
  wall.visible = t > ENTER && !(t < LEAVE && input.moved());
  poseReply(t, flightAt(t, view, movedBy(input, SENT_FROM)));
  vignette.u.uI.value = lerp(0, 0.42, smooth(t / 0.25));
  vignette.renderOrder = t < LEAVE ? 88 : 5; // 发送以后只压墙，不压两句话：和倒带的画法一样，切过去看不出

  light.uArea.value.set(...ground(camera));
  chat.drawMasks();
  shine();
  show(scene, camera, lerp(0, 0.24, smooth(t / 0.1)));
});
