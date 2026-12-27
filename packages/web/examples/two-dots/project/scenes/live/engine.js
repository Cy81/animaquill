// 画面怎么一层层叠出来：
//   1 龙、人、花瓣这些三维的东西画到一张透明的图上（hero）；
//   2 每个世界是一支着色器：自己画背景，再把 hero 照自己的画风重画一遍。动作在第 1 步，所以换世界不断；
//   3 换世界的 0.15 秒里两个世界都画，圆圈里是新的，圆圈外是旧的；
//   4 最后漫光、收颜色、加一点颗粒，左半边那个老窗口也在这一步贴上去。
import * as THREE from "three";
import { BLOOM, FINISH, FULL, NOISE } from "./glsl.js";

const W = 1080,
  H = 1920;

export function createEngine(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: "high-performance",
  });
  renderer.setSize(W, H, false);
  renderer.autoClear = false;
  const target = (w, h, more) =>
    new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearMipmapLinearFilter,
      generateMipmaps: true,
      ...more,
    });
  const hero = target(W, H, {
      samples: 4,
      depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType),
    }),
    stances = [0, 1, 2].map(() => target(1024, 512, { samples: 4 })), // 一个姿势一张：画在一张上，每画一个，整张都要重新收一遍
    out = target(W, H, { depthBuffer: false }),
    glow = target(W / 2, H / 2, {
      depthBuffer: false,
      generateMipmaps: false,
      minFilter: THREE.LinearFilter,
    }), // 漫光本来就是糊的，画一半大就够
    noise = new THREE.WebGLRenderTarget(512, 512, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearMipmapLinearFilter,
      generateMipmaps: true,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      depthBuffer: false,
    });

  // 铺满画面的一个三角形，所有整屏的着色器都画在它上面
  const flat = new THREE.Scene(),
    eye = new THREE.Camera(),
    shape = new THREE.BufferGeometry();
  shape.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
  );
  const sheet = new THREE.Mesh(shape);
  sheet.frustumCulled = false;
  flat.add(sheet);
  const pass = (material, to) => {
    sheet.material = material;
    renderer.setRenderTarget(to);
    renderer.render(flat, eye);
  };
  const shader = (fragmentShader, uniforms) =>
    new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULL,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
    });

  pass(shader(NOISE, {}), noise);

  // 所有世界共用的一份参数
  const shared = {
    uHero: { value: hero.texture },
    uDepth: { value: hero.depthTexture },
    uNoise: { value: noise.texture },
    uT: { value: 0 },
    uScroll: { value: 0 }, // 飞了多远（一个画面宽是 1）
    uShift: { value: 0 }, // 画面的中心往右挪了多少像素（左半边被占着的时候）
    uWipe: { value: new THREE.Vector4() }, // 圆心 x、y，半径，1 画外面 2 画里面 0 全画
    uEyes: { value: Array.from({ length: 4 }, () => new THREE.Vector3()) }, // 龙的两只眼、人的两只眼：在画面哪里，多大（像素）
  };
  const bloom = shader(BLOOM, { uOut: { value: out.texture } });
  const finish = shader(FINISH, {
    uGlow: { value: glow.texture },
    uOut: { value: out.texture },
    uNoise: { value: noise.texture },
    uLeft: { value: null },
    uSplit: { value: 0 },
    uSlide: { value: 0 },
    uWall: { value: 0 },
    uBloom: { value: 0.5 },
    uT: shared.uT,
    uRing: { value: new THREE.Vector4() },
    uSharp: { value: 0 },
  });
  return {
    renderer,
    shared,
    stances: stances.map((each) => each.texture),
    finish: finish.uniforms,
    /** 写一个世界：fragment 是着色器，own 是它自己的参数。 */
    world: (fragment, own = {}) => shader(fragment, { ...shared, ...own }),
    /** 把三维的场景画到 hero。keep 是不擦掉原来的，接着往上画。 */
    actors(scene, camera, keep = false) {
      renderer.setRenderTarget(hero);
      renderer.setClearColor(0, 0);
      if (!keep) renderer.clear();
      renderer.render(scene, camera);
    },
    /** 画一条替身（再来九条、迟到的那条）到第 row 张。 */
    double(scene, camera, row) {
      renderer.setRenderTarget(stances[row]);
      renderer.setClearColor(0, 0);
      renderer.clear();
      renderer.render(scene, camera);
    },
    paint: (material) => pass(material, out),
    /** 每个世界先画到一个点上：着色器在这里编译好。 */
    warm(materials) {
      const dot = target(1, 1, { depthBuffer: false, generateMipmaps: false });
      for (const each of [...materials, bloom, finish]) {
        sheet.material = each;
        renderer.compile(flat, eye);
      }
      for (const each of [...materials, bloom]) pass(each, dot);
      dot.dispose();
    },
    show() {
      if (finish.uniforms.uBloom.value > 0) pass(bloom, glow);
      pass(finish, null);
    },
  };
}
