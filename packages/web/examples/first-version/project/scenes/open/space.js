// 世界里的坐标。镜头正对着、离 HALF 那么远时，一个单位正好是一个像素；正中是原点，y 向上。
import { THREE } from "../../code/page/gfx.js";

/** 镜头的视角，上下多少度。 */
export const FOV = 58;
/** 离多远时一个单位正好一个像素。 */
export const HALF = 960 / Math.tan(((FOV / 2) * Math.PI) / 180);

/** 编辑器里的点（原点左上，y 向下）放到世界里。 */
export const fromEditor = (x, y, z = 0) => new THREE.Vector3(x - 540, 960 - y, z);

/** 巨大的输入框自己有一套单位，左上角是原点，y 向下；它的一个单位是世界里的这么多。 */
export const CHAT_UNIT = 0.42;
/** 输入框多宽（它自己的单位），上沿正中在编辑器的哪里。 */
export const CHAT = { w: 950, x: 540, y: 1120 };
/** 输入框里的点放到世界里。 */
export const fromChat = (x, y, z = 0) =>
  fromEditor(CHAT.x + (x - CHAT.w / 2) * CHAT_UNIT, CHAT.y + y * CHAT_UNIT, z * CHAT_UNIT);

/** 一个方框的四个角，to 是 fromEditor 或 fromChat。 */
export const cornersOf = ([left, top, right, bottom], to) => [
  to(left, top),
  to(right, top),
  to(right, bottom),
  to(left, bottom),
];

/** 画布变成贴图。 */
export function texture(canvas) {
  const map = new THREE.CanvasTexture(canvas);
  map.premultiplyAlpha = true;
  map.anisotropy = 4;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  return map;
}
