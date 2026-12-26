// 标、太阳、星球被人拖开、缩放、转过以后，这一刻的世界变成什么样；和它们在画面上的框。
// 动的是世界里的位置，不是画好的画面：影子、推开的楼、日冕、压在地上的暗都是照位置算的，自己就跟着走。
import { HEIGHT, WIDTH } from "../../code/things.js";
import { clamp, lerp, seg, smooth } from "../../code/motion.js";
import { FOCAL, RADIUS, SUN, diveAt, dot, project, sunOnMark } from "./rig.js";
import { OUTLINE } from "./mark.js";

/** 标最低的那个脚尖比正中低多少格；turn 是顺时针转了多少弧度。 */
const lowest = (turn) =>
  -Math.min(...OUTLINE.map(([x, y]) => y * Math.cos(turn) - x * Math.sin(turn)));
/** 没转过时低多少。 */
const LOWEST = lowest(0);

/** 星球挪开、变大，做到 share（0 到 1）。星球自己的坐标不动，反过来挪镜头和标。 */
function planetMoved(s, planet, share) {
  const { camera, forward, right, up } = s,
    core = [0, -RADIUS, 0],
    scale = lerp(1, planet.value("scale"), share);
  const deep = dot(
      core.map((v, i) => v - camera[i]),
      forward,
    ),
    [x, y] = ["x", "y"].map((key) => ((planet.value(key) * share) / FOCAL) * deep);
  const to = (point) =>
    point.map((v, i) => (v - core[i] - right[i] * x + up[i] * y) / scale + core[i]);
  return {
    ...s,
    camera: to(camera),
    center: to(s.center),
    side: s.side / scale,
    distance: s.distance / scale,
  };
}
/** 镜头离球心是几个半径。 */
const awayFromPlanet = ([x, y, z]) => Math.hypot(x, y + RADIUS, z) / RADIUS;
/** 拉出大气层以后才算星球的；刚拉出来时镜头还贴着地，放得太大会把镜头吞进去，就只做到镜头还在外面。 */
function movePlanet(s, planet) {
  const share = smooth(seg(s.inSpace, 0.3, 0.9));
  if (!planet.moved() || share === 0) return s;
  const whole = planetMoved(s, planet, share),
    clear = Math.min(1.25, awayFromPlanet(s.camera));
  if (awayFromPlanet(whole.camera) >= clear) return whole;
  let [done, over] = [0, share];
  for (let i = 0; i < 16; i++) {
    const half = (done + over) / 2;
    if (awayFromPlanet(planetMoved(s, planet, half).camera) >= clear) done = half;
    else over = half;
  }
  return planetMoved(s, planet, done);
}

