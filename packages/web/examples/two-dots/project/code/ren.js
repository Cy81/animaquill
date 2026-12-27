// 主角：“人”字。静止时就是文字工具打出来的那个黑体“人”，一笔不差；活了以后，撇和捺是两条腿，撇的上半截是脑袋。
// 用法：
//   const ren = createRen(); stage.append(ren.el);
//   ren.set({ x, y, h, pose: run(t * 2.5), look: [1, 0], blink: 0 });
// x、y 是脚下那一点（两脚中间的地面），h 是“人”字的高（像素）。姿势（pose）都是函数，给它走到第几步，还你一个姿势；mix 把两个姿势揉在一起。
import { clamp, lerp, smooth } from "./motion.js";

// 经一层函数拿路径：直接 new 的话，lint 会把 canvas 的 fill 当成数组的
const path2d = (d) => new Path2D(d);

/* ---------- 字：从思源黑体最粗的“人”里抄来的两笔，单位是千分之一个字 ---------- */
const HIP_X = 487,
  GROUND = -94; // 字的最下沿，当作地面
const quads = (from, list) => {
  const all = [];
  let [x, y] = from;
  for (const [cx, cy, tx, ty] of list) {
    all.push([x, y, cx, cy, tx, ty]);
    [x, y] = [tx, ty];
  }
  return all;
};
const N = 28; // 每条边取多少个点
/** 沿着几段二次曲线等距取 N + 1 个点，换到“脚下是原点、向上为正”的坐标。 */
const walkEdge = (list) => {
  const fine = [];
  for (const [x0, y0, cx, cy, x1, y1] of list)
    for (let i = fine.length ? 1 : 0; i <= 24; i++) {
      const u = i / 24,
        v = 1 - u;
      fine.push([
        v * v * x0 + 2 * v * u * cx + u * u * x1 - HIP_X,
        v * v * y0 + 2 * v * u * cy + u * u * y1 - GROUND,
      ]);
    }
  const far = [0];
  for (let i = 1; i < fine.length; i++)
    far.push(far[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const out = [];
  for (let k = 0, i = 0; k <= N; k++) {
    const want = (far.at(-1) * k) / N;
    while (i < far.length - 2 && far[i + 1] < want) i++;
    const u = clamp((want - far[i]) / (far[i + 1] - far[i] || 1));
    out.push([lerp(fine[i][0], fine[i + 1][0], u), lerp(fine[i][1], fine[i + 1][1], u)]);
  }
  return out;
};
// 每一笔两条边，都从上往下走：a 是朝左的边，b 是朝右的边
const PIE = {
  a: walkEdge(
    quads(
      [401, 855],
      [
        [400, 810, 398, 747],
        [397, 684, 389, 610],
        [381, 535, 360, 456],
        [338, 377, 296, 299],
        [255, 221, 188, 151],
        [121, 81, 20, 25],
      ],
    ),
  ),
  b: walkEdge(
    quads(
      [569, 855],
      [
        [567, 799, 563, 726],
        [559, 652, 547, 567],
        [535, 482, 508, 393],
        [482, 304, 436, 216],
        [389, 129, 318, 50],
        [246, -30, 142, -94],
      ],
    ),
  ),
};
const NA = {
  a: walkEdge(
    quads(
      [416, 718],
      [
        [420, 691, 427, 636],
        [434, 580, 450, 506],
        [466, 433, 496, 350],
        [526, 268, 576, 186],
        [625, 105, 700, 34],
        [774, -37, 878, -87],
      ],
    ),
  ),
  b: walkEdge(
    quads(
      [557, 734],
      [
        [559, 713, 564, 666],
        [569, 618, 584, 554],
        [598, 491, 626, 420],
        [654, 348, 700, 278],
        [747, 207, 817, 145],
        [887, 83, 985, 39],
      ],
    ),
  ),
};
export const REN_TALL = 855 - GROUND; // 字高

/* ---------- 骨架 ---------- */
const LEG = 770; // 一条腿伸直多长
const THICK = 80; // 半粗
const v = (x, y) => [x, y];
/**
 * 站着的样子。hip 胯，top 头顶，fl、fr 两只脚（脚底中间），bend 膝盖往哪边拱（1 右、-1 左、0 照字的样子往外），
 * arms 有没有手（0 到 1，那一横），hl、hr 两只手，glyph 是 1 时就是那个字。flat 脚底贴地的程度。far 是侧着身时，远的那条腿（捺）暗多少。
 */
export const STAND = Object.freeze({
  hip: v(0, 660),
  top: v(0, 940),
  fl: v(-330, 0),
  fr: v(330, 0),
  bl: 0.5,
  br: -0.8,
  flatl: 1,
  flatr: 1,
  arms: 0,
  hl: v(-430, 610),
  hr: v(430, 610),
  glyph: 0,
  fat: 1,
  far: 0,
});
/** 打出来的那个字，一动不动。 */
export const GLYPH = Object.freeze({ ...STAND, glyph: 1 });

/** 两个姿势揉在一起，k 是 0 到 1。 */
export function mix(a, b, k) {
  const out = {};
  for (const key of Object.keys(STAND)) {
    const p = a[key] ?? STAND[key],
      q = b[key] ?? STAND[key];
    out[key] = Array.isArray(p) ? [lerp(p[0], q[0], k), lerp(p[1], q[1], k)] : lerp(p, q, k);
  }
  return out;
}

const cubic = (p0, p1, p2, p3, u) => {
  const w = 1 - u,
    a = w * w * w,
    b = 3 * w * w * u,
    c = 3 * w * u * u,
    d = u * u * u;
  return [
    a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0],
    a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1],
  ];
};
/** 从胯到脚的一条中线：腿太短就拱起来，往 side 那边。 */
function legLine(hip, foot, side, long = LEG) {
  const dx = foot[0] - hip[0],
    dy = foot[1] - hip[1],
    far = Math.max(1, Math.hypot(dx, dy)),
    spare = Math.sqrt(Math.max(0, long * long - far * far)) * 0.62,
    nx = -dy / far,
    ny = dx / far, // 往“右手边”拱
    k = side * spare;
  const p1 = [hip[0] + dx * 0.22 + nx * k, hip[1] + dy * 0.36 + ny * k],
    p2 = [hip[0] + dx * 0.72 + nx * k * 0.92, hip[1] + dy * 0.68 + ny * k * 0.92];
  const line = [];
  for (let i = 0; i <= N; i++) line.push(cubic(hip, p1, p2, foot, i / N));
  return line;
}
/** 中线两边各让出半粗，成两条边。flat 时末端切平，贴着地。 */
function edges(line, half, flat) {
  const a = [],
    b = [],
    last = line.length - 1;
  for (let i = 0; i <= last; i++) {
    const p = line[Math.max(0, i - 1)],
      q = line[Math.min(last, i + 1)],
      far = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1,
      tx = (q[0] - p[0]) / far,
      ty = (q[1] - p[1]) / far,
      w = half(i / last);
    // 往下走时，画面里朝左的一边是 a
    a.push([line[i][0] + ty * w, line[i][1] - tx * w]);
    b.push([line[i][0] - ty * w, line[i][1] + tx * w]);
    if (i === last && flat > 0 && ty < -0.3) {
      // 两条边各自沿着腿的方向伸或缩到地面上
      const ground = line[last][1];
      for (const side of [a, b]) {
        const e = side[last],
          go = clamp((e[1] - ground) / -ty, -w * 1.5, w * 1.5) * flat * smooth((-ty - 0.3) / 0.3);
        side[last] = [e[0] + tx * go, e[1] + ty * go];
        // 缩回来的那条边，前面几个点也在地下的话一起收上来，不然会露出一根刺
        const k = flat * smooth((-ty - 0.3) / 0.3);
        for (let j = last - 1; j > last - 10 && side[j][1] < side[last][1]; j--)
          side[j] = [lerp(side[j][0], side[last][0], k), lerp(side[j][1], side[last][1], k)];
      }
    }
  }
  return { a, b };
}
const blend = (one, two, k) =>
  k <= 0
    ? one
    : k >= 1
      ? two
      : one.map((p, i) => [lerp(p[0], two[i][0], k), lerp(p[1], two[i][1], k)]);
