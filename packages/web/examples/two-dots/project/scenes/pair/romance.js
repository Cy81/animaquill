// 后面的布景：孤零零的一束光 → 过分粉的浪漫（光柱、光斑、闪粉）→ 一盆冷水以后的灰蓝。还有玫瑰和爱心，都是立体的。
import * as THREE from "three";
import { clamp, ease, lerp, noise, random, spring } from "../../code/motion.js";

/* ---------- 布景：铺满画面的一张 ---------- */
export const backdrop = new THREE.Mesh(
  new THREE.PlaneGeometry(2, 2),
  new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uT: { value: 0 },
      uPink: { value: 0 },
      uCold: { value: 0 },
      uWarm: { value: 0 },
      uSpot: { value: new THREE.Vector3(540, 1240, 1) },
      uLamp: { value: 1 },
      uFrom: { value: new THREE.Vector2(540, 900) },
    },
    vertexShader: `varying vec2 vP; void main() { vP = vec2(position.x * .5 + .5, .5 - position.y * .5) * vec2(1080., 1920.); gl_Position = vec4(position.xy, 1., 1.); }`,
    fragmentShader: `
uniform float uT, uPink, uCold, uWarm, uLamp; uniform vec3 uSpot; uniform vec2 uFrom; varying vec2 vP;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 hex(float r, float g, float b) { return pow(vec3(r, g, b) / 255., vec3(2.2)); }
// 光斑：一格一个，大小、快慢都不一样，慢慢往上飘
float bokeh(vec2 p, float cell, float seed, float speed) {
  p.y += uT * speed; vec2 id = floor(p / cell), f = p / cell - id; float h = hash(id + seed), s = .16 + .2 * hash(id + seed + 7.);
  float d = length(f - .5 - (vec2(hash(id + seed + 1.), hash(id + seed + 2.)) - .5) * (1. - 2. * s));
  return (smoothstep(s, s - .03, d) * (.55 + .45 * smoothstep(s * .6, s, d))) * step(.45, h) * (.5 + .5 * sin(uT * 1.7 + h * 40.));
}
void main() {
  // 夜：一束光从上面照下来，地上一圈
  float y = clamp(vP.y / 1920., 0., 1.), floorY = 1236.;
  vec3 night = mix(hex(12., 13., 22.), hex(23., 24., 38.), smoothstep(200., 1240., vP.y));
  float open = mix(70., 330., clamp(vP.y / floorY, 0., 1.)) * uSpot.z, cone = smoothstep(open, open * .55, abs(vP.x - mix(540., uSpot.x, clamp(vP.y / floorY, 0., 1.))));
  float dust = .85 + .15 * sin(vP.x * .013 + vP.y * .008 + uT * .8);
  night += hex(120., 128., 168.) * cone * (.22 + .3 * y) * dust * step(vP.y, floorY);
  if (vP.y > floorY) {
    night = mix(hex(30., 31., 48.), hex(11., 11., 18.), smoothstep(floorY, 1700., vP.y));
    vec2 e = (vP - vec2(uSpot.x, floorY + 34.)) / vec2(400. * uSpot.z, 92.); night += hex(150., 158., 200.) * smoothstep(1., .55, length(e)) * .55;
  }
  night *= mix(.006, 1., uLamp); // 灯还没亮：几乎全黑
  vec3 cold = mix(hex(34., 48., 66.), hex(92., 118., 140.), smoothstep(0., 1236., vP.y) * .8);
  if (vP.y > floorY) { cold = mix(hex(104., 132., 152.), hex(38., 52., 68.), smoothstep(floorY, 1600., vP.y)); vec2 e = (vP - vec2(430., floorY + 60.)) / vec2(430., 66.); cold += .06 * smoothstep(1., .9, length(e)) * (1. + .5 * sin(length(e) * 26. - uT * 9.)); }
  vec3 c = mix(night, cold, uCold);
  c += hex(255., 176., 92.) * uWarm * .42 * exp(-dot((vP - vec2(560., 1000.)) / vec2(560., 620.), (vP - vec2(560., 1000.)) / vec2(560., 620.)));
  // 粉：从两人中间一圈圈推开
  if (uPink > 0.) {
    float d = length((vP - uFrom) * vec2(1., .82)), out_ = uPink * 1500.;
    vec3 pink = mix(hex(246., 150., 184.), hex(232., 78., 138.), smoothstep(40., 760., d));
    pink = mix(pink, hex(150., 20., 88.), smoothstep(620., 1350., d));
    float a = atan(vP.y - uFrom.y, vP.x - uFrom.x), ray = smoothstep(.1, .5, sin(a * 9. + uT * .35)) * smoothstep(1500., 120., d);
    pink += hex(255., 214., 190.) * ray * .16;
    if (vP.y > floorY) { pink = mix(pink, hex(255., 176., 200.), .5 * smoothstep(floorY + 260., floorY, vP.y)); }
    pink += hex(255., 236., 226.) * (bokeh(vP, 330., 3., 46.) * .30 + bokeh(vP + 140., 210., 11., 74.) * .22 + bokeh(vP, 120., 23., 110.) * .20);
    vec2 g = floor(vP / 44.), f = fract(vP / 44.) - .5; float h = hash(g), tw = pow(max(0., sin(uT * (3. + 4. * h) + h * 60.)), 18.); // 闪粉
    f -= (vec2(hash(g + 3.), hash(g + 5.)) - .5) * .7; pink += step(.72, h) * tw * (.02 / (abs(f.x) * 14. + .1) * exp(-abs(f.y) * 40.) + .02 / (abs(f.y) * 14. + .1) * exp(-abs(f.x) * 40.)) * 14.;
    float edge = smoothstep(out_, out_ - 150., d); c = mix(c, pink, edge);
    c += hex(255., 230., 214.) * smoothstep(out_ - 260., out_ - 40., d) * smoothstep(out_ + 30., out_ - 30., d) * (1. - uPink) * .45;
  }
  gl_FragColor = vec4(c, 1.);
}`,
  }),
);
backdrop.frustumCulled = false;
backdrop.renderOrder = -10;

