// 盖在最上面的画布：把卡片从远到近一张一张画上去（半透明的软边才叠得对），几行大字插在前面，再加光晕、光束和颗粒。
// 空的地方是透明的，露出下面的编辑器。
import * as THREE from "three";
import { lerp } from "../../code/motion.js";
import { HEIGHT, WIDTH } from "../../code/things.js";
import { createCards } from "./cards.js";
import { FIELD, cutMark, markField } from "./mosaic.js";
import * as shaders from "./shaders.js";
import { EYE, LOCK_AT, UNIT, slam } from "./space.js";
import { loadThumbs } from "./thumbs.js";

/** 每张卡片交给显卡七组四个数，名字和 shaders.js 里的一样。 */
const PARTS = ["aPlace", "aTurn", "aBody", "aCell", "aLook", "aMore", "aPlane"];
/** 一张卡片一共几个数。 */
const STRIDE = PARTS.length * 4;

/** 把这一刻的卡片写进缓冲。 */
function fill(geometry, buffer, cards) {
  const out = buffer.array;
  cards.forEach((o, k) => {
    const { p, q, cell } = o;
    let i = k * STRIDE;
    for (const v of [p.x, p.y, p.z, o.blur, q.x, q.y, q.z, q.w]) out[i++] = v;
    for (const v of [o.w, o.h, o.slot, o.cut, cell.x, cell.y, cell.w, cell.h]) out[i++] = v;
    for (const v of [o.bright, o.desk, o.alpha, o.green, o.crop, o.lit, o.shade, o.slack])
      out[i++] = v;
    for (const v of [o.tipX, o.tipY, o.far, o.exact]) out[i++] = v;
  });
  buffer.needsUpdate = true;
  geometry.instanceCount = cards.length;
}
/** 归在风暴里的卡片在画面上一共占多大一块；一张都没有就没有。 */
function boxOf(cards, { f, x, y }) {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { p, w, h, desk } of cards) {
    if (desk > 0.5) continue;
    const k = f / -p.z,
      half = (Math.min(w, h) / 2) * k;
    box[0] = Math.min(box[0], x + p.x * k - half);
    box[1] = Math.min(box[1], y - p.y * k - half);
    box[2] = Math.max(box[2], x + p.x * k + half);
    box[3] = Math.max(box[3], y - p.y * k + half);
  }
  return box[0] < box[2] ? box : undefined;
}

/**
 * src 是整片的缩略图，tiles 是编辑器的时间轴上那些格子。
 * things 是能挪的三样：desk 编辑器（拔起来的格子从它那里出发），whirl 风暴，mark 标。
 */
