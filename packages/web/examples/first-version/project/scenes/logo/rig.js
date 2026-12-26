// 这一镜的全部曲线：标多大、镜头多远、太阳在哪、什么时候震。只有数，不画东西。
// 镜头永远盯着标的中心：先定标在画面上多大、在哪，再定镜头离它多远；标真正有多大（米）由这两个算出来。
// 距离和大小都在对数里走：拉远是乘法，在对数里匀才是匀。
import { lerp, noise, seg, smooth, smoother, spring } from "../../code/motion.js";

/** 焦距，像素。 */
export const FOCAL = 1700;
/** 海报上一个像素是多少米。 */
export const PIXEL = 0.01;
/** 海报正好铺满画面的距离：17 米。 */
export const NEAR = FOCAL * PIXEL;
/** 广告牌：中心离地多高（米）；纸的左右、上下各比画面大出多少（像素）。 */
export const BOARD = { y: 21, marginX: 78, marginY: 120 };
/** 标题和标比海报原来的位置低这么多：上面让给甲方的气泡。 */
export const DROP = 110;
/** 海报上那个标原来多大，像素。 */
export const SMALL_SIZE = 84;
/** 第一次喊完，标长到多大，像素。 */
export const FIRST_SIZE = 585;
/** 星球半径，米。 */
export const RADIUS = 150e3;
/** 砸下来的六拍。 */
export const HITS = [0.03, 0.75, 1.5, 1.875, 2.25, 2.625];
/** 在城里又顶大一次的那一拍。 */
export const CITY_HIT = 1.125;
/** 两次猛拉的起点：海报拉到城市，城市拉到太空。 */
export const PULLS = [0.652, 1.352];
/** 镜头退到这么远（米），盒子楼化进地上的贴图：再远一栋楼就不到 3 个像素了。 */
export const FADE = [1700, 5200];
/** 太阳在画面上的半径，像素。 */
export const SUN = 88;

/** 从 at 起过了多久，之前是 0。 */
const after = (t, at) => Math.max(t - at, 0);
/** 不过头的弹簧：一下加到最快，再长长地缓下来。speed 越大越猛。 */
const rush = (t, speed) => (t <= 0 ? 0 : 1 - Math.exp(-speed * t) * (1 + speed * t));
/** 砸一下就回来：起得快、没有跳。 */
const kick = (t, at, decay = 9) =>
  t <= at ? 0 : (1 - Math.exp(-(t - at) * 70)) * Math.exp(-(t - at) * decay);

/** 从海报到城市走了多少，0 到 1。 */
const toCity = (t) => rush(t - PULLS[0], 30);
/** 从城市到太空走了多少，0 到 1。 */
const toSpace = (t) => rush(t - PULLS[1], 23);
/** 每次“再大”，镜头被顶得往后坐一下：[拍点, 退多少（对数）]。只有脚下的世界变小，标不动。 */
const RECOIL = [
  [CITY_HIT, 0.1],
  [1.875, 0.16],
  [2.25, 0.17],
  [2.625, 0.15],
];
/** 镜头离标多远（米）的对数：开头贴着海报慢慢推，两次猛拉，每一拍再往后坐一下。 */
function logDistance(t) {
  let log =
    Math.log(NEAR) -
    0.05 * seg(t, 0, 0.62) +
    0.035 * kick(t, 0.02, 10) +
    0.02 * kick(t, 0.345, 10) -
    0.05 * smooth(seg(t, 0.5, 0.68));
  log += 3.95 * toCity(t) + 0.55 * after(t, 0.7) - 0.33 * after(t, 1.45) + 0.28 * after(t, 1.85);
  log -= 0.085 * smooth(seg(t, 1.2, 1.37)); // 拉之前先往里推一点，蓄力
  log += Math.log(300) * toSpace(t);
  for (const [at, k] of RECOIL) log += k * spring(t - at + 0.05, { freq: 3.4, damping: 0.8 });
  return log;
}

/**
 * 标的边长在画面上是多少像素（画出来的宽是它的 0.85 倍）。喊一次大一级：[拍点, 到多大, 弹簧, 早多少起跳]；
 * 两记之间也一直在慢慢长 [从, 到, 到多大]。只有“再大！”撑出画框以后收回来一次。
 */
