// 骑在龙上的“人”。和 code/dragon 里的骑手一样是一张正对镜头的薄片，多了几样行头：帽子、围巾、墨镜、伞。
import * as THREE from "three";
import { ride } from "../../code/dragon/dragon.js";
import { paintRen, REN_TALL, shape } from "../../code/ren.js";

const line = (ctx, points, width, color) => {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  Object.assign(ctx, { lineWidth: width, strokeStyle: color, lineCap: "round", lineJoin: "round" });
  ctx.stroke();
};
/** 在脑袋的坐标里画：原点是头顶，x 往右，y 往下，1000 是一个字高。 */
const WEAR = {
  glasses(ctx) {
    ctx.fillStyle = "#101014";
    for (const x of [-104, 8]) {
      ctx.beginPath();
      ctx.roundRect(x, 58, 96, 66, [10, 10, 34, 34]);
      ctx.fill();
    }
    line(
      ctx,
      [
        [-108, 70],
        [108, 70],
      ],
      18,
      "#101014",
    );
    line(
      ctx,
      [
        [-84, 76],
        [-58, 108],
      ],
      9,
      "#ffffffb0",
    );
    line(
      ctx,
      [
        [28, 76],
        [54, 108],
      ],
      9,
      "#ffffffb0",
    );
  },
  cap(ctx) {
    ctx.fillStyle = "#e23b4e";
    ctx.beginPath();
    ctx.moveTo(-104, 34);
    ctx.bezierCurveTo(-110, -110, 110, -110, 104, 34);
    ctx.fill();
    ctx.fillStyle = "#fff4e6";
    {
      ctx.beginPath();
      ctx.roundRect(-116, 8, 232, 50, 25);
      ctx.fill();
    }
    {
      ctx.beginPath();
      ctx.arc(0, -92, 40, 0, 7);
      ctx.fill();
    }
  },
  umbrella(ctx, t) {
    ctx.rotate(-0.16 + Math.sin(t * 9) * 0.03);
    line(
      ctx,
      [
        [70, 260],
        [70, -330],
      ],
      16,
      "#3c3c46",
    );
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? "#fff1d6" : "#ff5a4d";
      const a = -330 + i * 110 + 70,
        b = a + 110,
        mid = 70;
      ctx.beginPath();
      ctx.moveTo(mid, -400);
      ctx.quadraticCurveTo(a + (mid - a) * 0.25, -370, a, -170);
      ctx.quadraticCurveTo((a + b) / 2, -215, b, -170);
      ctx.quadraticCurveTo(b + (mid - b) * 0.25, -370, mid, -400);
      ctx.fill();
    }
  },
};
/** 围巾在脖子上，尾巴往后飘。 */
function scarf(ctx, head, t) {
  const [x, y] = [head.top[0] - head.up[0] * 190, head.top[1] - head.up[1] * 190],
    tail = Array.from({ length: 9 }, (_, i) => [
      x - 70 - i * 42,
      y + 4 + Math.sin(t * 13 - i * 0.8) * i * 8 + i * 5,
    ]);
  line(ctx, tail, 62, "#b92a40");
  line(
    ctx,
    [
      [x - 74, y],
      [x + 74, y - 6],
    ],
    72,
    "#e23b4e",
  );
}

export function createRider() {
  const S = 1024,
    canvas = Object.assign(document.createElement("canvas"), { width: S, height: S }),
    ctx = canvas.getContext("2d"),
    picture = new THREE.CanvasTexture(canvas),
    plane = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        map: picture,
        transparent: true,
        alphaTest: 0.02,
        side: THREE.DoubleSide,
      }),
    ),
    group = new THREE.Group();
  picture.colorSpace = THREE.SRGBColorSpace;
  group.add(plane);
  return {
    group,
    /** 两只眼睛在世界里的哪一点（刚 set 过的那一刻）。 */
    eyes: (pose, look) => {
      const { top, up } = shape(pose).head,
        k = 0.4 / REN_TALL;
      return [-37, 37].map((side) => {
        const x = side + look[0] * 24,
          x0 = top[0] + up[1] * x - up[0] * 92,
          y0 = top[1] - up[0] * x - up[1] * 92;
        return plane.localToWorld(new THREE.Vector3(x0 * k, y0 * k - 0.22, 0));
      });
    },
    /** at 是屁股那一点（世界坐标），h 是“人”字多高；wear 是 { glasses, cap, scarf, umbrella } 各 0 或 1。 */
    set({
      at,
      h = 1.2,
      pose = ride(),
      rot = 0,
      look = [0, 0],
      mood = "plain",
      blink = 0,
      wear = {},
      t = 0,
      camera,
      fill = "#f7f7f7",
    }) {
      const tall = S * 0.4,
        k = tall / REN_TALL,
        head = shape(pose).head;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, S, S);
      paintRen(ctx, { x: S / 2, y: S * 0.72, h: tall, pose, look, mood, blink, fill });
      ctx.translate(S / 2, S * 0.72);
      ctx.save();
      ctx.scale(k, -k);
      if (wear.scarf) scarf(ctx, head, t);
      ctx.restore();
      ctx.scale(k, k);
      ctx.translate(head.top[0], -head.top[1]);
      ctx.rotate(Math.atan2(head.up[0], head.up[1]));
      for (const name of ["glasses", "cap", "umbrella"])
        if (wear[name]) {
          ctx.save();
          const pop = wear[name];
          ctx.scale(pop, pop);
          WEAR[name](ctx, t);
          ctx.restore();
        }
      picture.needsUpdate = true;
      group.position.copy(at);
      group.quaternion.copy(camera.quaternion);
      plane.rotation.z = rot;
      plane.scale.setScalar(h / 0.4);
      plane.position.set(0, (0.22 * h) / 0.4, 0); // 屁股那一点在画布 0.72 的高度，挪到 at 上
      group.updateMatrixWorld(true);
    },
  };
}
