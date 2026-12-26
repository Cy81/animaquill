// 开头那一下：接着上一个镜头，一问一答停够了，被一把拽走。画在底是透明的 WebGL 画布上，拽完就空了。
import { smooth } from "../../code/motion.js";
import { SOFT, THREE, cover, finish, lamps, light } from "../../code/page/gfx.js";
import {
  FOV,
  PULLED,
  REPLY_VIEW,
  TIMES,
  aim,
  createFont,
  createReply,
  createWall,
  ground,
} from "../../code/page/reply.js";

/** 拽完的时刻；过了 EMPTY 画布上就什么都没有了。 */
export const OUT = TIMES.tug - TIMES.cut + PULLED;
const EMPTY = OUT + 0.08;
/** 上一个镜头的黑还剩多少：字正飞走时，后面已经在倒着放了。 */
export const night = (t) => 1 - smooth((t - OUT + 0.09) / 0.07);

/** 给回每一帧怎么画。things 是能挪的四样：bubble、answer、past、sign。 */
export function createTalk(canvas, things) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: false,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(1);
  renderer.setSize(1080, 1920, false);
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(FOV, 1080 / 1920, 4, 9000),
    show = finish(renderer, { scale: SOFT ? 1 : 1.5 }),
    shine = lamps(renderer, 540, 960);
  const wall = createWall(),
    poseReply = createReply(scene, camera, createFont(), things),
    vignette = cover("vignette", 5);
  scene.add(wall, vignette);
  return (t) => {
    if (t >= EMPTY) {
      renderer.setRenderTarget(null);
      renderer.clear();
      return;
    }
    const black = night(t);
    aim(camera, REPLY_VIEW);
    poseReply(TIMES.cut + t);
    wall.u.uAlpha.value = black;
    wall.visible = black > 0;
    vignette.u.uI.value = 0.42 * black;
    light.uArea.value.set(...ground(camera));
    shine();
    show(scene, camera, 0.24);
  };
}