const SIZES = [
  [0.0, 508, { freq: 6.4, damping: 0.68 }, 0],
  [0.14, 0.34, 532],
  [0.375, 556, { freq: 6, damping: 0.55 }, 0.05],
  [0.42, 0.64, FIRST_SIZE],
  [0.75, 950, { freq: 5.4, damping: 0.72 }, 0.076],
  [0.88, 1.1, 985],
  [CITY_HIT, 1070, { freq: 5.4, damping: 0.62 }, 0.055],
  [1.2, 1.44, 1100],
  [1.5, 1450, { freq: 5.6, damping: 0.72 }, 0.062],
  [1.565, 1.83, 1050],
  [1.875, 1115, { freq: 5, damping: 0.5 }, 0.06],
  [1.96, 2.18, 1138],
  [2.25, 1205, { freq: 5, damping: 0.5 }, 0.06],
  [2.33, 2.56, 1235],
  [2.625, 1500, { freq: 5, damping: 0.55 }, 0.06],
];
/** 最后那一口：越来越快。 */
const swallow = (t) => seg(t, 2.66, 3.01, (p) => p ** 2.6);
/** 标的边长在画面上是多少像素。 */
export function sizeAt(t) {
  let log = Math.log(SMALL_SIZE),
    from = SMALL_SIZE;
  for (const each of SIZES) {
    if (typeof each[2] === "number") {
      const [a, b, to] = each;
      log += Math.log(to / from) * smooth(seg(t, a, b));
      from = to;
    } else {
      const [at, to, how, lead] = each;
      log += Math.log(to / from) * spring(t - at + lead, how);
      from = to;
    }
  }
  return Math.exp(log + Math.log(8.6) * swallow(t));
}

/** 最后一头扎进标里，走了多少，0 到 1。 */
export const diveAt = (t) => smoother(seg(t, 2.6, 2.93));

/** 标在海报上时的中心：左边不动，往右、往上下长（海报的像素）。 */
const onPoster = (size) => [
  121 + 0.39 * (size - SMALL_SIZE),
  1282 + DROP + 0.048 * (size - SMALL_SIZE),
];

/** 六拍各把镜头震多狠：[幅度（像素）, 停得多快]。 */
const SHAKES = [
  [15, 11],
  [22, 9],
  [44, 7.5],
  [16, 9],
  [20, 9],
  [22, 8],
];
/** 镜头这一刻震到哪：[左右、上下（像素）, 歪多少（弧度）]。 */
function shake(t) {
  const out = [0, 0, 0];
  SHAKES.forEach(([amount, decay], i) => {
    const u = t - HITS[i] + 0.03;
    if (u <= 0) return;
    const k = amount * Math.exp(-u * decay) * (1 - Math.exp(-u * 80)),
      p = u * 17 + 0.4;
    out[0] += k * noise(p, 5 + i);
    out[1] += k * noise(p, 25 + i);
    out[2] += k * 0.0005 * noise(p, 45 + i);
  });
  return out;
}

/**
 * 太阳怎么走，标的格子（24 格，原点在正中，y 朝上）：从星球后面升起来，一路藏在标的右脚后面往上爬，
 * 爬到右边的尖上露出一弯，然后每喊一次“大”，标就把它多盖住一点。[时刻, x, y, x 的速度, y 的速度]。
 */
const ARC = [
  [1.5, -2.6, -10.6, 18, 22],
  [1.66, 1.9, -5.4, 32, 28],
  [1.77, 7.0, -1.6, 34, 21],
  [1.86, 9.55, 0.1, 9, 7],
  [1.98, 9.55, 0.3, -2, -0.2],
  [2.24, 8.95, 0.1, -2.6, -1],
];
/** 太阳这一刻在标的哪一格：ARC 的几个点之间走平滑的曲线。 */
function sunAt(t) {
  const last = ARC.at(-1);
  if (t <= ARC[0][0]) return [ARC[0][1], ARC[0][2]];
  if (t >= last[0]) return [last[1], last[2]];
  const i = ARC.findIndex(([at]) => t < at) - 1,
    a = ARC[i],
    b = ARC[i + 1];
  const h = b[0] - a[0],
    p = (t - a[0]) / h,
    p2 = p * p,
    p3 = p2 * p;
  return [1, 2].map(
    (k) =>
      (2 * p3 - 3 * p2 + 1) * a[k] +
      (p3 - 2 * p2 + p) * h * a[k + 2] +
      (3 * p2 - 2 * p3) * b[k] +
      (p3 - p2) * h * b[k + 2],
  );
}