const outline = ({ a, b }) => [...a, ...b.toReversed()];

/** 一个姿势画成几块轮廓：pie（撇，带脑袋）、na（捺）、arms（那一横），各是一圈点；head 是脑袋在哪、朝哪。 */
export function shape(pose) {
  const p = { ...STAND, ...pose },
    g = clamp(p.glyph),
    fat = p.fat;
  const spine = [];
  // 撇：头顶到胯是脊背，再接左腿，按长短分点，一条线下来
  const up = Math.hypot(p.top[0] - p.hip[0], p.top[1] - p.hip[1]),
    leg = legLine(p.hip, p.fl, p.bl);
  const cut = Math.max(3, Math.round((N * up) / (up + LEG)));
  for (let i = 0; i < cut; i++)
    spine.push([lerp(p.top[0], p.hip[0], i / cut), lerp(p.top[1], p.hip[1], i / cut)]);
  for (let i = cut; i <= N; i++) {
    const u = ((i - cut) / (N - cut)) * N,
      k = Math.floor(u),
      q = leg[Math.min(N, k + 1)];
    spine.push([lerp(leg[k][0], q[0], u - k), lerp(leg[k][1], q[1], u - k)]);
  }
  // 弯的地方抹圆
  for (let n = 0; n < 2; n++)
    for (let i = 1; i < spine.length - 1; i++)
      spine[i] = [
        spine[i][0] * 0.5 + (spine[i - 1][0] + spine[i + 1][0]) * 0.25,
        spine[i][1] * 0.5 + (spine[i - 1][1] + spine[i + 1][1]) * 0.25,
      ];
  const pie = edges(spine, (u) => THICK * fat * lerp(1.08, 0.98, u), p.flatl);
  // 捺从胯上面一点长出来，像字里那样；腿往两边张开时，就从胯上长
  const down = clamp(
      (p.hip[1] - p.fr[1]) / Math.max(1, Math.hypot(p.hip[0] - p.fr[0], p.hip[1] - p.fr[1])),
    ),
    lift = 0.16 * smooth((down - 0.55) / 0.35),
    start = [lerp(spine[cut][0], p.top[0], lift), lerp(spine[cut][1], p.top[1], lift)];
  const na = edges(
    legLine(start, p.fr, p.br, LEG + lift * 280),
    (u) => THICK * fat * lerp(lerp(1, 0.82, lift / 0.16), 1, smooth(u * 2)),
    p.flatr,
  );
  const out = {
    pie: outline({ a: blend(pie.a, PIE.a, g), b: blend(pie.b, PIE.b, g) }),
    na: outline({ a: blend(na.a, NA.a, g), b: blend(na.b, NA.b, g) }),
  };
  if (p.arms > 0.01) {
    const chest = [lerp(p.hip[0], p.top[0], -0.02), lerp(p.hip[1], p.top[1], -0.02)],
      line = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N,
        k = Math.abs(u - 0.5) * 2 * p.arms,
        hand = u < 0.5 ? p.hl : p.hr,
        e = k * k * 0.45 + k * 0.55;
      line.push([lerp(chest[0], hand[0], k), lerp(chest[1], hand[1], e)]);
    }
    const bar = edges(line, () => THICK * 0.94 * fat, 0);
    out.arms = outline(bar);
  }
  // 胯上垫一个圆：两条腿张得很开的时候，中间不露折角
  const r = THICK * fat * (1 - g);
  out.joint =
    r > 1
      ? Array.from({ length: 24 }, (_, i) => [
          spine[cut][0] + Math.cos((i / 24) * 6.2832) * r,
          spine[cut][1] + Math.sin((i / 24) * 6.2832) * r,
        ])
      : [];
  const top = blend([p.top], [[-2, REN_TALL]], g)[0],
    hip = blend([p.hip], [[-2, 700]], g)[0],
    far = Math.hypot(top[0] - hip[0], top[1] - hip[1]) || 1;
  out.head = { top, up: [(top[0] - hip[0]) / far, (top[1] - hip[1]) / far], hip };
  return out;
}

