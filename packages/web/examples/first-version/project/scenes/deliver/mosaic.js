// 标怎么切成一格一格的画面：一张有向距离场（卡片照它裁边），和一张网格。单位都是标的 24 × 24 格子。
import { LOGO_SHAPE } from "../../code/logo.js";
import { random } from "../../code/motion.js";

/** 距离场一格多少像素，四周多留几格（咬合时的光圈要往外扩）。 */
const DOTS = 20;
const PAD = 8;
/** 距离场多少像素见方，四周留几格，一共几格。 */
export const FIELD = { size: (24 + PAD * 2) * DOTS, pad: PAD, span: 24 + PAD * 2 };
/** 一条胶片多宽（标的格子），每条错开多少的随机数种子。 */
const STRIP = 1.62;
const SEED = 4;

/** n × n 的图上每一点离最近的一个 on 有多远，给回平方。一行一行、一列一列地算（抛物线包络），是精确的。 */
function distance(on, n) {
  const FAR = 1e9,
    f = new Float64Array(n),
    v = new Int32Array(n),
    z = new Float64Array(n + 1),
    out = Float64Array.from(on, (yes) => (yes ? 0 : FAR));
  const line = (o, step) => {
    for (let i = 0; i < n; i++) f[i] = out[o + i * step];
    let k = 0;
    v[0] = 0;
    z[0] = -FAR;
    z[1] = FAR;
    for (let q = 1; q < n; q++) {
      const cross = () => (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]);
      let s = cross();
      while (s <= z[k]) {
        k--;
        s = cross();
      }
      v[++k] = q;
      z[k] = s;
      z[k + 1] = FAR;
    }
    k = 0;
    for (let q = 0; q < n; q++) {
      while (z[k + 1] < q) k++;
      out[o + q * step] = (q - v[k]) ** 2 + f[v[k]];
    }
  };
  for (let x = 0; x < n; x++) line(x, n);
  for (let y = 0; y < n; y++) line(y * n, 1);
  return out;
}

/** 标的有向距离场：每一点离标的边多远，正数在标里面。 */
export function markField() {
  const n = FIELD.size,
    canvas = new OffscreenCanvas(n, n),
    g = canvas.getContext("2d", { willReadFrequently: true });
  g.setTransform(DOTS, 0, 0, DOTS, PAD * DOTS, PAD * DOTS);
  g.fill(LOGO_SHAPE);
  const rgba = g.getImageData(0, 0, n, n).data,
    ink = new Float32Array(n * n);
  for (let i = 0; i < ink.length; i++) ink[i] = rgba[i * 4 + 3] / 255;
  const out = distance(
      ink.map((v) => v > 0.5),
      n,
    ),
    into = distance(
      ink.map((v) => v <= 0.5),
      n,
    ),
    field = new Float32Array(n * n);
  for (let i = 0; i < field.length; i++)
    field[i] =
      (ink[i] > 0.02 && ink[i] < 0.98 ? ink[i] - 0.5 : Math.sqrt(into[i]) - Math.sqrt(out[i])) /
      DOTS;
  return field;
}

/** 把标切成竖着一条一条的胶片，每条错开一点；只留和标沾边的格子，只蹭到一点点的不要。x、y 是格子的正中。 */
export function cutMark(field) {
  const w = STRIP,
    h = (w * 128) / 72,
    rand = random(SEED),
    list = [],
    n = FIELD.size;
  for (let left = 2.3; left < 23.6; left += w) {
    for (let top = 0.6 - rand() * h; top < 22.6; top += h) {
      let hits = 0;
      for (let j = 0; j < 8; j++)
        for (let i = 0; i < 5; i++) {
          const px = Math.floor((left + ((i + 0.5) / 5) * w + PAD) * DOTS),
            py = Math.floor((top + ((j + 0.5) / 8) * h + PAD) * DOTS);
          const d = px < 0 || py < 0 || px >= n || py >= n ? -1 : field[py * n + px];
          if (d > 0) hits++;
        }
      if (hits > 3) list.push({ x: left + w / 2, y: top + h / 2, w, h });
    }
  }
  return list;
}