/** 一度是多少弧度。 */
const DEGREE = Math.PI / 180;
/** 点乘。 */
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** 叉乘：和两个方向都垂直的那个方向。 */
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
/** 变成单位长。 */
const unit = (a) => {
  const length = Math.hypot(...a);
  return a.map((v) => v / length);
};

/** 世界里的一点（米）落在画面的哪个像素上。 */
export function project({ camera, forward, right, up }, point) {
  const rel = point.map((v, i) => v - camera[i]),
    deep = dot(rel, forward);
  return [540 + (dot(rel, right) / deep) * FOCAL, 960 - (dot(rel, up) / deep) * FOCAL];
}

/** 从镜头到太阳的那条视线，穿过标所在平面的哪一格（24 格，原点在标的正中）。标转过时照着它自己的格子算。 */
export function sunOnMark({ camera, forward, right, up, center, side, turn }, disc) {
  const ray = forward.map(
      (v, i) => v + (right[i] * (disc[0] - 540)) / FOCAL + (up[i] * (960 - disc[1])) / FOCAL,
    ),
    far = (center[2] - camera[2]) / ray[2];
  const [x, y] = [camera[0] + ray[0] * far - center[0], camera[1] + ray[1] * far - center[1]].map(
    (v) => (v / side) * 24,
  );
  if (!turn) return [x, y];
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return [x * cos - y * sin, x * sin + y * cos];
}

/**
 * 这一刻的一切：镜头、标、太阳。长度单位是米，世界的 y 朝上，地面（星球的北极）是 y = 0。
 * 画面上的东西被人拖过以后怎么变，在 moves.js 里接着算。
 */
