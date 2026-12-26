// 定版的时刻和走法：每一下落在哪一拍上，一屏一屏怎么往上顶。全是时刻的函数，时刻从标砸实的那个强拍算起。
import { BEAT, S16 } from "../beat.js";
import { smoother, spring } from "../motion.js";

/** 标从一点长到满，提前强拍几秒开始。 */
export const BRAND_LEAD = 0.13;
/** 整段演完、只剩慢慢漂，一共几秒。 */
export const BRAND_IN = BRAND_LEAD + 2.7;
/** 这一段结束时过了几秒。 */
export const BRAND_HOLD = 3;

/** 名字砸到、第一屏大字、第二屏大字、最后的海报。 */
export const NAME_AT = BEAT;
export const ASK_AT = BEAT * 2;
export const FREE_AT = BEAT * 4;
export const POSTER_AT = BEAT * 6;
/** 两屏大字停着让人读，中间那一拍各顶一下。 */
export const ASK_NUDGE = BEAT * 3;
export const FREE_NUDGE = BEAT * 5;
/** 选框框住几个字、松开，之后让字静着。 */
export const FRAME_ON = ASK_AT + 0.05;
export const FRAME_OFF = ASK_AT + 0.27;
/** 标的尖上射出一点绿光；落在网址后面，立成 AI 的光标。 */
export const CARET_AT = POSTER_AT + S16 * 2;
export const SPARK_AT = CARET_AT - 0.13;

/** 一屏多高。要够长：最后那个大标等在画面外，不能露头。 */
const PAGE = 1640;
/** 海报横着撞进来以前，等在右边多远。 */
const ASIDE = 1240;
/** 顶走之前先往下蹲多少。 */
const DIP = 20;
/** 停下来看的时候，整条还在每秒往上走多少。 */
const CREEP = 36;
/** 最后那张海报走得慢一点。 */
const DRIFT = 24;

/** 弹簧比拍子早多少起步，拍点上正好砸到。第一屏字最多，下一记晚点来，多留一会儿。 */
const early = (at) => (at === FREE_AT ? 0.106 : 0.115);
/** 在 at 那一拍往上顶一屏，顶到了几成。 */
export const shove = (t, at) => spring(t - at + early(at), { freq: 5.4, damping: 0.8 });
/** 顶走之前先往下蹲一点，再从最低处弹上去。 */
export const dip = (t, at) => DIP * smoother((t - at + 0.225) / 0.125) * (1 - shove(t, at));
/** 被 at 那一记顶走的东西，往上走了多远（往下蹲的时候是负的）。 */
export const gone = (t, at) => PAGE * shove(t, at) - dip(t, at);
/** 从 from 那一记进来、to 那一记被顶走的东西，这一刻离自己的位置多远。 */
export const strip = (t, from, to) =>
  PAGE * (1 - shove(t, from)) + (to ? dip(t, to) - PAGE * shove(t, to) : 0);
/** 最后一记是横着换：网址留在原地，它上面的字往左抽走，海报从右边撞进来，谁也不从网址上面压过去。 */
export const slideOut = (t) => 1.4 * dip(t, POSTER_AT) - ASIDE * shove(t, POSTER_AT);
export const slideIn = (t) => ASIDE * (1 - shove(t, POSTER_AT));
/** 停着的时候慢慢往上走：在 middle 那一刻正好在自己的位置上。 */
export const creep = (t, middle) => -CREEP * (t - middle);
/** 海报慢慢往上走：最后一帧正好在自己的位置上。 */
export const drift = (t) => DRIFT * (BRAND_HOLD - t);
/** 顶一下再松开，处处连续。 */
export const bump = (since, rise = 0.03) =>
  since <= 0 ? 0 : (since / rise) * Math.exp(1 - since / rise);
/** 一屏大字的大小：带着 1.1 倍冲进来，拍点上收住，然后一直推近，到走都不停。 */
export const push = (t, from, nudge) =>
  1 +
  0.1 * (1 - spring(t - from + 0.03, { freq: 5, damping: 0.85 })) +
  (0.06 * (t - from - 0.375)) / 0.75 +
  0.022 * bump(t - nudge + 0.02, 0.05);