/* ---------- 动作：phase 是走了几步的圈数，一圈左右各一步。dir 是 1 往右、-1 往左 ---------- */
const fract = (x) => x - Math.floor(x);
/** 一只脚走一圈：前一段踩在地上往后退，后一段抬起来往前甩。 */
function step(phase, stride, lift, stance) {
  const u = fract(phase);
  if (u < stance) return [lerp(0.5, -0.5, u / stance) * stride, 0];
  const k = (u - stance) / (1 - stance),
    e = smooth(k);
  // 先往后勾起来，再从前面放下
  const back = Math.sin(Math.min(1, k * 1.25) * Math.PI) ** 1.1;
  return [lerp(-0.5, 0.5, e) * stride - Math.sin(k * Math.PI) * stride * 0.1, back * lift];
}
/** 走：一圈两步。 */
export function walk(phase, dir = 1, { stride = 430, lift = 130, lean = 30 } = {}) {
  const l = step(phase, stride, lift, 0.56),
    r = step(phase + 0.5, stride, lift, 0.56),
    bob = Math.cos(phase * Math.PI * 4) * 16;
  const hip = v(dir * 6, 690 - bob * 1.2);
  return {
    ...STAND,
    hip,
    far: 1,
    top: v(hip[0] + dir * lean, hip[1] + 262),
    fl: v(l[0] * dir, l[1]),
    fr: v(r[0] * dir, r[1]),
    bl: dir,
    br: dir,
    flatl: l[1] > 30 ? 0 : 1,
    flatr: r[1] > 30 ? 0 : 1,
    arms: 0,
  };
}
/** 跑：身子往前倾，步子大，中间腾空一下。 */
export function run(phase, dir = 1, { stride = 760, lift = 330, lean = 120, hop = 46 } = {}) {
  const l = step(phase, stride, lift, 0.34),
    r = step(phase + 0.5, stride, lift, 0.34),
    u = fract(phase * 2 + 0.1),
    air = Math.sin(u * Math.PI) ** 1.4;
  const hip = v(dir * 10, 610 + air * hop),
    rise = air * hop;
  return {
    ...STAND,
    far: 1,
    hip,
    top: v(hip[0] + dir * lean, hip[1] + 262 - air * 6),
    fl: v(l[0] * dir - dir * 40, l[1] + rise * 0.55),
    fr: v(r[0] * dir - dir * 40, r[1] + rise * 0.55),
    bl: dir,
    br: dir,
    flatl: l[1] > 20 ? 0 : 1,
    flatr: r[1] > 20 ? 0 : 1,
  };
}
/** 蹲下，k 是蹲多深（0 到 1）。起跳前、落地后都用它。 */
export const crouch = (k = 1, dir = 0) =>
  mix(
    STAND,
    {
      ...STAND,
      hip: v(-dir * 40, 330),
      top: v(dir * 60, 585),
      fl: v(-270, 0),
      fr: v(270, 0),
      bl: -1,
      br: 1,
      fat: 1.1,
    },
    k,
  );
