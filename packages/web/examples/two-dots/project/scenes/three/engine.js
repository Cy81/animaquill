// 画面怎么一层层叠：三维的东西画到一张高亮度的图上，亮的地方糊开成漫光，最后收成屏幕的颜色。
import * as THREE from "three";
import { DOWN, FINISH, FULL, NOISE, UP } from "./glsl.js";

const W = 1080,
  H = 1920;

export function createEngine(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: "high-performance",
  });
  renderer.debug.checkShaderErrors = false; // 一个个查错要干等着，编好得慢
  renderer.setSize(W, H, false);
  const target = (w, h, more) =>
    new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...more });
  const main = target(W, H, { samples: 4, depthBuffer: true }),
    noise = new THREE.WebGLRenderTarget(512, 512, {
      depthBuffer: false,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      minFilter: THREE.LinearMipmapLinearFilter,
      generateMipmaps: true,
    }),
    sizes = [2, 4, 8, 16, 32].map((k) => [Math.round(W / k), Math.round(H / k)]),
    down = sizes.map(([w, h]) => target(w, h)),
    up = sizes.slice(0, -1).map(([w, h]) => target(w, h));

  // 铺满画面的一个三角形，整屏的着色器都画在它上面
  const flat = new THREE.Scene(),
    eye = new THREE.Camera(),
    sheet = new THREE.Mesh(
      new THREE.BufferGeometry().setAttribute(
        "position",
        new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
      ),
    );
  sheet.frustumCulled = false;
  flat.add(sheet);
  const shader = (fragmentShader, uniforms) =>
    new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULL,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
    });
  const pass = (material, to) => {
    sheet.material = material;
    renderer.setRenderTarget(to);
    renderer.render(flat, eye);
  };
  pass(shader(NOISE, {}), noise);

  /** 台上每一种材质共用的参数。 */
  const shared = {
    uT: { value: 0 },
    uBeat: { value: 0 },
    uPower: { value: 1 }, // 灯开了多少
    uEye: { value: new THREE.Vector3() },
    uWashA: { value: new THREE.Color() }, // 左边、右边染的颜色
    uWashB: { value: new THREE.Color() },
    uKey: { value: new THREE.Color() }, // 主灯
    uDusk: { value: new THREE.Color() }, // 不开灯时天上的一点光
    uHaze: { value: new THREE.Color() }, // 烟的颜色
    uHazeK: { value: 0.02 },
    uNoise: { value: noise.texture },
  };
  const shrink = down.map((_, i) =>
    shader(DOWN, {
      uFrom: { value: i ? down[i - 1].texture : main.texture },
      uStep: {
        value: new THREE.Vector2(1 / (i ? sizes[i - 1][0] : W), 1 / (i ? sizes[i - 1][1] : H)),
      },
      uFirst: { value: i ? 0 : 1 },
    }),
  );
  const grow = up.map((_, i) =>
    shader(UP, {
      uFrom: { value: i === up.length - 1 ? down[i + 1].texture : up[i + 1].texture },
      uSame: { value: down[i].texture },
      uStep: { value: new THREE.Vector2(1 / sizes[i + 1][0], 1 / sizes[i + 1][1]) },
      uMix: { value: 0.9 },
    }),
  );
  const finish = shader(FINISH, {
    uFrom: { value: main.texture },
    uGlow: { value: up[0].texture },
    uNoise: { value: noise.texture },
    uT: shared.uT,
    uBloom: { value: 0.2 },
    uDark: { value: 0 },
    uSoft: { value: 0 },
    uMid: { value: new THREE.Vector2(540, 960) },
    uSunA: { value: new THREE.Vector4() }, // 两盏对着镜头的灯：x、y、—、多亮
    uSunB: { value: new THREE.Vector4() },
    uSunCA: { value: new THREE.Color() },
    uSunCB: { value: new THREE.Color() },
  });
  return {
    renderer,
    shared,
    finish: finish.uniforms,
    /** 所有着色器一起交给显卡去编，不一个等一个。 */
    compile(scene, camera) {
      renderer.setRenderTarget(main);
      renderer.compile(scene, camera);
    },
    /** 只画最上面 tall 像素：再往下被面板盖死了，不用画。多画 200，好让漫光照常透上来。 */
    render(scene, camera, tall = H) {
      const deep = Math.min(H, Math.ceil(tall + 200));
      main.scissorTest = false;
      renderer.setRenderTarget(main);
      if (tall < H) {
        renderer.clear();
        main.scissor.set(0, H - deep, W, deep);
        main.scissorTest = true;
        renderer.setRenderTarget(main);
      }
      renderer.render(scene, camera);
      shrink.forEach((m, i) => pass(m, down[i]));
      for (let i = up.length - 1; i >= 0; i--) pass(grow[i], up[i]);
      renderer.setScissor(0, H - Math.min(H, Math.ceil(tall)), W, Math.min(H, Math.ceil(tall)));
      renderer.setScissorTest(tall < H);
      pass(finish, null);
      renderer.setScissorTest(false);
    },
  };
}