/* ---------- 糖果一样的漆面：爱心和玫瑰共用。灰是被水浇了以后褪色 ---------- */
const candy = (deep, light) =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uDeep: { value: new THREE.Color(deep) },
      uLight: { value: new THREE.Color(light) },
      uGray: { value: 0 },
    },
    vertexShader: `attribute float aTone; varying vec3 vN, vV; varying float vTone; void main() { vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.); vN = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal); vV = normalize(-p.xyz); vTone = aTone; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform vec3 uDeep, uLight; uniform float uGray; varying vec3 vN, vV; varying float vTone;
void main() {
  vec3 n = normalize(vN); if (dot(n, vV) < 0.) n = -n;
  vec3 l = normalize(vec3(-.45, .8, .6)); float d = dot(n, l) * .5 + .5, rim = pow(1. - max(dot(n, vV), 0.), 2.4), spec = pow(max(dot(n, normalize(l + vV)), 0.), 60.);
  vec3 c = mix(uDeep, uLight, smoothstep(.25, .95, d) * .75 + vTone * .16);
  c = c * mix(.55, 1.12, smoothstep(.1, .7, d)) + vec3(1., .72, .78) * rim * .28 + spec * .7;
  gl_FragColor = vec4(mix(c, vec3(dot(c, vec3(.3, .59, .11))) * vec3(.62, .72, .84), uGray), 1.);
  #include <colorspace_fragment>
}`,
  });

/* ---------- 爱心 ---------- */
const heartShape = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, -0.52);
  s.bezierCurveTo(-0.2, -0.32, -0.62, -0.06, -0.62, 0.26);
  s.bezierCurveTo(-0.62, 0.52, -0.4, 0.62, -0.28, 0.62);
  s.bezierCurveTo(-0.12, 0.62, -0.03, 0.52, 0, 0.42);
  s.bezierCurveTo(0.03, 0.52, 0.12, 0.62, 0.28, 0.62);
  s.bezierCurveTo(0.4, 0.62, 0.62, 0.52, 0.62, 0.26);
  s.bezierCurveTo(0.62, -0.06, 0.2, -0.32, 0, -0.52);
  return s;
})();
const heartGeometry = new THREE.ExtrudeGeometry(heartShape, {
  depth: 0.12,
  bevelEnabled: true,
  bevelThickness: 0.16,
  bevelSize: 0.14,
  bevelSegments: 7,
  curveSegments: 16,
});
heartGeometry.center();
const dummy = new THREE.Object3D();

