// 这个镜头里每件事发生的时刻（秒）。都在节拍上：S16 是十六分之一小节，BEAT 是一拍。
import { S16, BEAT } from "../../code/beat.js";

/** 手指开始往上划。 */
export const SWIPE = 10 * S16;
/** 按下发送键。 */
export const PRESS = 15 * S16;
/** 发出去了：满屏荧光绿。 */
export const SENT = 16 * S16;
/** 荧光绿按字裁开，露出编辑器。 */
export const CUT = 18 * S16;
/** 片段从左到右一块一块落进时间轴：第一块、最后一块。 */
export const FIRST_CLIP = CUT + 0.062;
export const LAST_CLIP = CUT + 0.15;
/** 倒数的 3、2、1。 */
export const THREE_AT = 5 * BEAT;
export const TWO_AT = 6 * BEAT;
export const ONE_AT = 7 * BEAT;
/** 扎进 1 的笔画，画面全是荧光绿。 */
export const FULL = 2.98;

/** 砸一下的劲：很快顶上去再松开，处处连续。since 是砸下来以后过了多久，rise 是多久顶到头。 */
export const bump = (since, rise = 0.022) =>
  since <= 0 ? 0 : (since / rise) * Math.exp(1 - since / rise);
