// 这一场的世界：天、月亮、云海、城、河、烟花，加上外面放进来的龙和人（cast）。
//   const world = createWorld(canvas); world.cast.add(…);
//   world.aim({ at: [x, y, z], horizon: 880, side: 0, roll: 0, focus: 1500 });   先摆镜头
//   world.place(px, py, 多远)   画面上的一点（像素）往里走多远，在世界的哪里
//   world.draw({ …量 });         再画
// 不记任何东西，所有的量由外面按时刻给，跳着看、倒着看都一样。
import * as THREE from "three";
import { BURSTS, createCity } from "./city.js";
import { COMPOSE, DOWN, FAR, FINISH, FULL, NEAR, SKY, UP, VOLUME } from "./finish.js";
import { NOISE } from "./glsl.js";
import { OLD_CLOUDS, OLD_SKY } from "./before.js";
import { createMoon } from "../../../code/moon.js";
import { OPEN } from "../open.js";

const EMPTY = Object.freeze({
  now: 0, // 这一场的第几秒，只管烟花
  flow: 0, // 往前飞的时间：云、水、车、星星眨眼
  moon: [800, 330, 45], // 月亮在画面的哪里、半径（像素）
  moonPow: 0.3, // 多亮
  part: 0, // 云海散开多少
  wisp: 0, // 半空留几缕薄云
  wave: 0, // 灯亮到离第一扇窗多远了
  lit: 0, // 全城的光映到天上多少
  pane: 0, // 第一扇窗
  hop: -1, // 踩那一脚以后多久
  old: 0, // 还有多少是上一场的天和云
  drop: -1, // “太”的那一点落在河面上以后多久
  skim: undefined, // 它贴着河面飞的时候在哪、照得多亮 [x, z, 多亮]
  seen: [0, 1920], // 预览露在外面的是第几行到第几行，被面板盖住的不画
  scrim: 0, // 有大字的时候上边压暗多少
});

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
  renderer.setClearColor(0x000000, 1);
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
    volume = target(W / 2.2, H / 2.2),
    mist = target(W * 0.4, H * 0.4),
    whole = target(W, H),
    down = Array.from({ length: 7 }, (_, i) => target(W / 2 ** (i + 1), H / 2 ** (i + 1))),
    up = down.slice(0, -1).map((t) => target(t.width, t.height));

  const uniforms = {};
  for (const name of "uNow uFlow uMoonR uMoonPow uWave uLit uPart uWisp uHop uOn uFirst uMix uScrim uOld uOldNow uDrop".split(
    " ",
  ))
    uniforms[name] = { value: 0 };
  for (const name of "uEye uMoonDir uFrom uFlash uRight uUp uAhead uSkim".split(" "))
    uniforms[name] = { value: new THREE.Vector3() };
  for (const name of ["uLens", "uStep", "uShift", "uSeen"])
    uniforms[name] = { value: new THREE.Vector2() };
  for (const [name, map] of [
    ["uDepth", main.depthTexture],
    ["uScene", main.texture],
    ["uVolume", volume.texture],
    ["uMist", mist.texture],
    ["uFromMap"],
    ["uSame"],
    ["uGlow"],
    ["uNoise"],
  ])
    uniforms[name] = { value: map ?? null };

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
    for (const [name, value] of Object.entries(set)) {
      if (Array.isArray(value)) uniforms[name].value.set(...value);
      else uniforms[name].value = value;
    }
    sheet.material = material;
    renderer.setRenderTarget(to);
    renderer.render(screen, flat);
  };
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
  uniforms.uNoise.value = noise.texture;
  maker.dispose();
  Object.assign(uniforms, createMoon(renderer).uniforms);

  const land = new THREE.Scene(),
    cast = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera();
  camera.near = NEAR;
  camera.far = FAR;
  const { fire, pane, halo } = createCity(land, uniforms);
  // 烟花要在龙的前面叠，单独拿出来最后画
  const sparks = new THREE.Scene();
  sparks.add(fire, halo);
  const oldSky = full(OLD_SKY);
  const oldClouds = full(OLD_CLOUDS);
  oldSky.transparent = true; // 盖在新的天上面，慢慢变透明
  const passes = {
    sky: full(SKY),
    volume: full(VOLUME),
    compose: full(COMPOSE),
    down: full(DOWN),
    up: full(UP),
    finish: full(FINISH),
  };
  const lens = { focus: 1500, x: 540, y: 960 };
  const inks = BURSTS.map(([when, , , ink]) => [when, new THREE.Color(ink)]);

  const place = (px, py, far) =>
    new THREE.Vector3(
      ((px - lens.x) / lens.focus) * far,
      ((lens.y - py) / lens.focus) * far,
      -far,
    ).applyMatrix4(camera.matrixWorld);
  return {
    renderer,
    camera,
    cast,
    place,
    /** 世界里的一点在画面的哪里，和 1 个单位在那里有几个像素：[x, y, 几个像素]。 */
    project(p) {
      const q = new THREE.Vector3(...p).applyMatrix4(camera.matrixWorldInverse),
        k = lens.focus / Math.max(0.01, -q.z);
      return [lens.x + q.x * k, lens.y - q.y * k, k];
    },
    /** at 镜头在哪；horizon 地平线在画面的第几行；side 往旁边转多少像素；roll 歪几度；focus 焦距（像素）；shift 镜头的正中离画面正中多远。 */
    aim({
      at,
      horizon = 960,
      side = 0,
      roll = 0,
      focus = 1500,
      shake = [0, 0, 0],
      shift = [0, 0],
    }) {
      Object.assign(lens, { focus, x: 540 + shift[0], y: 960 + shift[1] });
      camera.position.set(...at);
      camera.rotation.order = "YXZ";
      camera.rotation.set(
        Math.atan((horizon - lens.y) / focus),
        -Math.atan(side / focus),
        ((roll + shake[2]) * Math.PI) / 180,
      );
      const k = NEAR / focus,
        dx = shake[0] + shift[0],
        dy = shake[1] + shift[1];
      camera.projectionMatrix.makePerspective(
        (-540 - dx) * k,
        (540 - dx) * k,
        (960 + dy) * k,
        (-960 + dy) * k,
        NEAR,
        FAR,
      );
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      camera.updateMatrixWorld();
      uniforms.uEye.value.copy(camera.position);
      uniforms.uRight.value.setFromMatrixColumn(camera.matrixWorld, 0);
      uniforms.uUp.value.setFromMatrixColumn(camera.matrixWorld, 1);
      uniforms.uAhead.value.setFromMatrixColumn(camera.matrixWorld, 2).negate();
      uniforms.uLens.value.set(540 / focus, 960 / focus);
      uniforms.uShift.value.set(dx / focus, -dy / focus);
    },
    draw(input) {
      const s = { ...EMPTY, ...input },
        set = (name, value) => (uniforms[name].value = value);
      set("uNow", s.now);
      set("uFlow", s.flow);
      const [mx, my, mr] = s.moon;
      uniforms.uMoonAt.value.set(mx, my, mr);
      uniforms.uMoonDir.value
        .copy(place(mx, my, 1))
        .sub(camera.position)
        .normalize();
      set("uMoonR", Math.atan(mr / lens.focus));
      set("uMoonPow", s.moonPow);
      set("uPart", s.part);
      set("uWisp", s.wisp);
      set("uWave", s.wave);
      set("uLit", s.lit);
      set("uHop", s.hop);
      set("uDrop", s.drop);
      uniforms.uSkim.value.set(...(s.skim ?? [0, 0, 0]));
      set("uOn", s.pane);
      set("uScrim", s.scrim);
      uniforms.uSeen.value.set(...s.seen);
      set("uOld", s.old);
      set("uOldNow", OPEN.now + s.now);
      uniforms.uFrom.value.set(...(s.from ?? [0, 0, 0]));
      const flash = uniforms.uFlash.value.set(0, 0, 0);
      for (const [when, ink] of inks) {
        const u = s.now - when;
        if (u >= 0 && u < 1.2)
          flash.addScaledVector(new THREE.Vector3(ink.r, ink.g, ink.b), 0.22 * Math.exp(-u * 4.5));
      }
      fire.visible = s.now > BURSTS[0][0] && s.now < BURSTS.at(-1)[0] + 1.7;
      pane.visible = halo.visible = s.pane > 0;

      renderer.setViewport(0, 0, W, H);
      if (s.old > 0) paint(oldClouds, mist);
      renderer.setRenderTarget(main);
      renderer.clear(true, true, false);
      paint(passes.sky, main);
      if (s.old > 0) paint(oldSky, main);
      if (s.part > 0.02 || s.wisp > 0) renderer.render(land, camera);
      renderer.render(cast, camera);
      renderer.render(sparks, camera);
      if (s.old < 1 && (s.part < 1 || s.wisp > 0)) paint(passes.volume, volume);
      else {
        renderer.setRenderTarget(volume);
        renderer.setClearAlpha(0);
        renderer.clear(true, false, false);
        renderer.setClearAlpha(1);
      }
      paint(passes.compose, whole);
      down.forEach((to, i) => {
        const from = i ? down[i - 1] : whole;
        paint(passes.down, to, {
          uFromMap: from.texture,
          uStep: [1 / from.width, 1 / from.height],
          uFirst: i ? 0 : 1,
        });
      });
      let last = down.at(-1);
      for (let i = up.length - 1; i >= 0; i--) {
        paint(passes.up, up[i], {
          uFromMap: last.texture,
          uSame: down[i].texture,
          uStep: [1 / last.width, 1 / last.height],
          uMix: 0.9,
        });
        last = up[i];
      }
      renderer.setRenderTarget(null);
      renderer.setViewport(0, 0, W, H);
      paint(passes.finish, null, { uFromMap: whole.texture, uGlow: last.texture });
    },
  };
}
