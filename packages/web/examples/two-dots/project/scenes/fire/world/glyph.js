// “火”字烤成一张图，给火、海面的倒影用。开场时算一次。
// 图上的坐标：字高是 1，脚下是 0；横着 -0.75 到 0.75，竖着 -0.1 到 1.9（上面留给火苗）。
// 红：离笔画的边多远（0.5 正好在边上，每 0.2 个字高走完一整档）；绿：火苗从笔画往上够得到多少；蓝：四周的光晕。
import * as THREE from "three";
import { STROKES, strokePoints } from "../../../code/glyphs.js";

/** “火”的四笔。左右两点不用字体里那两块方的，画成火苗：左边的往左上甩，右边的往右上甩，写字时的笔势。 */
export const FIRE = [
  "M56 806Q160 742 240 645Q312 556 315 474Q316 400 283 357Q250 318 194 318Q138 318 108 360Q78 402 87 462Q94 502 120 534Q146 566 140 612Q131 690 56 806Z",
  "M962 838Q846 762 768 664Q692 560 690 478Q688 402 722 358Q754 318 806 318Q866 318 896 362Q924 404 914 464Q907 504 882 536Q856 568 861 618Q870 708 962 838Z",
  ...STROKES["火"].slice(2),
];

const W = 384,
  H = 512,
  UNIT = W / 1.5; // 一个字高是多少格

export function bakeGlyph() {
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H }),
    ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#fff";
  for (const d of FIRE) {
    ctx.beginPath();
    for (const [x, y] of strokePoints(d, 160))
      ctx.lineTo(W / 2 + (x / 949) * UNIT, H - (y / 949 + 0.1) * UNIT);
    ctx.fill();
  }
  const pixels = ctx.getImageData(0, 0, W, H).data,
    on = (x, y) => pixels[((H - 1 - y) * W + x) * 4 + 3] / 255; // 从下往上数的第 y 行
  // 离边多远：里外各扫两遍，一格一格传过去
  const far = (inside) => {
    const d = new Float32Array(W * H).fill(1e4);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const a = inside ? 1 - on(x, y) : on(x, y);
        if (a > 0.02) d[y * W + x] = a > 0.98 ? 0 : 1 - a;
      }
    const near = [
      [-1, 0, 1],
      [0, -1, 1],
      [-1, -1, 1.4142],
      [1, -1, 1.4142],
      [-2, -1, 2.236],
      [-1, -2, 2.236],
      [1, -2, 2.236],
      [2, -1, 2.236],
    ];
    // way 是 1 从左下往右上扫，-1 倒着扫。只有靠边两格要小心别看到图外面去
    const sweep = (way) => {
      const steps = near.map(([dx, dy]) => way * (dy * W + dx)),
        cost = near.map(([, , w]) => w),
        last = W * H - 1;
      for (let n = 0; n <= last; n++) {
        const i = way > 0 ? n : last - n,
          x = i % W,
          y = (i - x) / W;
        let least = d[i];
        if (x > 1 && x < W - 2 && y > 1 && y < H - 2) {
          for (let k = 0; k < 8; k++) {
            const there = Math.fround(d[i + steps[k]] + cost[k]);
            if (there < least) least = there;
          }
        } else
          for (let k = 0; k < 8; k++) {
            const px = x + way * near[k][0],
              py = y + way * near[k][1];
            if (px >= 0 && px < W && py >= 0 && py < H)
              least = Math.min(least, Math.fround(d[i + steps[k]] + cost[k]));
          }
        d[i] = least;
      }
    };
    sweep(1);
    sweep(-1);
    return d;
  };
  const out = far(false),
    inward = far(true);
  // 火苗：从笔画开始一行一行往上走，边走边往中间收、慢慢没劲
  const reach = new Float32Array(W * H),
    fade = 1 / (0.62 * UNIT);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const below = (k) => (y && x + k >= 0 && x + k < W ? reach[(y - 1) * W + x + k] : 0);
      reach[y * W + x] = Math.max(
        on(x, y),
        0.18 * (below(-1) + below(1)) + 0.64 * below(0) - fade,
        0,
      );
    }
  const data = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const signed = (inward[i] - out[i]) / UNIT;
    data[i * 4] = Math.max(0, Math.min(255, (0.5 + signed / 0.2) * 255));
    data[i * 4 + 1] = reach[i] * 255;
    data[i * 4 + 2] = 255 * Math.exp(-Math.max(0, out[i] / UNIT) * 7);
    data[i * 4 + 3] = 255;
  }
  const map = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  Object.assign(map, {
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: true,
    needsUpdate: true,
  });
  return map;
}