/** 标挪开、变大、转过。最后一头扎进去时慢慢回到原位：收尾总是满屏的黑。 */
function moveMark(s, mark, settle) {
  if (!mark.moved()) return s;
  const { center, right, up, distance } = s;
  const keep = 1 - settle,
    scale = lerp(1, mark.value("scale"), keep),
    turn = ((mark.value("rotation") * Math.PI) / 180) * keep;
  const [x, y] = [mark.value("x") * keep, mark.value("y") * keep],
    unit = distance / FOCAL;
  // 太阳是跟着标走位的：藏在它后面，从它的尖上露出来
  const middle = project(s, center),
    from = [(s.disc[0] - middle[0]) * scale, (s.disc[1] - middle[1]) * scale],
    [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return {
    ...s,
    center: center.map((v, i) => v + right[i] * x * unit - up[i] * y * unit),
    side: s.side * scale,
    pixels: s.pixels * scale,
    turn,
    disc: [
      middle[0] + x + from[0] * cos - from[1] * sin,
      middle[1] + y + from[0] * sin + from[1] * cos,
    ],
    sunSize: s.sunSize * scale,
  };
}

/**
 * 标的脚不能陷进地里：往下拖时让它顺着视线走近一点、按比例变小，画面上位置和大小都不变，脚还踩在地上。
 * 离了地，脚下的暗影就跟着淡掉。before 是没动过时的样子。
 */
function stayOnGround(s, before) {
  const { camera, center } = s;
  const need = (before.center[1] / before.side) * s.side * (s.turn ? lowest(s.turn) / LOWEST : 1);
  const closer = clamp(camera[1] / Math.max(camera[1] - center[1] + need, 1e-9), 0.08, 1),
    k = lerp(1, closer, smooth(seg(s.inCity, 0.4, 0.85))),
    standing = center.map((v, i) => camera[i] + (v - camera[i]) * k);
  // 脚离球面多高：星球是圆的，标站到球的前面也算悬空
  const [x, y, z] = standing,
    high = Math.hypot(x, y - need * k + RADIUS, z) - RADIUS;
  return {
    ...s,
    center: standing,
    side: s.side * k,
    distance: s.distance * k,
    feet: Math.exp((-Math.max(high, 0) / (s.side * k)) * 15),
  };
}

/** 把人拖过的几样东西算进这一刻的世界。都没动过，原样给回。 */
export function arrange(s, t, { mark, sun, planet }) {
  if (!mark.moved() && !sun.moved() && !planet.moved()) return s;
  let now = moveMark(movePlanet(s, planet), mark, diveAt(t));
  if (now !== s) now = stayOnGround(now, s);
  const own = 1 - s.hidden; // 天黑以后太阳回到标的后面
  now = {
    ...now,
    disc: [now.disc[0] + sun.value("x") * own, now.disc[1] + sun.value("y") * own],
    sunSize: now.sunSize * lerp(1, sun.value("scale"), own),
  };
  return { ...now, sunCell: sunOnMark(now, now.disc) };
}

/** 说一样东西在哪：给的是它已经挪过以后真正的框和中心，换算成没挪过时的。 */
export function put(thing, [left, top, right, bottom], [x, y]) {
  const scale = thing.value("scale"),
    center = [x - thing.value("x"), y - thing.value("y")];
  const undo = (v, from, to) => to + (v - from) / scale;
  thing.at(
    [
      undo(left, x, center[0]),
      undo(top, y, center[1]),
      undo(right, x, center[0]),
      undo(bottom, y, center[1]),
    ],
    center,
  );
}

/** 标的轮廓（前后两面）在画面上占多大一块，按没转过算。 */
function markBox(s) {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of OUTLINE)
    for (const face of [-1, 1]) {
      const cell = [(x / 24) * s.side, (y / 24) * s.side, face * s.thick * s.side];
      const [px, py] = project(
        s,
        cell.map((v, i) => v + s.center[i]),
      );
      box[0] = Math.min(box[0], px);
      box[1] = Math.min(box[1], py);
      box[2] = Math.max(box[2], px);
      box[3] = Math.max(box[3], py);
    }
  return box;
}

/** 星球这个球在画面上的框：横着、竖着各看它张开多大的角。镜头离它太近时，边算在画面外很远的地方。 */
function planetBox({ camera, forward, right, up }) {
  const rel = [0, -RADIUS, 0].map((v, i) => v - camera[i]);
  const [x, y, deep] = [right, up, forward].map((axis) => dot(axis, rel));
  const edges = (across) => {
    const middle = Math.atan2(across, deep),
      wide = Math.asin(Math.min(RADIUS / Math.hypot(across, deep), 1));
    return [middle - wide, middle + wide].map((angle) => Math.tan(clamp(angle, -1.4, 1.4)) * FOCAL);
  };
  const [left, end] = edges(x),
    [low, high] = edges(y);
  return [WIDTH / 2 + left, HEIGHT / 2 - high, WIDTH / 2 + end, HEIGHT / 2 - low];
}

/** 这一刻星球、标、太阳的框。后放的在前面。 */
export function placeThings(s, t, { mark, sun, planet }) {
  if (t > 1.53 && t < 2.72) {
    const box = planetBox(s);
    put(planet, box, [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2]);
  }
  // 扎进标里以后它比画面还大，也不再听拖的
  if (t < 2.68) put(mark, markBox(s), project(s, s.center));
  // 太阳从标的尖上露出来，到天黑为止；拖开了就早一点看得见
  if (t > (sun.moved() ? 1.58 : 1.82) && t < 2.2) {
    const [x, y] = s.disc,
      r = SUN * s.sunSize;
    put(sun, [x - r, y - r, x + r, y + r], [x, y]);
  }
}
