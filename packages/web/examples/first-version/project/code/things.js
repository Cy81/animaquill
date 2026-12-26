// 画面上能单独挪的东西：选中片段，在预览里拖它、缩放、转动，也能打关键帧；不动它，画面和原来一样。
// 每个镜头的画法不一样（网页元素、画布、three.js、自己写的着色器），挪法都从这里拿。
// 位置按 1080 × 1920 的画面量，左上角是 0, 0。
//
//   const words = thing("words", "大字");
//   frame((t) => {
//     words.at([120, 300, 960, 900]); // 这一帧它在哪里：[左, 上, 右, 下]。不写，就是这一帧没有它
//     words.draw(ctx, () => drawWords(ctx, t)); // 画布上画的，一起挪
//   });

/** 画面的宽和高。 */
export const WIDTH = 1080;
export const HEIGHT = 1920;

/** 比画面大的东西，框离画面的边这么远：角上的手柄才好点。 */
const EDGE = 24;
/** 露在画面里的部分至少这么宽、这么高，才有框和手柄。 */
const LEAST = 24;

/** 每一帧开始时，先忘掉上一帧东西在哪里。 */
const forget = [];
/** 这一帧已经放了几样东西。后放的在前面：叠在一起时，点到的是前面那个。 */
let placed = 0;

/** 代替 aq.frame：画之前先忘掉上一帧的位置。 */
export function frame(draw) {
  return aq.frame((seconds) => {
    for (const each of forget) each();
    placed = 0;
    draw(seconds);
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
 * more 是它自己的别的属性，写法和 aq.object 的 properties 一样，现在的值用 value("名字") 读。
 * round 给圆的东西：框的四个角是空的，点那里点到的是它后面的。
 * sparse 给稀稀拉拉的一片（鸟群、火星）：框里多半是空的，和别的叠着时，先点到别的。
 * size、turn 写 false，就不能缩放、不能转。
 */
export function thing(
  id,
  name,
  { more = {}, round = false, sparse = false, size = true, turn = true } = {},
) {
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
      ...more,
      x: { type: "number", name: "左右", unit: "world", default: 0 },
      y: { type: "number", name: "上下", unit: "world", default: 0 },
      ...(size && {
        scale: { type: "number", name: "大小", unit: "ratio", default: 1, min: 0.1, max: 6 },
      }),
      ...(turn && { rotation: { type: "angle", name: "旋转", default: 0 } }),
    },
    zIndex: () => (seen?.order ?? 0) - (sparse ? 1000 : 0),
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
  /** 同样的挪法，写成着色器里 gl_Position 前面乘的 4 × 4 矩阵（一列一列排）。 */
  const clip = () => {
    const [a, b, c, d, e, f] = matrix();
    const [w, h] = [WIDTH / 2, HEIGHT / 2];
    const right = (a * w + c * h + e) / w - 1;
    const up = 1 - (b * w + d * h + f) / h;
    return [a, (-b * w) / h, 0, 0, (-c * h) / w, d, 0, 0, 0, 0, 1, 0, right, up, 0, 1];
  };
  return {
    /**
     * 这一帧它在哪里：[左, 上, 右, 下]，按没挪动时算。缩放和转动绕着正中，要绕别的地方就写 center。
     * 比画面大也照实写，框只套露在画面里的那部分。
     */
    at([left, top, right, bottom], center = [(left + right) / 2, (top + bottom) / 2]) {
      seen = { box: [left, top, right, bottom], center, order: ++placed };
    },
    /** 有没有被挪开、缩放或转过。 */
    moved,
    /** 它的一个属性现在是多少。 */
    value: (key) => object.at()[key],
    matrix,
    clip,
    /** 画布：draw 里画的一起挪。画布要铺满画面，一个单位画成几个像素都行。 */
    draw(ctx, draw) {
      if (!moved()) {
        draw(ctx);
        return;
      }
      const before = ctx.getTransform();
      const dense = ctx.canvas.width / WIDTH;
      const move = new DOMMatrix()
        .scale(dense)
        .multiply(new DOMMatrix(matrix()))
        .scale(1 / dense);
      ctx.save();
      ctx.setTransform(move.multiply(before));
      draw(ctx);
      ctx.restore();
    },
    /** 网页元素：铺满画面的一层的 transform，它的 transform-origin 要写 0 0。 */
    css: () => (moved() ? `matrix(${matrix().join(", ")})` : "none"),
    /** three.js：放在场景最外面的一组（Group），里面的东西在画面上一起挪。镜头摆好以后调用。 */
    carry(group, camera) {
      group.matrixAutoUpdate = false;
      if (moved()) {
        camera.updateMatrixWorld();
        const turned = group.matrix.clone().fromArray(clip());
        group.matrix
          .copy(camera.matrixWorld)
          .multiply(camera.projectionMatrixInverse)
          .multiply(turned)
          .multiply(camera.projectionMatrix)
          .multiply(camera.matrixWorldInverse);
      } else group.matrix.identity();
      group.matrixWorldNeedsUpdate = true;
    },
  };
}

/** 世界里的几个点（THREE.Vector3）在画面上占多大一块：[左, 上, 右, 下]。有一个点在镜头后面就没有。 */
export function boxOf(points, camera) {
  camera.updateMatrixWorld();
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const point of points) {
    const seen = point.clone().applyMatrix4(camera.matrixWorldInverse);
    if (seen.z > -camera.near) return undefined;
    seen.applyMatrix4(camera.projectionMatrix);
    const [x, y] = [((seen.x + 1) * WIDTH) / 2, ((1 - seen.y) * HEIGHT) / 2];
    box[0] = Math.min(box[0], x);
    box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x);
    box[3] = Math.max(box[3], y);
  }
  return box;
}