/** 腾空：两腿蜷着或者张开，k 从 0（刚蹬地，腿伸直）到 1（最高处，腿收起来）。 */
export const air = (k = 1, dir = 1) =>
  mix(
    {
      ...STAND,
      hip: v(0, 720),
      top: v(dir * 40, 1010),
      fl: v(-dir * 150, 20),
      fr: v(-dir * 40, -10),
      bl: dir * 0.2,
      br: dir * 0.2,
      flatl: 0,
      flatr: 0,
      fat: 0.92,
    },
    {
      ...STAND,
      hip: v(0, 640),
      top: v(dir * 60, 910),
      fl: v(-330, 300),
      fr: v(300, 330),
      bl: -1,
      br: 1,
      flatl: 0,
      flatr: 0,
    },
    k,
  );
/** 摊在地上：k 是摊得多平。 */
export const splat = (k = 1) =>
  mix(
    STAND,
    {
      ...STAND,
      hip: v(0, 96),
      top: v(0, 330),
      fl: v(-580, 84),
      fr: v(580, 84),
      bl: -0.12,
      br: 0.12,
      flatl: 0,
      flatr: 0,
      fat: 1.08,
    },
    k,
  );
/** 坐着，两腿往前伸。 */
export const sit = (dir = 1) => ({
  ...STAND,
  hip: v(-dir * 120, 95),
  top: v(-dir * 150, 385),
  fl: v(dir * 470, 60),
  fr: v(dir * 520, 60),
  bl: -dir * 0.35,
  br: -dir * 0.2,
  flatl: 0,
  flatr: 0,
});
/** 叉腰站、得意：重心在一条腿上，另一条腿伸出去点地。 */
export const proud = (dir = 1) => ({
  ...STAND,
  hip: v(-dir * 60, 676),
  top: v(-dir * 20, 965),
  fl: dir > 0 ? v(-120, 0) : v(-400, 0),
  fr: dir > 0 ? v(400, 0) : v(120, 0),
  bl: dir > 0 ? -0.1 : -0.2,
  br: dir > 0 ? 0.2 : 0.1,
});

