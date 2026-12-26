// 镜头：打字时跟着光标一行一行往下走，发送以后一口气退到看见整个编辑器，再跟着 3、2、1 一拍一拍往预览里扎，最后扎进 1 的那一竖。
import { chase, clamp, ease, lerp, quake, smooth, spring } from "../../code/motion.js";
import { S16 } from "../../code/beat.js";
import { THREE } from "../../code/page/gfx.js";
import { PICTURE } from "../../code/page/ui.js";
import { DIGIT, STEM } from "./digits.js";
import { CHAT_UNIT, FOV, HALF, fromChat } from "./space.js";
import { CUT, ONE_AT, PRESS, SENT, THREE_AT, TWO_AT, bump } from "./times.js";
import { clips, heights, rowAt, typed } from "./wish.js";

export const camera = new THREE.PerspectiveCamera(FOV, 1080 / 1920, 4, 9000);

/**
 * 打字的时候，每一行怎么看：看着输入框的哪一点（x、y，按这时框高 h 量）、一个单位几个像素、左右、上下、歪。
 * 行数多了，后面的都照第四行。
 */
const ROW_LOOKS = [
  { h: 857, look: [441, 368, 1.175, -0.3, 0.2, 0.03] },
  { h: 1100, look: [470, 545, 1.115, -0.17, -0.12, 0.012] },
  { h: 1370, look: [470, 712, 1.11, 0.15, -0.13, -0.014] },
  { h: 1672, look: [470, 832, 1.105, -0.08, -0.05, 0.006] },
];
/** 被划走的时候镜头一直在往后拉，最后一个字落下时整句都在画面里。 */
const WHOLE_LOOK = { h: 1672, look: [484, 822, 0.905, -0.045, -0.045, 0.004] };
/** 每一段从哪一刻起、怎么看。 */
const looks = [
  ...heights.map((height, row) => ({
    at: row ? rowAt[row] - 0.06 : -2,
    height,
    ...(ROW_LOOKS[row] ?? ROW_LOOKS.at(-1)),
  })),
  { at: 10 * S16 + 0.05 - 0.06, height: heights.at(-1), ...WHOLE_LOOK },
].map(({ at, height, h, look }) => ({
  at,
  look: look.map((v, k) => (k === 1 ? v * (height / h) : k === 2 ? Math.log(v) : v)),
}));
/** 打字的时候，第 k 样（上面那六个数）这一刻是多少。放大多少是按对数走的。 */
const lookAt = (t, k) =>
  chase(
    t,
    looks.map(({ at, look }) => [at, look[k]]),
    { freq: 2.7, damping: 0.95 },
  );

