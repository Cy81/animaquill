// 你的箭头，画在龙的前面。箭头可以歪、可以被吹得打转；“你”的名牌永远正着，跟在箭头尖的右下方。
// 样子和 code/hands.js 的一样，那边是网页，会被龙挡住，这里照着用画布再画一遍。
import { ease, lerp } from "../../code/motion.js";
import { WHITE } from "../../code/screen/hud.js";

// 经一层函数拿路径：直接 new 的话，lint 会把 canvas 的 fill 当成数组的
const path2d = (d) => new Path2D(d);

const SHAPE = path2d("M6 6v62l15.500-14.500 10.200 23.700 12.600-5.400-10-23.300H56z");

/** x、y 是尖。press 按下去多少，since 离上次点下去多久，turn 转几度。 */
export function arrow(ctx, { x, y, press = 0, since = 9, scale = 1.5, turn = 0, show = 1 }) {
  if (show <= 0) return;
  const size = scale * (1 - press * 0.13);
  ctx.save();
  ctx.globalAlpha = show;
  ctx.translate(x, y);
  ctx.scale(size, size);
  // 点下去荡出一圈
  if (since >= 0 && since < 0.42) {
    const k = since / 0.42;
    ctx.beginPath();
    ctx.arc(0, 0, ease.outCubic(k) * 74, 0, 7);
    ctx.lineWidth = lerp(14, 0, k);
    ctx.strokeStyle = "#fff";
    ctx.stroke();
  }
  ctx.save();
  ctx.rotate(((turn - press * 6) * Math.PI) / 180);
  ctx.translate(-6, -6);
  ctx.shadowColor = "#0008";
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = "#fff";
  ctx.fill(SHAPE);
  ctx.shadowColor = "transparent";
  ctx.lineWidth = 5;
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#111";
  ctx.stroke(SHAPE);
  ctx.restore();
  // 名牌不跟着转
  ctx.fillStyle = WHITE;
  ctx.beginPath();
  ctx.roundRect(44, 58, 66, 56, 10);
  ctx.fill();
  ctx.fillStyle = "#121212";
  ctx.font = '800 34px "Noto Sans SC", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("你", 77, 98);
  ctx.restore();
}
/** 箭头连名牌占多大：[左, 上, 右, 下]。 */
export const arrowBox = ({ x, y, scale }) => [x, y, x + 110 * scale, y + 114 * scale];