/* ---------- 眼睛 ---------- */
// 在脑袋的坐标里画，u 往旁边，w 往头顶
const ell = (x, y, rx, ry) =>
  `M${(x - rx).toFixed(1)} ${y.toFixed(1)}a${rx.toFixed(1)} ${ry.toFixed(1)} 0 1 0 ${(2 * rx).toFixed(1)} 0a${rx.toFixed(1)} ${ry.toFixed(1)} 0 1 0 ${(-2 * rx).toFixed(1)} 0z`;
const EYES = {
  // 每种都给回一只眼睛的路径（填色）；s 是左右（-1、1）
  plain: (x, y, open) => ell(x, y, 21, Math.max(3.4, 33 * open)),
  wide: (x, y, open) => ell(x, y, 27, Math.max(3.4, 40 * open)),
  small: (x, y, open) => ell(x, y, 14, Math.max(3.4, 19 * open)),
  happy: (x, y) => `M${x - 30} ${y - 10}q30 ${46} 60 0l-9 -7q-21 ${30} -42 0z`,
  shut: (x, y) => `M${x - 28} ${y + 4}q28 -26 56 0l-7 7q-21 -18 -42 0z`,
  angry: (x, y, open, s) =>
    `M${x - 26} ${y + (s < 0 ? 34 : 6) * open}L${x + 26} ${y + (s < 0 ? 6 : 34) * open}Q${x + 28} ${y - 30} ${x} ${y - 31}Q${x - 28} ${y - 30} ${x - 26} ${y + (s < 0 ? 34 : 6) * open}z`,
  sad: (x, y, open, s) =>
    `M${x - 26} ${y + (s < 0 ? 4 : 30) * open}L${x + 26} ${y + (s < 0 ? 30 : 4) * open}Q${x + 28} ${y - 30} ${x} ${y - 31}Q${x - 28} ${y - 30} ${x - 26} ${y + (s < 0 ? 4 : 30) * open}z`,
  dizzy: (x, y) =>
    `M${x - 26} ${y + 18}l8 8l18 -18l18 18l8 -8l-18 -18l18 -18l-8 -8l-18 18l-18 -18l-8 8l18 18z`,
};

const NS = "http://www.w3.org/2000/svg";
const node = (name, attributes = {}) => {
  const el = document.createElementNS(NS, name);
  for (const [k, x] of Object.entries(attributes)) el.setAttribute(k, x);
  return el;
};
/** 一圈点写成路径。 */
export const path = (points) =>
  points.length ? `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z` : "";

