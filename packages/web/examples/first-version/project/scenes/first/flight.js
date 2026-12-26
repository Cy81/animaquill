// 发送以后飞着的东西：整句话从输入框里揭下来，缩成气泡；发送键兜一道弧线，飞到正中变成一个点。
// 在画面上走，不跟着镜头掉下去。字和气泡的底用同一个弹簧，整块一起缩，字和字、字和框的关系一直不变。
import { clamp, lerp, smooth, spring } from "../../code/motion.js";
import { LEFT, REPLY_VIEW } from "../../code/page/reply.js";
import { typingView } from "./camera.js";
import { INSET, KEY, WIDTH } from "./chat.js";
import { LEAVE, line, tall, typed } from "./typing.js";

/** 揭下来的那一刻镜头怎么看。 */
const LEFT_VIEW = typingView(LEAVE);
/** 揭下来时，气泡的底比那块字每边多出多少，圆角多大。 */
const PADDING = 26;
const ROUND = 24;
const BLOCK = {
  x: LEFT + line.width / 2,
  y: (line.top + line.bottom) / 2,
  z: 1,
  w: line.width + PADDING * 2,
  h: line.bottom - line.top + PADDING * 2,
};
/** 发送键在哪。 */
const BUTTON = { x: WIDTH - INSET, y: tall(LEAVE) - INSET, z: 4 };

/** 飞到半路最高，两头是 0。 */
const lifted = (s) => Math.sin(Math.PI * clamp(s));

/** 这一刻飞着的东西在哪，写法见 reply.js 的 createReply。view 是这一刻的镜头，start 是输入框怎么挪的。还没发送就没有。 */
export function flightAt(t, view, start) {
  if (t < LEAVE) return undefined;
  const gone = {
    bubble: spring(t - LEAVE, { freq: 7, damping: 0.78 }),
    dot: spring(t - LEAVE, { freq: 7.4, damping: 0.86 }),
  };
  /** 从画面上的 from 走到停好的 to，走了 s 成；半路上朝镜头鼓起来一点。 */
  const fly = (from, to, s) => ({
    ...to,
    x: view.x + lerp(from.x - LEFT_VIEW.x, to.x - REPLY_VIEW.x, s),
    y: view.y + lerp(from.y - LEFT_VIEW.y, to.y - REPLY_VIEW.y, s),
    z: lerp(from.z, to.z ?? 4, s) + 46 * lifted(s),
  });
  return {
    gone,
    start,
    letter(i, to) {
      const s = gone.bubble,
        from = typed[i];
      return {
        ...fly({ ...from, z: 2 }, to, s),
        em: lerp(from.em, to.em, s),
        depth: lerp((0.15 * 264) / from.em, to.depth, clamp(s)),
      };
    },
    body(to) {
      const s = gone.bubble;
      return {
        ...fly(BLOCK, to, s),
        w: lerp(BLOCK.w, to.w, s),
        h: lerp(BLOCK.h, to.h, s),
        r: lerp(ROUND, to.r, clamp(s)),
        tail: lerp(ROUND, to.tail, clamp(s)),
        alpha: smooth((t - LEAVE) / 0.014),
      };
    },
    dot(to) {
      const s = gone.dot,
        at = fly(BUTTON, to, s);
      return { ...at, y: at.y + 60 * lifted(s), size: lerp(KEY * 0.86, to.size, clamp(s)) };
    },
    still: (to) => ({
      ...to,
      x: view.x + to.x - REPLY_VIEW.x,
      y: view.y + to.y - REPLY_VIEW.y,
    }),
  };
}
