// 骑着龙的“人”：扁扁的一片，永远正对镜头。画法是 code/ren.js 的，这里加上三样三维里要的：跟着周围的光变亮变暗、
// 朝着光的那条边发亮、两只眼睛能各眨各的（朝你眨一只眼）。
import * as THREE from "three";
import { mix, paintRen, STAND } from "../../code/ren.js";

const SIDE = 1024,
  TALL = 512; // 画布里“人”多高，坐着的那一点在画布正中
/** 端端正正骑着，脸朝前（右边）。 */
export const PROUD = {
  ...STAND,
  hip: [-90, 90],
  top: [-84, 405],
  fl: [440, 95],
  fr: [215, -215],
  bl: -0.3,
  br: -0.55,
  flatl: 0,
  flatr: 0,
};
/** 头朝下扎着，两条腿朝天叉开（画的时候整个转半圈）。a、b 是左腿、右腿蹬到多少，0 到 1。fix 开头接着用，那边抄了一份（scenes/fix/open.js）。 */
export const legsUp = (a = 0, b = 0) => ({
  ...STAND,
  fl: [-330 - 40 * a, 250 * a],
  fr: [330 + 40 * b, 250 * b],
  bl: 0.5 - 0.5 * a,
  br: -0.8 + 0.5 * b,
  flatl: 1 - a,
  flatr: 1 - b,
});
/** 骑着，弓着身子死死夹住，被风吹得往后仰。 */
export const HUG = {
  ...STAND,
  hip: [30, 130],
  top: [-190, 345],
  fl: [-190, -230],
  fr: [230, -240],
  bl: 0.15,
  br: -0.15,
  flatl: 0,
  flatr: 0,
};
/** 飘着：两条腿张开乱蹬，k 是蹬到第几下。 */
export const drift = (k) => ({
  ...STAND,
  hip: [0, 330],
  top: [30 * Math.sin(k * 2.1), 640],
  fl: [-360 + 70 * Math.sin(k * 6.283), 150 + 110 * Math.cos(k * 6.283)],
  fr: [90 + 110 * Math.sin(k * 6.283 + 2), -110 + 60 * Math.cos(k * 6.283 + 1)],
  bl: -0.8,
  br: 0.6,
  flatl: 0,
  flatr: 0,
});
export { mix };

export function createSkyRider() {
  const canvas = Object.assign(document.createElement("canvas"), { width: SIDE, height: SIDE }),
    ctx = canvas.getContext("2d"),
    map = new THREE.CanvasTexture(canvas),
    uniforms = {
      uMap: { value: map },
      uLight: { value: new THREE.Color() },
      uRim: { value: new THREE.Color() },
      uWay: { value: new THREE.Vector2() },
    };
  map.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.ShaderMaterial({
    uniforms,
    alphaToCoverage: true,
    side: 2,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform sampler2D uMap; uniform vec3 uLight, uRim; uniform vec2 uWay; varying vec2 vUv;
void main(){ vec4 c = texture2D(uMap, vUv); float a = clamp((c.a - .5) / max(fwidth(c.a), .001) + .5, 0., 1.); if (a < .02) discard;
  c.rgb = mix(c.rgb, vec3(.93), step(c.a, .98) * step(.4, c.r));
  float edge = 1. - texture2D(uMap, vUv + uWay * .012, 1.5).a, wide = 1. - texture2D(uMap, vUv + uWay * .03, 3.).a, away = 1. - texture2D(uMap, vUv - uWay * .03, 3.5).a;
  vec3 k = c.rgb * uLight * (1. - .38 * away); k += c.rgb * uRim * (edge * .9 + wide * .35);
  gl_FragColor = vec4(k, a); }`,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material),
    group = new THREE.Group();
  group.add(plane);
  return {
    group,
    /** at 坐着的那一点；h 站起来有多高；rot 往左歪多少（弧度）；wink 只闭右边那只眼；light 照着它的光，rim 边上的光，way 光从画面的哪边来。 */
    set({
      at,
      h,
      pose,
      rot = 0,
      squash = 1,
      look = [0, 0],
      mood = "plain",
      blink = 0,
      wink = 0,
      camera,
      light,
      rim,
      way,
    }) {
      const one = { x: SIDE / 2, y: SIDE / 2, h: TALL, pose, look, mood, blink };
      ctx.clearRect(0, 0, SIDE, SIDE);
      paintRen(ctx, one);
      if (wink > 0.01) {
        // 头的正中往右那一半重画一遍，眼睛闭上，嘴角那边跟着挤一下
        const k = TALL / 949,
          x = SIDE / 2 + pose.top[0] * k;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x + 2, 0, SIDE, SIDE / 2 - (pose.top[1] - 190) * k);
        ctx.clip();
        ctx.clearRect(x + 2, 0, SIDE, SIDE / 2 - (pose.top[1] - 190) * k);
        paintRen(ctx, { ...one, blink: wink, mood: wink > 0.7 ? "shut" : mood });
        ctx.restore();
      }
      map.needsUpdate = true;
      group.position.copy(at);
      group.quaternion.copy(camera.quaternion);
      plane.rotation.z = rot;
      const size = (h * SIDE) / TALL;
      plane.scale.set(size, size * squash, 1);
      uniforms.uLight.value.setRGB(...light);
      uniforms.uRim.value.setRGB(...rim);
      const [x, y] = way,
        [cos, sin] = [Math.cos(-rot), Math.sin(-rot)];
      uniforms.uWay.value.set(x * cos - y * sin, x * sin + y * cos);
    },
  };
}