/** 一个姿势的整条路径（不带眼睛），画布上用：new Path2D(renPath(pose))。单位是字的千分之一，脚下是原点，y 向上。 */
export function renPath(pose) {
  const s = shape(pose);
  return whole(s);
}
const whole = (s) => path(s.joint) + path(s.pie) + path(s.na) + (s.arms ? path(s.arms) : "");
/** 画布上画一个：ctx 已经是画面的坐标。眼睛用 eye 色，不给就不画。 */
export function paintRen(
  ctx,
  {
    x,
    y,
    h,
    pose = STAND,
    fill = "#f7f7f7",
    eye = "#141414",
    look = [0, 0],
    blink = 0,
    mood = "plain",
    flip = 1,
    rot = 0,
  },
) {
  const s = shape(pose),
    k = h / REN_TALL;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.scale(k * flip, -k);
  ctx.fillStyle = fill;
  for (const part of [s.na, s.joint, s.pie, s.arms ?? []]) {
    ctx.fill(path2d(path(part)));
    if (part === s.na && pose.far > 0) {
      ctx.save();
      ctx.fillStyle = `rgb(0 0 0 / ${0.2 * pose.far})`;
      ctx.fill(path2d(path(part)));
      ctx.restore();
    }
  }
  if (eye) {
    ctx.fillStyle = eye;
    ctx.fill(path2d(eyesPath(s.head, look, blink, mood)));
  }
  ctx.restore();
}

/** 两只眼睛的路径。look 是往哪看（各 -1 到 1），blink 是闭了多少。 */
function eyesPath(head, look, blink, mood) {
  const [ux, uy] = head.up, // 头顶的方向
    [sx, sy] = [uy, -ux], // 往右
    at = (a, b) => [head.top[0] + sx * a - ux * b, head.top[1] + sy * a - uy * b];
  const open = 1 - clamp(blink),
    make = EYES[mood] ?? EYES.plain;
  let out = "";
  for (const s of [-1, 1]) {
    // 看向一边时，两只眼一起挪过去，靠边的那只窄一点
    const x = s * 37 + look[0] * 24,
      y = 92 - look[1] * 34;
    const local = make(0, 0, open, s);
    const [cx, cy] = at(x, y);
    // 把那只眼睛转到脑袋的方向上：路径都是相对命令和绝对命令混写的，所以用矩阵套在外面更稳，这里直接换算每个数
    out += turn(local, cx, cy, sx, sy, ux, uy, 1 - Math.max(0, s * look[0]) * 0.22);
  }
  return out;
}
/** 把一段小路径（M、L、Q、l、q、a、z）整体旋转平移：局部的 x 朝右、y 朝头顶。 */
function turn(d, cx, cy, sx, sy, ux, uy, squeeze) {
  const X = (x, y) => (x * squeeze * sx + y * ux + cx).toFixed(1),
    Y = (x, y) => (x * squeeze * sy + y * uy + cy).toFixed(1);
  let out = "",
    px = 0,
    py = 0,
    x0 = 0,
    y0 = 0;
  for (const [, c, rest] of d.matchAll(/([MLQlqaz])([^MLQlqaz]*)/g)) {
    const n = (rest.match(/-?\d*\.?\d+/g) ?? []).map(Number);
    if (c === "z") {
      out += "Z";
      [px, py] = [x0, y0];
    } else if (c === "a") {
      for (let i = 0; i < n.length; i += 7) {
        const tx = px + n[i + 5],
          ty = py + n[i + 6];
        out += `A${n[i] * squeeze} ${n[i + 1]} ${((Math.atan2(sy, sx) * 180) / Math.PI).toFixed(2)} ${n[i + 3]} ${n[i + 4]} ${X(tx, ty)} ${Y(tx, ty)}`;
        [px, py] = [tx, ty];
      }
    } else {
      const own = c === c.toLowerCase(),
        size = c.toLowerCase() === "q" ? 4 : 2;
      for (let i = 0; i < n.length; i += size) {
        const at = [];
        for (let j = 0; j < size; j += 2)
          at.push([n[i + j] + (own ? px : 0), n[i + j + 1] + (own ? py : 0)]);
        out += `${c === "M" && i === 0 ? "M" : size === 4 ? "Q" : "L"}${at.map(([x, y]) => `${X(x, y)} ${Y(x, y)}`).join(" ")}`;
        [px, py] = at.at(-1);
        if (c === "M" && i === 0) [x0, y0] = [px, py];
      }
    }
  }
  return out;
}

