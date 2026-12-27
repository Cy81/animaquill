// 上一场的结尾：一万条龙叠成的山。看得见脸的那些，是同一条龙另外画的三个姿势，贴在一张张片子上，各染一个颜色；1.5 秒时炸开飞走。
// 画法抄自 scenes/live/crowd.js，接头的时候颜色和样子对得上。
import * as THREE from "three";
import { clamp, ease, random } from "../../code/motion.js";

const TINTS = [
  0xff5a4d, 0xffb52e, 0x3fa4ff, 0, 0xff7fb8, 0xffd23a, 0, 0xff8a3a, 0x8f7bff, 0, 0xffb52e, 0,
  0xff5a4d, 0, 0x3fa4ff,
];
/** 从上往下一层比一层多：[层, 这一层的第几个, 这一层几个, 前面 0 还是后面 1]。 */
const HEAP = [
  ...[2, 3, 4, 5, 5, 6, 6].flatMap((n, row) => Array.from({ length: n }, (_, i) => [row, i, n, 0])),
  ...[2, 4, 6, 7, 8].flatMap((n, row) => Array.from({ length: n }, (_, i) => [row + 1, i, n, 1])),
];
/* 上一场最后一刻的镜头。把那边的一点搬到这边来，在画面上还是同一个位置、同样大：第一帧就接得上 */
const THERE = new THREE.Vector3(0.5, 0.9, 19.68),
  AHEAD = new THREE.Vector3(0, -2, 0).sub(THERE).normalize(),
  SIDE = new THREE.Vector3().crossVectors(AHEAD, new THREE.Vector3(0, 1, 0)).normalize(),
  OVER = new THREE.Vector3().crossVectors(SIDE, AHEAD),
  DEEP = Math.tan((17.5 * Math.PI) / 180) / Math.tan((20 * Math.PI) / 180);
/** 这边第一帧的镜头在哪，平着往前看。 */
export const START = [-0.1, 1.2, 26.43];
export const fromLive = (p) => {
  const v = new THREE.Vector3(...p).sub(THERE);
  return [START[0] + v.dot(SIDE), START[1] + v.dot(OVER), START[2] - v.dot(AHEAD) * DEEP];
};
/** 山顶那条龙的头在哪。 */
export const PEAK = fromLive([0.55, -0.32, 1.15]);
/** 1.5 秒炸开，到 GONE 就没了。 */
export const BURST = 1.5,
  GONE = 2.05;

