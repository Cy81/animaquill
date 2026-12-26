// 风暴这一刻的样子：镜头、焦点、雾、光、颗粒。只由时刻决定；距离是镜头空间的，画面上的位置是像素。
import { hit } from "../../code/beat.js";
import { keys, lerp, seg, smooth } from "../../code/motion.js";
import { BREAK_AT, LIFT_AT, LOCK_AT, RUSH_AT, board, lens, mark, slam } from "./space.js";
import { SIGN_AT, WORDS_OUT } from "./words.js";

/** 刹住那一下，一层光从镜头前扫到深处：扫到多远、多亮。 */
function shellAt(t) {
  const from = BREAK_AT - 0.01;
  if (t < from) return { z: 0, light: 0 };
  return {
    z: 44 * seg(t, from, BREAK_AT + 0.12),
    light: 0.9 * (1 - smooth((t - BREAK_AT - 0.07) / 0.05)),
  };
}
/** 漩涡中间的光：越转越亮；往里砸时被卡片吞掉，暗下来一口气，咬合的一刻全从标上爆出来。 */
function coreAt(t) {
  const wake = t < LOCK_AT ? smooth((t - 1.75) / 0.5) : 0,
    more = smooth((t - 2.2) / 0.3),
    eaten = slam(t);
  return {
    light: wake * (0.6 + 0.8 * more) * (1 - eaten),
    size: 0.035 + 0.02 * wake,
    beam: wake * (0.45 + 0.45 * more) * (1 - 0.75 * eaten),
    long: 0.97,
  };
}

/** 定版以前第 t 秒的样子。 */
export function lookAt(t) {
  const view = lens(t),
    since = Math.max(t - LOCK_AT, 0),
    locked = t >= LOCK_AT,
    flash = locked ? Math.exp(-since * 11) : 0,
    dark = smooth((t - 0.92) / 0.24), // 编辑器沉下去，换成风暴的黑底
    sign = smooth((t - SIGN_AT + 0.15) / 0.15);
  return {
    lens: view,
    mark: mark(t),
    board: board(Math.min(t, 1.25)),
    /** 光圈多大、对焦在多远；多远以外开始起雾、雾多浓。 */
    aperture: keys(t, [
      [LIFT_AT, 0],
      [1.1, 0.1, smooth],
      [BREAK_AT, 0.1],
      [1.9, 0.07, smooth],
      [LOCK_AT, 0.01, smooth],
    ]),
    focus: keys(t, [
      [LIFT_AT, 12],
      [1.1, 13, smooth],
      [BREAK_AT, 13],
      [1.9, 11, smooth],
      [LOCK_AT, 16.7, smooth],
    ]),
    clear: keys(t, [
      [BREAK_AT, 9],
      [1.9, 10.5, smooth],
    ]),
    fog: keys(t, [
      [BREAK_AT, 15],
      [1.9, 9, smooth],
      [LOCK_AT, 30, smooth],
    ]),
    shell: shellAt(t),
    /** 字还在的时候，近处的卡片从它后面过要压暗几分；字后面再垫一片暗：中心和半径、多暗。 */
    quiet: smooth((t - 0.76) / 0.06) * (1 - smooth((t - WORDS_OUT) / 0.14)),
    veil: {
      box: [540, 560 + 60 * sign, 700, 370 + 50 * sign],
      dark: 0.8 * smooth((t - 0.16) / 0.06) * (1 - smooth((t - WORDS_OUT) / 0.12)),
    },
    /** 拼成标以后前后一样亮；彩色往灰里退几成，咬合时边上爆亮、整体加亮。 */
    even: smooth((t - 2.5) / 0.12),
    tone: {
      gray: keys(t, [
        [BREAK_AT, 0],
        [2.4, 0.15, smooth],
        [2.6, 0.62, smooth],
      ]),
      edge: flash * flash,
      lift: 0.3 * flash * flash,
    },
    /** 咬合以后一道光从标的左上扫到右下。 */
    sweep: {
      at: lerp(-6, 40, seg(t, LOCK_AT + 0.03, LOCK_AT + 0.22)),
      light: locked ? 0.7 * (1 - smooth((since - 0.17) / 0.06)) : 0,
    },
    /** 标的光：贴着轮廓的一层多亮、散多宽，往外扩的一圈多亮、扩到哪。 */
    halo: {
      rim: locked ? 1.5 * flash * flash + 0.04 * (1 - smooth((t - RUSH_AT) / 0.1)) : 0,
      spread: 0.55,
      ring: locked ? 1.3 * Math.exp(-since * 36) : 0,
      reach: 8.5 * (1 - Math.exp(-since * 11)),
    },
    /** 底：风暴深处有一点光，咬合的那一刻全黑；四角压暗。 */
    groundY: t < 1.7 ? 610 : view.y,
    ground: {
      solid: dark,
      light:
        (locked
          ? 0
          : 0.012 * (1 - smooth((t - BREAK_AT) / 0.1)) + 0.004 * smooth((t - 1.8) / 0.5)) +
        0.03 * hit(t, LIFT_AT, 5),
      base: locked ? 0 : 0.0024,
      corners: 0.7,
    },
    core: coreAt(t),
    /** 光晕、色散、颗粒。 */
    bloom:
      keys(t, [
        [BREAK_AT, 0.28],
        [1.8, 0.15, smooth],
      ]) +
      0.4 * flash,
    fringe: 0.0015 * hit(t, LIFT_AT, 10),
    grain: 0.01 * dark,
  };
}