export function stateAt(t) {
  const inCity = toCity(t),
    inSpace = toSpace(t),
    swallowed = swallow(t),
    pixels = sizeAt(t);
  // distance 是到标中心的距离。标浮在纸面前一点，减掉这段，开头的纸才正好铺满画面，和前一个镜头严丝合缝
  const distance = Math.exp(logDistance(t)) - (0.04 + 0.012 * pixels * PIXEL) * (1 - inCity),
    side = (pixels * distance) / FOCAL;
  // 标的中心在世界里：从海报上，落到地上。城里往左站一点，广告牌露在它右脚外面
  const printed = onPoster(Math.min(pixels, FIRST_SIZE)),
    hung = [(printed[0] - 540) * PIXEL, BOARD.y - (printed[1] - 960) * PIXEL];
  const thick = lerp(0.012, 0.105, inCity),
    free = smooth(seg(t, 2.185, 2.46)), // 天黑的那一下，标大到脱开了星球，星球往下沉
    stand = [
      (lerp(-0.17, 0.16, inSpace) - 0.13 * free) * side,
      (lerp(0.372, 0.318, inSpace) + 0.215 * free) * side,
    ];
  const back = smooth(seg(inCity, 0.4, 0.85)); // 先从纸面上长出来，牌子小了再退到它后面
  const center = [
    lerp(hung[0], stand[0], inCity),
    lerp(hung[1], stand[1], inCity),
    lerp(0.04 + thick * side, -95 * (1 - inSpace), back),
  ];
  // 标的中心在画面上：海报不动时跟着海报，拉远时到主位；星球上再低一点，让开甲方的大气泡
  const small = NEAR / distance,
    start = [
      540 + (printed[0] - 540) * small,
      960 + (printed[1] - 960) * small + 16 * kick(t, 0.0, 11),
    ];
  const [shakeX, shakeY, tremble] = shake(t);
  const x = lerp(start[0], 540 - 18 * inSpace, inCity) + shakeX * (1 - swallowed),
    y = lerp(start[1], 860 + 36 * inSpace, inCity) + shakeY * (1 - swallowed);
  // 朝向：城里一直绕着它走，最后正对着扎进去（dive 从 0 到 1）
  const dive = diveAt(t);
  const pitch =
    DEGREE *
    (1 - dive) *
    (15.5 * inCity -
      2.0 * smooth(seg(t, 0.85, 1.4)) +
      3.0 * inSpace -
      2.0 * smooth(seg(t, 1.6, 2.6)));
  const yaw =
    DEGREE *
    (1 - dive) *
    (-25 * inCity +
      10 * smooth(seg(t, 0.78, 1.5)) +
      15.5 * smoother(seg(t, 1.3, 1.75)) -
      10 * smooth(seg(t, 1.62, 2.86)));
  const roll =
    tremble +
    DEGREE *
      (2.4 * kick(t, 1.44, 7) -
        1.4 * kick(t, 1.82, 6) +
        1.6 * kick(t, 2.2, 6) -
        9 * smooth(seg(t, 2.62, 2.96)));
  const forward = [
    -Math.sin(yaw) * Math.cos(pitch),
    -Math.sin(pitch),
    -Math.cos(yaw) * Math.cos(pitch),
  ];
  const level = unit(cross(forward, [0, 1, 0])),
    above = cross(level, forward),
    cos = Math.cos(roll),
    sin = Math.sin(roll);
  const right = level.map((v, i) => v * cos + above[i] * sin),
    up = above.map((v, i) => v * cos - level[i] * sin);
  const aside = ((x - 540) / FOCAL) * distance,
    raised = ((960 - y) / FOCAL) * distance;
  let camera = center.map((v, i) => v - forward[i] * distance - right[i] * aside - up[i] * raised);
  if (dive > 0) {
    // 对准左上角那道圆弧的里面（正面上的一点），一头扎进去
    const to = [
        center[0] - (6.15 / 24) * side,
        center[1] + (7.0 / 24) * side,
        center[2] + thick * side,
      ].map((v, i) => v - camera[i]),
      deep = dot(to, forward);
    const now = [dot(to, right), dot(to, up)].map((v) => (v / deep) * FOCAL),
      want = [lerp(now[0], 0, dive), lerp(now[1], 10, dive)];
    camera = camera.map(
      (v, i) => v + ((now[0] - want[0]) * right[i] + (now[1] - want[1]) * up[i]) * (deep / FOCAL),
    );
  }
  // 太阳光从哪来：城里从左后上方照；拉出大气层以后转到标的背后，越来越低，黑夜从脚下漫过来
  const leave = smooth(seg(t, 1.38, 1.6)),
    low = smooth(seg(t, 1.62, 2.2));
  const sunWay = unit([
    lerp(lerp(-0.4, -0.42, leave), -0.05, low),
    lerp(lerp(0.52, 0.62, leave), 0.26, low),
    lerp(lerp(-0.66, -0.55, leave), -0.95, low),
  ]);
  // 太阳按一个平稳的尺寸摆，不跟着标一跳一跳：标一胀，就把它盖住一截。天黑以后它躲到标右边的尖后面
  const calm = lerp(1400, 1060, smooth(seg(t, 1.54, 1.8))) / 24,
    path = sunAt(t),
    tip = [x + (7.9 / 24) * pixels, y - (0.2 / 24) * pixels],
    hidden = smooth(seg(t, 2.27, 2.45));
  const disc = [
    lerp(522 + path[0] * calm + shakeX, tip[0], hidden),
    lerp(896 - path[1] * calm + shakeY, tip[1], hidden),
  ];
  const state = {
    distance, // 镜头到标的中心
    pixels, // 标的边长在画面上多大
    side, // 标的边长
    center, // 标的中心
    thick, // 标的半个厚度，相对边长
    turn: 0, // 标在画面上转了多少（弧度，顺时针）
    feet: 1, // 两只脚在地上压出的暗影有多重：离开了地就淡掉
    camera,
    forward, // 镜头朝哪，和它的右、上
    right,
    up,
    inCity,
    inSpace,
    swallowed, // 最后满屏的黑吞掉了多少
    sunWay, // 往太阳去的方向
    disc, // 太阳在画面上的哪里
    sunSize: 1, // 太阳放大了几倍
    hidden, // 太阳躲到标后面去了多少
    screen: [x, y], // 标的中心在画面上的哪里
    dark: smoother(seg(t, 2.13, 2.265)), // 天暗下去
    night: seg(t, 2.185, 2.45, (p) => 1 - (1 - p) ** 1.7), // 夜色从脚下漫过星球，走到了哪
  };
  return { ...state, sunCell: sunOnMark(state, disc) }; // 太阳在标的哪一格后面
}
