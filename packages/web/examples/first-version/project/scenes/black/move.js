// 花和字是同一池液体，只能一起挪：从花被挪到的地方，滑到字被挪到的地方。这里是合起来的挪法，和着色器要的几种写法。
// 挪法是六个数 [a, b, c, d, e, f]，和画布的 transform() 一个意思。
import { lerp } from "../../code/motion.js";
import { HEIGHT, WIDTH } from "../../code/things.js";
import { CENTER } from "./camera.js";

/** 从一个挪法走到另一个，p 从 0 到 1：大小、角度、正中的位置各走各的，中途不会压扁。 */
export function between(from, to, p) {
  const [one, two] = [from, to].map(([a, b, c, d, e, f]) => ({
    size: Math.hypot(a, b),
    angle: Math.atan2(b, a),
    at: [a * CENTER[0] + c * CENTER[1] + e, b * CENTER[0] + d * CENTER[1] + f],
  }));
  const turn = two.angle - one.angle,
    near = turn - 2 * Math.PI * Math.round(turn / (2 * Math.PI)), // 走近的那一边
    angle = one.angle + near * p,
    size = lerp(one.size, two.size, p),
    [x, y] = one.at.map((v, i) => lerp(v, two.at[i], p)),
    [cos, sin] = [Math.cos(angle) * size, Math.sin(angle) * size];
  return [
    cos,
    sin,
    -sin,
    cos,
    x - cos * CENTER[0] + sin * CENTER[1],
    y - sin * CENTER[0] - cos * CENTER[1],
  ];
}

/** 顶点用：镜头的矩阵（一列一列排）后面再接上这个挪法。 */
export function movedCamera(matrix, [a, b, c, d, e, f]) {
  const [w, h] = [WIDTH / 2, HEIGHT / 2],
    right = (a * w + c * h + e) / w - 1,
    up = 1 - (b * w + d * h + f) / h,
    out = Float32Array.from(matrix);
  for (let i = 0; i < 16; i += 4) {
    const [x, y, far] = [matrix[i], matrix[i + 1], matrix[i + 3]];
    out[i] = a * x - ((c * h) / w) * y + right * far;
    out[i + 1] = ((-b * w) / h) * x + d * y + up * far;
  }
  return out;
}

/** 液面用：画面上的一点（y 从下往上）挪之前在哪里，x、y 各由 x、y、1 乘出来。 */
export function pullBack([a, b, c, d, e, f]) {
  const k = a * d - b * c,
    [na, nb, nc, nd] = [d / k, -b / k, -c / k, a / k],
    [ne, nf] = [-(na * e + nc * f), -(nb * e + nd * f)];
  return {
    uPullX: [na, -nc, nc * HEIGHT + ne],
    uPullY: [-nb, nd, HEIGHT - nd * HEIGHT - nf],
  };
}
