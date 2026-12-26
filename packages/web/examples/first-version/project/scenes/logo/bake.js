// 载入时一次烘好的图：云的噪声、星球的地形和灯、星球上的云。之后每一帧只查图，不再算噪声。
import * as THREE from "three";
import { cloudTile, globeClouds, height, relief, wholeVertex } from "./glsl-bake.js";

/** 整张的一遍：给一段着色器，画进一张图。 */
export class Pass {
  constructor(renderer) {
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
    );
    this.renderer = renderer;
    this.quad = new THREE.Mesh(g);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    this.camera = new THREE.Camera();
  }
  draw(material, to) {
    this.quad.material = material;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.scene, this.camera);
  }
}
/** Pass 用的材质。head 接在着色器最前面。 */
export const passMaterial = (fragmentShader, uniforms = {}, head = "") =>
  new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: wholeVertex,
    fragmentShader: head + fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
  });
/** 一张能画进去的方图。 */
export const target = (size, more = {}) =>
  new THREE.WebGLRenderTarget(size, size, {
    type: THREE.HalfFloatType,
    depthBuffer: false,
    minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: true,
    ...more,
  });

/** 三张星球的图，一张比一张大：脚下 16 公里、60 公里、整个半球。 */
export const REACHES = [16e3, 62e3, 330e3];
/** 云的噪声马上烘；星球等 globe() 被叫到再烘。 */
export function bake(renderer, light) {
  const detail =
    `#define SEED 4.3, 1.9, 7.4\n` +
    (light
      ? "#define WARP 2\n#define FINE 7\n#define SIDES 5\n#define HOP 3.0\n"
      : "#define WARP 4\n#define FINE 11\n#define SIDES 10\n#define HOP 1.9\n");
  const pass = new Pass(renderer),
    once = (code, to, uniforms) => {
      const m = passMaterial(code, uniforms, detail);
      pass.draw(m, to);
      m.dispose();
    };
  const cloud = target(light ? 256 : 512, {
    type: THREE.UnsignedByteType,
    format: THREE.RedFormat,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
  });
  once(cloudTile, cloud);
  const globe = () => {
    const lands = [],
      lives = [];
    REACHES.forEach((reach, i) => {
      const size = light ? (i === 2 ? 768 : 448) : i === 2 ? 3072 : 1536,
        raw = target(size, {
          generateMipmaps: false,
          minFilter: THREE.LinearFilter,
          type: THREE.FloatType,
          format: THREE.RGFormat,
          magFilter: THREE.NearestFilter,
        });
      raw.texture.minFilter = THREE.NearestFilter;
      once(height, raw, { uReach: { value: reach } });
      const to = target(size, { count: 2, anisotropy: light ? 2 : 8 });
      to.textures[1].type = THREE.UnsignedByteType;
      once(relief, to, {
        uReach: { value: reach },
        uMap: { value: raw.texture },
        uTexels: { value: size },
      });
      raw.dispose();
      lands.push(to.textures[0]);
      lives.push(to.textures[1]);
    });
    const clouds = target(light ? 448 : 2048, {
      type: THREE.UnsignedByteType,
      format: THREE.RedFormat,
      anisotropy: light ? 1 : 8,
    });
    once(globeClouds, clouds, { uReach: { value: REACHES[2] } });
    return { lands, lives, clouds: clouds.texture };
  };
  return { cloud: cloud.texture, globe };
}
