// 镜头：先正对着品牌定版，跟着输入框压近，一行一行往下跟，打完端正地停着，慢慢推近；发送以后往下走整整一屏，停在回话那里。
import { lerp, noise, smooth, spring } from "../../code/motion.js";
import { THREE } from "../../code/page/gfx.js";
import { FOV, REPLY_VIEW, aim } from "../../code/page/reply.js";
import { ENTER, LAST_KEY, LEAVE, bump, line, rowAt, typed } from "./typing.js";

export const camera = new THREE.PerspectiveCamera(FOV, 1080 / 1920, 4, 9000);

/** 开始时看着定版的正中，在输入框单位里的哪一点；那时输入框还没推上来。 */
export const CARD = { x: 470, y: 400 };
/** 几种看法，写法见 reply.js 的 aim：正对着定版、打第一行、打后面几行、打完。 */
const ON_CARD = { ...CARD, k: 1, yaw: 0, pitch: 0, roll: 0 };
const FIRST_ROW = { x: 462, y: 470, k: 1.075, yaw: -0.17, pitch: 0.12, roll: 0.018 };
const NEXT_ROWS = { x: 470, y: 640, k: 1.045, yaw: 0.075, pitch: -0.07, roll: -0.008 };
const DONE = {
  x: 477,
  y: line.middle.at(-1) + line.em.at(-1) / 2 + 74,
  k: 0.982,
  yaw: 0.02,
  pitch: -0.02,
  roll: 0,
};
/** 从哪一刻起换成哪种看法，用什么弹簧。 */
const LOOKS = [
  [0.01, FIRST_ROW, { freq: 4.4, damping: 0.95 }],
  ...(rowAt.length > 1 ? [[rowAt[1] - 0.075, NEXT_ROWS, { freq: 2.8, damping: 0.95 }]] : []),
  [LAST_KEY - 0.05, DONE, { freq: 3.4, damping: 1 }],
];

/** 打字的时候怎么看。 */
export function typingView(t) {
  const view = { ...ON_CARD };
  let last = ON_CARD;
  for (const [at, look, how] of LOOKS) {
    const s = spring(t - at, how);
    for (const key in view) view[key] += (look[key] - last[key]) * s;
    last = look;
  }
  view.x += 8 * noise(t * 1.6, 5) * smooth(t / 0.3);
  // 停下以后还在推近；发送时一沉
  view.k += 0.02 * smooth((t - LAST_KEY) / 0.3) - 0.022 * bump(t - ENTER, 0.03);
  // 每落一个字顿一下
  typed.forEach((each, i) => {
    const b = bump(t - each.at);
    view.k += b * 0.013;
    view.roll += b * 0.003 * (i % 2 ? 1 : -1);
    view.pitch += b * 0.006;
  });
  return view;
}

/** 发送以后，镜头往下一屏走了几成。 */
export const pageDown = (t) => spring(t - LEAVE, { freq: 7.6, damping: 0.94 });

/** 把镜头摆到这一刻，给回这时的看法。 */
export function placeCamera(t) {
  const view = typingView(t),
    gone = pageDown(t);
  for (const key in view) view[key] = lerp(view[key], REPLY_VIEW[key], gone);
  aim(camera, view);
  return view;
}

/** 整个画面跟着一样东西（things.js 的 thing）一起挪。 */
export function carryPicture(thing) {
  if (!thing.moved()) return;
  camera.projectionMatrix.premultiply(new THREE.Matrix4().fromArray(thing.clip()));
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}
