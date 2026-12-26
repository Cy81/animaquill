// 手表、篮球、镜头、披萨、月亮、开关、车轮这七个世界共用的小工具：底图、摆放、渐变、影子、噪声，还有一个世界分成哪几层。
// 费时的东西（木纹、皮革、面团、云雾）只画一次，留成底图，每一帧只摆位置、转、打光。
// 光是钉在世界里的，转的只是圆上的纹路：这样看着才是一个真东西在转。
import { clamp, lerp, random } from "../../code/motion.js";

/** 一整圈的弧度。 */
export const TAU = Math.PI * 2;
/** 底图里圆的半径：都按这个画，用时再缩放到圆现在的大小。 */
export const RADIUS = 250;
/** 画面的宽和高。 */
export const WIDTH = 1080;
const HEIGHT = 1920;
/** 圆心在画面上的位置。 */
export const CENTER_X = 540;
const CENTER_Y = 860;
/** 背景四边多画这么多，镜头晃的时候不露边。 */
const MARGIN = 60;
/** 背景的左、上、宽、高，原点是圆心。 */
export const LEFT = -CENTER_X - MARGIN;
export const TOP = -CENTER_Y - MARGIN;
export const BACK_WIDTH = WIDTH + 2 * MARGIN;
export const BACK_HEIGHT = HEIGHT + 2 * MARGIN;

/** 画好的底图，按名字留着。 */
const kept = new Map();
/** 一张画好就不再变的底图：第一次用时画，以后直接拿。用 CPU 画（willReadFrequently）：没有显卡的机器上快十倍，有显卡时也只传一次。 */
export function keep(key, w, h, paint) {
  let c = kept.get(key);
  if (!c) {
    c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    paint(c.getContext("2d", { willReadFrequently: true }), c);
    kept.set(key, c);
  }
  return c;
}
/** 整屏的背景，原点在圆心。 */
export const scenery = (key, paint) =>
  keep(key, BACK_WIDTH, BACK_HEIGHT, (c) => {
    c.translate(-LEFT, -TOP);
    paint(c);
  });
/** 只有一块地方有东西的层：x0 到 x1、y0 到 y1，省得每帧贴一整屏透明。 */
export const piece = (key, x0, y0, x1, y1, paint) => {
  const img = keep(key, x1 - x0, y1 - y0, (c) => {
    c.translate(-x0, -y0);
    paint(c);
  });
  img.left = x0;
  img.top = y0;
  return img;
};
/** 横着铺满、只有 y0 到 y1 一截的层。 */
export const band = (key, y0, y1, paint) => piece(key, LEFT, y0, LEFT + BACK_WIDTH, y1, paint);
/** 零件的底图比实际大多少倍画：转起来不糊。 */
const DENSE = 1.2;
/** 一个以自己中心为原点的零件，half 是半边长。 */
export const part = (key, half, paint) =>
  keep(key, Math.ceil(half * 2 * DENSE), Math.ceil(half * 2 * DENSE), (c) => {
    c.translate(half * DENSE, half * DENSE);
    c.scale(DENSE, DENSE);
    paint(c);
  });

/** 贴一层背景：绕着圆心放大 zoom，再挪 dx、dy。 */
export function lay(c, img, zoom = 1, dx = 0, dy = 0) {
  c.save();
  c.scale(zoom, zoom);
  c.drawImage(img, (img.left ?? LEFT) + dx, (img.top ?? TOP) + dy);
  c.restore();
}
/** 贴一个零件：中心放在 x、y，放大 k，转 angle。 */
export function put(c, img, x = 0, y = 0, k = 1, angle = 0, alpha = 1) {
  const n = img.width / DENSE;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(k, k);
  c.globalAlpha *= alpha;
  c.drawImage(img, -n / 2, -n / 2, n, n);
  c.restore();
}
/** 世界往前冲：和主场景的镜头同一个方向，一进来就快，马上慢下来。近的东西给大一点的 amount，就有了视差。 */
export const push = (p, amount = 0.08) => 1.004 + amount * (1 - Math.exp(-5 * p));
/**
 * 一个世界，分三层：back 是背景，ball 是正中的圆和跟着它的一切（影子、光、贴在它上面的东西），front 是挡在圆前面的，没有就不写。
 * 每一层都是 (c, s, k)：原点在圆心，s 是这一刻的情形（main.js 的 drawWorld 里写着），k 是圆现在的大小。warm 是要先备好的底图。
 * 圆被人挪开时（s.moved），画在背景里的那份光要跟着圆走，不能留在原地；没挪的时候走最省的画法。
 */
export const world = (warm, { back, ball, front }) => {
  /** 一层自己存好、还原画布的状态：前后插进别的画法也不会乱。 */
  const layer = (paint) => (ctx, s) => {
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.filter = "none";
    ctx.shadowColor = "transparent";
    ctx.translate(s.cx, s.cy);
    paint(ctx, s, s.r / RADIUS);
    ctx.restore();
  };
  return { warm, back: layer(back), ball: layer(ball), front: front && layer(front) };
};

/** 给渐变加上一串颜色：[[位置, 颜色], …]。 */
const stops = (g, list) => {
  for (const [at, color] of list) g.addColorStop(at, color);
  return g;
};
/** 从里往外的渐变；光心不在正中时，用 x0、y0 说在哪儿。 */
export const radial = (c, x, y, r0, r1, list, x0 = x, y0 = y) =>
  stops(c.createRadialGradient(x0, y0, r0, x, y, r1), list);
