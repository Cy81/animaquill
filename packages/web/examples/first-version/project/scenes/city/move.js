// 人在预览里怎么挪，换成着色器用的矩阵。城是一个镜头拍下来的，所以都在画面上挪：先算好它在画面的哪里，再整个挪过去。
import * as THREE from "three";
import { HEIGHT, WIDTH } from "../../code/things.js";

/** 画面的一半：裁剪坐标从 -1 到 1，要乘它才是像素。 */
const HALF_WIDTH = WIDTH / 2,
  HALF_HEIGHT = HEIGHT / 2;

/** 投影以后的一个点（-1 到 1）在画面上的像素位置。 */
export const pixelOf = ({ x, y }) => [(x + 1) * HALF_WIDTH, (1 - y) * HALF_HEIGHT];

/**
 * thing 被挪成什么样，绕着画面上的 center（像素）算。strength 是照着挪几成：0 就是没挪。
 * 不用 thing.clip()：字还没出现、还没有框的时候，收拢的那圈光就要知道往哪里收。
 */
export function moveOf(thing, center, strength = 1) {
  const [x, y, scale, rotation] = ["x", "y", "scale", "rotation"].map(thing.value);
  const size = 1 + (scale - 1) * strength,
    angle = ((rotation * Math.PI) / 180) * strength;
  const [cos, sin] = [Math.cos(angle) * size, Math.sin(angle) * size];
  const [centerX, centerY] = [center[0] / HALF_WIDTH - 1, 1 - center[1] / HALF_HEIGHT];
  const [skewX, skewY] = [(sin * HALF_HEIGHT) / HALF_WIDTH, (-sin * HALF_WIDTH) / HALF_HEIGHT];
  const right = centerX + (x * strength) / HALF_WIDTH - cos * centerX - skewX * centerY,
    up = centerY - (y * strength) / HALF_HEIGHT - skewY * centerX - cos * centerY;
  return {
    moved: strength > 0 && thing.moved(),
    /** gl_Position 前面乘的矩阵。 */
    clip: new THREE.Matrix4().set(cos, skewX, 0, right, skewY, cos, 0, up, 0, 0, 1, 0, 0, 0, 0, 1),
    /** thing.at() 按全部挪开来画框。只挪了几成时，先把 box 反着算一下，框才套得准。 */
    frame: (box) =>
      box.map((v, i) => {
        const [middle, by] = i % 2 ? [center[1], y] : [center[0], x];
        return middle + ((v - middle) * size - by * (1 - strength)) / scale;
      }),
  };
}

/** 挪开以后，世界里的一个点对着的是没挪时的哪个点（在画面上同样远近的地方）。光和影子照着它算，就跟着一起走。 */
export function cameFrom(clip, camera) {
  const seen = new THREE.Matrix4().multiplyMatrices(
    camera.projectionMatrix,
    camera.matrixWorldInverse,
  );
  return seen.clone().invert().multiply(clip.clone().invert()).multiply(seen);
}
