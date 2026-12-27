// 《就差两点》最后那个世界。两种画法共用一套收尾（漫光、调色、颗粒）：
//   world.dark({…})   炸开以前：黑，一束光，一个“人”（dark.js）
//   world.draw({…})   炸开以后：海、城、桥、人海、云、月亮，当中一座烧着的“火”
// 所有的量都由外面按时刻给，这里不记任何东西，所以跳着看、倒着看都对。
import * as THREE from "three";
import { NOISE } from "./glsl.js";
import { bakeGlyph } from "./glyph.js";
import { createMoon } from "../../../code/moon.js";
import { SKY } from "./sky.js";
import { createSea } from "./sea.js";
import { createCity } from "./city.js";
import { createCrowd } from "./crowd.js";
import { BURSTS, createLights } from "./lights.js";
import { VOLUME } from "./volume.js";
import { COMPOSE, DOWN, FINISH, FULL, UP } from "./finish.js";
import { DARK, DUST_F, DUST_V } from "./dark.js";
import { random } from "../../../code/motion.js";

const NEAR = 0.4,
  FAR = 3000,
  HERO = 1024;

export function createWorld(canvas) {
  const density = globalThis.aq?.view?.pixelRatio ?? 1,
    W = Math.round(1080 * density),
    H = Math.round(1920 * density);
  Object.assign(canvas, { width: W, height: H });
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.autoClear = false;
  const half = {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    },
    target = (w, h, more) =>
      new THREE.WebGLRenderTarget(Math.max(2, Math.round(w)), Math.max(2, Math.round(h)), {
        ...half,
        ...more,
      });
  const main = target(W, H, {
      depthBuffer: true,
      samples: 4,
      depthTexture: new THREE.DepthTexture(W, H, THREE.FloatType),
    }),
    volume = target(W / 2, H / 2),
    whole = target(W, H),
    down = Array.from({ length: 7 }, (_, i) => target(W / 2 ** (i + 1), H / 2 ** (i + 1))),
    up = down.slice(0, -1).map((t) => target(t.width, t.height));

  // “人”画在这张小图上
  const heroCanvas = Object.assign(document.createElement("canvas"), { width: HERO, height: HERO }),
    ctx = heroCanvas.getContext("2d"),
    heroMap = new THREE.CanvasTexture(heroCanvas);
  Object.assign(heroMap, {
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    premultiplyAlpha: true,
    colorSpace: THREE.NoColorSpace,
  });

  const uniforms = {},
    u = (name, value) => (uniforms[name] ??= { value });
  for (const name of "uT uU uSky uFire uWave uYaw uPump uLevel uLamps uCloud uTop uSurge uFade uAberr uCorner uRound uBeam uGold uKindle uPull uRise uFirst uFace uCalm uEyes".split(
    " ",
  ))
    u(name, 0);
  for (const name of "uEye uFireAt uRight uFlash".split(" ")) u(name, new THREE.Vector3());
  for (const name of "uMoon uHeroAt uAi uInto".split(" ")) u(name, new THREE.Vector4());
  for (const name of "uFrom uSame uGlow uNoise".split(" ")) u(name, null);
  u("uSize", 1);
  u("uPx", density);
  u("uFocus", 2059);
  u("uFull", new THREE.Vector2(W, H));
  u("uClip", new THREE.Vector2(NEAR, FAR));
  u("uStep", new THREE.Vector2());
  u("uInvProj", new THREE.Matrix4());
  u("uCam", new THREE.Matrix4());
  u("uHand", new THREE.Matrix4());
  u("uGlyph", bakeGlyph());
  u("uHero", heroMap);
  u("uDepth", main.depthTexture);
  u("uScene", main.texture);
  u("uVolume", volume.texture);
  u(
    "uRings",
    Array.from({ length: 4 }, () => new THREE.Vector4()),
  );
  u("uReveal", new THREE.Vector4(0, 0, 9999, 1));
  u("uFlares", [new THREE.Vector4(), new THREE.Vector4()]);
  u("uDots", [new THREE.Vector4(), new THREE.Vector4()]);
  u(
    "uBursts",
    Array.from({ length: BURSTS }, () => new THREE.Vector4()),
  );
  u(
    "uTints",
    Array.from({ length: BURSTS }, () => new THREE.Vector4()),
  );
  const assign = (values) => {
    for (const [name, value] of Object.entries(values)) {
      const slot = uniforms[name];
      if (Array.isArray(value) && Array.isArray(slot.value))
        slot.value.forEach((v, i) => v.set(...(value[i] ?? [0, 0, 0, 0])));
      else if (Array.isArray(value)) slot.value.set(...value);
      else slot.value = value;
    }
  };

  // 一张铺满画面的三角形，画各种整幅的着色器
  const tri = new THREE.BufferGeometry();
  tri.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
  );
  const flat = new THREE.Camera(),
    screen = new THREE.Scene(),
    sheet = new THREE.Mesh(tri);
  sheet.frustumCulled = false;
  screen.add(sheet);
  const full = (fragmentShader, own = uniforms) =>
    new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULL,
      fragmentShader,
      uniforms: own,
      depthTest: false,
      depthWrite: false,
    });
  const paint = (material, to, set = {}) => {
    assign(set);
    sheet.material = material;
    renderer.setRenderTarget(to);
    renderer.render(screen, flat);
  };

  Object.assign(uniforms, createMoon(renderer, { phase: 0.42 }).uniforms);

  // 噪声画一次就够
  const noise = new THREE.WebGL3DRenderTarget(96, 96, 96, { depthBuffer: false });
  Object.assign(noise.texture, {
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    wrapR: THREE.RepeatWrapping,
  });
  const slice = { z: { value: 0 } },
    maker = full(NOISE, slice);
  sheet.material = maker;
  for (let i = 0; i < 96; i++) {
    slice.z.value = (i + 0.5) / 96;
    renderer.setRenderTarget(noise, i);
    renderer.render(screen, flat);
  }
  maker.dispose();
  uniforms.uNoise.value = noise.texture;

  const solid = new THREE.Scene(), // 实的东西，互相挡
    above = new THREE.Scene(), // 发光的点，最后加上去
    dust = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera();
  createSea(solid, uniforms);
  createCity(solid, uniforms);
  const crowd = createCrowd(solid, uniforms),
    lights = createLights(above, uniforms);
  {
    const roll = random(21),
      g = new THREE.BufferGeometry(),
      n = 700;
    g.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(
        Array.from({ length: n * 3 }, (_, i) =>
          i % 3 === 0
            ? (roll() - 0.5) * (roll() < 0.6 ? 0.9 : 2.2)
            : i % 3 === 1
              ? roll() * 2.3
              : roll() - 0.5,
        ),
        3,
      ),
    );
    g.setAttribute(
      "aSeed",
      new THREE.Float32BufferAttribute(
        Array.from({ length: n }, () => roll()),
        1,
      ),
    );
    const one = new THREE.Points(
      g,
      new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: DUST_V,
        fragmentShader: DUST_F,
        uniforms,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
      }),
    );
    one.frustumCulled = false;
    dust.add(one);
  }
  const passes = Object.fromEntries(
    Object.entries({ SKY, VOLUME, COMPOSE, DOWN, UP, FINISH, DARK }).map(([name, code]) => [
      name,
      full(code),
    ]),
  );

  /**
   * 镜头：eye 在哪，看着 at 这一点，它在画面的 540 + x、y；focus 是焦距（像素，离 1 个单位远的 1 个单位在画面上多大），roll 歪几度。
   */
  const aim = ({ eye, at = [0, 0, 0], x = 0, y = 1300, focus = 2059, roll = 0 }) => {
    camera.position.set(...eye);
    camera.up.set(0, 1, 0);
    camera.lookAt(...at);
    camera.rotateZ((roll * Math.PI) / 180);
    const k = NEAR / focus;
    camera.projectionMatrix.makePerspective(
      -(540 + x) * k,
      (540 - x) * k,
      y * k,
      -(1920 - y) * k,
      NEAR,
      FAR,
    );
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();
    uniforms.uEye.value.copy(camera.position);
    uniforms.uRight.value.setFromMatrixColumn(camera.matrixWorld, 0);
    uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
    uniforms.uCam.value.copy(camera.matrixWorld);
    uniforms.uFocus.value = focus;
  };
  /** 漫光、调色，画到画面上。into 是 [左, 上, 宽, 高]：只画进画面的这一块。 */
  const develop = ({ fade = 1, aberr = 0, into, corner = 0, eyes = 0 }) => {
    down.forEach((to, i) => {
      const from = i ? down[i - 1] : whole;
      paint(passes.DOWN, to, {
        uFrom: from.texture,
        uStep: [1 / from.width, 1 / from.height],
        uFirst: i ? 0 : 1,
      });
    });
    let last = down.at(-1);
    for (let i = up.length - 1; i >= 0; i--) {
      paint(passes.UP, up[i], {
        uFrom: last.texture,
        uSame: down[i].texture,
        uStep: [1 / last.width, 1 / last.height],
      });
      last = up[i];
    }
    renderer.setRenderTarget(null);
    renderer.setViewport(0, 0, W, H);
    renderer.setClearColor(0x000000, 1);
    renderer.clear(true, true, false);
    renderer.setClearColor(0x000000, 1);
    const [x, y, w, h] = into ?? [0, 0, 1080, 1920];
    renderer.setViewport(x * density, (1920 - y - h) * density, w * density, h * density);
    paint(passes.FINISH, null, {
      uFrom: whole.texture,
      uGlow: last.texture,
      uFade: fade,
      uAberr: aberr,
      uInto: [x, y, w, h],
      uCorner: corner,
      uRound: into ? 1 : 0,
      uEyes: eyes,
    });
    renderer.setViewport(0, 0, W, H);
  };
  // 第一次用到的着色器、形状和贴图要现准备，会卡一下。趁前面不忙，先在一张 4×4 的小图上画一遍
  const tiny = {
    main: target(4, 4, {
      depthBuffer: true,
      samples: 4,
      depthTexture: new THREE.DepthTexture(4, 4, THREE.FloatType),
    }),
    plain: target(4, 4),
  };
  /** 只留 one，在小图上画这一组。 */
  const alone = (scene, one, to) => {
    const before = scene.children.map((each) => each.visible);
    for (const each of scene.children) each.visible = each === one;
    renderer.setRenderTarget(to);
    renderer.render(scene, camera);
    scene.children.forEach((each, i) => (each.visible = before[i]));
  };
  return {
    camera,
    solid,
    aim,
    /** 先把着色器都交出去编译，不等它；过一会儿再用就不卡了。 */
    compile() {
      const all = new THREE.Scene();
      for (const name of ["SKY", "VOLUME", "COMPOSE"]) all.add(new THREE.Mesh(tri, passes[name]));
      renderer.setRenderTarget(tiny.main);
      for (const scene of [all, solid, above]) renderer.compile(scene, camera);
      renderer.setRenderTarget(null);
    },
    /** 现在看得见的都在小图上画一遍。 */
    rehearse() {
      renderer.setRenderTarget(tiny.main);
      renderer.render(solid, camera);
      renderer.setRenderTarget(null);
    },
    /** 炸开以后才用到的东西，一样一件事，做完就热好了。 */
    chores: () => [
      () => paint(passes.SKY, tiny.main),
      () => paint(passes.VOLUME, tiny.plain),
      () => paint(passes.COMPOSE, tiny.plain),
      ...solid.children
        .filter((one) => one.isMesh)
        .map((one) => () => alone(solid, one, tiny.main)),
      ...above.children.map((one) => () => alone(above, one, tiny.plain)),
    ],
    /** 世界里的一点在画面的哪里（像素），第三个数是它在不在镜头前面。 */
    project(p) {
      const v = new THREE.Vector3(...p),
        front = v.clone().applyMatrix4(camera.matrixWorldInverse).z < -NEAR;
      v.project(camera);
      return [(v.x + 1) * 540, (1 - v.y) * 960, front];
    },
    /** 炸开以前。set 是 dark.js 里那些量；hero 是 { x, y, h, room, paint }：paint(ctx) 里脚下是原点，字高是 1，y 向上。 */
    dark({ hero, set, look = {} }) {
      const { x, y, h, room = 2 } = hero;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, HERO, HERO);
      const k = HERO / room;
      ctx.setTransform(k, 0, 0, -k, HERO / 2, HERO * 0.88);
      hero.paint(ctx);
      heroMap.needsUpdate = true;
      assign({ uHeroAt: [x, y, h, room], ...set });
      paint(passes.DARK, whole);
      renderer.setRenderTarget(whole);
      renderer.render(dust, flat);
      develop({ ...look, eyes: 1 });
    },
    /** 炸开以后。cam 见 aim；set 是 COMMON 里那些量；show 是哪些东西要画。 */
    draw({ cam, set, show = {}, look = {} }) {
      aim(cam);
      assign(set);
      // 月亮在画面的哪里：按方位和高低投过来
      const [az, el, r] = set.uMoon,
        [mx, my] = this.project(
          [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)].map(
            (v, i) => v * 1000 + cam.eye[i],
          ),
        );
      uniforms.uMoonAt.value.set(mx, my, r * cam.focus);
      crowd.show(show.crowd ?? true);
      for (const [name, one] of Object.entries(lights)) one.visible = show[name] ?? true;
      renderer.setViewport(0, 0, W, H);
      renderer.setRenderTarget(main);
      renderer.clear(true, true, false);
      paint(passes.SKY, main);
      renderer.render(solid, camera);
      paint(passes.VOLUME, volume);
      paint(passes.COMPOSE, whole);
      renderer.setRenderTarget(whole);
      renderer.render(above, camera);
      develop(look);
    },
  };
}
