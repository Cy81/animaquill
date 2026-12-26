// 这个镜头里的东西：楼、墙上的轨道、路面、天、播放头、光丝。这里只管建，每一帧怎么摆在 main.js。
import * as THREE from "three";
import { random } from "../../code/motion.js";
import { HEIGHT, WIDTH } from "../../code/things.js";
import { WORD_Z } from "./camera.js";
import { buildCity } from "./city.js";
import { Post, quadVertex } from "./post.js";
import * as glsl from "./shaders.js";
import { drawCodes, drawNames } from "./signs.js";

/** 几根光丝。 */
const THREADS = 90;

/** 所有着色器共用的数，每一帧由 main.js 填。各是什么意思写在 shaders.js 开头。 */
function createUniforms() {
  const numbers =
    "uTime uWall uWallOn uFront uEnd uHaze uTop uAloft uGlare uSky uRiver uDive uSink uSlam uDim uThreads";
  const twoRings = () => ({ value: [new THREE.Vector3(), new THREE.Vector3()] });
  return {
    ...Object.fromEntries(numbers.split(" ").map((name) => [name, { value: 0 }])),
    uRing: twoRings(),
    uWave: twoRings(),
    uPulse: { value: new THREE.Vector2() },
    uCam: { value: new THREE.Vector3() },
    uRay: { value: new THREE.Matrix4() },
    uCap: { value: new THREE.Vector4() },
    uWord: { value: null },
    uWordMoved: { value: false },
    uWordMove: { value: new THREE.Matrix4() },
    uWordFrom: { value: new THREE.Matrix4() },
    uPlayheadMoved: { value: false },
    uPlayheadMove: { value: new THREE.Matrix4() },
    uPlayheadFrom: { value: new THREE.Matrix4() },
  };
}

/** 贴在斜面上的图：远了也清楚。 */
function picture(canvas) {
  const map = new THREE.CanvasTexture(canvas);
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = 4;
  return map;
}

/** 字的影子糊开：楼顶的光漏到街上、照在旁边的楼上。 */
function blurWord(letters) {
  const canvas = document.createElement("canvas");
  canvas.width = 144;
  canvas.height = 180;
  const g = canvas.getContext("2d");
  g.fillStyle = "#000";
  g.fillRect(0, 0, 144, 180);
  for (const [blur, alpha] of [
    [14, 0.55],
    [4, 0.6],
  ]) {
    g.filter = `blur(${blur}px)`;
    g.globalAlpha = alpha;
    g.globalCompositeOperation = "lighter";
    g.drawImage(letters, 24, 30, 96, 120);
  }
  return new THREE.CanvasTexture(canvas);
}