/** 一群爱心：从 from 那一刻起一颗颗从两人之间冒出来，往上飘、转、变大；gone 那一刻全被水打下去。 */
export function createHearts(count = 46) {
  const mesh = new THREE.InstancedMesh(heartGeometry, candy("#c00036", "#ff4d80"), count),
    r = random(31),
    each = Array.from({ length: count }, (_, i) => ({
      at: i < 16 ? r() * 0.12 : 0.15 + (i - 16) * 0.055,
      x: r() * 2 - 1,
      side: r() * 2 - 1,
      z: r() * 4.2 - 1.9,
      size: 0.1 + 0.26 * r() ** 2,
      spin: r() * 6,
      fast: 0.7 + 0.9 * r(),
      kick: i < 16 ? 1 : 0.25,
    }));
  heartGeometry.setAttribute(
    "aTone",
    new THREE.BufferAttribute(new Float32Array(heartGeometry.attributes.position.count), 1),
  );
  mesh.frustumCulled = false;
  return {
    mesh,
    set(t, from, gone) {
      mesh.visible = t > from && t < gone + 0.8;
      if (!mesh.visible) return;
      const fall = Math.max(0, t - gone);
      mesh.material.uniforms.uGray.value = clamp(fall / 0.12);
      each.forEach((h, i) => {
        const u = Math.min(t, gone) - from - h.at,
          up = ease.outCubic(clamp(u / 0.5)) * h.kick,
          s = u < 0 ? 0 : h.size * spring(u, { freq: 2.6, damping: 0.45 });
        const x =
            h.side * 1.9 * up +
            h.x * (0.5 + 1.1 * (1 - h.kick)) +
            0.16 * Math.sin(u * 2.4 + h.spin * 3),
          y =
            0.1 +
            up * 1.5 * (0.4 + 0.6 * Math.abs(h.x)) +
            u * h.fast * 0.85 -
            14 * fall * fall -
            fall * 0.6 * h.fast;
        dummy.position.set(
          x,
          y,
          Math.abs(x) < 1.3 ? Math.min(h.z, lerp(-0.4, -3.8, clamp((y - 0.2) / 0.6))) : h.z,
        ); // 正中间的从人后面升起来，再绕到龙后面，不挡脸
        dummy.rotation.set(
          0.3 * Math.sin(u * 2 + h.spin) + fall * 5 * h.x,
          Math.sin(u * 1.6 + h.spin) * 0.9,
          0.35 * Math.sin(u * 1.9 + h.spin * 2) + fall * 4 * h.side,
        );
        dummy.scale.setScalar(Math.max(1e-4, s));
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/* ---------- 玫瑰：花瓣一圈圈包起来，越往外张得越开 ---------- */
const roseGeometry = (() => {
  const at = [],
    tone = [],
    index = [],
    [NU, NV] = [10, 8];
  let base = 0;
  for (let k = 0; k < 26; k++) {
    const ring = k / 25,
      turn = k * 2.39996,
      wide = lerp(1.5, 0.92, ring),
      r = 0.1 + 0.46 * ring ** 0.8,
      tall = lerp(0.62, 0.5, ring);
    for (let j = 0; j <= NV; j++)
      for (let i = 0; i <= NU; i++) {
        const u = (i / NU) * 2 - 1,
          v = j / NV,
          a = turn + u * wide,
          flare = r * (0.35 + 0.65 * Math.sin(v * 1.35)) + ring * 0.3 * v ** 3.2,
          curl = ring * 0.16 * v ** 6,
          lip = 1 - 0.32 * u ** 4 - 0.05 * u * u;
        at.push(
          Math.cos(a) * flare * (1 + 0.04 * u * u),
          tall * v * lip - curl - ring * 0.16 + 0.02 * Math.sin(u * 7 + k) * v,
          Math.sin(a) * flare * (1 + 0.04 * u * u),
        );
        tone.push(v ** 2 * 1.2 - (1 - ring) * 0.25);
        if (i < NU && j < NV) {
          const n = base + j * (NU + 1) + i;
          index.push(n, n + 1, n + NU + 1, n + 1, n + NU + 2, n + NU + 1);
        }
      }
    base += (NU + 1) * (NV + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute("aTone", new THREE.Float32BufferAttribute(tone, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
})();
const leafGeometry = (() => {
  const at = [],
    index = [];
  for (let i = 0; i <= 8; i++)
    for (const s of [-1, 0, 1]) {
      const v = i / 8;
      at.push(
        s * 0.2 * Math.sin(v * Math.PI) ** 0.8,
        0.05 * Math.abs(s) - 0.12 * v * v,
        0.3 + v * 0.75,
      );
      const n = i * 3 + s + 1;
      if (i < 8 && s < 1) index.push(n, n + 1, n + 3, n + 1, n + 4, n + 3);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute("aTone", new THREE.Float32BufferAttribute(new Float32Array(at.length / 3), 1));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
})();
// [x, y, z, 大小, 第几个开]，围着画面的边，中间留给人和龙
const ROSES = [
  [-1.62, -2.75, 1.2, 0.92, 0],
  [1.62, -2.8, 1.2, 0.95, 1],
  [-0.95, -3.02, 1.7, 0.72, 2],
  [0.92, -3.0, 1.7, 0.7, 3],
  [0.02, -3.12, 1.9, 0.6, 4],
  [-1.78, -1.95, 0.7, 0.66, 5],
  [1.78, -2.02, 0.7, 0.7, 6],
  [-1.3, -2.25, 0.2, 0.5, 7],
  [1.3, -2.3, 0.2, 0.5, 8],
  [-1.72, 3.02, 0.8, 0.86, 3],
  [1.7, 3.05, 0.8, 0.9, 4],
  [-0.92, 3.22, 0.4, 0.62, 6],
  [0.95, 3.24, 0.4, 0.6, 7],
  [-1.86, 2.2, 0.4, 0.56, 8],
  [1.86, 2.25, 0.4, 0.52, 9],
];
export function createRoses() {
  const roses = new THREE.InstancedMesh(roseGeometry, candy("#7d0024", "#f0305f"), ROSES.length),
    leaves = new THREE.InstancedMesh(leafGeometry, candy("#0c4a2c", "#4fae62"), ROSES.length * 3),
    group = new THREE.Group();
  roses.frustumCulled = leaves.frustumCulled = false;
  group.add(roses, leaves);
  const turn = new THREE.Object3D(),
    m = new THREE.Matrix4();
  return {
    group,
    set(t, from, gone) {
      group.visible = t > from && t < gone + 0.9;
      if (!group.visible) return;
      const wet = clamp((t - gone) / 0.12);
      roses.material.uniforms.uGray.value = leaves.material.uniforms.uGray.value = wet;
      ROSES.forEach(([x, y, z, size, n], i) => {
        const u = t - from - n * 0.05,
          k = u < 0 ? 0 : spring(u, { freq: 1.9, damping: 0.5 }),
          fall = Math.max(0, t - gone - 0.05 - (n % 5) * 0.045),
          side = (x < 0 ? -1 : 1) * 2.4 * fall; // 往两边掉，不从脸前面过
        dummy.position.set(
          x + side + 0.03 * noise(t * 0.7, i + 3),
          y - (y > 0 ? 9 : 5) * fall * fall,
          z,
        );
        // 花心朝着画面正中偏镜头：先把花的上（y）转到朝外
        dummy.rotation.set(
          1.05 - 0.18 * y * 0.4 + fall * 2,
          0,
          -x * 0.22 + 0.06 * Math.sin(t * 1.3 + i) + fall * (i % 2 ? 3 : -3),
        );
        dummy.scale.setScalar(Math.max(1e-4, size * k));
        dummy.updateMatrix();
        turn.rotation.set(0, lerp(-2.6, 0, clamp(k, 0, 1.2)) + i, 0);
        turn.updateMatrix();
        roses.setMatrixAt(i, m.multiplyMatrices(dummy.matrix, turn.matrix));
        for (let j = 0; j < 3; j++) {
          turn.rotation.set(-0.1, i + j * 2.1, 0);
          turn.updateMatrix();
          leaves.setMatrixAt(i * 3 + j, m.multiplyMatrices(dummy.matrix, turn.matrix));
        }
      });
      roses.instanceMatrix.needsUpdate = leaves.instanceMatrix.needsUpdate = true;
    },
  };
}
