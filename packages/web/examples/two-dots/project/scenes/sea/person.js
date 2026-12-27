// 骑在龙上的“人”：画在一张薄片上，永远正对镜头，会鼓腮帮子憋气，会“噗”地吐出来。
//   actor.set({ at, h, rot, pose, look, blink, mood, puff, flip, camera })   at 是屁股（脚下）那一点，h 是人高，世界单位
import * as THREE from "three";
import { mix, paintRen, REN_TALL, shape, STAND } from "../../code/ren.js";

const SIZE = 1024,
  TALL = 460, // 画布里“人”多高
  FEET = 690; // 脚下在画布的哪一行

/** 跨坐，正脸：两条腿夹在脖子两边。 */
const STRADDLE = {
  ...STAND,
  hip: [0, 175],
  top: [0, 470],
  fl: [-265, -300],
  fr: [265, -300],
  bl: -0.32,
  br: 0.32,
  flatl: 0,
  flatr: 0,
};
/** 侧着坐，脸朝左（尾巴那边），腿往左伸。和 sky 那一场的坐姿一样。 */
const SIDE = {
  ...STAND,
  hip: [90, 90],
  top: [84, 405],
  fl: [-430, 40],
  fr: [-390, -40],
  bl: 0.45,
  br: 0.3,
  flatl: 0,
  flatr: 0,
};
/** 趴着，死死抱住（和 sky 那一场一样）。 */
export const HUG = {
  ...STAND,
  hip: [170, 120],
  top: [-150, 205],
  fl: [-60, -150],
  fr: [60, -190],
  bl: 1,
  br: 0.8,
  flatl: 0,
  flatr: 0,
};
const turned = (p) => ({
  ...p,
  hip: [-p.hip[0], p.hip[1]],
  top: [-p.top[0], p.top[1]],
  fl: [-p.fr[0], p.fr[1]],
  fr: [-p.fl[0], p.fl[1]],
  bl: -p.br,
  br: -p.bl,
});
/** 骑着：side 从 -1 到 1，越靠两头身子越侧着，尾巴在那一边；0 是正脸，两条腿叉开。 */
export function ride(side, lean = 0) {
  const pose = mix(STRADDLE, side < 0 ? SIDE : turned(SIDE), Math.min(1, Math.abs(side)));
  return { ...pose, top: [pose.top[0] + lean, pose.top[1]] };
}

export function createActor() {
  const canvas = Object.assign(document.createElement("canvas"), { width: SIZE, height: SIZE }),
    ctx = canvas.getContext("2d"),
    picture = new THREE.CanvasTexture(canvas),
    material = new THREE.MeshBasicMaterial({
      map: picture,
      transparent: true,
      alphaTest: 0.3,
      side: 2,
    }),
    plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material),
    group = new THREE.Group();
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.anisotropy = 4;
  group.add(plane);
  return {
    group,
    /** 这一帧它多高（世界单位）、歪了多少度。 */
    tall: 1,
    rot: 0,
    set({
      at,
      h = 0.9,
      rot = 0,
      pose = STAND,
      look = [0, 0],
      blink = 0,
      mood = "plain",
      puff = 0,
      spout = -1,
      flip = 1,
      camera,
      bright = 1.3,
    }) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, SIZE, SIZE);
      const k = TALL / REN_TALL,
        head = shape(pose).head;
      if (puff > 0.01) {
        // 腮帮子：眼睛下面两个圆，跟着脑袋歪
        const [ux, uy] = head.up;
        ctx.setTransform(k * flip, 0, 0, -k, SIZE / 2, FEET);
        for (const s of [-1, 1]) {
          const x = head.top[0] - ux * 178 + uy * s * (34 + 48 * puff),
            y = head.top[1] - uy * 178 - ux * s * (34 + 48 * puff);
          ctx.fillStyle = "#f7f7f7";
          ctx.beginPath();
          ctx.ellipse(x, y, 40 + 38 * puff, 34 + 34 * puff, 0, 0, 7);
          ctx.fill();
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      }
      paintRen(ctx, { x: SIZE / 2, y: FEET, h: TALL, pose, look, mood, blink, flip });
      if (puff > 0.01) {
        const [ux, uy] = head.up;
        ctx.setTransform(k * flip, 0, 0, -k, SIZE / 2, FEET);
        for (const s of [-1, 1]) {
          const x = head.top[0] - ux * 182 + uy * s * (40 + 58 * puff),
            y = head.top[1] - uy * 182 - ux * s * (40 + 58 * puff);
          ctx.fillStyle = `rgb(255 120 130 / ${0.55 * puff})`;
          ctx.beginPath();
          ctx.ellipse(x, y, 26 + 14 * puff, 20 + 12 * puff, 0, 0, 7);
          ctx.fill();
        }
      }
      if (spout >= 0 && spout < 1) {
        // 噗：憋的那口气从嘴那里喷出去，一小口水雾，越飘越散
        const [ux, uy] = head.up,
          mx = head.top[0] - ux * 175,
          my = head.top[1] - uy * 175,
          far = 1 - (1 - spout) ** 3;
        ctx.setTransform(k * flip, 0, 0, -k, SIZE / 2, FEET);
        for (let i = 0; i < 40; i++) {
          const spread = Math.sin(i * 12.9) * 0.62,
            reach = (160 + 760 * Math.abs(Math.sin(i * 7.3 + 1))) * far + 60,
            // 往头顶那边喷，稍微散开
            dx = ux * Math.cos(spread) - uy * Math.sin(spread),
            dy = uy * Math.cos(spread) + ux * Math.sin(spread);
          ctx.fillStyle =
            i % 3
              ? `rgb(247 250 255 / ${0.85 * (1 - spout)})`
              : `rgb(160 226 226 / ${0.9 * (1 - spout)})`;
          ctx.beginPath();
          ctx.arc(
            mx + dx * (reach + 90),
            my + dy * (reach + 90),
            (i % 4 === 0 ? 92 : 38) * (0.5 + 0.9 * far),
            0,
            7,
          );
          ctx.fill();
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      }
      picture.needsUpdate = true;
      material.color.setScalar(bright);
      this.tall = h;
      this.rot = rot;
      group.position.set(...at);
      group.quaternion.copy(camera.quaternion);
      group.rotateZ((-rot * Math.PI) / 180);
      const side = (h * SIZE) / TALL;
      plane.scale.setScalar(side);
      plane.position.y = side * (FEET / SIZE - 0.5);
    },
  };
}
