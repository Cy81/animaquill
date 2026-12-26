// 两只手这一镜里走的路：你缩小标、换词、拖太阳、拉鸟的数量、点灯、摘星；AI 夜里进来，和你一人一行把城点亮。
import { noise, seg, smooth, speedOf, spring } from "../../code/motion.js";
import {
  BACK,
  DAWN,
  DRAG,
  DUSK,
  GRAB,
  NIGHT,
  NOON,
  PICK,
  PICKED,
  RETURNED,
  SUNK,
  SWAP,
  TENFOLD,
  rightOf,
} from "./plan.js";
import { held, travel } from "./curve.js";
import { createHand } from "./hand.js";

/** 谁在哪一刻点亮哪一行，点在哪里：x 从字的左边、y 从脚量起，单位是一个字。 */
export const TAPS = [
  { row: 0, x: -0.1, y: 0.46, at: 4.6875, ai: true },
  { row: 1, x: rightOf(1) - 0.03, y: 0.46, at: 4.78125, ai: false },
  { row: 2, x: -0.1, y: 0.46, at: 4.875, ai: true },
  { row: 3, x: rightOf(3) + 0.02, y: 0.46, at: 4.96875, ai: false },
];

/** parts 是两只手要抓的东西：things（main.js 里的那几样）、paper、stones、sun、counter。 */
export function createHands(parent, { things, paper, stones, sun, counter }) {
  const tapped = (tap) => (t) => stones.onRow(t, tap.row, tap.x, tap.y);
  /** 停在一处，手有一点点飘。 */
  const rest = (x, y) => (t) => [x + 7 * noise(t * 1.1, 21), y + 7 * noise(t * 1.2, 22)];
  /** 从画面外面进来：人把它往里挪了多少，就从更外面出发。 */
  const outside = (x, y, thing) => (t) => {
    const inward = Math.max(-Math.sign(x) * thing.value("x"), 0);
    return rest(x + Math.sign(x) * inward, y)(t);
  };
  const yourWay = [
    [0, 0, outside(1240, 1560, things.you)],
    [0.03, 0.35, paper.corner, -0.12],
    [PICKED[0], 0.525, paper.word, 0.1],
    [0.745, 0.96, rest(800, 1600), -0.1],
    [BACK[0] + 0.02, 1.475, (t) => (t < SWAP ? paper.dot(t) : sun.grip(t)), 0.2],
    [2.96, 3.22, counter.grip, 0.16],
    [4.2, 4.46, sun.grip, 0.14],
    [SUNK, 4.774, tapped(TAPS[1]), 0.12],
    [4.8, 4.962, tapped(TAPS[3]), -0.12],
    [
      4.995,
      PICK,
      (t) => {
        const [x, y] = sun.starAt(Math.min(t, PICK));
        return [x + 6, y + 8];
      },
      0.12,
    ],
    [PICK + 0.035, RETURNED - 0.01, () => [836, 1040], 0.2],
  ];
  const itsWay = [
    [0, 0, outside(-260, 900, things.ai)],
    [4.4, 4.6775, tapped(TAPS[0]), -0.16],
    [4.715, 4.868, tapped(TAPS[2]), -0.25],
    [4.93, 5.19, () => [262, 1040], -0.1],
  ];
  const dragging = (t) => (t >= GRAB && t < 2.96) || (t >= NIGHT && t < SUNK);
  const yours = (t) => (dragging(t) ? sun.grip(t) : travel(t, yourWay)),
    its = (t) => travel(t, itsWay);
  /** 往左右甩得多快，箭头就往那边歪多少。 */
  const lean = (where, t) => speedOf((at) => where(at)[0], t) / 420;

  const ai = createHand(parent, things.ai, { fill: "#c8e98c", param: "ai", flip: true }),
    you = createHand(parent, things.you, { fill: "#f7f7f7", param: "you" });
  return (t) => {
    ai.place(t, its, {
      under: 1,
      show: seg(t, 4.38, 4.42),
      seed: 6,
      lean: lean(its, t),
      press: held(
        t,
        TAPS.filter((tap) => tap.ai).map(({ at }) => [at, at + 0.04]),
      ),
    });
    you.place(t, yours, {
      under: seg(t, 5.08, 5.22, smooth),
      tag: spring(t - 0.36, { freq: 4, damping: 0.6 }),
      lean: lean(yours, t),
      clicks: [DRAG, GRAB, DAWN, NOON, DUSK, ...TENFOLD],
      press: held(t, [
        [DRAG, 0.52],
        [GRAB, 2.92],
        ...TENFOLD.map((at) => [at - 0.15, at + 0.06]),
        [NIGHT, SUNK],
        [4.78125, 4.8],
        [4.96875, 4.985],
        [PICK, PICK + 0.04],
      ]),
    });
  };
}