/** 把整个镜头搭起来。build(word) 照这几个字盖城，换了字就再盖一次。 */
export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(1);
  renderer.setSize(WIDTH, HEIGHT, false);
  renderer.autoClear = false;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const post = new Post(renderer, WIDTH, HEIGHT);
  const camera = new THREE.PerspectiveCamera(60, WIDTH / HEIGHT, 0.1, 4000);
  camera.rotation.order = "YXZ";
  const scene = new THREE.Scene();
  /** 倒影里的东西，单独画一张。 */
  const below = new THREE.Scene();

  const uniforms = createUniforms();
  /** 着色器里带不带挪动的那几行。 */
  const defines = {};
  /** 第一次有东西被挪开时叫：换上带挪动的着色器，以后一直用它。 */
  const letMove = () => {
    if (defines.MOVED) return;
    defines.MOVED = 1;
    for (const each of [scene, below])
      each.traverse((mesh) => {
        if (mesh.material) mesh.material.needsUpdate = true;
      });
  };
  /** 一种材质。more 是 three.js 的选项，own 是只有它用的数。 */
  const shader = (vertexShader, fragmentShader, more = {}, own = {}) =>
    new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      defines,
      vertexShader,
      fragmentShader,
      uniforms: { ...uniforms, ...own },
      ...more,
    });
  /** 只往上加光、不挡东西的材质。 */
  const light = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
  /** 放进画面，order 小的先画。 */
  const add = (mesh, order) => {
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  };

  // 楼：一个没有底面的盒子，画两万遍，按远近分成一截一截。倒影是同一批里离大街近的那些，上下翻过来再画一遍。
  const sheet = drawNames(),
    names = picture(sheet.canvas);
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const index = [...box.index.array].filter((_, i) => Math.floor(i / 6) !== 3);
  /** 一批楼。flip 是 -1 就上下翻过来，给倒影用。 */
  const towers = (part, flip, vertex = glsl.cityVertex, fragment = glsl.cityFragment) => {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setIndex(index);
    geometry.setAttribute("position", box.attributes.position);
    geometry.setAttribute("normal", box.attributes.normal);
    for (const k of ["a", "b", "c"])
      geometry.setAttribute(k, new THREE.InstancedBufferAttribute(part[k], 4));
    geometry.instanceCount = part.count;
    const mesh = new THREE.Mesh(
      geometry,
      shader(
        vertex,
        fragment,
        { side: flip < 0 ? THREE.BackSide : THREE.FrontSide },
        { uFlip: { value: flip }, uNames: { value: names }, uNameWide: { value: sheet.wide } },
      ),
    );
    mesh.frustumCulled = false;
    mesh.userData = part;
    return mesh;
  };

  /** 现在这座城。 */
  const city = {};
  const build = (word) => {
    for (const old of [city.clips, ...(city.bands ?? []), city.filling, ...below.children]) {
      if (!old) continue;
      old.removeFromParent();
      old.geometry.dispose();
      old.material.dispose();
    }
    uniforms.uWord.value?.dispose();
    const plan = buildCity(word);
    uniforms.uWord.value = blurWord(plan.canvas);
    city.box = plan.box;
    city.clips = add(towers(plan.clips, 1, glsl.clipVertex, glsl.clipFragment), 0);
    city.bands = plan.bands.map((part) => add(towers(part, 1), 1 - part.near / 1000));
    city.filling = plan.filling.count ? add(towers(plan.filling, 1), 1) : null;
    city.mirrors = plan.close.map((part) => towers(part, -1));
    below.add(...city.mirrors, towers(plan.clips, -1, glsl.clipVertex, glsl.clipFragment));
    below.add(skyBelow);
  };

  const ground = add(
    new THREE.Mesh(
      new THREE.PlaneGeometry(7000, 7000).rotateX(-Math.PI / 2),
      shader(
        glsl.groundVertex,
        glsl.groundFragment,
        {},
        {
          uCodes: { value: picture(drawCodes()) },
          uMirror: { value: post.mirror.texture },
          uSoft: { value: post.soft[0].texture },
          uPixel: { value: new THREE.Vector2(1 / WIDTH, 1 / HEIGHT) },
        },
      ),
    ),
    10,
  );
  ground.position.z = WORD_Z;
  const sky = add(
    new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      shader(quadVertex.replace("0.0, 1.0)", "0.99999, 1.0)"), glsl.skyFragment, {
        depthWrite: false,
      }),
    ),
    11,
  );
  const skyBelow = sky.clone();
  const wall = add(
    new THREE.Mesh(
      new THREE.PlaneGeometry(700, 420).translate(0, 210, 0),
      shader(glsl.wallVertex, glsl.wallFragment, { ...light, side: THREE.DoubleSide }),
    ),
    12,
  );
  const threads = add(
    new THREE.Mesh(threadGeometry(), shader(glsl.threadVertex, glsl.threadFragment, light)),
    13,
  );
  const cap = add(
    new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      shader(glsl.capVertex, glsl.capFragment, {
        transparent: true,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        depthTest: false,
        depthWrite: false,
      }),
    ),
    20,
  );
  return { uniforms, camera, post, scene, below, city, build, letMove, wall, threads, cap };
}

/** 光丝：两边各一把细长条。a = x、y、起点、速度；b = 长、颜色。 */
function threadGeometry() {
  const rnd = random(8),
    geometry = new THREE.InstancedBufferGeometry(),
    line = new THREE.BoxGeometry(1, 1, 1);
  geometry.setIndex(line.index);
  geometry.setAttribute("position", line.attributes.position);
  const a = new Float32Array(THREADS * 4),
    b = new Float32Array(THREADS * 2);
  for (let i = 0; i < THREADS; i++) {
    const side = rnd() < 0.5 ? -1 : 1;
    a.set(
      [
        side * (1.5 + 1.35 * Math.sqrt(rnd())),
        0.35 + 15 * rnd() ** 1.8,
        150 * rnd(),
        40 + 90 * rnd(),
      ],
      i * 4,
    );
    b.set([4 + 16 * rnd(), rnd()], i * 2);
  }
  geometry.setAttribute("a", new THREE.InstancedBufferAttribute(a, 4));
  geometry.setAttribute("b", new THREE.InstancedBufferAttribute(b, 2));
  geometry.instanceCount = THREADS;
  return geometry;
}
