// 封面，一张静止的画：输入框是主角，里面巨大地写着那句要求。发送键一按，光沿着框跑到上沿炸开，
// 后面的软件在光里立起来：一块往远处倒的时间轴，前面站着预览。
// 后面的 3D 在 desk.js，光在 light.js；输入框在 card.js，是网页元素；鼠标箭头在这里。
import { thing, frame } from "../../code/things.js";
import { WISH } from "../../code/story.js";
import { CARD, SEND, onScreen, boxOnScreen } from "./layout.js";
import { createCard, loadFonts } from "./card.js";
import { createDesk } from "./desk.js";
import { createLight } from "./light.js";

/** 能挪的四样东西。 */
const things = {
  timeline: thing("timeline", "时间轴"),
  preview: thing("preview", "预览"),
  box: thing("box", "输入框"),
  pointer: thing("pointer", "鼠标箭头"),
};

/** 输入框上沿的两头，光从这条线上射出来；heart 是框里的一点，光都从那里散开。 */
const EDGE = [onScreen(CARD.round * 0.5, 0), onScreen(CARD.w - CARD.round * 0.5, 0)];
const HEART = onScreen(CARD.w * 0.5, 300);
/** 输入框占的框，上面到那道波峰。 */
const CARD_BOX = boxOnScreen([
  [CARD.w / 2, -46],
  [0, 0],
  [CARD.w, 0],
  [CARD.w, CARD.h],
  [0, CARD.h],
]);

await loadFonts(WISH.join(""));
const desk = await createDesk({ edge: EDGE, things });
const stage = document.getElementById("stage");
const cardLayer = document.getElementById("card");
createCard(cardLayer, WISH);

/** 鼠标箭头：按在发送键上，尖在 tip，size 是整个图标多大。 */
const pointerLayer = document.getElementById("front");
const tip = onScreen(SEND.x + 34, SEND.y + 46);
const size = 196;
const [left, top] = tip.map((each) => each - size * 0.168);
pointerLayer.innerHTML = `<svg style="position:absolute;left:${left}px;top:${top}px;overflow:visible;filter:drop-shadow(-4px 16px 14px rgb(0 0 0 / .55))" width="${size}" height="${size}" viewBox="0 0 24 24"><path d="M4.037 4.688a.495.495 0 0 1 .651-.651l16 6.5a.5.5 0 0 1-.063.947l-6.124 1.58a2 2 0 0 0-1.438 1.435l-1.579 6.126a.5.5 0 0 1-.947.063z" fill="#fff" stroke="#141414" stroke-width="1" stroke-linejoin="round"/></svg>`;
/** 箭头占的框。 */
const POINTER_BOX = [
  left + (size * 3.5) / 24,
  top + (size * 3.5) / 24,
  left + (size * 21.5) / 24,
  top + (size * 21.5) / 24,
];

let light; // 算光的 WebGL，没挪东西的时候不留着
let lit = ""; // 现在这张光是照什么位置算的
/** 每样东西放好；有哪样挪了，后面那张光就重算。 */
function draw() {
  desk.place();
  // 点的先后要和画面一样：输入框在时间轴和预览前面，箭头在最前面
  things.box.at(CARD_BOX);
  desk.light();
  cardLayer.style.transform = things.box.css();
  const [a, b, c, d, e, f] = things.box.matrix();
  const moved = ([x, y]) => [a * x + c * y + e, b * x + d * y + f];
  // 输入框挪到哪，箭头都还按在发送键上
  const [right, down] = moved(tip).map((each, i) => each - tip[i]);
  const [x0, y0, x1, y1] = POINTER_BOX;
  things.pointer.at([x0 + right, y0 + down, x1 + right, y1 + down]);
  pointerLayer.style.transform = things.pointer.css();
  pointerLayer.firstElementChild.style.translate = `${right}px ${down}px`;

  const behind = [things.box, things.preview, things.timeline];
  const key = behind.map((each) => each.css()).join(" ");
  if (key === lit) return;
  lit = key;
  light ??= createLight(stage, desk);
  light.draw({ edge: EDGE.map(moved), heart: moved(HEART), preview: things.preview.matrix() });
  if (behind.some((each) => each.moved())) return;
  light.dispose();
  light = undefined;
}

draw(); // 打开时就画好：之后每一帧都不用再算
frame(draw);