/** 一个能放进页面的“人”。only 写 "pie" 或 "na" 就只画那一笔（切成两半时用）。 */
export function createRen({ fill = "var(--you)", eye = "#141414", only = "" } = {}) {
  const el = node("svg", { width: 1, height: 1, viewBox: "0 0 1 1" });
  el.style.cssText = "position:absolute;left:0;top:0;overflow:visible;pointer-events:none";
  const all = node("g"),
    body = node("g"),
    na = node("path"),
    dim = node("path", { fill: "#000" }),
    pie = node("path"),
    arms = node("path"),
    eyes = node("path");
  body.append(na, dim, pie, arms);
  all.append(body, eyes);
  el.append(all);
  body.setAttribute("fill", fill);
  eyes.setAttribute("fill", eye);
  if (only === "na") {
    pie.style.display = "none";
    eyes.style.display = "none";
  }
  if (only === "pie") na.style.display = "none";
  const was = {};
  let last = [0, 0, 1080, 1920];
  const put = (target, name, value) => {
    const key =
      name +
      (target === na
        ? 1
        : target === pie
          ? 2
          : target === arms
            ? 3
            : target === eyes
              ? 4
              : target === body
                ? 5
                : target === dim
                  ? 6
                  : 7);
    if (was[key] === value) return;
    was[key] = value;
    target.setAttribute(name, value);
  };
  return {
    el,
    body,
    eyes,
    parts: { pie, na, arms },
    /** 最近一次 set 以后它占的那一块：[左, 上, 右, 下]。 */
    box: () => last,
    /**
     * x、y 脚下的点；h 字高；pose 姿势；rot 转多少度（绕着 pivot，默认是身子中间）；sx、sy 压扁拉长；flip 写 -1 是左右翻；
     * look 往哪看，blink 闭眼，mood 眼神（plain wide small happy shut angry sad dizzy）；fill、eye 颜色；alpha 透明度。
     */
    set({
      x = 540,
      y = 960,
      h = 500,
      pose = STAND,
      rot = 0,
      pivot = 0.5,
      sx = 1,
      sy = 1,
      flip = 1,
      look = [0, 0],
      blink = 0,
      mood = "plain",
      fill: color,
      eye: eyeColor,
      alpha = 1,
      show = true,
    }) {
      el.style.display = show && alpha > 0.002 ? "" : "none";
      if (!show || alpha <= 0.002) return;
      const s = shape(pose),
        k = h / REN_TALL;
      put(na, "d", path(s.na));
      const far = only ? 0 : (pose.far ?? 0);
      put(dim, "d", far > 0.01 ? path(s.na) : "");
      put(dim, "opacity", (0.2 * far).toFixed(3));
      put(pie, "d", (only ? "" : path(s.joint)) + path(s.pie));
      put(arms, "d", s.arms ? path(s.arms) : "");
      if (only !== "na")
        put(
          eyes,
          "d",
          pose.glyph >= 0.999 && mood === "plain" && blink >= 1
            ? ""
            : eyesPath(s.head, look, blink, mood),
        );
      const mid = REN_TALL * pivot * k;
      const angle = (rot * Math.PI) / 180,
        [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      last = [Infinity, Infinity, -Infinity, -Infinity];
      for (const part of [s.pie, s.na, s.arms ?? []])
        for (const [px, py] of part) {
          const a = px * k * sx * flip,
            b = mid - py * k * sy,
            at = [x + a * cos - b * sin, y - mid + a * sin + b * cos];
          for (const i of [0, 1]) {
            last[i] = Math.min(last[i], at[i]);
            last[i + 2] = Math.max(last[i + 2], at[i]);
          }
        }
      put(
        all,
        "transform",
        `translate(${x.toFixed(2)} ${y.toFixed(2)}) translate(0 ${(-mid).toFixed(2)}) rotate(${rot.toFixed(3)}) translate(0 ${mid.toFixed(2)}) scale(${(k * sx * flip).toFixed(5)} ${(-k * sy).toFixed(5)})`,
      );
      if (color) put(body, "fill", color);
      if (eyeColor) put(eyes, "fill", eyeColor);
      eyes.style.display = only === "na" || (blink >= 1 && pose.glyph >= 0.999) ? "none" : "";
      el.style.opacity = alpha === 1 ? "" : String(alpha);
    },
  };
}
