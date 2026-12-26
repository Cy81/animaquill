// 甲方打的最后一句：每个字什么时候落、落在哪，光标跟到哪，输入框跟着长多高。全是时刻的函数。
import { chase } from "../../code/motion.js";
import { S16 } from "../../code/beat.js";
import { LEFT, SAID, TIMES, createFont, setLine } from "../../code/page/reply.js";

/** 按下回车；字从框里揭下来，框沉下去。 */
export const ENTER = 7 * S16;
export const LEAVE = TIMES.sent;
/** 隔多久打一个字：一个十六分音符。最后一个最晚在 0.5625 秒，字多了就打快一点。 */
const STEP = Math.min(S16, (6 * S16) / Math.max(SAID.length - 1, 1));
/** 第一个字等输入框冲进画面就落。 */
const FIRST = 0.035;

export const font = createFont();
/** 排好的那句话。typed 是每个字，at 是它落下的时刻。 */
export const line = setLine(font.cells);
export const typed = line.all.map((each, i) => ({ ...each, at: Math.max(i * STEP, FIRST) }));
export const LAST_KEY = typed.at(-1).at;
/** 每一行的第一个字什么时候落。 */
export const rowAt = line.em.map((_, row) => typed.find((each) => each.row === row).at);

/** 顶一下再松开，处处连续。 */
export const bump = (since, rise = 0.024) =>
  since <= 0 ? 0 : (since / rise) * Math.exp(1 - since / rise);

/** 光标的弹簧。 */
const QUICK = { freq: 9.5, damping: 0.84 };
/** 光标一站一站走到哪，key 是 x 还是 y：每个字快落时跳到它右边，换行时先回到行首。 */
const stops = (key) => [
  [-1, key === "x" ? LEFT : line.middle[0]],
  ...typed.flatMap((each, i) => {
    const next = typed[i + 1],
      wrap = next && next.row !== each.row;
    return [
      [each.at - 0.05, key === "x" ? each.end + 14 : each.y],
      ...(wrap ? [[next.at - 0.062, key === "x" ? LEFT : next.y]] : []),
    ];
  }),
];
const [stopsX, stopsY] = [stops("x"), stops("y")];
/** 光标的中心在输入框的哪里。 */
export const caretAt = (t) => [chase(t, stopsX, QUICK), chase(t, stopsY, QUICK)];

/** 一行一个数，换到哪一行就走到哪个数，比字早 early 秒。 */
const byRow = (t, list, early, how) =>
  chase(
    t,
    list.map((value, row) => [row ? rowAt[row] - early : -2, value]),
    how,
  );
/** 打到每一行时，输入框该有多高：字下面留出放发送键的地方。 */
const HEIGHTS = line.middle.map((y, row) => y + line.em[row] / 2 + 470);
export const tall = (t) => byRow(t, HEIGHTS, 0.05, { freq: 5, damping: 0.86 });
/** 光标从中心往上下各伸多长。 */
const STEMS = line.em.map((em) => em * 0.47);
export const stem = (t) => byRow(t, STEMS, 0.062, QUICK);
