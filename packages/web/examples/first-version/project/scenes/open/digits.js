// 倒数的 3、2、1：字模，和最后要扎进去的那一竖在哪里。
import "./fonts.js";
import { letters } from "../../code/page/ui.js";
import { texture } from "./space.js";

/** 一格多大，字号多大（像素）。 */
const CELL = 1200,
  SIZE = 1100;
export const digits = letters(["3", "2", "1"], { size: SIZE, cell: CELL, cols: 3 });
digits.map = texture(digits.canvas);
digits.map.anisotropy = 1;

/** 预览里的数字，一格有多大（编辑器的单位）。 */
export const DIGIT = 760 * (CELL / SIZE);

/** 1 的那一竖离格子正中多远（一格 = 1）。照字模中间偏下的一行像素量：从最左的墨到最右的墨。 */
export const STEM = (() => {
  const [left, top] = digits.cells["1"].px,
    row = digits.g.getImageData(left, top + 640, CELL, 1).data;
  let from = CELL,
    to = 0;
  for (let i = 0; i < CELL; i++)
    if (row[i * 4 + 3] > 128) {
      from = Math.min(from, i);
      to = Math.max(to, i);
    }
  return ((from + to) / 2 - CELL / 2) / CELL;
})();