export async function createStorm(canvas, { src, tiles, things }) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: false,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(1);
  renderer.setSize(WIDTH, HEIGHT, false);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.autoClear = false;
  const { film, looks } = await loadThumbs(src);
  const field = markField(),
    logo = new THREE.DataTexture(field, FIELD.size, FIELD.size, THREE.RedFormat, THREE.FloatType);
  logo.minFilter = logo.magFilter = renderer.extensions.has("OES_texture_float_linear")
    ? THREE.LinearFilter
    : THREE.NearestFilter;
  logo.needsUpdate = true;
  const cards = createCards({ grid: cutMark(field), tiles, looks });

  /* ── 往画布上叠的几样：标的光、卡片、字后面的暗、字 ── */
  const over = {
    glslVersion: THREE.GLSL3,
    transparent: true,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  };
  /** 只有一样东西的一场，单独画。 */
  const solo = (geometry, material) => {
    const scene = new THREE.Scene(),
      mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return scene;
  };
  const plane = new THREE.PlaneGeometry(2, 2);
  const shared = {
    tLogo: { value: logo },
    uField: { value: new THREE.Vector4(1 / FIELD.span, FIELD.pad, 0, 0) },
    uGrid: { value: new THREE.Vector2(UNIT, 12) },
    uMark: { value: new THREE.Matrix4() },
    uMoved: { value: new THREE.Matrix4() },
  };
  const cardPaint = new THREE.ShaderMaterial({
    ...over,
    side: THREE.FrontSide,
    vertexShader: shaders.cardVertex,
    fragmentShader: shaders.cardFragment,
    uniforms: {
      ...shared,
      tFilm: { value: film },
      uLens: { value: 1 },
      uEye: { value: EYE },
      uSun: { value: new THREE.Vector3(-0.45, 0.55, 0.9).normalize() },
      uFlat: { value: 0 },
      uTone: { value: new THREE.Vector3() },
      uDesk: { value: new THREE.Matrix4() },
    },
  });
  const box = new THREE.BoxGeometry(1, 1, 1),
    boxes = new THREE.InstancedBufferGeometry(),
    buffer = new THREE.InstancedInterleavedBuffer(new Float32Array(cards.most * STRIDE), STRIDE);
  buffer.setUsage(THREE.DynamicDrawUsage);
  boxes.index = box.index;
  boxes.setAttribute("position", box.attributes.position);
  boxes.setAttribute("normal", box.attributes.normal);
  PARTS.forEach((name, k) =>
    boxes.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, 4, k * 4)),
  );
  const haloPaint = new THREE.ShaderMaterial({
    ...over,
    vertexShader: shaders.haloVertex,
    fragmentShader: shaders.haloFragment,
    uniforms: {
      ...shared,
      uSpan: { value: (FIELD.span / 2) * UNIT },
      uHalo: { value: new THREE.Vector4() },
    },
  });
  const veilPaint = new THREE.ShaderMaterial({
    ...over,
    vertexShader: shaders.screenVertex,
    fragmentShader: shaders.veilFragment,
    uniforms: {
      uBox: { value: new THREE.Vector4() },
      uDark: { value: 0 },
      uBack: { value: new THREE.Matrix3() },
    },
  });
  const wordPaint = new THREE.ShaderMaterial({
    ...over,
    vertexShader: shaders.wordVertex,
    fragmentShader: shaders.wordFragment,
    uniforms: {
      tWord: { value: null },
      uCorner: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
      uAlpha: { value: 1 },
    },
  });
  const cardScene = solo(boxes, cardPaint),
    haloScene = solo(plane, haloPaint),
    veilScene = solo(plane, veilPaint),
    wordScene = solo(plane, wordPaint);

  /* ── 后期：亮的地方一级一级缩小再加回来，成一圈光晕，最后合到画布上 ── */
  const target = (width, height, more) =>
    new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      ...more,
    });
  // 没有显卡、靠处理器画的时候不多重采样，不然一帧要好几秒；卡片的边本来就是算出来的，差别很小
  const gl = renderer.getContext(),
    info = gl.getExtension("WEBGL_debug_renderer_info"),
    name = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "",
    slow = /swiftshader|llvmpipe|software/i.test(name);
  const picture = target(WIDTH, HEIGHT, { samples: slow ? 0 : 4 }),
    smaller = [2, 4, 8, 16, 32, 64].map((k) => target(Math.ceil(WIDTH / k), Math.ceil(HEIGHT / k))),
    larger = smaller.slice(0, -1).map((each) => target(each.width, each.height));
  const post = (fragmentShader, uniforms) =>
    new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: shaders.screenVertex,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
    });
  const downPaint = post(shaders.downFragment, {
    tMap: { value: null },
    uStep: { value: new THREE.Vector2() },
    uFirst: { value: 0 },
  });
  const upPaint = post(shaders.upFragment, {
    tMap: { value: null },
    tMore: { value: null },
    uStep: { value: new THREE.Vector2() },
  });
  const lastPaint = post(shaders.lastFragment, {
    tScene: { value: picture.texture },
    tBloom: { value: larger[0].texture },
    uGround: { value: new THREE.Vector4() },
    uCenter: { value: new THREE.Vector2() },
    uPost: { value: new THREE.Vector3() },
    uCore: { value: new THREE.Vector4() },
    uCoreAt: { value: new THREE.Vector3() },
  });
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    quad = new THREE.Mesh(plane),
    quadScene = new THREE.Scene();
  quad.frustumCulled = false;
  quadScene.add(quad);
  const pass = (material, to) => {
    quad.material = material;
    renderer.setRenderTarget(to);
    renderer.render(quadScene, flat);
  };
  function bloom() {
    let from = picture;
    smaller.forEach((to, i) => {
      const { tMap, uStep, uFirst } = downPaint.uniforms,
        step = i ? 1 : 0.5;
      tMap.value = from.texture;
      uStep.value.set(step / from.width, step / from.height);
      uFirst.value = i ? 0 : 1;
      pass(downPaint, to);
      from = to;
    });
    for (let i = larger.length - 1; i >= 0; i--) {
      const { tMap, tMore, uStep } = upPaint.uniforms;
      tMap.value = from.texture;
      tMore.value = smaller[i].texture;
      uStep.value.set(1 / from.width, 1 / from.height);
      pass(upPaint, larger[i]);
      from = larger[i];
    }
  }

  /** 焦距和光轴的位置都按像素给，画布上的卡片才能和网页里的时间轴对上。 */
  const camera = new THREE.PerspectiveCamera();
  function aim({ f, x, y }) {
    const near = 0.2,
      far = 400,
      deep = -(far + near) / (far - near),
      shift = (-2 * far * near) / (far - near);
    const across = [f / 540, 0, 1 - x / 540, 0],
      down = [0, f / 960, y / 960 - 1, 0];
    camera.projectionMatrix.set(...across, ...down, 0, 0, deep, shift, 0, 0, -1, 0);
  }

  let blank = false;
  return {
    /** 什么都不画，露出下面的网页。 */
    clear() {
      if (blank) return;
      blank = true;
      renderer.setRenderTarget(null);
      renderer.setClearColor(0, 0);
      renderer.clear();
    },
    /** 画第 t 秒。view 是这一刻的光和氛围（look.js）；words 是要画的字：一张图、不透明度、四个角。 */
    draw(t, view, words) {
      blank = false;
      const { uniforms } = cardPaint,
        shown = cards.pose(t, view);
      aim(view.lens);
      /* 风暴和标各自被挪到哪里：往里砸的时候，从风暴那里归到标那里 */
      const { x, y } = view.lens,
        area = t < LOCK_AT && boxOf(shown, view.lens);
      if (area) things.whirl.at(area, [x, y]);
      const home = slam(t),
        between = (from, to) => from.map((v, i) => lerp(v, to[i], home));
      uniforms.uMoved.value.fromArray(between(things.whirl.clip(), things.mark.clip()));
      uniforms.uDesk.value.fromArray(things.desk.clip());

      uniforms.uLens.value = view.lens.f;
      uniforms.uFlat.value = view.even;
      uniforms.uTone.value.set(view.tone.gray, view.tone.edge, view.tone.lift);
      uniforms.uMark.value.makeRotationFromQuaternion(view.mark.turn).setPosition(view.mark.at);
      uniforms.uField.value.setZ(view.sweep.at).setW(view.sweep.light);
      fill(boxes, buffer, shown);

      renderer.setRenderTarget(picture);
      renderer.setClearColor(0, 0);
      renderer.clear();
      const { rim, spread, ring, reach } = view.halo;
      if (rim + ring > 0.002) {
        haloPaint.uniforms.uHalo.value.set(rim, spread, ring, reach);
        renderer.render(haloScene, camera);
      }
      renderer.render(cardScene, camera); // 一张都没有也要画一遍：多重采样的图画完才会更新，不然留着上一刻的
      if (view.veil.dark > 0.003) {
        const { uBox, uDark, uBack } = veilPaint.uniforms;
        uBox.value.set(...view.veil.box);
        uDark.value = view.veil.dark;
        const [a, b, c, d, e, f] = view.veil.back;
        uBack.value.set(a, c, e, b, d, f, 0, 0, 1);
        renderer.render(veilScene, flat);
      }
      for (const { map, alpha, corners } of words) {
        const { tWord, uAlpha, uCorner } = wordPaint.uniforms;
        tWord.value = map;
        uAlpha.value = alpha;
        corners.forEach((corner, k) => uCorner.value[k].set(...corner, 0, 1));
        renderer.render(wordScene, flat);
      }
      bloom();

      const { uGround, uCenter, uPost, uCore, uCoreAt } = lastPaint.uniforms,
        { ground, core } = view;
      uGround.value.set(ground.solid, ground.light, ground.base, ground.corners);
      uCenter.value.set(x, view.groundY);
      uPost.value.set(view.bloom, view.fringe, view.grain);
      uCore.value.set(core.light, core.size, core.beam, core.long);
      const [a, b, c, d, e, f] = between(things.whirl.matrix(), things.mark.matrix());
      uCoreAt.value.set(a * x + c * y + e, b * x + d * y + f, Math.hypot(a, b));
      renderer.setRenderTarget(null);
      renderer.setClearColor(0, 0);
      renderer.clear();
      pass(lastPaint, null);
    },
  };
}