export function createHeap(renderer, dragon) {
  const picture = new THREE.WebGLRenderTarget(1024, 1536, {
      type: THREE.HalfFloatType,
      samples: 4,
      minFilter: THREE.LinearMipmapLinearFilter,
      generateMipmaps: true,
    }),
    alone = new THREE.Scene(),
    eye = new THREE.PerspectiveCamera(20, 2, 0.1, 100),
    group = new THREE.Group(),
    plane = new THREE.PlaneGeometry(2, 1),
    r = random(31),
    cards = [...HEAP, null].map((spot, n) => {
      const color = TINTS[(spot ? n : 8) % TINTS.length], // 最后一张是迟到的那条，紫的
        mesh = new THREE.Mesh(
          plane,
          new THREE.ShaderMaterial({
            side: THREE.DoubleSide,
            transparent: true,
            premultipliedAlpha: true,
            uniforms: {
              uFrom: { value: picture.texture },
              uColor: { value: new THREE.Color(color) },
              uOwn: { value: color ? 0 : 1 },
              uRow: { value: !spot ? 0 : n === 6 ? 1 : n % 3 },
              uAir: { value: spot ? spot[3] * 0.35 : 0 },
            },
            vertexShader: `uniform float uRow; varying vec2 v; void main(){ v = vec2(uv.x, (clamp(uv.y, .004, .996) + uRow) / 3.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
            // 只染身子，眼白和牙不染
            fragmentShader: `uniform sampler2D uFrom; uniform vec3 uColor; uniform float uOwn, uAir; varying vec2 v;
void main(){ vec4 h = texture2D(uFrom, v); if (h.a < .3) discard; vec3 k = h.rgb / h.a; float l = dot(k, vec3(.3,.59,.11)), w = smoothstep(.5, .72, min(k.r, min(k.g, k.b)));
  vec3 c = mix(uColor * .10, uColor, smoothstep(.0, .34, l)) + smoothstep(.35, .95, l) * .35; c = mix(mix(c, k, w), k, uOwn); gl_FragColor = vec4(mix(c, vec3(.62, .3, .36), uAir) * h.a, h.a); }`,
          }),
        );
      group.add(mesh);
      const one = { mesh, a: r(), b: r(), c: r() };
      r();
      return one;
    });
  eye.position.set(0.2, 0.9, 7.8);
  eye.lookAt(0, -0.1, 0);
  eye.updateMatrixWorld();

  return {
    group,
    /** 先把三个姿势画好。会借用那条龙，画完由 main.js 再摆回去。 */
    paint(t) {
      const home = dragon.group.parent;
      alone.add(dragon.group);
      dragon.light({
        key: [3, 6, 6],
        keyColor: "#fff4e0",
        keyPower: 1.2,
        rim: "#ffe0a0",
        rimPower: 1,
        sky: "#c0c8e0",
        ground: "#604860",
        fogFrom: 300,
        fogTo: 900,
      });
      renderer.setRenderTarget(picture);
      renderer.setClearColor(0, 0);
      for (let row = 0; row < 3; row++) {
        // 眼冒金星的、翻着白眼的、压扁了还在笑的。身子在脸后面盘着
        const s = t + 16 + row * 1.7,
          pant = 0.5 + 0.5 * Math.sin(s * 14);
        dragon.set({
          spine: (u) => [
            Math.cos(1.9 + u * 12) * (0.9 + 0.9 * u) * 1.25,
            -0.35 + 0.5 * Math.sin(u * 9 + row) - 0.5 * u,
            Math.sin(1.9 + u * 12) * (0.9 + 0.9 * u) * 0.6 - 1.6,
          ],
          head: {
            at: [0, 0.08, 0],
            look: [[-1.5, 0.5, 2.5][row], -0.1 + 0.15 * pant, 7],
            roll: [0.28, -0.12, 0.1][row] + 0.05 * Math.sin(s * 5),
          },
          jaw: [0.35, 0.75 + 0.2 * pant, 0.15][row],
          eyes:
            t < 1.45
              ? {
                  left: row === 1 ? 0 : 1,
                  right: row === 1 ? 0 : 1,
                  mood: ["dizzy", "sad", "happy"][row],
                }
              : { left: 1, right: 1, mood: "wide" },
          t: s,
        });
        picture.viewport.set(0, row * 512, 1024, 512);
        picture.scissor.set(0, row * 512, 1024, 512);
        picture.scissorTest = true;
        renderer.setRenderTarget(picture);
        renderer.clear();
        renderer.render(alone, eye);
      }
      home.add(dragon.group);
    },
    draw(t, camera) {
      const calm = clamp(t / 0.4);
      cards.forEach(({ mesh, a, b, c }, n) => {
        const [row, i, count, behind] = HEAP[n] ?? [0, 0, 3, 0],
          late = n === HEAP.length,
          e = ease.inQuad(clamp((t - BURST - 0.02 * row) / 0.42)),
          side = i - (count - 1) / 2 + (a - 0.5) * 0.4,
          breath = 0.03 * calm * Math.sin(t * 13 + n),
          squash = !late && row > 2 ? 0.1 : 0,
          [x, y, z] = fromLive(
            late
              ? [-2.25, -0.65, 3.4]
              : [
                  (i - (count - 1) / 2) * 2.05 + (a - 0.5) * 0.5,
                  -1.9 - row * 1.28 + (b - 0.5) * 0.3,
                  -0.3 + row * 0.5 + c * 0.3 - behind * 4.5,
                ],
          );
        mesh.position.set(x + side * 5 * e, y + e * (5 - row * 0.4) * (0.6 + b), z - e * 6);
        mesh.quaternion.copy(camera.quaternion);
        mesh.rotateZ((late ? -0.25 : (a - 0.5) * 0.6) + e * (b - 0.5) * 7);
        const wide = (late ? 2.5 : 2.25) * (1 - 0.5 * e);
        mesh.scale.set(
          wide * (late || (i + row) % 2 === 1 ? 1 : -1) * (1 + squash),
          wide * (1 - squash) * (1 + breath),
          1,
        );
      });
    },
  };
}
