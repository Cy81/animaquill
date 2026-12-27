// 人骑在龙上：在预览里拖龙，人跟着走；单独拖人，只动人。
//   const pair = riding(dragonThing, renThing); 先 dragonThing.at(…)，再 pair.at(没挪动时人的框)
// 画的时候先照龙的挪法，再照人自己的；两样都没动过，画面和原来一个像素不差。scenes/sky/riding.js 是一样的一份。
import * as THREE from "three";

export function riding(dragon, ren) {
  const through = (one, [x, y]) => {
    if (!one.moved()) return [x, y];
    const [a, b, c, d, e, f] = one.matrix();
    return [a * x + c * y + e, b * x + d * y + f];
  };
  const size = (one) => (one.moved() ? Math.hypot(...one.matrix().slice(0, 2)) : 1);
  /** 一个框挪到 point 说的地方，放大 k 倍。 */
  const moveBox = ([left, top, right, bottom], point, k) => {
    const [x, y] = point([(left + right) / 2, (top + bottom) / 2]),
      [w, h] = [((right - left) / 2) * k, ((bottom - top) / 2) * k];
    return [x - w, y - h, x + w, y + h];
  };
  const point = (p) => through(ren, through(dragon, p));
  const onDragon = new THREE.Group(),
    group = new THREE.Group();
  group.add(onDragon);
  for (const one of [group, onDragon]) one.matrixAutoUpdate = false;
  return {
    /** 一帧开头先回到没挪动的样子，量位置才准。 */
    reset() {
      group.matrix.identity();
      onDragon.matrix.identity();
      group.updateMatrixWorld(true);
    },
    /** 人放进 onDragon 里，group 放进场景。 */
    group,
    onDragon,
    /** 人的框（没挪动时的）。龙挪了多少，框先跟着挪多少。 */
    at: (box) => ren.at(moveBox(box, (p) => through(dragon, p), size(dragon))),
    /** 贴着人的东西照这个挪：一个点、一个框、一整层网页元素。 */
    point,
    box: (box) => moveBox(box, point, size(dragon) * size(ren)),
    css: () => [ren.css(), dragon.css()].filter((one) => one !== "none").join(" ") || "none",
    /** 画面上挪了 [x, y]，在人自己身上算是挪了多少（人转过、放大过的话）。 */
    inside([x, y]) {
      const [ox, oy] = point([0, 0]),
        [ax, ay] = point([1, 0]),
        k = (ax - ox) ** 2 + (ay - oy) ** 2,
        [c, s] = [(ax - ox) / k, (ay - oy) / k];
      return [c * x + s * y, c * y - s * x];
    },
    carry(camera) {
      dragon.carry(onDragon, camera);
      ren.carry(group, camera);
    },
  };
}
