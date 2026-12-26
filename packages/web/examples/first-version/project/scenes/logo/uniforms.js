// 着色器每一帧要的数：从 rig.js 算出来的这一刻，换算成镜头、标、光、冲击波各自的数。
// 长度都除以镜头到标的距离，从 17 米到几百公里都在同一个量级里，显卡的小数才够用。
import * as THREE from "three";
import { HEIGHT, WIDTH } from "../../code/things.js";
import { chase, seg, smooth } from "../../code/motion.js";
import { CITY_HIT, FOCAL, HITS, PULLS, RADIUS } from "./rig.js";

// 着色器的一个数，先占好位置
const vec2 = () => ({ value: new THREE.Vector2() });
const vec3 = () => ({ value: new THREE.Vector3() });
const vec4 = () => ({ value: new THREE.Vector4() });
const number = () => ({ value: 0 });

/** 全部的数，每个是什么在 glsl-common.js 和用它的着色器里写着。贴图由 main.js 填。 */
export const uniforms = {
  uView: { value: new THREE.Matrix4() },
  uCamera: vec3(),
  uMark: vec3(),
  uTurn: vec2(),
  uSunWay: vec3(),
  uFootprint: vec3(),
  uForward: vec3(),
  uRight: vec3(),
  uUp: vec3(),
  uCityWaves: vec2(),
  uSunAt: vec2(),
  uSunOnMark: vec2(),
  uAim: vec2(),
  uCorona: vec4(),
  uQuakes: vec2(),
  uShells: vec4(),
  uLens: { value: new THREE.Vector2(WIDTH / 2 / FOCAL, HEIGHT / 2 / FOCAL) },
  uDistance: number(),
  uSide: number(),
  uThick: number(),
  uFeet: number(),
  uRadius: number(),
  uTime: number(),
  uInCity: number(),
  uInSpace: number(),
  uDark: number(),
  uPixels: number(),
  uSunSize: number(),
  uSwallow: number(),
  uRimLight: number(),
  uLift: number(),
  uSunUp: number(),
  uFlying: number(),
  uNight: number(),
};

/** 镜头的投影：焦距 FOCAL 像素，看得见 0.02 到 60 倍“到标的距离”。 */
const lens = new THREE.Matrix4();
{
  const near = 0.02,
    far = 60;
  // prettier-ignore
  lens.set(
    (2 * FOCAL) / WIDTH, 0, 0, 0,
    0, (2 * FOCAL) / HEIGHT, 0, 0,
    0, 0, -(far + near) / (far - near), (-2 * far * near) / (far - near),
    0, 0, -1, 0,
  );
}
/** 镜头的朝向。 */
const facing = new THREE.Matrix4();

/** 日冕在这一拍亮一下：起得快，down 越大收得越快。 */
function flare(t, at, down) {
  const p = t - at + 0.05;
  return p <= 0 ? 0 : (1 - Math.exp(-p * 34)) ** 2 * Math.exp(-p * down) * 1.5;
}
/** 日冕一拍一拍被压细：[[时刻, 多宽（像素）], …]，在对数里走。 */
const squeeze = (t, stops) =>
  Math.exp(
    chase(
      t,
      stops.map(([at, wide]) => [at, Math.log(wide)]),
      { freq: 3.2, damping: 0.9 },
    ),
  );

/** 照这一刻的世界 s 填好全部的数。still 是标在城里最后的样子：拉出大气层以后，城里的楼不再接着被推开。 */
export function setUniforms(t, s, still) {
  const u = uniforms,
    k = 1 / s.distance;
  facing.set(...s.right, 0, ...s.up, 0, ...s.forward.map((v) => -v), 0, 0, 0, 0, 1);
  u.uView.value.multiplyMatrices(lens, facing);
  u.uCamera.value.set(...s.camera.map((v) => v * k));
  u.uMark.value.set(...s.center.map((v) => v * k));
  u.uTurn.value.set(Math.cos(s.turn), Math.sin(s.turn));
  u.uSunWay.value.set(...s.sunWay);
  u.uFootprint.value.set(still.center[0], still.center[2], still.side);
  u.uForward.value.set(...s.forward);
  u.uRight.value.set(...s.right);
  u.uUp.value.set(...s.up);
  u.uDistance.value = s.distance;
  u.uSide.value = s.side * k;
  u.uRadius.value = RADIUS * k;
  u.uThick.value = s.thick;
  u.uFeet.value = s.feet;
  u.uTime.value = t;
  u.uInCity.value = s.inCity;
  u.uInSpace.value = s.inSpace;
  u.uDark.value = s.dark;
  u.uNight.value = s.night;
  u.uPixels.value = s.pixels;
  u.uSwallow.value = s.swallowed;
  u.uSunAt.value.set(...s.disc);
  u.uSunSize.value = s.sunSize;
  u.uSunOnMark.value.set(...s.sunCell);
  u.uAim.value.set(...s.screen);
  u.uFlying.value = t > PULLS[0] ? 1 : 0;
  u.uCityWaves.value.set(t - 0.715, t - CITY_HIT + 0.02);
  u.uQuakes.value.set(t - 1.47, t - 1.84);
  u.uShells.value.set(...HITS.slice(2).map((at) => t - at + 0.045));
  u.uSunUp.value = smooth(seg(t, 1.5, 1.66));
  // 标一上来就从纸面上浮起来，影子跟着出来
  u.uLift.value = chase(
    t,
    [
      [0, 0],
      [0.0, 1],
    ],
    { freq: 4, damping: 0.7 },
  );
  // 日冕：每一拍亮一下，然后被压得更细
  const beat = flare(t, HITS[4], 7) + flare(t, HITS[5], 8),
    swell = 0.1 * Math.sin((t - 2.25) * 17) * seg(t, 2.3, 2.4);
  u.uCorona.value.set(
    squeeze(t, [
      [0, 9],
      [2.2, 5.5],
      [2.59, 2.6],
    ]),
    0.55 + 0.45 * beat,
    squeeze(t, [
      [0, 110],
      [2.24, 88],
      [2.6, 60],
    ]),
    0.72 + 0.45 * beat + swell,
  );
  u.uRimLight.value = 1 + beat;
}
