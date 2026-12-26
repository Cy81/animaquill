// 品牌定版：接着上一个镜头的最后一帧，灯一灭就暗下去，往后退、虚掉；输入框推上来的地方剪掉。它是网页元素，盖在画布上面。
import { lerp, smooth, spring } from "../../code/motion.js";
import { BRAND_HOLD, createBrand } from "../../code/brand.js";
import { THREE } from "../../code/page/gfx.js";
import { TO_PIXELS, UNIT, toWorld } from "../../code/page/reply.js";
import { CARD, camera } from "./camera.js";

/** 灯灭以后，画面先停这么久才往后退。 */
const DARK = 0.012;

const still = document.getElementById("still"),
  slip = document.getElementById("slip"),
  brand = createBrand();
slip.append(brand.el);
brand.draw(1, BRAND_HOLD);

const matrix = new THREE.Matrix4();
/** 一张 1080 × 1920 的画立在世界里 p 那一点，镜头看过去的样子，写成 CSS 的矩阵。 */
function flat(p) {
  matrix
    .set(
      ...[
        [UNIT, 0, 0, p.x - 540 * UNIT],
        [0, -UNIT, 0, p.y + 960 * UNIT],
        [0, 0, 1, p.z],
        [0, 0, 0, 1],
      ].flat(),
    )
    .premultiply(camera.matrixWorldInverse)
    .premultiply(camera.projectionMatrix)
    .premultiply(TO_PIXELS);
  const e = matrix.elements;
  e[2] = e[6] = e[14] = 0;
  e[10] = 1;
  e[8] = e[9] = e[11] = 0;
  return `matrix3d(${e.map((v) => +(v / e[15]).toPrecision(9)).join(",")})`;
}

/** 输入框的面板在画面上的轮廓，圆角的，写成 SVG 的路径。corners 是 [左, 上, 右, 下]，place 把它的单位放到世界里。 */
function outline([left, top, right, bottom], place) {
  const round = 14,
    points = [];
  for (const [x, y, turn] of [
    [left + round, top + round, 2],
    [right - round, top + round, 3],
    [right - round, bottom - round, 0],
    [left + round, bottom - round, 1],
  ])
    for (let i = 0; i <= 4; i++) {
      const angle = ((turn + i / 4) * Math.PI) / 2,
        p = place(x + round * Math.cos(angle), y + round * Math.sin(angle), -4).project(camera);
      points.push(`${((p.x + 1) * 540).toFixed(2)} ${((1 - p.y) * 960).toFixed(2)}`);
    }
  return `M${points.join("L")}Z`;
}

/** 摆到这一刻，照没挪过的镜头算。看不见了就给回 false。 */
export function drawCard(t) {
  const shown = 1 - smooth((t - 0.05) / 0.13);
  still.style.display = shown > 0 ? "" : "none";
  if (shown <= 0) return false;
  const lamp = Math.exp(-Math.max(t, 0) / 0.015), // 灯还剩多少
    back = spring(t - DARK, { freq: 4, damping: 1 });
  still.style.opacity = shown.toFixed(4);
  slip.style.transform =
    t <= DARK ? "none" : flat(toWorld(CARD.x, CARD.y - 170 * back, -900 * back));
  slip.style.filter =
    t <= 0
      ? "none"
      : `brightness(${lerp(0.25, 1, lamp).toFixed(4)})${back > 0 ? ` blur(${(13 * smooth(back * 1.1)).toFixed(2)}px)` : ""}`;
  return true;
}
/** 面板挡住的那一块剪掉；输入框挪到哪，就剪哪。 */
export function cutCard(t, panel, place) {
  still.style.clipPath =
    t <= 0 ? "none" : `path(evenodd, "M0 0H1080V1920H0Z${outline(panel, place)}")`;
}
