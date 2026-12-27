// 每一镜的大字什么时候进、什么时候走、放哪、多大。写什么在“大字”轨片段的参数里，不在这里。
//   at、to：第几秒进、第几秒走，不写 to 就留到最后。y：第一行的上沿。size：字高。lead：行距。
//   x：左边从哪起，不写是 96。center：放在正中。out：走的时候往哪边飞，leave：飞几帧。
//   from：砸进来时大多少。still：一开始就在，不砸。slow：慢慢亮起来，几秒。
//   second：从第二行起换个样子。color：颜色。
// shake：这一镜震的时候，大字跟着晃几成。
import { ease, seg } from "./motion.js";
import * as shots from "./shots.js";

const INK_ATOM = "#0b1119";
const LEFT = [-1000, 0];
const scaled =
  (shot, amount, turn = amount) =>
  (t) => {
    const [x, y, r] = shot.shake(t);
    return [x * amount, y * amount, r * turn];
  };

export const LINES = {
  pinch: {
    shake(t) {
      const [x, y, r] = shots.pinch.shake(t);
      // 第二捏：三行字被震开一点又合上
      const part = t >= 1.2 && t < 1.6 ? 4 * Math.exp(-(t - 1.2) * 14) : 0;
      return [x * 0.55 - part, y * 0.55, r * 0.5];
    },
    list: [
      { at: -0.8, still: true, to: 1.65, leave: 3, out: [-1500, 0], size: 188, y: 66, lead: 1.3 },
      { at: 1.633, to: 3.2, leave: 9, out: [-1500, 200], size: 212, y: 196, lead: 1.24 },
    ],
  },
  moon: {
    shake(t) {
      const [x, y] = shots.moon.shake(t);
      const [a, b] = shots.moon.hum(t);
      return [x * 0.6 + a, y * 0.6 + b, 0];
    },
    list: [{ at: 0.034, to: 1.5, leave: 7, out: [-900, -700], size: 184, y: 118 }],
  },
  origin: {
    shake: shots.origin.shake,
    list: [{ at: 0.4, to: 1.6, leave: 4, out: [-900, 0], size: 176, y: 92 }],
  },
  away: {
    shake: scaled(shots.away, 0.7),
    list: [
      { at: 0.034, to: 1.6, leave: 4, out: LEFT, size: 212, y: 84 },
      { at: 1.6, to: 3.2, leave: 6, out: [0, 1000], size: 160, y: 84, from: 0.5 },
    ],
  },
  quarter: {
    shake: scaled(shots.quarter, 0.6),
    list: [
      { at: 0.4, to: 1.6, out: [-1300, 0], size: 196, y: 92 },
      { at: 0.8, to: 1.6, leave: 4, out: [-1300, 0], size: 168, y: 322 },
      { at: 1.633, to: 3.2, leave: 14, out: [-1500, 0], size: 196, y: 92 },
      { at: 2, to: 3.2, leave: 12, out: [-1500, 0], size: 168, y: 322 },
    ],
  },
  round: {
    shake: scaled(shots.round, 0.6),
    list: [
      { at: 0.034, to: 0.4, leave: 2, out: [-900, 0], size: 150, y: 700 },
      { at: 0.4, to: 0.8, leave: 2, out: [-900, 0], size: 150, y: 700 },
      { at: 0.8, to: 1.2, leave: 2, out: [-900, 0], size: 150, y: 700 },
      { at: 1.2, size: 176, y: 590 },
    ],
  },
  atom: {
    shake: scaled(shots.atom, 0.6),
    list: [
      // 从上一镜留下来的那句：白底炸开时，字跟着从白变黑，所以圆里圆外各画一遍，见 scenes/words/main.js
      {
        at: -0.4,
        still: true,
        to: 0.8,
        out: [-1200, 0],
        size: 176,
        y: 590,
        color: INK_ATOM,
        flip: true,
      },
      { at: 1.6, to: 2.4, leave: 4, out: [-1100, 0], size: 172, y: 92, color: INK_ATOM },
      { at: 3.2, to: 4.3, out: [0, -500], center: true, size: 132, y: 74 },
    ],
  },
  tower: {
    shake: scaled(shots.tower, 0.6),
    list: [
      { at: 0.034, to: 1.6, out: [-1300, 0], size: 190, y: 92 },
      { at: 1.634, to: 2.4, leave: 3, out: LEFT, size: 200, y: 92 },
      { at: 2.4, to: 3.2, out: [-1300, 0], size: 200, y: 92 },
    ],
  },
  release: {
    shake: scaled(shots.release, 0.6, 0.4),
    list: [
      { at: 0, to: 0.8, leave: 2, out: [-900, 0], size: 212, y: 196, lead: 1.24 },
      { at: 0.8, to: 1.2, leave: 2, out: [-1100, 0], size: 330, y: 220, from: 0.5 },
      { at: 1.2, to: 2.4, leave: 4, out: [-1100, 0], size: 172, y: 220, lead: 1.24 },
    ],
  },
  smaller: {
    shake: scaled(shots.smaller, 0.5, 0),
    list: [
      { at: 0, to: 0.4, leave: 3, out: [-900, 0], size: 150, y: 706 },
      { at: 0.4, to: 0.8, leave: 3, out: [-900, 0], size: 150, y: 706 },
      { at: 0.8, to: 1.2, leave: 3, out: [-900, 0], size: 150, y: 706 },
      { at: 1.2, size: 150, y: 706 },
    ],
  },
  golf: {
    shake: scaled(shots.golf, 0.4, 0),
    list: [
      { at: 0, to: 0.8, leave: 4, out: [0, -400], center: true, size: 140, y: 76, from: 0.1 },
      { at: 0.8, to: 1.6, leave: 4, out: [0, -400], center: true, size: 140, y: 76 },
      { at: 1.6, to: 3.06, leave: 8, out: [0, -500], center: true, size: 140, y: 76 },
    ],
  },
  rice: {
    shake: scaled(shots.rice, 0.5, 0.3),
    list: [
      { at: 0, to: 0.8, leave: 4, out: [0, -700], size: 200, y: 196, lead: 1.24 },
      { at: 1.6, to: 2.4, leave: 4, out: [-1100, 0], size: 250, y: 190, from: 0.5 },
      { at: 2.4, size: 200, y: 196, lead: 1.24 },
    ],
  },
  back: {
    shake: scaled(shots.back, 0.4, 0),
    list: [
      { at: 0, to: 1.2, leave: 4, out: [-900, 0], size: 200, y: 196, lead: 1.24 },
      { at: 1.6, to: 2.8, leave: 5, out: [-1100, 0], size: 200, y: 196, lead: 1.24, from: 0.25 },
    ],
  },
  clock: {
    shake: scaled(shots.clock, 0.4, 0),
    list: [
      { at: 0.1, to: 1.6, leave: 4, out: [0, -500], center: true, size: 136, y: 72 },
      { at: 1.6, to: 3, leave: 5, out: [0, -500], center: true, size: 136, y: 72 },
    ],
  },
  line: {
    shake: scaled(shots.line, 0.5, 0),
    list: [
      { at: 0, to: 1.6, leave: 2, out: [-900, 0], size: 178, y: 196, lead: 1.24, from: 0.2 },
      { at: 2, to: 2.88, leave: 3, out: [900, 0], size: 212, y: 196, lead: 1.24 },
    ],
  },
  hole: {
    shake: scaled(shots.hole, 0.5, 0),
    list: [
      {
        at: 0,
        to: 1.2,
        center: true,
        size: 330,
        y: 250,
        from: 0.5,
        second: { fontSize: "120px", marginTop: "-46px" },
      },
      { at: 1.2, to: 2, center: true, size: 168, y: 318, lead: 1.24 },
      { at: 2.05, to: 2.8, leave: 4, out: [0, 400], center: true, size: 160, y: 802 },
      { at: 2.8, center: true, size: 160, y: 802 },
    ],
  },
  answer: {
    shake: scaled(shots.answer, 0.5, 0),
    list: [
      { at: 0.1, to: 0.6, leave: 3, out: [-900, 0], size: 176, y: 196 },
      { at: 0.6, to: 1.15, leave: 5, out: [-900, 0], size: 212, y: 196 },
      { at: 1.3, to: 2.2, leave: 4, out: [0, 300], center: true, size: 150, y: 806 },
      { at: 2.2, to: 3.2, leave: 4, out: [-900, 0], center: true, size: 150, y: 806 },
    ],
  },
  sun: {
    shake: scaled(shots.sun, 0.5, 0),
    list: [
      { at: 0.034, to: 1.6, leave: 4, out: [-900, 0], size: 176, y: 196, lead: 1.24 },
      { at: 1.617, to: 2.4, leave: 4, out: LEFT, size: 212, y: 196, lead: 1.24 },
      { at: 2.4, to: 3.2, leave: 4, out: LEFT, size: 184, y: 196, lead: 1.24 },
      { at: 3.2, to: 4, leave: 4, out: [-900, 0], center: true, size: 160, y: 824 },
      { at: 4, to: 4.8, leave: 4, out: [0, 400], center: true, size: 160, y: 824 },
    ],
  },
  dark: {
    shake: (t) => (t >= shots.dark.BACK ? shots.dark.shake(t) : [0, 0, 0]),
    list: [
      {
        at: 2.4,
        to: 4,
        slow: 0.3,
        from: 0,
        leave: 3,
        out: [-900, 0],
        size: 152,
        y: 326,
        lead: 1.24,
      },
      // 要和开头那句一样大、在同一个地方：片尾一帧接第一帧
      { at: 4, from: 0.5, size: 188, y: 66, lead: 1.3 },
    ],
  },
};

/** 白底从正中炸开多大（像素），第 0.16 秒以后铺满了。 */
export const opened = (t) => (t < 0.16 ? 40 + 1210 * seg(t, 0, 0.15, ease.outQuad) : Infinity);
