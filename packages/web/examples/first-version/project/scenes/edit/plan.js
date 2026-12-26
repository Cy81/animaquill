// 这个镜头的时刻表和尺寸，别的文件都从这里拿。时刻是这个镜头自己的秒，0 是第一帧；要紧的都落在拍子上。
// 世界的单位：1 = 海报上一个字格的宽（190 像素）。
import { EDITED, POSTER, layoutTitle, widthOf } from "../../code/poster.js";
import { ease, lerp, seg } from "../../code/motion.js";

/** 一个字格多宽，海报的像素；也就是世界里的 1。 */
export const CELL = POSTER.advance;

/* ---------- 每个字 ---------- */
/** 光标抓住大标的角，往里一缩。 */
export const DRAG = 0.375;
/** 四行字先后滑回原位；最下面那行最早到，马上就要选它。 */
export const LANDED = [0.56, 0.53, 0.5, 0.47];
/** 光标从哪一刻到哪一刻划过最后一行，把它选中。 */
export const PICKED = [0.455, 0.5];
/** 选中的词换成新的，镜头推近。 */
export const SLAM = 0.75;
/** 镜头拉回来，读整句。 */
export const BACK = [1.13, 1.37];
/** 从这一刻起，同一张海报换成着色器来画。 */
export const SWAP = 1.45;

/* ---------- 每一帧 ---------- */
/** 抓住句号，它成了太阳。 */
export const GRAB = 1.5;
/** 纸往后倒下去，字立起来。 */
export const TIP = 1.545;
/** 太阳被拖到清晨、正午、黄昏。 */
export const DAWN = 1.875,
  NOON = 2.25,
  DUSK = 2.625;

/* ---------- 每个细节 ---------- */
/** 鸟多十倍的三拍。 */
export const TENFOLD = [3.375, 3.75, 4.125];

/* ---------- 都能改 ---------- */
/** 抓住太阳往下拽。 */
export const NIGHT = 4.5;
/** 太阳落到地平线下面。 */
export const SUNK = 4.6875;
/** 摘下一颗星。 */
export const PICK = 5.0625;
/** 星星落在句号的位置，从这儿起停住。 */
export const RETURNED = 5.25;

/** 标题背后那条黑的下沿。 */
const BAND = 712;
/** 黑条的下沿这一刻在哪：换段的时候连着标题整条往上走。 */
export const bandAt = (t) => lerp(BAND, -30, seg(t, 1.385, 1.478, ease.inOutQuad));

/** 改之前和改完以后的标题，排好的样子。 */
export const BEFORE = layoutTitle(POSTER.lines);
const AFTER = layoutTitle(EDITED);
/** 最后一行里要换掉的词、换成的词：句号不算。 */
const wordOf = (lines) => (lines[3] ?? "").replace(/。$/, "");
/** 一个词写到哪里为止，海报的像素。 */
const endOf = (lines, { size }) => POSTER.left + widthOf(wordOf(lines)) * size;
export const BEFORE_END = endOf(POSTER.lines, BEFORE);
export const AFTER_END = endOf(EDITED, AFTER);
/** 标题最后的句号的正中，海报的像素：太阳从这里拎起来，最后星星落回这里。没写句号，也从那个地方来。 */
export const DOT = AFTER.letters.findLast((l) => l.row === 3 && l.ch === "。") ?? {
  x: AFTER_END + 0.2 * CELL,
  y: POSTER.top + POSTER.pitch * 3.5 + 0.3 * AFTER.size,
};
/** 是不是那个要变成太阳的句号。 */
export const isDot = (letter) => letter.row === 3 && letter.ch === "。" && letter.x === DOT.x;

/** 第 row 行字的墨迹下沿，海报的像素。立起来以后，这条线就是石碑的脚。 */
export const footOf = (row) =>
  POSTER.top + POSTER.pitch * row + (POSTER.pitch + 0.76 * AFTER.size) / 2 + 0.085 * AFTER.size;
/** 海报上的一点在世界里：x 向右，z 朝我们。stretch 是纸躺下去以后往远处拉长了多少。 */
export const toX = (px) => (px - 500) / CELL;
export const toZ = (py, stretch = 1) => ((py - footOf(3)) / CELL) * stretch;
/** 第 row 行字（句号不算）的右边，从字的左边量起，世界的单位。 */
export const rightOf = (row) => {
  const last = AFTER.letters.findLast((l) => l.row === row && !isDot(l));
  return last ? Math.round(((last.x + last.w / 2 - POSTER.left) / CELL) * 100) / 100 : 0;
};
/** 最宽的一行多宽，世界的单位。 */
export const WIDEST = Math.max(...[0, 1, 2, 3].map(rightOf), 0.5);
