// AI 的笔：一道荧光绿的亮线，沿着龙走的路窜，头亮尾暗，永远正对镜头。
import * as THREE from "three";
import { clamp, lerp, noise } from "../../code/motion.js";

const COUNT = 220;
export function createTrail() {
  const where = new Float32Array(COUNT * 6),
    way = new Float32Array(COUNT * 6),
    info = new Float32Array(COUNT * 4),
    index = [];
  for (let i = 0; i < COUNT - 1; i++)
    index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.BufferAttribute(where, 3));
  shape.setAttribute("aWay", new THREE.BufferAttribute(way, 3));
  shape.setAttribute("aInfo", new THREE.BufferAttribute(info, 2));
  shape.setIndex(index);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uShow: { value: 1 }, uThick: { value: 0.05 } },
    vertexShader: `attribute vec3 aWay; attribute vec2 aInfo; uniform float uThick; varying vec2 vIn;
void main(){ vIn = aInfo; vec4 p = modelViewMatrix * vec4(position, 1.); vec3 w = (modelViewMatrix * vec4(aWay, 0.)).xyz; vec3 n = cross(w, p.xyz); float l = length(n); n /= max(l, 1e-4);
  p.xyz += n * aInfo.y * uThick * (.25 + .75 * aInfo.x); gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform float uShow; varying vec2 vIn;
void main(){ float core = pow(max(0., 1. - abs(vIn.y)), 1.6), a = pow(vIn.x, .8); gl_FragColor = vec4(mix(vec3(.50, .95, .14) * 2., vec3(1.8, 2.1, 1.3), pow(core, 5.) * vIn.x), clamp(core * 1.8, 0., 1.) * a * uShow); }`,
  });
  const mesh = new THREE.Mesh(shape, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  const head = new THREE.Vector3();
  return {
    mesh,
    /** 笔尖在哪。set 的 shift(走了多远) 给每一点挪多少。 */
    head,
    set({ path, t, from, to, shift, show }) {
      mesh.visible = show > 0.001 && to > from + 0.01;
      head.set(...path.point(to));
      if (!mesh.visible) return;
      material.uniforms.uShow.value = show;
      material.uniforms.uThick.value = 0.1 + 0.02 * noise(t * 20, 3);
      for (let i = 0; i < COUNT; i++) {
        const k = i / (COUNT - 1),
          s = lerp(from, to, k),
          p = path.point(s).map((v, n) => v + shift(s)[n]),
          a = path.ahead(s),
          alive = clamp(k * 1.02);
        for (const j of [0, 1]) {
          where.set(p, (i * 2 + j) * 3);
          way.set(a, (i * 2 + j) * 3);
          info.set([alive, j ? 1 : -1], (i * 2 + j) * 2);
        }
      }
      for (const name of ["position", "aWay", "aInfo"]) shape.attributes[name].needsUpdate = true;
    },
  };
}