/** 从一点到另一点的渐变。 */
export const linear = (c, x0, y0, x1, y1, list) =>
  stops(c.createLinearGradient(x0, y0, x1, y1), list);
/** 绕着一点转一圈的渐变，从 angle 开始。 */
export const conic = (c, angle, x, y, list) => stops(c.createConicGradient(angle, x, y), list);
/** 一个圆的路径。 */
export const disc = (c, x, y, r) => {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
};
/** 一个圆环的路径，外半径 r1、内半径 r0。 */
export const ring = (c, r1, r0, x = 0, y = 0) => {
  c.beginPath();
  c.arc(x, y, r1, 0, TAU);
  c.moveTo(x + r0, y);
  c.arc(x, y, r0, 0, TAU, true);
};
/** 整个背景铺一种颜色或渐变。 */
export const fillAll = (c, paint) => {
  c.fillStyle = paint;
  c.fillRect(LEFT, TOP, BACK_WIDTH, BACK_HEIGHT);
};
/** 两头渐隐的一段弧，跟着转。 */
export function arcFade(c, r, from, long, width, color, alpha) {
  c.beginPath();
  c.arc(0, 0, r, from, from + long);
  c.lineWidth = width;
  c.lineCap = "butt";
  const e = long / TAU;
  c.strokeStyle = conic(c, from, 0, 0, [
    [0, `rgba(${color},0)`],
    [e * 0.6, `rgba(${color},${alpha})`],
    [e, `rgba(${color},0)`],
    [1, `rgba(${color},0)`],
  ]);
  c.stroke();
}
/** 软软的一团影子或光。 */
export function blob(c, x, y, rx, ry, color, alpha = 1, core = 0) {
  c.save();
  c.translate(x, y);
  c.scale(1, ry / rx);
  c.globalAlpha *= alpha;
  c.fillStyle = radial(c, 0, 0, 0, rx, [
    [0, `rgba(${color},1)`],
    [core, `rgba(${color},1)`],
    [core + (1 - core) * 0.35, `rgba(${color},.55)`],
    [core + (1 - core) * 0.7, `rgba(${color},.14)`],
    [1, `rgba(${color},0)`],
  ]);
  c.fillRect(-rx, -rx, rx * 2, rx * 2);
  c.restore();
}
/** 圆的影子：边缘软，中间实。 */
export function discShadow(c, x, y, r, soft, color, alpha) {
  const inner = Math.max(r - soft, 0) / (r + soft),
    mid = r / (r + soft);
  c.fillStyle = radial(c, x, y, 0, r + soft, [
    [0, `rgba(${color},${alpha})`],
    [inner, `rgba(${color},${alpha})`],
    [lerp(inner, mid, 0.6), `rgba(${color},${alpha * 0.72})`],
    [mid, `rgba(${color},${alpha * 0.42})`],
    [lerp(mid, 1, 0.5), `rgba(${color},${alpha * 0.12})`],
    [1, `rgba(${color},0)`],
  ]);
  c.fillRect(x - r - soft, y - r - soft, (r + soft) * 2, (r + soft) * 2);
}
/** 颗粒：一小块灰噪点铺满，叠上去。背景不会像塑料。 */
export function grain(c, alpha, mode = "overlay", seed = 5) {
  const tile = keep(`grain${seed}`, 256, 256, (g) => {
    const img = g.createImageData(256, 256),
      rnd = random(seed);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 128 + (rnd() + rnd() - 1) * 127;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  });
  c.save();
  c.globalAlpha = alpha;
  c.globalCompositeOperation = mode;
  fillAll(c, c.createPattern(tile, "repeat"));
  c.restore();
}
/** 64 × 64 格固定的随机数，0 到 1。 */
export const lattice = (() => {
  const rnd = random(404);
  return Float32Array.from({ length: 4096 }, rnd);
})();
/** 云、月海用的噪声：几层平滑的随机叠起来，0 到 1，中间多。 */
export function fbm(x, y, octaves = 5) {
  let sum = 0,
    amp = 0.5,
    all = 0;
  for (let o = 0; o < octaves; o++) {
    const i = Math.floor(x),
      j = Math.floor(y),
      u = x - i,
      v = y - j,
      a = u * u * (3 - 2 * u),
      b = v * v * (3 - 2 * v),
      at = (p, q) => lattice[(p & 63) + (q & 63) * 64];
    sum += amp * lerp(lerp(at(i, j), at(i + 1, j), a), lerp(at(i, j + 1), at(i + 1, j + 1), a), b);
    all += amp;
    amp *= 0.5;
    x = x * 2.03 + 17.3;
    y = y * 2.03 + 9.7;
  }
  return sum / all;
}
/** 一张按像素算的小图：color(x, y) 给回 [r, g, b, a]，都是 0 到 255。 */
export function plot(w, h, color) {
  const img = new ImageData(w, h),
    out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) img.data.set(color(i, j), (j * w + i) * 4);
  out.getContext("2d").putImageData(img, 0, 0);
  return out;
}
/** v 从 a 走到 b 时，从 0 平滑地变到 1；a 比 b 大就反过来。 */
export const step = (a, b, v) => {
  const x = clamp((v - a) / (b - a));
  return x * x * (3 - 2 * x);
};
/** 四周压暗。 */
export const vignette = (c, color, alpha, inner = 520) =>
  fillAll(
    c,
    radial(c, 0, 60, inner, 1330, [
      [0, `rgba(${color},0)`],
      [0.5, `rgba(${color},${alpha * 0.4})`],
      [1, `rgba(${color},${alpha})`],
    ]),
  );
