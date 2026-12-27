// 同一条龙，少画一些面：鳞、横甲、背鬃、眼珠都是一格一格的网，隔几条线取一条，形状和颜色还是原来那些点。
// 主角用第 0 档（看不出差别的那些才省），贴在片子上的替身用第 1 档。
import * as THREE from "three";

/** 按一件有多少个点认出它是谁。rows、cols 是网的格数，keep 是两档各留哪些线，sheets 是这样的网有几张，flip 是面朝另一边。 */
const every = (n, step) => Array.from({ length: n / step + 1 }, (_, i) => i * step);
const KINDS = {
  90: {
    cols: 8,
    keep: [
      [every(9, 1), every(8, 2)],
      [every(9, 1), every(8, 2)],
    ],
  },
  147: {
    cols: 20,
    keep: [
      [every(6, 1), every(20, 2)],
      [every(6, 2), every(20, 4)],
    ],
  },
  429: {
    cols: 10,
    sheets: 3,
    flip: true,
    keep: [
      [every(12, 1), every(10, 1)],
      [every(12, 1), every(10, 1)],
    ],
  },
  12513: {
    cols: 128,
    keep: [
      [every(96, 2), every(128, 2)],
      [every(96, 4), every(128, 4)],
    ],
  },
};

const indices = new Map(),
  made = new WeakMap(), // 原来的 → 两档
  source = new WeakMap(); // 省过的 → 原来的

function indexOf(count, level) {
  const key = `${count} ${level}`;
  if (!indices.has(key)) {
    const { cols, sheets = 1, flip = false, keep } = KINDS[count],
      [rows, lines] = keep[level],
      list = [];
    for (let sheet = 0; sheet < sheets; sheet++)
      for (let i = 1; i < rows.length; i++)
        for (let j = 1; j < lines.length; j++) {
          const at = (sheet * count) / sheets,
            a = at + rows[i - 1] * (cols + 1) + lines[j - 1],
            b = at + rows[i - 1] * (cols + 1) + lines[j],
            c = at + rows[i] * (cols + 1) + lines[j - 1],
            d = at + rows[i] * (cols + 1) + lines[j];
          if (flip) list.push(a, b, c, b, d, c);
          else list.push(a, c, b, b, c, d);
        }
    indices.set(key, new THREE.BufferAttribute(new Uint16Array(list), 1));
  }
  return indices.get(key);
}

/** 这几个网格都换成第 level 档，不写就换回原来的。龙每摆一次姿势以后叫一次：它的头大小变了，网格会换新的。 */
export function lighten(meshes, level) {
  for (const mesh of meshes) {
    const full = source.get(mesh.geometry) ?? mesh.geometry,
      count = full.attributes.position.count;
    if (!KINDS[count]) continue;
    if (level === undefined) {
      mesh.geometry = full;
      continue;
    }
    if (!made.has(full)) made.set(full, []);
    const levels = made.get(full);
    if (!levels[level]) {
      const g = full.isInstancedBufferGeometry
        ? new THREE.InstancedBufferGeometry()
        : new THREE.BufferGeometry();
      for (const [name, each] of Object.entries(full.attributes)) g.setAttribute(name, each);
      if (full.isInstancedBufferGeometry) g.instanceCount = full.instanceCount;
      g.setIndex(indexOf(count, level));
      source.set(g, full);
      levels[level] = g;
    }
    mesh.geometry = levels[level];
  }
}
