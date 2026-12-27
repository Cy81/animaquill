// 远处的一大群：每条龙只有几百个三角形，形状和游动都在着色器里算，一次画完。看的是剪影：长身子、大头、角、鬃、尾梢。
//   const flock = createFlock(10000); scene.add(flock.group);
// 每条龙在哪、什么样，写在 flock 那个网格的两张表里，每条四个数（写法见 scenes/live/swarm.js）：
//   one：头的位置 x、y、z，和多大（1 时全长 14）
//   two：相位（秒）、绕竖轴转多少弧度（0 朝右）、游得多快、颜色（0 青，1 金）
// 写完把两张表的 needsUpdate 设成 true；flock.uniforms.uT 是时刻。
import * as THREE from "three";
import { LIGHT } from "./shade.js";
import { createUniforms } from "./shade.js";
import { TINT as C } from "./head.js";
import { radius } from "./body.js";

function shape() {
  const pos = [], // u、离中线往侧、往背、往前
    col = [],
    index = [];
  const v = (u, x, y, z, c) => (pos.push(u, x, y, z), col.push(...c), pos.length / 4 - 1);
  const rings = 30,
    around = 6;
  for (let i = 0; i <= rings; i++)
    for (let k = 0; k < around; k++) {
      const u = i / rings,
        a = (k / around) * Math.PI * 2,
        r = radius(u) * 1.15;
      v(u, Math.sin(a) * r, Math.cos(a) * r, 0, k === 3 ? C.ivory : k === 0 ? C.mint : C.jade);
    }
  for (let i = 0; i < rings; i++)
    for (let k = 0; k < around; k++) {
      const a = i * around + k,
        b = i * around + ((k + 1) % around);
      index.push(a, b, a + around, b, b + around, a + around);
    }
  // 背上一排鬃：锯齿
  for (let i = 0; i < 26; i++) {
    const u = 0.02 + i * 0.036,
      r = radius(u);
    index.push(
      v(u, 0, r, 0, C.neon),
      v(u + 0.03, 0, r * 0.8, 0, C.jade),
      v(u + 0.045, 0, r + 0.26 * (1 - u * 0.5), 0, C.gold),
    );
  }
  // 一瓣：两个三角
  const petal = (u, a, b, c, d, tint, tip) => {
    const [i, j, k, l] = [v(u, ...a, tint), v(u, ...b, tint), v(u, ...c, tint), v(u, ...d, tip)];
    index.push(i, j, l, i, k, l);
  };
  // 头：吻、脑袋
  const lump = (c, r, tint) => {
    const s = [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ].map((d) =>
      v(0, c[0] + d[0] * r[0], c[1] + d[1] * r[1], c[2] + d[2] * r[2], d[1] < 0 ? C.gold : tint),
    );
    for (const [a, b, e] of [
      [0, 2, 4],
      [2, 1, 4],
      [1, 3, 4],
      [3, 0, 4],
      [2, 0, 5],
      [1, 2, 5],
      [3, 1, 5],
      [0, 3, 5],
    ])
      index.push(s[a], s[b], s[e]);
  };
  lump([0, 0.1, 0.2], [0.36, 0.34, 0.4], C.jade);
  lump([0, 0, 0.55], [0.28, 0.19, 0.36], C.mint);
  for (const s of [-1, 1]) {
    petal(
      0,
      [s * 0.1, 0.3, 0.2],
      [s * 0.2, 0.3, 0.1],
      [s * 0.1, 0.3, 0.05],
      [s * 0.36, 1.05, -0.3],
      C.gold,
      C.ivory,
    );
    petal(
      0,
      [s * 0.22, 0.6, 0.0],
      [s * 0.26, 0.7, -0.06],
      [s * 0.2, 0.62, -0.06],
      [s * 0.55, 0.95, 0.05],
      C.gold,
      C.ivory,
    );
    petal(
      0,
      [s * 0.2, 0.0, 0.7],
      [s * 0.2, 0.06, 0.7],
      [s * 0.2, 0.0, 0.62],
      [s * 0.9, 0.1, 0.1],
      C.neon,
      C.neon,
    );
    for (const [u, k] of [
      [0.17, 1],
      [0.56, 0.9],
    ])
      petal(
        u,
        [s * 0.1, 0, 0.14],
        [s * 0.16, -0.05, 0],
        [s * 0.1, 0, -0.14],
        [s * 0.26, -0.55 * k, 0.12],
        C.jade,
        C.gold,
      );
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3,
      [s, c] = [Math.sin(a), Math.cos(a)];
    petal(
      0,
      [s * 0.2 - c * 0.14, c * 0.2 + s * 0.14, 0],
      [s * 0.2 + c * 0.14, c * 0.2 - s * 0.14, 0],
      [s * 0.25, c * 0.25, 0.1],
      [s * 0.72, c * 0.66 + 0.12, -0.45],
      C.jade,
      i % 2 ? C.neon : C.gold,
    );
  }
  for (const [y, z] of [
    [0, -1.1],
    [0.4, -0.8],
    [-0.4, -0.8],
  ])
    petal(1, [0, 0.06, 0.1], [0, -0.06, 0.1], [0.05, 0, 0], [0, y, z], C.neon, C.gold);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("place", new THREE.Float32BufferAttribute(pos, 4));
  g.setAttribute("tint", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  return g;
}

const VERTEX = `
attribute vec4 place, one, two; attribute vec3 tint; uniform float uT; varying vec3 vP, vTint;
vec3 line(float u, float w){ float s = u * 14., a = mix(.45, 1., smoothstep(0., .35, u)); return vec3(-s * .87 + .25 * a * sin(1.7 * s - w * 2.), a * (.78 * sin(.86 * s - w) + .27 * sin(w) + .16 * sin(1.9 * s - w * 1.7)), a * .6 * sin(.6 * s - w * .8 + 1.)); }
void main(){ float u = place.x, w = (uT + two.x) * (1.1 + two.z * .5); vec3 c = line(u, w), t = normalize(line(u + .01, w) - line(u - .01, w)), side = normalize(cross(vec3(0., 1., 0.), t)), up = cross(t, side);
  vec3 p = (c + side * place.y + up * place.z - t * place.w) * one.w; p.x += two.z * uT * one.w; float a = two.y, cs = cos(a), sn = sin(a); p = vec3(cs * p.x + sn * p.z, p.y, -sn * p.x + cs * p.z) + one.xyz;
  vec4 world = modelMatrix * vec4(p, 1.); vP = world.xyz; vTint = mix(tint, dot(tint, vec3(.5, .8, .3)) * vec3(2.2, .95, .12), two.w); gl_Position = projectionMatrix * viewMatrix * world; }`;
const FRAGMENT = `varying vec3 vP, vTint; uniform float uFire, uT; ${LIGHT}
void main(){ vec3 N = normalize(cross(dFdx(vP), dFdy(vP))); rimN = N; float lift; vec3 c = shadeIt(vTint, N, vP, 1., 0., .5, lift); c = mix(c, ember(.4 + lift * .8), uFire); gl_FragColor = vec4(fogged(c, vP), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createFlock(count) {
  const g = shape(),
    table = () => new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4),
    uniforms = createUniforms();
  g.setAttribute("one", table());
  g.setAttribute("two", table());
  g.instanceCount = count;
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms,
      side: THREE.DoubleSide,
    }),
  );
  mesh.frustumCulled = false;
  const group = new THREE.Group();
  group.add(mesh);
  return {
    group,
    uniforms,
    light(s = {}) {
      if (s.key) uniforms.uKey.value.set(...s.key).normalize();
      for (const [name, value] of Object.entries({
        uKeyColor: s.keyColor,
        uRim: s.rim,
        uSky: s.sky,
        uGround: s.ground,
        uFog: s.fog,
      }))
        if (value !== undefined) uniforms[name].value.set(value);
      for (const [name, value] of Object.entries({
        uKeyPower: s.keyPower,
        uRimPower: s.rimPower,
        uFogFrom: s.fogFrom,
        uFogTo: s.fogTo,
      }))
        if (value !== undefined) uniforms[name].value = value;
    },
  };
}