/** 这一刻镜头看着哪里（世界里的 x、y）、放大多少（对数）、左右、上下、歪多少（弧度）。 */
function view(t) {
  const target = fromChat(lookAt(t, 0), lookAt(t, 1));
  let { x, y } = target,
    zoom = lookAt(t, 2) - Math.log(CHAT_UNIT) + 0.02 * t,
    yaw = lookAt(t, 3) + 0.05 * Math.sin(t * 2.2),
    pitch = lookAt(t, 4),
    roll = lookAt(t, 5);
  // 每落一个字顿一下，最后一行的更重，还要震
  typed.forEach((c, i) => {
    const b = bump(t - c.at) * (c.heavy ? 2.1 : 1) * c.force;
    zoom += b * 0.02;
    roll += b * 0.006 * (i % 2 ? 1 : -1);
    pitch += b * 0.012;
  });
  for (const { at, force } of typed.filter((c) => c.heavy)) {
    const [dx, dy, turn] = quake(t, at, { amount: 9 * force, freq: 24, decay: 16, seed: 5 });
    x += dx;
    y += dy;
    roll += turn * 0.02;
  }
  // 按下先吸一口气；发出去，整句话往前一顶，停住让人念完
  const sent = t - SENT,
    open = t - CUT;
  zoom +=
    -0.016 *
      ease.inQuad(clamp((t - PRESS) / (SENT - PRESS))) *
      (sent < 0 ? 1 : Math.exp(-sent * 40)) +
    (sent > 0 ? 0.03 * spring(sent, { freq: 6, damping: 0.42 }) + 0.05 * sent : 0);
  if (sent > 0) {
    const [dx, dy, turn] = quake(t, SENT, { amount: 9, freq: 20, decay: 15 });
    x += dx;
    y += dy;
    roll += turn * 0.02;
  }
  if (open <= 0) return { x, y, zoom, yaw, pitch, roll };

  // 裁开以后：先退到看见整个编辑器，再到 3、2、1 各自的样子
  const out = 1 - Math.exp(-open * 34),
    [px, py] = [PICTURE.x - 540, 960 - PICTURE.y],
    rise = { freq: 3.6, damping: 0.8 },
    step = { freq: 3.2, damping: 0.78 },
    soft = { freq: 2.4, damping: 0.8 };
  const along = (from, all, three, two, one, how = step) =>
    lerp(from, all, out) +
    (three - all) * spring(t - THREE_AT + 0.05, rise) +
    (two - three) * spring(t - TWO_AT + 0.03, how) +
    (one - two) * spring(t - ONE_AT + 0.03, how);
  x = along(x, 66, 0, px, px + STEM * DIGIT);
  y = along(y, 960 - 985, 960 - 770, py - 6, py);
  // “2”砸下来起预览就占满画宽；每个数字停着的时候一直往前推
  zoom =
    along(zoom, Math.log(0.94), Math.log(1.2), Math.log(1.8), Math.log(2.3)) +
    open * 0.05 +
    0.11 * Math.max(t - THREE_AT, 0);
  yaw =
    along(yaw, -0.09, 0.2, -0.17, 0, soft) + 0.1 * open * (1 - smooth((t - ONE_AT + 0.2) / 0.3));
  pitch = along(pitch, -0.12, -0.14, 0.09, 0, soft);
  roll = along(roll, 0.012, -0.035, 0.03, 0, soft);
  for (const clip of clips) zoom += bump(t - clip.at, 0.016) * 0.005;
  for (const at of [THREE_AT, TWO_AT, ONE_AT]) zoom += bump(t - at, 0.03) * 0.05;
  // 扎进 1 的那一竖
  const dive = clamp((t - 2.61) / 0.43);
  zoom += 1.95 * dive ** 3.2;
  roll -= 0.5 * dive ** 3;
  return { x, y, zoom, yaw, pitch, roll };
}

const turned = new THREE.Quaternion(),
  rolled = new THREE.Quaternion(),
  angles = new THREE.Euler(),
  forward = new THREE.Vector3(0, 0, 1);
/** 把镜头摆到这一刻，给回它离看着的那一点多远。 */
export function placeCamera(t) {
  const { x, y, zoom, yaw, pitch, roll } = view(t),
    away = HALF / Math.exp(zoom);
  turned.setFromEuler(angles.set(-pitch, yaw, 0, "YXZ"));
  camera.position.set(0, 0, away).applyQuaternion(turned);
  camera.position.x += x;
  camera.position.y += y;
  camera.quaternion.copy(turned).multiply(rolled.setFromAxisAngle(forward, roll));
  camera.near = Math.max(1, away * 0.02);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  return away;
}

/** 整个画面跟着一样东西（things.js 的 thing）一起挪：它的挪法是按屏幕量的，这一页自己在屏幕上又挪了 off 像素。 */
export function carryPicture(thing, off) {
  if (!thing.moved()) return;
  const slide = new THREE.Matrix4().makeTranslation(0, -off / 960, 0);
  camera.projectionMatrix
    .premultiply(slide)
    .premultiply(new THREE.Matrix4().fromArray(thing.clip()))
    .premultiply(slide.clone().invert());
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

const ray = new THREE.Vector3(),
  spot = new THREE.Vector3();
/** 镜头看得见底板上的哪一块：[左, 下, 宽, 高]，四边多留一点。光只算这一块。 */
export function ground() {
  let [left, right, bottom, top] = [1e9, -1e9, 1e9, -1e9];
  for (const [x, y] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    ray.set(x, y, 0.5).unproject(camera).sub(camera.position);
    const far = ray.z < -1e-3 ? Math.min(-camera.position.z / ray.z, 1e4) : 1e4;
    spot.copy(camera.position).addScaledVector(ray, far);
    left = Math.min(left, spot.x);
    right = Math.max(right, spot.x);
    bottom = Math.min(bottom, spot.y);
    top = Math.max(top, spot.y);
  }
  left = Math.max(left, -2600);
  right = Math.min(right, 2600);
  bottom = Math.max(bottom, -3200);
  top = Math.min(top, 3200);
  const [mx, my] = [(right - left) * 0.06, (top - bottom) * 0.06];
  return [left - mx, bottom - my, right - left + 2 * mx, top - bottom + 2 * my];
}
