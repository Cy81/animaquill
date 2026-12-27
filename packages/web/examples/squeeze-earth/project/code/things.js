// 画面上能单独挪的东西：选中片段，在预览里拖它、缩放、转动，也能打关键帧；不动它，画面和原来一样。
// 位置按 1920 × 1080 的画面量，左上角是 0, 0。
//
//   const ball = thing("earth", "地球");
//   frame((t) => {
//     const [x, y, r] = ball.circle(960, 540, 300); // 本来在哪、多大；给回挪过以后的
//     S.earth({ d, x, y, r });
//   });

/** 画面的宽和高。 */
const WIDTH = 1920;
const HEIGHT = 1080;

/** 比画面大的东西，框离画面的边这么远：角上的手柄才好点。 */
const EDGE = 24;
/** 露在画面里的部分至少这么宽、这么高，才有框和手柄。 */
const LEAST = 24;

/** 每一帧开始时，先忘掉上一帧东西在哪里。 */
const forget = [];
/** 这一帧已经放了几样东西。后放的在前面：叠在一起时，点到的是前面那个。 */
let placed = 0;

/**
 * 代替 aq.frame：画之前先忘掉上一帧的位置。
 * draw(t, held)：held 是这一帧开头的时刻，滚动的数字用它。慢放时画面在两帧之间，数字不会跟着糊。
 */
export function frame(draw) {
  return aq.frame((seconds) => {
    for (const each of forget) each();
    placed = 0;
    draw(seconds, Math.floor(seconds * 60 + 1e-3) / 60);
  });
}

/** 一个框露在画面里的部分。整个看不见就没有；是人把它拖出去的（away），照样给，还能拖回来。 */
function inPicture([left, top, right, bottom], away) {
  const shown = [
    Math.max(left, EDGE),
    Math.max(top, EDGE),
    Math.min(right, WIDTH - EDGE),
    Math.min(bottom, HEIGHT - EDGE),
  ];
  if (shown[2] - shown[0] >= LEAST && shown[3] - shown[1] >= LEAST) return shown;
  return away ? [left, top, right, bottom] : undefined;
}

/** 框的四个角里离中心最远的一个，一样远就要右下角：拉着它缩放最稳。 */
function farCorner([left, top, right, bottom], [x, y]) {
  const corners = [
    [right, bottom],
    [left, bottom],
    [right, top],
    [left, top],
  ];
  const far = corners.map(([a, b]) => Math.hypot(a - x, b - y));
  return corners[far.findIndex((each) => each > Math.max(...far) - 1)];
}

/**
 * 画面上的一样东西。id 用简短的英文，name 是人看的名字。
 * round 给圆的东西：框的四个角是空的，点那里点到的是它后面的。
 * size 写 false 就不能缩放；turn 写 true 才能转。
 */
export function thing(id, name, { round = false, size = true, turn = false } = {}) {
  let seen; // 这一帧它的框（box）、中心（center）、第几个放的（order）
  forget.push(() => (seen = undefined));
  /** 编辑器的手柄从画面正中量起。 */
  const toWorld = ([x, y]) => [x - WIDTH / 2, y - HEIGHT / 2];
  /** 它现在看得见的框，挪过、缩放过以后的。v 是它的几个属性。 */
  const frameOf = ({ x, y, scale = 1 }) => {
    if (!seen) return undefined;
    const [cx, cy] = seen.center;
    const [left, top, right, bottom] = seen.box;
    return inPicture(
      [
        cx + x + (left - cx) * scale,
        cy + y + (top - cy) * scale,
        cx + x + (right - cx) * scale,
        cy + y + (bottom - cy) * scale,
      ],
      x !== 0 || y !== 0,
    );
  };
  const object = aq.object(id, {
    name,
    properties: {
      x: { type: "number", name: "左右", unit: "world", default: 0 },
      y: { type: "number", name: "上下", unit: "world", default: 0 },
      ...(size && {
        scale: { type: "number", name: "大小", unit: "ratio", default: 1, min: 0.1, max: 6 },
      }),
      ...(turn && { rotation: { type: "angle", name: "旋转", default: 0 } }),
    },
    zIndex: () => seen?.order ?? 0,
    bounds: (v) => {
      const box = frameOf(v);
      if (!box) return undefined;
      const [width, height] = [box[2] - box[0], box[3] - box[1]];
      return [...toWorld(box), width, height, round ? Math.min(width, height) / 2 : 0];
    },
    handles: (v) => {
      const box = frameOf(v);
      if (!box) return [];
      const at = toWorld([(box[0] + box[2]) / 2, (box[1] + box[3]) / 2]);
      const radius = Math.min(box[2] - box[0], box[3] - box[1]) / 3;
      const center = [seen.center[0] + v.x, seen.center[1] + v.y];
      const corner = farCorner(box, center);
      return [
        { kind: "move", id: "move", at, bind: { x: "x", y: "y" } },
        ...(turn ? [{ kind: "rotate", id: "turn", at, radius, bind: "rotation" }] : []),
        ...(size
          ? [
              {
                kind: "scale",
                id: "size",
                at: toWorld(corner),
                center: toWorld(center),
                bind: "scale",
              },
            ]
          : []),
      ];
    },
  });
  /** 挪、缩放、转合起来的六个数 [a, b, c, d, e, f]，和 CSS 的 matrix()、画布的 transform() 一个意思。 */
  const matrix = () => {
    const { x, y, scale = 1, rotation = 0 } = object.at();
    const [cx, cy] = seen?.center ?? [WIDTH / 2, HEIGHT / 2];
    const angle = (rotation * Math.PI) / 180;
    const [cos, sin] = [Math.cos(angle) * scale, Math.sin(angle) * scale];
    return [cos, sin, -sin, cos, cx + x - cos * cx + sin * cy, cy + y - sin * cx - cos * cy];
  };
  const moved = () => {
    const { x, y, scale = 1, rotation = 0 } = object.at();
    return x !== 0 || y !== 0 || scale !== 1 || rotation !== 0;
  };
  return {
    /**
     * 这一帧它在哪里：[左, 上, 右, 下]，按没挪动时算。缩放和转动绕着正中，要绕别的地方就写 center。
     * 比画面大也照实写，框只套露在画面里的那部分。
     */
    at([left, top, right, bottom], center = [(left + right) / 2, (top + bottom) / 2]) {
      seen = { box: [left, top, right, bottom], center, order: ++placed };
    },
    /** 圆的东西：本来的圆心和半径，给回挪过以后的 [x, y, r]。 */
    circle(x, y, r) {
      this.at([x - r, y - r, x + r, y + r]);
      return this.put(x, y, r);
    },
    /** 按 at 说过的中心，一个点和一个长度挪过以后是多少。 */
    put(x, y, length = 1) {
      const v = object.at();
      const { scale = 1 } = v;
      const [cx, cy] = seen?.center ?? [x, y];
      return [cx + v.x + (x - cx) * scale, cy + v.y + (y - cy) * scale, length * scale];
    },
    /** 只要挪了多少：[左右, 上下, 放大几倍]。 */
    shift() {
      const { x, y, scale = 1 } = object.at();
      return [x, y, scale];
    },
    /** 网页元素：铺满画面的一层的 transform，它的 transform-origin 要写 0 0。 */
    css: () => (moved() ? `matrix(${matrix().join(", ")})` : "none"),
  };
}
