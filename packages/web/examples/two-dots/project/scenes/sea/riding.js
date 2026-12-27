// 人骑在龙上：在预览里拖龙，人跟着走；单独拖人，只动人。照 scenes/sky/riding.js 写的，多了一个 follow：人跟着龙几分，
// 0 是还站在话框上，1 是坐稳了，中间是正往龙那边飞，这样龙挪开了，人也落得到它脖子上。
//   const pair = riding(loong, man.thing); 每一帧先 loong.at(…)，再 pair.at(没挪动时人的框, follow)，最后 pair.carry(镜头)
// 先照龙的挪法，再照人自己的；两样都没动过，画面和原来一个像素不差。
import * as THREE from "three";
import { lerp } from "../../code/motion.js";

const STILL = new THREE.Matrix4();

/** 画面上的一点，跟着 one 这样东西挪到哪。 */
export function moved(one, [x, y]) {
  if (!one.moved()) return [x, y];
  const [a, b, c, d, e, f] = one.matrix();
  return [a * x + c * y + e, b * x + d * y + f];
}

export function riding(dragon, ren) {
  let follow = 1;
  /** 画面上的一点，跟着龙挪到哪。 */
  const onto = (p) => {
    const q = moved(dragon, p);
    return [lerp(p[0], q[0], follow), lerp(p[1], q[1], follow)];
  };
  const size = (one) => (one.moved() ? Math.hypot(...one.matrix().slice(0, 2)) : 1);
  const onDragon = new THREE.Group(),
    group = new THREE.Group();
  group.add(onDragon);
  for (const one of [group, onDragon]) one.matrixAutoUpdate = false;
  return {
    /** 人放进 onDragon 里，group 放进场景。 */
    group,
    onDragon,
    at([left, top, right, bottom], k) {
      follow = k;
      const [x, y] = onto([(left + right) / 2, (top + bottom) / 2]),
        big = lerp(1, size(dragon), follow),
        [w, h] = [((right - left) / 2) * big, ((bottom - top) / 2) * big];
      ren.at([x - w, y - h, x + w, y + h]);
    },
    moved: () => dragon.moved() || ren.moved(),
    /** 贴着人的东西照这两个挪：一个点挪到哪，放大几倍。 */
    point: (p) => moved(ren, onto(p)),
    size: () => lerp(1, size(dragon), follow) * size(ren),
    carry(camera) {
      dragon.carry(onDragon, camera);
      if (follow < 1)
        onDragon.matrix.elements.forEach(
          (v, i, all) => (all[i] = lerp(STILL.elements[i], v, follow)),
        );
      ren.carry(group, camera);
    },
  };
}
