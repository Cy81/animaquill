// 镜头的路：贴着街道冲刺 → 冲天翻成俯视 → 绕着字慢慢转、下压 → 垂直扎进楼顶。速度是一条连续的曲线，位置是它的积分。
import { clamp, smooth, smoother, noise } from "../../code/motion.js";
import { BEAT } from "../../code/beat.js";

/** 一度是多少弧度。 */
const RAD = Math.PI / 180;
/** 街上的四拍，每一拍升起一片楼。 */
export const BEATS = [0, BEAT, BEAT * 2, BEAT * 3];
/** 俯看时的三下鼓：字砸出来，再顶两下。 */
export const PULSES = [1.875, 2.25, 2.625];
/** 字从城里砸出来的那一下。 */
export const SLAM = PULSES[0];
/** 字的楼从这一刻起往上长：比鼓点早一点，拍点上正好最快。 */
export const RISE = SLAM - 0.022;
/** 爬升最快的那一下。 */
export const LIFT = 1.5;

/** 把速度曲线积成位置：先算一张细表，中间按三次曲线接，处处连续。 */
function integral(speed, from, to, steps = 2400) {
  const h = (to - from) / steps,
    sum = new Float64Array(steps + 1);
  for (let i = 0; i < steps; i++) {
    const a = from + i * h;
    sum[i + 1] = sum[i] + (h / 6) * (speed(a) + 4 * speed(a + h / 2) + speed(a + h));
  }
  return (t) => {
    const x = clamp((t - from) / h, 0, steps),
      i = Math.min(Math.floor(x), steps - 1),
      f = x - i;
    const a = speed(from + i * h) * h,
      b = speed(from + (i + 1) * h) * h,
      d = sum[i + 1] - sum[i];
    return sum[i] + f * (a + f * (3 * d - 2 * a - b + f * (a + b - 2 * d)));
  };
}
/** 左右两边胖瘦不同的钟形。 */
const bell = (t, at, left, right) => Math.exp(-(((t - at) / (t < at ? left : right)) ** 2));
/** 砸一下：很快顶上去，慢慢松开，处处连续。 */
export const kick = (t, at, up = 70, down = 8) =>
  t < at ? 0 : (1 - Math.exp(-(t - at) * up)) * Math.exp(-(t - at) * down);
/** 每一下算一遍 f，加起来。 */
const sumOf = (list, f) => list.reduce((sum, at) => sum + f(at), 0);

/** 往前冲的速度：一开场最快，每一拍再窜一下，起飞以后停住。 */
const forward = (t) =>
  (58 + 105 * Math.exp(-Math.max(t, 0) * 9) + 26 * sumOf(BEATS, (b) => kick(t, b, 60, 9))) *
  (1 - smoother((t - 1.42) / 0.55));
/** 到 t 时一共往前走了多远。 */
export const travel = integral(forward, 0, 3);
/** 往天上爬了多少，和爬完一共多少。 */
const climb = integral((t) => bell(t, LIFT, 0.11, 0.16), 1, 3),
  WHOLE_CLIMB = climb(3);
/** 从平视翻成俯看翻了多少，和翻完一共多少。 */
const tilt = integral((t) => bell(t, 1.485, 0.1, 0.14), 1, 3),
  WHOLE_TILT = tilt(3);

/** 俯看时的视角（度）：够广，楼身才露得出来。 */
const TOP_FOV = 62;
/** 字的楼顶大约多高，扎进去的那栋楼正好这么高。 */
export const ROOF = 34;
/** 最高的时候离楼顶多远。 */
const HIGH = 184;
/** 俯看时不是正正地看，斜这么多。 */
const LEAN = 11 * RAD;
/** 字的中心比画面中心高这么多（y 830 左右）。 */
const ABOVE_MIDDLE = 5.6 * RAD;
/** 字的中心在世界里的 z。 */
export const WORD_Z = -travel(3) - HIGH * Math.tan(LEAN + ABOVE_MIDDLE);

