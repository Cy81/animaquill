// 白色的城：几万个盒子，摆在哪、多大多高。街区是格子，标的四周最密最高；标正前方留一条大街，
// 镜头从那里退出去。
import { random } from "../../code/motion.js";
import { BOARD, stateAt } from "./rig.js";

/** 城铺到哪（米）：左右、往镜头这边、往远处。 */
const REACH = { x: 1800, front: 2300, back: -4300 };
/** 高度图盖住的范围：[x 起点, z 起点, 边长]，米。 */
export const MAP = [-1750, -2450, 3500];

/**
 * 摆好整座城。每个盒子八个数：plan 是中心的 x、z 和宽、深，rise 是底、顶、随机数、种类
 * （0 到 1 是楼，决定墙上的花纹；2 是广告牌，不被推开）。
 */
export function buildCity() {
  const rnd = random(77),
    list = [],
    block = 92, // 街区多大，街多宽
    street = 15,
    pitch = block + street;
  const put = (x, z, w, d, base, top, seed, kind) => list.push([x, z, w, d, base, top, seed, kind]);
  // 楼高一片一片地起伏
  const lump = (x, z) => 0.5 + 0.5 * Math.sin(x * 0.0041 + 1.3) * Math.sin(z * 0.0037 + 0.4);
  // 镜头退出去的一路上不许有楼挡着：从镜头到标脚下连一条线，线底下的楼压矮
  const path = Array.from({ length: 36 }, (_, i) => stateAt(0.7 + i * 0.0185));
  // 这一处的楼最高能盖到多高
  const ceiling = (x, z) => {
    let top = 1e3;
    for (const { camera, side } of path) {
      const dx = camera[0],
        dz = camera[2] + 40,
        long = Math.hypot(dx, dz),
        along = (x * dx + (z + 40) * dz) / long,
        off = Math.abs(x * dz - (z + 40) * dx) / long;
      if (along < -75 || along > long + 60) continue;
      const wide = 24 + 0.42 * side * Math.max(0, 1 - Math.max(along, 0) / long),
        k = Math.min(along / long, 1);
      top = Math.min(
        top,
        (3 + (camera[1] - 3) * Math.max(k, 0)) * 0.5 + Math.max(off - wide, 0) * 1.6,
      );
    }
    return top;
  };
  // 一栋楼：高的收一截、顶上加天线，矮的顶上放个小房子
  const tower = (x, z, w, d) => {
    const r = Math.hypot(x * 0.9, z + 95),
      core = Math.exp(-((r / 850) ** 2)),
      seed = rnd(),
      kind = rnd();
    let h = 13 + 26 * rnd() ** 1.5 + core * (22 + 92 * rnd() ** 2.4) + lump(x, z) * 24 * rnd();
    if (rnd() < 0.045) h *= 1.75;
    const cap = ceiling(x, z);
    if (h > cap) h = Math.max(cap * (0.55 + 0.45 * rnd()), 7);
    if (h > 46 && rnd() < 0.6) {
      const cut = h * (0.45 + 0.3 * rnd()),
        k = 0.6 + 0.22 * rnd();
      put(x, z, w, d, 0, cut, seed, kind);
      put(
        x + (rnd() - 0.5) * w * (1 - k) * 0.8,
        z + (rnd() - 0.5) * d * (1 - k) * 0.8,
        w * k,
        d * k,
        cut,
        h,
        seed,
        kind,
      );
      if (h > 95) put(x, z, w * 0.24, d * 0.24, h, h * 1.16, seed, 0);
    } else {
      put(x, z, w, d, 0, h, seed, kind);
      if (rnd() < 0.5)
        put(
          x + (rnd() - 0.5) * w * 0.4,
          z + (rnd() - 0.5) * d * 0.4,
          w * (0.22 + 0.2 * rnd()),
          d * (0.22 + 0.2 * rnd()),
          h,
          h + 3 + 4 * rnd(),
          seed,
          0,
        );
    }
  };
  for (let bz = Math.floor(REACH.back / pitch); bz * pitch < REACH.front; bz++)
    for (let bx = Math.floor(-REACH.x / pitch); bx * pitch < REACH.x; bx++) {
      const x0 = (bx + 0.5) * pitch - block / 2,
        z0 = bz * pitch,
        far = z0 < -1700 || Math.abs(x0) > 1250;
      if (rnd() < 0.035) continue; // 空出来的广场
      if (rnd() < Math.min(Math.max((Math.hypot(x0, Math.max(z0, 0)) - 1150) / 1100, 0), 0.9))
        continue; // 城边越来越稀
      const cols = far ? 2 : 2 + Math.floor(rnd() * 2.3),
        rows = far ? 2 : 2 + Math.floor(rnd() * 2.3);
      for (let i = 0; i < cols; i++)
        for (let j = 0; j < rows; j++) {
          const w = block / cols,
            d = block / rows,
            x = x0 + (i + 0.5) * w,
            z = z0 + (j + 0.5) * d,
            gap = 2 + 5 * rnd();
          if (z > -45 && Math.abs(x) < 50) continue; // 大街
          tower(x, z, w - gap, d - gap);
        }
    }
  // 广告牌自己：牌子和两条腿
  put(0, -0.55, 12.6, 0.9, BOARD.y - 10.85, BOARD.y + 10.85, 0.5, 2);
  put(-3.6, -0.6, 0.7, 0.7, 0, BOARD.y - 10, 0.5, 2);
  put(3.6, -0.6, 0.7, 0.7, 0, BOARD.y - 10, 0.5, 2);
  list.sort((p, q) => q[1] - p[1]); // 从近到远，被挡住的不用算
  const plan = new Float32Array(list.length * 4),
    rise = new Float32Array(list.length * 4);
  list.forEach((each, i) => {
    plan.set(each.slice(0, 4), i * 4);
    rise.set(each.slice(4), i * 4);
  });
  return { count: list.length, plan, rise };
}
