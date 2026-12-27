// 一条龙，每一场都用它。画面只由 set() 里给的数决定，不记上一帧，往前往后跳都对。
//   const dragon = await createDragon();
//   scene.add(dragon.group);
//   dragon.set({
//     t, // 时刻，飘动、呼吸只由它定
//     spine: (u) => [x, y, z], // 身子的中线，u = 0 是脖根，1 是尾巴尖；不给就照 flight 飞
//     up: (u) => [x, y, z], // 背朝哪边
//     length: 14, // 只管鳞片多密，长短由 spine 定
//     head: { at, look, roll, scale }, // 头在哪、脸朝向哪个点；不给就顺着 spine
//     jaw: 0, // 嘴张多大，1 最大
//     ears: [0, 0], // 两只耳朵转多少
//     eyes: { left: 1, right: 1, look: [0, 0], blink: 0, mood: "plain", glow: 0 }, // left、right 是瞳仁点上了多少，0 是空的
//     mane: 1, // 鬃和须飘得多厉害
//     legs: 0, // 腿划水的相位
//     grow: 1, // 从尾巴往头，画出来多少
//     line: 0, // 1 只有发光的线稿，0 长全了
//     fire: 0, // 1 整条烧成金红
//   });
//   dragon.light({ key: [x, y, z], keyColor, keyPower, rim, rimPower, sky, ground, fog, fogFrom, fogTo });
//   dragon.anchor("seat") 是人骑的地方，还有 eyeL、eyeR、nose、hornL、hornR、neck、tail、tip（正画到哪里）
// 左右：eyeL、eyes.left 是正对着脸看时画面左边那只。
// 雕的部分：head.js（头）、body.js（身子）；怎么上色：shade.js；远处成群的：flock.js。
import * as THREE from "three";
import { clamp, lerp, smooth } from "./clay.js";
import { buildHead, EYE, NECK } from "./head.js";
import { buildLeg, buildMane, buildScales, buildTail, buildTube, LEGS, radius } from "./body.js";
import { createUniforms, materials, SPINE } from "./shade.js";
import { STAND } from "../ren.js";
export { createFlock } from "./flock.js";

/** 人骑在脖根后面多远（头长的单位）：鬃刚过去的地方。 */
const SEAT = 1.42;
const V = (p = [0, 0, 0]) => new THREE.Vector3(p[0], p[1], p[2]);

/** 默认的飞法：向右游，身子一浪一浪往后传。speed 是一秒几个单位，wave 是起伏多大。 */
function flight(t, { from = [0, 0, 0], speed = 1, wave = 1, length = 14 } = {}) {
  return (u) => {
    const s = u * length,
      a = wave * lerp(0.45, 1, smooth(0, 0.35, u)),
      w = t * (1.1 + speed * 0.5);
    return [
      from[0] +
        speed * t -
        s * (1 - 0.13 * Math.min(1, wave)) +
        0.25 * a * Math.sin(1.7 * s - w * 2),
      from[1] +
        a *
          (0.78 * Math.sin(0.86 * s - w) -
            0.78 * Math.sin(-w) * 0.35 +
            0.16 * Math.sin(1.9 * s - w * 1.7)),
      from[2] + a * 0.6 * Math.sin(0.6 * s - w * 0.8 + 1),
    ];
  };
}

/* 每种心情：眉毛 [转, 上移, 内收]，耳朵转多少，上眼皮和下眼皮的边 [高低, 往外眼角斜, 弯]，瞳仁 [外圈, 黑的, 竖瞳有多窄] */
const MOODS = {
  plain: {
    brow: [-0.05, 0.005, 0],
    ear: 0,
    top: [0.86, -0.04, -0.3],
    low: [-0.98, 0, 0.3],
    iris: [0.66, 0.46, 0.92],
  },
  wide: {
    brow: [-0.08, 0.06, 0],
    ear: 0.3,
    top: [1.3, 0, 0],
    low: [-1.3, 0, 0],
    iris: [0.52, 0.34, 1],
  },
  happy: {
    brow: [-0.44, 0.055, 0],
    ear: 0.25,
    top: [0.84, 0, -1.6],
    low: [0.27, 0, -0.85],
    iris: [1.3, 1.26, 1],
  },
  fierce: {
    brow: [0.42, -0.05, -0.012],
    ear: -0.45,
    top: [0.3, 0.62, -0.12],
    low: [-0.72, 0.1, 0.35],
    iris: [0.6, 0.5, 0.26],
  },
  sad: {
    brow: [-0.5, 0.045, 0],
    ear: -0.75,
    top: [0.66, -0.4, -0.1],
    low: [-0.86, 0, 0.25],
    iris: [0.76, 0.62, 1],
  },
  dizzy: {
    brow: [-0.2, 0.03, 0],
    ear: -0.3,
    top: [1.1, 0, -0.1],
    low: [-1.2, 0, 0],
    iris: [0.85, 0.5, 1],
  },
  love: {
    brow: [-0.18, 0.05, 0],
    ear: 0.3,
    top: [1.2, 0, -0.1],
    low: [-0.9, 0, 0.2],
    iris: [0.86, 0.5, 1],
  },
};
const PIVOT = { brow: [0.19, 0.37, 0.25], ear: [0.27, 0.22, -0.12] };