/** t 时刻的镜头：位置、俯仰、转头、侧倾（弧度）、竖直视角（度）、离楼顶的高度。 */
export function cameraAt(t) {
  const up = climb(t) / WHOLE_CLIMB,
    flip = tilt(t) / WHOLE_TILT;
  const press =
    0.055 * smoother((t - 1.7) / 1.3) +
    sumOf(PULSES, (b) => (b === SLAM ? 0.13 : 0.095) * kick(t, b, 75, 8));
  const dive = clamp((t - 2.7) / 0.3, 0, 1.2) ** 2.2,
    aim = 1 - smoother((t - 2.68) / 0.24); // 扎下去时先摆正
  const near = Math.exp(-press - 5.7 * dive); // 俯看以后离楼顶还剩几成：按倍数缩，扎下去时越来越快
  const low =
    1.5 -
    0.55 * bell(t, 1.27, 0.16, 0.1) +
    0.12 * noise(t * 1.7, 5) -
    0.45 * sumOf(BEATS, (b) => (b ? kick(t, b, 60, 10) : 0));
  const y = low * (1 - up) + (ROOF + HIGH * near) * up;
  const shake = sumOf(BEATS, (b) => (b ? 1 : 0.4) * kick(t, b, 60, 10) * Math.sin((t - b) * 80)),
    jolt = sumOf(
      PULSES,
      (b) => (b === SLAM ? 1 : 0.45) * kick(t, b, 90, 13) * Math.sin((t - b) * 88),
    );

  const wide =
    98 +
    22 * Math.exp(-t * 8) -
    18 * sumOf(BEATS, (b) => (b ? kick(t, b, 60, 8) : 0)) +
    14 * bell(t, 1.42, 0.16, 0.12);
  const fov = wide + (TOP_FOV - wide) * smoother((t - 1.4) / 0.46);
  // 开场街道尽头正好在 y 860，冲进去以后微微仰头，尽头落到 y 1090，楼压过头顶
  const level = -Math.atan(
    ((100 - 230 * smoother((t - 0.12) / 0.5)) / 960) * Math.tan((fov / 2) * RAD),
  );
  const pitch =
    (level + 0.2 * bell(t, 1.33, 0.13, 0.09)) * (1 - flip) -
    (Math.PI / 2 - LEAN * aim) * flip +
    shake * 0.022 +
    jolt * 0.006;
  const settle = smoother((t - 1.35) / 0.48);
  const orbit = settle * (-0.1 + 0.25 * smooth((t - 1.55) / 1.75)); // 绕着字匀匀地转
  const yaw = 0.36 * bell(t, 1.53, 0.12, 0.13) + orbit + 0.5 * dive;
  const roll =
    (0.05 * noise(t * 2.1 + 3, 11) + 0.075 * Math.sin(t * 4.3)) * (1 - settle) +
    shake * 0.02 +
    jolt * 0.012 +
    0.08 * kick(t, LIFT, 40, 9);
  const back = HIGH * near * Math.tan((LEAN + ABOVE_MIDDLE) * aim) * smoother((t - 1.45) / 0.35),
    rest = HIGH * Math.tan(LEAN + ABOVE_MIDDLE);
  const x =
    (0.75 * Math.sin(t * 3.4 + 0.4) - 0.29) * (1 - settle) +
    shake * 0.05 * (1 - settle) +
    back * Math.sin(orbit);
  const z = -travel(t) + (back * Math.cos(orbit) - rest) * smoother((t - 1.45) / 0.35);
  return { x, y, z, pitch, yaw, roll, fov, near, up };
}

/** 播放头是一面光墙：第三拍在街道尽头点亮，第四拍正好穿过镜头。z(t) 是它这一刻在哪。 */
export const WALL = (() => {
  const from = -travel(BEAT * 2) - 128,
    speed = (-travel(BEAT * 3) - from) / BEAT;
  return { from, speed, at: BEAT * 2, z: (t) => from + (t - BEAT * 2) * speed };
})();
/**
 * 吸气：1.5 秒飞上天看见的是一座亮灯的城，随后一圈光从城边往字的中心收，收到哪里，哪里的楼蹲下、灯灭掉。
 * 1.86 收成一点，1.875 从那一点炸出字来。这里是收到离中心 d 的那一刻（着色器里有一样的一份）。
 */
export const GULP = { from: 1.69, long: 0.17, reach: 130, bend: 0.62 };
