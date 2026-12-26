// 楼顶要拼的字先画在一张小画布上，盖城时照着它的笔画切楼。
import { WORD_Z } from "./camera.js";

/** 字占的地方：宽、高，和两个字之间的缝。 */
export const WORD = { w: 74, h: 103.2, gap: 3.2 };
/** 画布上几个像素是城里的一步：横着、竖着。 */
export const PER_X = 4,
  PER_Z = 12;
/** 最多拼几个字：再多，一个字只剩几栋楼，认不出来。 */
const MOST = 8;
/** 只有一个字时它有多高。 */
const ALONE = 80;
/** 横竖拉伸最多差几倍：“一”和“！”不会拉成一整块。 */
const STRETCH = 1.7;

/** 每个字的格子 [左, 上, 宽, 高]：两个以内上下排，再多就两个一行，单出来的放在第一行。 */
function cells(count) {
  if (count === 1) return [[0, (WORD.h - ALONE) / 2, WORD.w, ALONE]];
  const across = count < 3 ? 1 : 2,
    rows = Math.ceil(count / across),
    high = (WORD.h - (rows - 1) * WORD.gap) / rows,
    single = count % across; // 第一行只有一个字
  return Array.from({ length: count }, (_, i) => {
    const place = i + (i ? single : 0),
      wide = single && !i ? WORD.w : (WORD.w - (across - 1) * WORD.gap) / across;
    return [
      (place % across) * (wide + WORD.gap),
      Math.floor(place / across) * (high + WORD.gap),
      wide,
      high,
    ];
  });
}

/** 把字画到画布上，各自拉伸，铺满自己的格子。box 是它们在城里占的地方：[西, 北, 东, 南]，没有字就没有。 */
export function drawWord(word) {
  const canvas = document.createElement("canvas");
  canvas.width = WORD.w * PER_X;
  canvas.height = Math.ceil(WORD.h * PER_Z);
  const g = canvas.getContext("2d", { willReadFrequently: true });
  g.fillStyle = "#fff";
  g.font = '700 400px "Noto Sans SC"'; // 拉宽以后竖笔会变粗，所以用 700 画，横竖才匀
  const chars = [...word.replace(/\s/g, "")].slice(0, MOST);
  let box;
  cells(chars.length).forEach(([left, top, wide, high], i) => {
    const m = g.measureText(chars[i]),
      w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight,
      h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    if (!(w > 0 && h > 0)) return;
    const across = Math.min(wide / w, (high / h) * STRETCH), // 一个像素的字在城里多宽、多高
      down = Math.min(high / h, (wide / w) * STRETCH),
      x = left + (wide - across * w) / 2,
      y = top + (high - down * h) / 2;
    g.save();
    g.translate(x * PER_X, y * PER_Z);
    g.scale(across * PER_X, down * PER_Z);
    g.fillText(chars[i], m.actualBoundingBoxLeft, m.actualBoundingBoxAscent);
    g.restore();
    const [west, north] = [x - WORD.w / 2, WORD_Z + y - WORD.h / 2],
      [east, south] = [west + across * w, north + down * h];
    box = box
      ? [
          Math.min(box[0], west),
          Math.min(box[1], north),
          Math.max(box[2], east),
          Math.max(box[3], south),
        ]
      : [west, north, east, south];
  });
  // 正中留给最后要扎进去的那栋黑楼：两个字时正好是字缝
  g.clearRect(
    (WORD.w / 2 - 2) * PER_X,
    Math.ceil((WORD.h / 2 - 1.55) * PER_Z),
    4 * PER_X,
    3 * PER_Z,
  );
  return { canvas, data: g.getImageData(0, 0, canvas.width, canvas.height).data, box };
}