/** 同一场里要好几条龙时，share 都给同一个空的 {}：头、眼睛、腿这些不随长短变的形状只捏一次，大家共用。 */
export async function createDragon({ share = {} } = {}) {
  const uniforms = createUniforms(),
    set = (name, value) => (uniforms[name].value = value),
    group = new THREE.Group();
  group.name = "dragon";
  const data = new Float32Array(SPINE * 3 * 4),
    map = new THREE.DataTexture(data, SPINE, 3, THREE.RGBAFormat, THREE.FloatType);
  map.minFilter = map.magFilter = THREE.NearestFilter;
  set("uSpine", map);

  /* 每一件都是三个网格：垫深度的（只在线稿时）、勾边的、上色的 */
  const all = [];
  const add = (geometry, defines, { eye = 0, hull = true, parent = group } = {}) => {
    const m = materials(uniforms, defines, eye),
      one = { meshes: [] };
    for (const [name, material] of Object.entries(m)) {
      if (name === "hull" && !hull) continue;
      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      mesh.name = name;
      parent.add(mesh);
      one.meshes.push(mesh);
    }
    all.push(one);
    return one;
  };
  const head = new THREE.Group();
  head.matrixAutoUpdate = false;
  group.add(head);
  add((share.head ??= buildHead()), { HEAD_PART: 1 }, { parent: head });
  const ball = (share.ball ??= new THREE.SphereGeometry(1, 128, 96));
  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(s * EYE.at[0], EYE.at[1], EYE.at[2]);
    g.rotation.set(-EYE.up, s * EYE.out, 0, "YXZ");
    g.scale.setScalar(EYE.r);
    head.add(g);
    add(ball, {}, { eye: s, parent: g });
  }
  add((share.tube ??= buildTube()), { TUBE: 1 });
  // 着色器里转成正对镜头
  const star = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      // 只加颜色，不加不透明度：透明底的画布上才不会露出一个黑方块
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.SrcAlphaFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      vertexShader:
        "uniform float uScale; varying vec2 q; void main(){ q = position.xy; vec4 p = modelViewMatrix * vec4(0., 0., 0., 1.); p.xy += q * uScale * .62; p.z += .25 * uScale; gl_Position = projectionMatrix * p; }",
      fragmentShader:
        "uniform vec3 uNeon; uniform float uT; varying vec2 q; void main(){ float r = length(q), core = smoothstep(.17, .13, r), halo = pow(max(0., 1. - r), 3.) * .8, ray = max(0., 1. - r) * (.012 / (abs(q.x) + .012) + .012 / (abs(q.y) + .012)) * (.8 + .2 * sin(uT * 40.)); gl_FragColor = vec4(vec3(2.2) * core + uNeon * (halo + ray * 1.3), 1.);\n#include <colorspace_fragment>\n}",
    }),
  );
  star.frustumCulled = false;
  star.renderOrder = 7;
  group.add(star);
  let bent, sized;
  const legGeometry = (share.leg ??= buildLeg()),
    limbs = LEGS.flatMap((u) =>
      [-1, 1].map((s) => {
        const g = new THREE.Group();
        g.matrixAutoUpdate = false;
        group.add(g);
        add(legGeometry, { LIMB: (0.93 * (1 - u)).toFixed(4) }, { parent: g });
        return { g, u, s };
      }),
    ),
    tail = new THREE.Group();
  tail.matrixAutoUpdate = false;
  group.add(tail);
  add((share.tail ??= buildTail()), { LIMB: "0.004" }, { parent: tail });
  const dress = (length, scale) => {
    const key = `${length.toFixed(2)} ${scale.toFixed(3)}`;
    if (key === sized) return;
    sized = key;
    const { scales, belly } = buildScales(length, scale),
      mane = buildMane(length, scale);
    if (!bent)
      bent = [
        add(scales, { BENT: 1, SCALE: 1 }, { hull: false }),
        add(belly, { BENT: 1, SCALE: 1, PLATE: 1 }, { hull: false }),
        add(mane, { BENT: 1 }),
      ];
    else
      [scales, belly, mane].forEach((g, i) => {
        bent[i].meshes[0].geometry.dispose();
        for (const mesh of bent[i].meshes) mesh.geometry = g;
      });
  };

  const seat = () => Math.min(0.3, (SEAT * uniforms.uScale.value) / uniforms.uLong.value);
  /* 中线上一点的样子：{ c 位置, up 背, side 侧, t 往尾巴, r 粗 } */
  const at = (u) => {
    const i = Math.round(clamp(u) * (SPINE - 1)),
      row = (k) => new THREE.Vector3().fromArray(data, (k * SPINE + i) * 4),
      up = row(1),
      side = row(2);
    return {
      c: row(0),
      up,
      side,
      t: new THREE.Vector3().crossVectors(side, up),
      r: data[i * 4 + 3],
    };
  };
  const frame = (x, y, z, p, s = 1) =>
    new THREE.Matrix4()
      .makeBasis(
        x.clone().multiplyScalar(s),
        y.clone().multiplyScalar(s),
        z.clone().multiplyScalar(s),
      )
      .setPosition(p);

  const dragon = {
    group,
    uniforms,
    set({
      spine,
      up = () => [0, 1, 0],
      length = 14,
      head: h = {},
      jaw = 0,
      eyes: e = {},
      mane = 1,
      ears = [0, 0],
      legs = 0,
      grow = 1,
      line = 0,
      fire = 0,
      t = 0,
    } = {}) {
      const scale = h.scale ?? 1;
      spine ??= flight(t, { length });
      dress(length, scale);
      /* 中线：取点、算每一点朝哪 */
      const pts = Array.from({ length: SPINE }, (_, i) => V(spine(i / (SPINE - 1))));
      const ahead = pts[0]
          .clone()
          .sub(pts[Math.round(SPINE * 0.05)])
          .normalize(),
        top = V(up(0)).normalize();
      // 没说看哪，头就顺着身子，但比身子平一点：脸不会老冲着地
      ahead.addScaledVector(top, -0.45 * ahead.dot(top)).normalize();
      const place = h.at ? V(h.at) : null;
      const zAxis =
        h.look && place ? V(h.look).sub(place) : h.look ? V(h.look).sub(pts[0]) : ahead.clone();
      if (zAxis.lengthSq() < 1e-9) zAxis.copy(ahead);
      zAxis.normalize();
      const xAxis = new THREE.Vector3().crossVectors(top, zAxis);
      if (xAxis.lengthSq() < 1e-6) xAxis.set(1, 0, 0);
      xAxis.normalize();
      const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis);
      if (h.roll) {
        xAxis.applyAxisAngle(zAxis, h.roll);
        yAxis.applyAxisAngle(zAxis, h.roll);
      }
      // 头的中心；没给位置就让脖子正好接在中线的头上
      const neck = new THREE.Vector3()
        .addScaledVector(xAxis, NECK[0])
        .addScaledVector(yAxis, NECK[1])
        .addScaledVector(zAxis, NECK[2])
        .multiplyScalar(scale);
      const origin = place ?? pts[0].clone().sub(neck);
      // 吼的时候整个脑袋绕着脖子往后仰
      const roar = smooth(0.35, 1, jaw),
        back = new THREE.Matrix4()
          .makeTranslation(...NECK)
          .multiply(new THREE.Matrix4().makeRotationX(-0.13 * roar))
          .multiply(new THREE.Matrix4().makeTranslation(-NECK[0], -NECK[1], -NECK[2]));
      head.matrix.copy(frame(xAxis, yAxis, zAxis, origin, scale)).multiply(back);
      head.matrixWorldNeedsUpdate = true;
      const gap = origin.clone().add(neck).sub(pts[0]);
      if (gap.lengthSq() > 1e-10)
        pts.forEach((p, i) => p.addScaledVector(gap, 1 - smooth(0, 0.14, i / (SPINE - 1))));
      let long = 0;
      const upNow = top.clone(),
        T = new THREE.Vector3(),
        side = new THREE.Vector3(),
        want = new THREE.Vector3();
      for (let i = 0; i < SPINE; i++) {
        const a = pts[Math.max(0, i - 1)],
          b = pts[Math.min(SPINE - 1, i + 1)];
        if (i) long += pts[i].distanceTo(pts[i - 1]);
        T.subVectors(b, a).normalize();
        want.set(...up(i / (SPINE - 1))).normalize();
        // 顺着上一点的背走，再慢慢往该朝的方向拧：竖着绕圈时背也不会突然翻
        const free = Math.sqrt(Math.max(0, 1 - want.dot(T) ** 2));
        if (i === 0 && free > 0.2) upNow.copy(want);
        upNow.lerp(want, 0.12 * free * free);
        upNow.addScaledVector(T, -upNow.dot(T)).normalize();
        side.crossVectors(upNow, T).normalize();
        const r = radius(i / (SPINE - 1)) * scale * (1 + 0.018 * Math.sin(t * 2.2 - i * 0.05));
        data.set([pts[i].x, pts[i].y, pts[i].z, r], i * 4);
        data.set([upNow.x, upNow.y, upNow.z, 0], (SPINE + i) * 4);
        data.set([side.x, side.y, side.z, 0], (SPINE * 2 + i) * 4);
      }
      map.needsUpdate = true;
      /* 腿和尾梢 */
      limbs.forEach(({ g, u, s }, i) => {
        const f = at(u),
          swing = 0.42 * Math.sin(legs * Math.PI * 2 + i * 1.7 + (s > 0 ? Math.PI : 0)) - 0.25,
          m = frame(
            f.side.clone().multiplyScalar(s),
            f.up,
            f.t.clone().negate(),
            f.c
              .clone()
              .addScaledVector(f.side, s * f.r * 0.62)
              .addScaledVector(f.up, -f.r * 0.45),
            scale * 0.95,
          );
        g.matrix.copy(m.multiply(new THREE.Matrix4().makeRotationX(swing)));
        g.matrixWorldNeedsUpdate = true;
      });
      // 笔尖：一颗很亮的星，画到哪里跟到哪里
      star.visible = grow > 0 && grow < 1;
      if (star.visible) {
        const tip = at(1 - clamp(grow / 0.93)).c;
        if (grow > 0.93)
          tip.lerp(new THREE.Vector3(0, 0.1, 0.6).applyMatrix4(head.matrix), (grow - 0.93) / 0.07);
        star.position.copy(tip);
      }
      const end = at(1);
      tail.matrix.copy(frame(end.side, end.up, end.t, end.c, scale * 0.95));
      tail.matrixWorldNeedsUpdate = true;

      /* 表情 */
      const { left = 1, right = 1, look = [0, 0], blink = 0, mood = "plain", glow = 0 } = e,
        calm = MOODS[mood] ?? MOODS.plain,
        // 吼起来，平静的脸自己变凶
        k = mood === "plain" ? roar : 0,
        mix = (a, b, x) => a.map((v, i) => lerp(v, b[i], x)),
        F = MOODS.fierce,
        m = {
          brow: mix(calm.brow, F.brow, k * 0.9),
          ear: lerp(calm.ear, F.ear, k),
          top: mix(calm.top, F.top, k * 0.75),
          low: mix(calm.low, F.low, k * 0.6),
          iris: mix(calm.iris, [0.5, 0.3, 0.8], k),
        };
      uniforms.uPupil.value.set(left, right);
      uniforms.uLook.value.set(look[0], look[1]);
      set("uGlow", glow);
      set("uMood", mood === "love" ? 1 : mood === "dizzy" ? 2 : 0);
      uniforms.uIris.value.set(...m.iris, mood === "happy" ? 1 : 0); // 最后一个：往上挪一点，笑的时候才落在月牙里
      const shut = clamp(blink),
        to = [-0.32, 0, 0.3];
      uniforms.uTop.value.set(...m.top.map((x, i) => lerp(x, to[i], shut)), 0);
      uniforms.uLow.value.set(...m.low.map((x, i) => lerp(x, to[i], shut)), 0);
      const bones = uniforms.uBones.value;
      for (const [n, s] of [
        [0, -1],
        [1, 1],
      ]) {
        const spin = (pivot, turn, dx, dy) => {
          const [px, py, pz] = [pivot[0] * s, pivot[1], pivot[2]];
          return new THREE.Matrix4()
            .makeTranslation(px + dx * s, py + dy, pz)
            .multiply(new THREE.Matrix4().makeRotationZ(turn * s))
            .multiply(new THREE.Matrix4().makeTranslation(-px, -py, -pz));
        };
        bones[1 + n].copy(
          spin(
            PIVOT.brow,
            m.brow[0] + (mood === "fierce" ? 0.08 * roar : 0),
            m.brow[2],
            m.brow[1] - 0.06 * shut,
          ),
        );
        bones[3 + n].copy(
          spin(
            PIVOT.ear,
            m.ear + (ears[n] ?? 0) + 0.08 * Math.sin(t * 2.3 + n * 2) * mane - 0.3 * roar,
            0,
            0,
          ),
        );
      }
      /* 其余的量 */
      set("uT", t);
      set("uMane", mane);
      set("uGrow", grow >= 1 ? 1.01 : grow);
      set("uLine", clamp(line));
      set("uFire", clamp(fire));
      set("uJaw", clamp(jaw, 0, 1.15));
      set("uLong", long || 1);
      set("uScale", scale);
      for (const { meshes } of all)
        for (const mesh of meshes) {
          if (mesh.name === "pre") mesh.visible = line > 0;
          mesh.renderOrder = line > 0 ? (mesh.name === "pre" ? 4 : 5) : 0;
        }
    },
    light({ key, keyColor, keyPower, rim, rimPower, sky, ground, fog, fogFrom, fogTo } = {}) {
      if (key) uniforms.uKey.value.set(...key).normalize();
      for (const [name, value] of Object.entries({
        uKeyColor: keyColor,
        uRim: rim,
        uSky: sky,
        uGround: ground,
        uFog: fog,
      }))
        if (value !== undefined) uniforms[name].value.set(value);
      for (const [name, value] of Object.entries({
        uKeyPower: keyPower,
        uRimPower: rimPower,
        uFogFrom: fogFrom,
        uFogTo: fogTo,
      }))
        if (value !== undefined) set(name, value);
    },
    anchor(name) {
      group.updateWorldMatrix(true, false);
      const spots = {
        eyeL: [-EYE.at[0] * 1.15, EYE.at[1], EYE.at[2] + EYE.r],
        eyeR: [EYE.at[0] * 1.15, EYE.at[1], EYE.at[2] + EYE.r],
        nose: [0, 0.12, 0.6],
        hornL: [-0.31, 1.02, -0.5],
        hornR: [0.31, 1.02, -0.5],
      };
      let p;
      if (spots[name]) p = V(spots[name]).applyMatrix4(head.matrix);
      else if (name === "tail") p = at(1).c;
      else if (name === "tip")
        p = at(1 - clamp(uniforms.uGrow.value / 0.93)).c; // 正画到哪里
      else if (name === "neck") p = at(0).c;
      else {
        const f = at(seat());
        p = f.c.addScaledVector(f.up, f.r);
      }
      return p.applyMatrix4(group.matrixWorld);
    },
    /** 人骑的地方朝哪：x 朝头，y 朝背，z 是右手边；位置就是 anchor("seat")。 */
    seat() {
      const p = dragon.anchor("seat"),
        f = at(seat()),
        ahead = f.t.clone().negate();
      return new THREE.Matrix4()
        .extractRotation(group.matrixWorld)
        .multiply(
          new THREE.Matrix4().makeBasis(ahead, f.up, new THREE.Vector3().crossVectors(ahead, f.up)),
        )
        .setPosition(p);
    },
  };
  dragon.set({});
  return dragon;
}

/** 骑着的样子：屁股在原点，两条腿一前一后夹着脖子。lean 往前倾多少。 */
export const ride = (lean = 0.4, kick = 0) => ({
  ...STAND,
  hip: [0, 90],
  top: [lean * 260, 370],
  fl: [-250, -330 + kick * 60],
  fr: [330, -300 - kick * 60],
  bl: 0.35,
  br: 0.5,
  flatl: 0,
  flatr: 0,
});
