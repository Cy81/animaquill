// 镜头：先斜着看花，再升到上面看字，跟着拍子往里顶。看着哪、多远、多高、焦距、对焦和光圈，都是时刻的函数。
import { BEAT, hit } from "../../code/beat.js";
import { ease, lerp, quake, seg, smooth, spring } from "../../code/motion.js";
import { HEIGHT, WIDTH } from "../../code/things.js";

/** 镜头正中落在画面的这一点。液面上的坐标也从这里量：x 往右，y 往画面上方。 */
export const CENTER = [540, 860];
/** 看得见的最近和最远。 */
export const CLIP = [12, 9000];
/** 一度是多少弧度。 */
const RAD = Math.PI / 180;

/** 叉乘：和两个方向都垂直的方向。 */
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
/** 点乘。 */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** 两个互相垂直的方向在它们的平面里转一个角。 */
const spin = (a, b, r) => [
  a.map((v, i) => v * Math.cos(r) + b[i] * Math.sin(r)),
  b.map((v, i) => v * Math.cos(r) - a[i] * Math.sin(r)),
];

/** 第几拍上，镜头往里顶多少。 */
const PUSH = { 2: 0.12, 3: 0.09, 4: 0.03, 5: 0.02, 6: 0.02, 7: 0.02 };

/** 液面上的一点落在画面的哪里。 */
export function onScreen(matrix, [x, y, z]) {
  const [right, up, , far] = [0, 1, 2, 3].map(
    (row) => matrix[row] * x + matrix[4 + row] * y + matrix[8 + row] * z + matrix[12 + row],
  );
  return [((right / far + 1) * WIDTH) / 2, ((1 - up / far) * HEIGHT) / 2];
}

/** 这一刻的镜头。 */
export function camera(t) {
  // 0：斜着看花。1：升到上面看字。重拍（0.75）时已经到了
  const up = seg(t, 0.56, 0.762, ease.inOutCubic),
    dive = seg(t, 2.2, 3.05, ease.inOutQuad),
    after = Math.max(t - 0.75, 0);
  let bump = 0;
  for (const [n, k] of Object.entries(PUSH))
    bump += k * hit(t, n * BEAT, 8) * smooth((t - n * BEAT) / 0.03);
  // 第二级：1.125 猛地推近，字块从约 700 宽冲到约 880，再落在 850 上下，以后一直慢慢往里走
  const step = 0.19 * spring(t - 3 * BEAT + 0.012, { freq: 4, damping: 0.62 });
  const wordScale =
    0.79 *
    (1 + step) *
    (1 + 0.03 * Math.min(after, 3 * BEAT - 0.75)) *
    (1 + 0.012 * Math.max(t - 3 * BEAT, 0));
  // 最强的一拍（1.5）上镜头猛地压低一点，看见刺有多高，再慢慢抬回去
  const lift = lerp(
    lerp(29 + 9 * t, 75 - 11 * seg(t, 0.75, 2.2, ease.inOutQuad), up) -
      11 * (t > 1.485 ? (1 - Math.exp(-(t - 1.485) * 26)) * Math.exp(-(t - 1.485) * 1.2) : 0),
    87,
    seg(t, 2.1, 2.9, ease.inOutCubic),
  );
  const turn = lerp(-24 + 40 * t, -1.6 + 1.8 * after, up) + 2 * dive;
  const side =
    up *
    lerp(
      -12 + 3 * (t - 0.7) + 14 * smooth((t - 1.2) / 1.05),
      2,
      seg(t, 2.35, 3.05, ease.inOutQuad),
    );
  const roll = lerp(-3, 0, up) - 2 * dive;
  const lens = Math.exp(
    lerp(Math.log(1900), Math.log(3000), up) +
      (Math.log(1900) - Math.log(3000)) * seg(t, 2.15, 3.05, ease.inOutQuad),
  );
  const scale = Math.exp(lerp(Math.log(1.3 + 0.35 * t), Math.log(wordScale), up)) * (1 + bump);
  const away = lens / scale,
    shake = quake(t, 0.75, { amount: 9, freq: 20, decay: 9 }),
    jolt = quake(t, 1.5, { amount: 6, freq: 20, decay: 10, seed: 8 });
  // 推近以后往左让一点，免得右边的字贴着画面的边
  const aside = 30 * seg(t, 1.115, 1.2, ease.outCubic) * (1 - seg(t, 1.5, 1.95, ease.inOutQuad));
  const at = [
    lerp(0, -8 + 22 * seg(t, 0.9, 1.7, ease.inOutQuad), up) + aside - (shake[0] + jolt[0]) / scale,
    lerp(70, -34, up) - (shake[1] + jolt[1]) / scale,
    lerp(120, 10, up),
  ];
  const a = turn * RAD,
    e = lift * RAD;
  let back = [Math.sin(a) * Math.cos(e), -Math.cos(a) * Math.cos(e), Math.sin(e)],
    right = [Math.cos(a), Math.sin(a), 0],
    top = cross(back, right);
  [back, right] = spin(back, right, side * RAD);
  [right, top] = spin(right, top, roll * RAD);
  const eye = at.map((v, i) => v + back[i] * away);
  const [near, far] = CLIP,
    sx = lens / (WIDTH / 2),
    sy = lens / (HEIGHT / 2),
    shift = 1 - CENTER[1] / (HEIGHT / 2);
  // 投影乘视图，按列放
  const rows = [
    right.map((v) => v * sx),
    top.map((v, i) => v * sy - back[i] * shift),
    back.map((v) => (-(far + near) / (far - near)) * v),
    back.map((v) => -v),
  ];
  const add = [
    -dot(right, eye) * sx,
    -dot(top, eye) * sy + dot(back, eye) * shift,
    ((far + near) / (far - near)) * dot(back, eye) - (2 * far * near) / (far - near),
    dot(back, eye),
  ];
  const matrix = new Float32Array(16);
  for (let row = 0; row < 4; row++) {
    for (let c = 0; c < 3; c++) matrix[c * 4 + row] = rows[row][c];
    matrix[12 + row] = add[row];
  }
  return {
    matrix,
    eye,
    right,
    top,
    back,
    away,
    at,
    lens,
    up,
    focus: lerp(away * 0.95, away * 0.99, up),
    open: lerp(34, 5, up) - 3.8 * dive,
  };
}
