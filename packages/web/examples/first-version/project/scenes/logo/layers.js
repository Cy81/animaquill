// 画面里的每一层：标、城、广告牌的纸、海报上的字、尘和云、星球和天、掠过镜头的云。只搭一次，数由 uniforms.js 每帧换。
import * as THREE from "three";
import { random } from "../../code/motion.js";
import { BOARD, PIXEL } from "./rig.js";
import { createSolid } from "./mark.js";
import { buildCity } from "./city.js";
import { uniforms } from "./uniforms.js";
import * as town from "./glsl-city.js";
import * as space from "./glsl-space.js";
import { markFragment, markVertex } from "./glsl-mark.js";

/** 半透明的东西怎么叠上去。画面的透明度那一格存着远近（景深要用），别盖掉。 */
const OVERLAY = {
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.SrcAlphaFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
};
/** 模板里标是 1，别的是 0：掠过镜头的云不往标上盖。 */
const stencil = (ref) => ({
  stencilWrite: true,
  stencilRef: ref,
  stencilZPass: THREE.ReplaceStencilOp,
});
/** 铺满画面的一张。 */
const full = new THREE.PlaneGeometry(2, 2);

/** 腰上的云：[横着, 前后, 高低]，单位是标的边长；都在标的后面，从它的孔里和两旁露出来。 */
const BELT = [
  [-0.95, -0.7, 0.3],
  [-0.35, -0.85, 0.24],
  [0.3, -0.75, 0.34],
  [0.85, -0.6, 0.26],
  [1.25, -0.4, 0.36],
  [-1.2, -0.3, 0.38],
  [0.12, -0.35, 0.2],
];
/** 每圈冲击波扬起多少团尘。 */
const PUFFS = 150;

/** 尘和云的每一团，着色器里的 own：两圈尘各 PUFFS 团，远的先画；腰上的云排在最前面。 */
function puffs() {
  const rnd = random(5),
    dust = [];
  for (const ring of [0, 1])
    for (let i = 0; i < PUFFS; i++)
      dust.push([(i / PUFFS) * Math.PI * 2 + rnd() * 0.05, ring, rnd(), rnd()]);
  dust.sort((p, q) => Math.sin(p[0]) - Math.sin(q[0]));
  return [...BELT.map(([across, depth, high]) => [across, 2, depth, high]), ...dust];
}

/** 同一张小方片画 count 份，每份自己的数在 attributes 里。 */
function quads(attributes, count) {
  const one = new THREE.PlaneGeometry(1, 1),
    geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex(one.index);
  geometry.setAttribute("position", one.attributes.position);
  for (const key in attributes) geometry.setAttribute(key, attributes[key]);
  geometry.instanceCount = count;
  return geometry;
}
/** 每一份 size 个数，list 是一份一份的数。 */
const perInstance = (list, size) =>
  new THREE.InstancedBufferAttribute(new Float32Array(list.flat()), size);

/** 几万个盒子，一次画完。底面也要：冲击波会把楼掀起来。 */
function cityBlocks() {
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
    geometry = new THREE.InstancedBufferGeometry(),
    { count, plan, rise } = buildCity();
  geometry.setIndex(box.index);
  for (const key of ["position", "normal"]) geometry.setAttribute(key, box.attributes[key]);
  geometry.setAttribute("plan", new THREE.InstancedBufferAttribute(plan, 4));
  geometry.setAttribute("rise", new THREE.InstancedBufferAttribute(rise, 4));
  geometry.instanceCount = count;
  return geometry;
}

/** 搭好全部的层。quality 是每个着色器开头那几行画质的开关，poster 是 drawPoster 画好的海报。 */
export function createLayers(quality, poster) {
  const scene = new THREE.Scene(),
    fromAbove = new THREE.Scene(); // 从正上方看的城，画高度图用
  const shader = (vertexShader, fragmentShader, more = {}, own = {}) =>
    new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: quality + vertexShader,
      fragmentShader: quality + fragmentShader,
      uniforms: { ...uniforms, ...own },
      ...more,
    });
  const add = (geometry, material, order, to = scene) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    to.add(mesh);
    return mesh;
  };

  // 先画标和城，挡住的地方后面的就不用算
  add(
    createSolid(),
    shader(markVertex, markFragment, { side: THREE.DoubleSide, ...stencil(1) }),
    0,
  );
  const blocks = cityBlocks();
  const houses = add(blocks, shader(town.cityVertex, town.cityFragment, stencil(0)), 1);
  add(
    blocks,
    shader(town.heightVertex, town.heightFragment, { side: THREE.DoubleSide }),
    0,
    fromAbove,
  );

  const uBoard = {
    value: new THREE.Vector4(
      BOARD.y,
      (540 + BOARD.marginX) * PIXEL,
      (960 + BOARD.marginY) * PIXEL,
      0,
    ),
  };
  const paper = add(full, shader(town.paperVertex, town.paperFragment, {}, { uBoard }), 2);

  // 地、星球、天：铺满画面，只算前面没有东西的地方
  const world = add(full, shader(space.worldVertex, space.worldFragment, { depthWrite: false }), 5);
  const puff = puffs();
  const dust = add(
    quads({ own: perInstance(puff, 4) }, puff.length),
    shader(town.puffVertex, town.puffFragment, OVERLAY),
    7,
  );
  const passing = add(
    full,
    shader(space.worldVertex, space.flyFragment, {
      ...OVERLAY,
      blendSrc: THREE.OneFactor,
      depthTest: false,
      ...stencil(1),
      stencilZPass: THREE.KeepStencilOp,
      stencilFunc: THREE.NotEqualStencilFunc,
    }),
    8,
  );

  // 海报上的字，一张小卡片一个：位置每帧由 board.js 算
  const { items, map, sheet } = poster,
    matrices = new THREE.InstancedBufferAttribute(new Float32Array(items.length * 16), 16);
  const letters = add(
    quads(
      {
        rect: perInstance(
          items.map(({ u, v, w, h }) => [u, v, w, h]),
          4,
        ),
        title: perInstance(
          items.map(({ small }) => (small ? 0 : 1)),
          1,
        ),
        instanceMatrix: matrices,
      },
      items.length,
    ),
    shader(
      town.cardVertex,
      town.cardFragment,
      { ...OVERLAY, side: THREE.DoubleSide },
      { uBoard, uPoster: { value: map }, uSheet: { value: new THREE.Vector2(...sheet) } },
    ),
    9,
  );

  const spot = new THREE.Vector3(),
    size = new THREE.Vector3(),
    way = new THREE.Quaternion(),
    tilted = new THREE.Quaternion(),
    front = new THREE.Vector3(0, 0, 1),
    basis = new THREE.Matrix4(),
    card = new THREE.Matrix4();
  /** 摆好每张卡片：poses 是 board.js 给的，free 的那些跟着镜头 s 的朝向。 */
  const setCards = (poses, { forward, right, up }) => {
    way.setFromRotationMatrix(
      basis.makeBasis(
        new THREE.Vector3(...right),
        new THREE.Vector3(...up),
        new THREE.Vector3(...forward).negate(),
      ),
    );
    poses.forEach(({ at, scale, tilt, free }, i) => {
      tilted.setFromAxisAngle(front, tilt);
      if (free) tilted.premultiply(way);
      card.compose(spot.set(...at), tilted, size.setScalar(scale + 1e-6));
      card.toArray(matrices.array, i * 16);
    });
    matrices.needsUpdate = true;
  };
  return { scene, fromAbove, houses, paper, world, dust, passing, letters, setCards };
}
