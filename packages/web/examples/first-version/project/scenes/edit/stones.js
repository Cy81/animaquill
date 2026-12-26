// 海报在哪：平着的时候是一张纸，纸躺下去以后是四行立着的石碑。人把海报挪开，纸、石碑、句号的位置都在这里算。
import { clamp, ease, lerp, seg, smooth, spring } from "../../code/motion.js";
import { POSTER } from "../../code/poster.js";
import {
  AFTER_END,
  CELL,
  DOT,
  LANDED,
  SWAP,
  TIP,
  WIDEST,
  bandAt,
  footOf,
  rightOf,
  toX,
  toZ,
} from "./plan.js";
import { LET_GO, WORD, flat, look, onFlat, project, still, view } from "./camera.js";

/** 大标的左下角钉在这里，海报的像素；一开始它这么大。 */
export const CORNER = [79, 1324];
const HUGE = 930;
/** 标这一刻多大：先占着整张纸，一下缩回左下角。 */
export const markSize = (t) =>
  lerp(
    HUGE + 26 * clamp(t / 0.36) * (1 - seg(t, 0.36, 0.4)),
    POSTER.logo.size,
    smooth((t - 0.362) / 0.138),
  );
/** 1 是整张海报都在，0 是只看得见换上的那个词。 */
export const wholeAt = (t) =>
  Math.max(1 - seg(t, 0.665, 0.73), seg(t, 1.265, 1.35, ease.inOutQuad));
/** 纸躺下去以后，往远处拉长了多少。 */
export const stretch = (t) => lerp(1, 1.5, smooth((t - 1.52) / 0.4));

/** 四行字的正中，海报的像素。 */
const MIDDLE = [POSTER.left + (WIDEST * CELL) / 2, (footOf(0) - CELL + footOf(3)) / 2];
/** 几块在海报上占的框：四行字连着下面的标和小字；换上的那个词。 */
const SHEET = [CORNER[0], footOf(0) - CELL, POSTER.left + Math.max(WIDEST * CELL, 626), CORNER[1]];
const CLOSE_UP = [
  POSTER.left - 4,
  footOf(3) - CELL,
  Math.max(AFTER_END, POSTER.left + 60) + 8,
  footOf(3) + 4,
];
/** 石碑一行有多高（从脚往上），一个字格的几倍。 */
const TALL = 1;
/** 星星落回的地方，在最后一行石碑上：句号的位置。 */
const HOME = [rightOf(3) + 0.23, 0.2];

/** 字的坐标转过去：x 向右、y 向上，turn 是顺时针转了多少弧度。 */
const turned = ([x, y], turn) => [
  x * Math.cos(turn) + y * Math.sin(turn),
  y * Math.cos(turn) - x * Math.sin(turn),
];

/** poster 是跟着「海报」这样东西走的（见 move.js）。 */
export function createStones(poster) {
  /** 没挪过时，四行字各自的左下角在屏幕上哪里、一个字多大：从纸上的位置顺着走到石碑的位置。 */
  const onScreen = (t) => {
    const l = look(t),
      sheet = { ...flat(Math.min(t, LET_GO)), r: 0 };
    return [0, 1, 2, 3].map((r) => {
      const stand = smooth((t - TIP - 0.01 * r) / 0.3),
        [x, y] = onFlat(sheet, POSTER.left, footOf(r));
      return {
        stand,
        x: lerp(x, l.left, stand),
        y: lerp(y, l.foot - (3 - r) * 1.06 * l.size, stand),
        size: lerp(CELL * sheet.s, l.size, stand),
      };
    });
  };
  /** 没挪过时，四行字在屏幕上的框。 */
  const blockAt = (t) => {
    const lines = onScreen(t),
      size = lines[3].size;
    return [lines[3].x, lines[0].y - TALL * size, lines[3].x + WIDEST * size, lines[3].y];
  };
  /** 海报这一刻在屏幕上的正中：缩放和转动绕着它。只看得见一部分时，是那一部分的正中。 */
  const centerAt = (t) => {
    if (t >= SWAP) {
      const [left, top, right, bottom] = blockAt(t);
      return [(left + right) / 2, (top + bottom) / 2];
    }
    const half = markSize(t) / 2,
      small = smooth((t - 0.362) / 0.138),
      whole = wholeAt(t);
    const at = [0, 1].map((i) => {
      const mark = CORNER[i] + (i ? -half : half);
      return lerp(WORD[i], lerp(mark, MIDDLE[i], small), whole);
    });
    return onFlat(flat(t), ...at);
  };
  /** 海报这一刻的框，按没挪过算，露在黑条下面的那部分。 */
  const boxAt = (t) => {
    const center = centerAt(t);
    if (t >= SWAP) return { box: blockAt(t), center };
    const size = markSize(t),
      mark = [CORNER[0], CORNER[1] - size, CORNER[0] + size, CORNER[1]],
      landed = seg(t, LANDED[3] - 0.07, LANDED[0]),
      whole = wholeAt(t);
    const [left, top, right, bottom] = mark.map((v, i) =>
      lerp(CLOSE_UP[i], lerp(v, SHEET[i], landed), whole),
    );
    const p = flat(t),
      corners = [
        [left, top],
        [right, top],
        [right, bottom],
        [left, bottom],
      ].map(([x, y]) => onFlat(p, x, y)),
      [xs, ys] = [0, 1].map((i) => corners.map((corner) => corner[i]));
    const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
      under = center[1] + (bandAt(t) - center[1] - poster.y) / poster.scale;
    if (under < box[3] - 40) box[1] = Math.max(box[1], under);
    return { box, center };
  };

  /**
   * 四行石碑在世界里：脚在哪（left、h 离地多高、z）、一个字多大（s）、立起来多少（a，弧度）、多厚（d）。
   * 先定好每一行在屏幕上该在哪、该多大，再从镜头倒推：镜头怎么倒，四行字每一帧都整整齐齐、谁也不挡谁。
   */
  const rows = (t) => {
    const v = still(t),
      lines = onScreen(t);
    const shape = (r) => {
      const up = spring(t - TIP + 0.05 - r * 0.02, { freq: 2.3, damping: 0.6 });
      return { a: (Math.PI / 2) * lerp(v.tip, up, 0.4), d: 0.004 + 0.17 * clamp(up) };
    };
    const [sin, cos] = [-v.fwd[1], -v.fwd[2]];
    if (!poster.moved)
      return lines.map(({ x, y, size }, r) => {
        const z = toZ(footOf(r), stretch(t)),
          deep = z - v.pos[2],
          down = (v.cy - y) / v.f,
          rise = (deep * (sin - down * cos)) / (cos + down * sin),
          h = r === 3 ? 0 : Math.max(rise + v.pos[1], 0),
          far = -(h - v.pos[1]) * sin - deep * cos;
        return {
          ...shape(r),
          z,
          s: (size * far) / v.f,
          h,
          left: v.pos[0] + ((x - v.cx) * far) / v.f,
        };
      });
    // 挪过的：顺着视线找它该在的地方。躺着时贴着地，立起来以后离镜头和原来一样远
    const center = centerAt(t);
    const found = lines.map((line, r) => {
      const [x, y] = poster.to([line.x, line.y], center),
        ray = [x - v.cx, -sin * v.f - v.up[1] * (y - v.cy), -cos * v.f - v.up[2] * (y - v.cy)];
      const toGround = Math.max(-ray[1] / v.pos[1], 0),
        toPlane = ray[2] / Math.min(toZ(footOf(r), stretch(t)) - v.pos[2], -0.01),
        reach = 1 / Math.max(lerp(toGround, toPlane, line.stand), 1e-3),
        s = line.size * poster.scale * reach,
        { a, d } = shape(r);
      // 转过以后，这一行最低的角比左下角低多少
      const width = Math.max(rightOf(r), 0.5),
        corners = [
          [0, 0],
          [width, 0],
          [0, TALL],
          [width, TALL],
        ],
        lowest = Math.min(...corners.map((corner) => turned(corner, poster.turn)[1]));
      return { a, d, ray, reach, s, foot: v.pos[1] + ray[1] * reach + lowest * s * Math.sin(a) };
    });
    // 往下拖、转过以后，角会陷进地里：四行一起顺着视线走近、按比例变小，画面上不变，脚还踩在地上
    const lowest = Math.min(...found.map((row) => row.foot)),
      closer = lowest < 0 ? v.pos[1] / (v.pos[1] - lowest) : 1;
    return found.map(({ a, d, ray, reach, s }) => {
      const [left, h, z] = ray.map((k, i) => v.pos[i] + k * reach * closer);
      return { a, d, left, h, z, s: s * closer };
    });
  };
  /** 一行石碑（row 是 rows 给的）上的一点在世界里：[左右, 高低]。x 从字的左边、y 从脚量起，单位是一个字。 */
  const onStone = (row, x, y) => {
    const [right, up] = poster.moved ? turned([x, y], poster.turn) : [x, y];
    return [row.left + right * row.s, up * row.s + row.h];
  };
  /** 第 r 行石碑上的一点落在屏幕哪里。 */
  const onRow = (t, r, x, y) => {
    const row = rows(t)[r];
    return project(view(t), [...onStone(row, x, y), row.z]);
  };

  /** 纸上的一点，跟着海报挪到纸上的哪里。 */
  const onPaper = (t, [x, y]) => {
    if (!poster.moved) return [x, y];
    const { s } = flat(Math.min(t, LET_GO)),
      [dx, dy] = [poster.x / s, poster.y / s],
      [across, down] = [(x - MIDDLE[0]) * poster.scale, (y - MIDDLE[1]) * poster.scale],
      [cos, sin] = [Math.cos(poster.turn), Math.sin(poster.turn)];
    return [MIDDLE[0] + dx + across * cos - down * sin, MIDDLE[1] + dy + across * sin + down * cos];
  };
  return {
    rows,
    onRow,
    centerAt,
    boxAt,
    onPaper,
    /** 海报转了多少，弧度，顺时针。 */
    turn: () => poster.turn,
    /** 还在纸上的句号落在屏幕哪里。 */
    lying: (t) => {
      const [x, y] = onPaper(t, [DOT.x, DOT.y]);
      return project(view(t), [toX(x), 0, toZ(y, stretch(t))]);
    },
    /** 星星要落回的地方，落在屏幕哪里；在最后一行石碑（row）上，是世界里的哪里。 */
    homeAt: (t) => onRow(t, 3, ...HOME),
    homeOn: (row) => onStone(row, ...HOME),
    /** 星星落回来那一刻多大，是一个字的几分之几。 */
    sealSize: (t) => 0.19 * look(t).size * poster.scale,
  };
}
