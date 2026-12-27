// 海里活的东西：绕着龙转的鱼群、海草、石头、水母、水泡、浮尘。都是着色器按时刻算的，不记上一帧。
import * as THREE from "three";
import { noise, random } from "../../code/motion.js";
import { COMMON, HIDE, VERT } from "./glsl.js";
import { FLOOR, PATH } from "./path.js";

export const material = (uniforms, vertexShader, fragmentShader, more = {}) =>
  new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms,
    vertexShader: COMMON + VERT + vertexShader,
    fragmentShader: COMMON + fragmentShader,
    ...more,
  });
/** 很多份同样的东西，每一份带两组（各四个）自己的数。 */
export function many(shape, count, each, mat) {
  const g = new THREE.InstancedBufferGeometry();
  g.index = shape.index;
  for (const name of ["position", "normal", "uv"])
    if (shape.attributes[name]) g.setAttribute(name, shape.attributes[name]);
  const a = new Float32Array(count * 4),
    b = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const [one, two] = each(i);
    a.set(one, i * 4);
    b.set(two, i * 4);
  }
  g.setAttribute("aA", new THREE.InstancedBufferAttribute(a, 4));
  g.setAttribute("aB", new THREE.InstancedBufferAttribute(b, 4));
  g.instanceCount = count;
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  return mesh;
}
const built = (positions, index) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  return g;
};

/** 一条小鱼，头朝 +x，长 1。 */
function fishShape() {
  const at = [],
    index = [],
    RINGS = 7,
    AROUND = 6;
  for (let i = 0; i <= RINGS; i++) {
    const u = i / RINGS,
      r = Math.sin(Math.pow(u, 0.72) * Math.PI) * 0.19 + 0.012;
    for (let j = 0; j < AROUND; j++) {
      const a = (j / AROUND) * Math.PI * 2;
      at.push(0.5 - u * 0.82, Math.sin(a) * r * 1.15, Math.cos(a) * r * 0.55);
      if (i < RINGS) {
        const n = i * AROUND + j,
          m = i * AROUND + ((j + 1) % AROUND);
        index.push(n, n + AROUND, m, m, n + AROUND, m + AROUND);
      }
    }
  }
  const t = at.length / 3;
  at.push(
    -0.26,
    0,
    0,
    -0.58,
    0.24,
    0,
    -0.46,
    0,
    0,
    -0.58,
    -0.24,
    0,
    0.14,
    0.17,
    0,
    -0.16,
    0.32,
    0,
    -0.14,
    0.1,
    0,
  );
  index.push(t, t + 1, t + 2, t, t + 2, t + 3, t + 4, t + 5, t + 6);
  return built(at, index);
}

/** 地：靠镜头这边是沙地，再往后是一道坎，底下是深海。 */
const groundAt = (x, z) =>
  FLOOR +
  0.35 * noise(x * 0.31 + z * 0.17, 4) +
  0.22 * noise(z * 0.6 - x * 0.2, 9) -
  11 * Math.max(0, Math.min(1, (-z - 3.4) / 5)) ** 1.6;

export function createLife(solid, above, uniforms) {
  const r = random(7);

  /* ---------- 沙地和石头 ---------- */
  const land = new THREE.PlaneGeometry(110, 34, 220, 90).rotateX(-Math.PI / 2).translate(0, 0, -5);
  const p = land.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, groundAt(p.getX(i), p.getZ(i)));
  land.computeVertexNormals();
  const ground = new THREE.Mesh(
    land,
    material(
      uniforms,
      `in vec3 normal; out vec3 vN, vP; void main(){ vN = normal; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
      `in vec3 vN, vP; out vec4 o; void main(){ float k = n3(vP * .16), f = textureLod(uNoise, vP * vec3(.5, .5, .9), 0.).a;
      float rip = mix(.5, sin((vP.z + k * 2.6) * 9. + vP.x * 1.3) * .5 + .5, smoothstep(-3.6, -3., vP.y)); vec3 n = normalize(vN + vec3((k - .5) * .5, 0., (rip - .5) * .55));
      vec3 c = mix(C(70.,96.,96.), C(214.,196.,150.), smoothstep(.3, .75, k + rip * .18)) * (.7 + .5 * f) * mix(.12, 1., smoothstep(-7., -2.9, vP.y)); o = vec4(c * seaLight(n), 1.); }`,
    ),
  );
  ground.frustumCulled = false;
  solid.add(ground);
  const rockMat = material(
    uniforms,
    `in vec3 normal; in vec4 aA, aB; out vec3 vN, vP; out float vK;
    void main(){ float a = aB.x; mat3 t = mat3(cos(a), 0., -sin(a), 0., 1., 0., sin(a), 0., cos(a)); vec3 q = t * (position * (1. + .55 * (n3(position * .3 + aB.y) - .5) * 2.)) * vec3(1., aB.z, 1.) * aA.w + aA.xyz; vN = t * normal; vP = q; vK = aB.w; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); }`,
    `in vec3 vN, vP; in float vK; out vec4 o; void main(){ vec3 n = normalize(cross(dFdx(vP), dFdy(vP))); n = normalize(mix(vN, n, .55)); float k = n3(vP * .35), moss = smoothstep(.35, .7, n.y * .6 + k * .6);
      vec3 c = mix(C(38.,52.,74.), mix(C(40.,130.,104.), C(226.,92.,110.), step(.6, vK)), moss * .8) * (.6 + .8 * k); o = vec4(c * seaLight(n), 1.); }`,
  );
  solid.add(
    many(
      new THREE.IcosahedronGeometry(1, 3),
      70,
      (i) => {
        const near = i < 10,
          x = near ? -8 + i * 2.4 + r() * 1.4 : r() * 74 - 34,
          z = near ? 2.2 + r() * 1.6 : -0.9 - r() * r() * 9,
          size = near ? 0.35 + r() * 0.35 : 0.3 + r() * r() * 1.5;
        return [
          [x, groundAt(x, z) + size * 0.1, z, size],
          [r() * 6.28, r(), 0.6 + r() * 1.5, r()],
        ];
      },
      rockMat,
    ),
  );

  /* ---------- 海草：一片一片长带子，跟着水流摆 ---------- */
  const blade = new THREE.PlaneGeometry(1, 1, 1, 14).translate(0, 0.5, 0);
  solid.add(
    many(
      blade,
      520,
      (i) => {
        const clump = Math.floor(i / 13),
          q = random(clump * 31 + 5),
          front = clump % 5 === 0,
          cx = -16 + q() * 50,
          cz = front ? 3.1 + q() * 1.2 : -1.3 - q() * 5.5,
          x = cx + (r() - 0.5) * 1.2,
          z = cz + (r() - 0.5) * 0.9;
        return [
          [x, groundAt(x, z) - 0.05, z, (front ? 1.2 : 2.2) + q() * 3.4 * (0.55 + 0.45 * r())],
          [r() * 6.28, 0.07 + r() * 0.1, r(), q()],
        ];
      },
      material(
        uniforms,
        `in vec2 uv; in vec4 aA, aB; out vec2 vUv; out vec3 vP; out float vK;
    void main(){ float u = uv.y, a = aB.x, h = aA.w; vec2 d = vec2(cos(a), sin(a)); float w = aB.y * h * .34 * sin(min(1., u * 1.25 + .12) * 3.14) + .012;
      vec3 q = aA.xyz + vec3(d.x * position.x * w, h * u, d.y * position.x * w);
      float s = u * u * h * .2; q.x += s * (sin(uT * 1.5 + aA.x * .5 + u * 2.6) + .7 - .3 * u); q.z += s * .6 * cos(uT * 1.2 + aA.z + u * 3.); q.xz += d.yx * vec2(-1., 1.) * sin(u * 16. + aB.z * 9. + uT * 2.) * .05 * h * .3;
      vUv = uv; vP = q; vK = aB.w; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); }`,
        `in vec2 vUv; in vec3 vP; in float vK; out vec4 o; void main(){ vec3 c = mix(C(8.,60.,52.), mix(C(70.,190.,96.), C(220.,186.,70.), vK * .7), vUv.y); c *= .7 + .5 * smoothstep(.5, .1, abs(vUv.x - .5));
      o = vec4(c * (.35 + 1.1 * vUv.y) * C(150.,235.,215.), 1.); }`,
        { side: THREE.DoubleSide },
      ),
    ),
  );

  /* ---------- 鱼群：平时松松地绕着龙转，往上冲时被卷成三股漩涡 ---------- */
  Object.assign(uniforms, {
    uS: { value: 0 },
    uV: { value: 1 },
    uSpin: { value: 0 },
    uTurn: { value: 1 },
    uVortex: { value: 0 },
  });
  const fish = many(
    fishShape(),
    950,
    () => [
      [r(), r(), r(), r()],
      [r(), r(), r(), Math.floor(r() * 3)],
    ],
    material(
      uniforms,
      `${PATH}
    uniform float uS, uV, uSpin, uTurn, uVortex; in vec4 aA, aB; out vec3 vL, vN; out float vK;
    vec3 spot(float dt){
      float lag = mix(-5. + 21. * aA.x, -9. + 27. * aA.x, uVortex), s = uS + uV * dt - lag;
      vec3 p = onPath(s, 0), T = normalize(onPath(s + .4, 0) - onPath(s - .4, 0)), U = onPath(s, 1), N = normalize(cross(U, T)); U = cross(T, N);
      float loose = 2.1 + 4. * aA.y * aA.y, tight = 1.75 + .055 * max(lag, 0.) + 1.5 * aA.y * aA.y * aA.y, rad = mix(loose, tight, uVortex);
      float a = mix(aA.z * 6.283 + uSpin * (.6 + .5 * aB.x) * 2.2 / loose, lag * .55 + aB.w * 2.0944 + (aB.y - .5) * .75 + uSpin * 1.15, uVortex) + uTurn * dt * mix(1.6 / loose, 1.15, uVortex);
      vec3 q = p + rad * (cos(a) * U * mix(.62, 1., uVortex) + sin(a) * N) + vec3(0., mix(.5, 0., uVortex), 0.);
      q += (vec3(n3(vec3(aA.x, aA.w, uT * .06)), n3(vec3(aB.x, uT * .06, aA.w)), n3(vec3(uT * .06, aB.y, aA.z))) - .5) * 1.1;
      if (uVortex < 1.) { float front = smoothstep(.6, 1.6, dot(q - p, N)) * (1. - uVortex), dy = q.y - p.y; q.y += (dy < 0. ? -1. : 1.) * front * max(1.75 - abs(dy), 0.); }   // 别挡在龙和镜头中间
      q.y = max(q.y, ${(FLOOR + 0.75).toFixed(2)} + aA.w * .5); return q; }
    void main(){ vec3 a = spot(0.), b = spot(.03), X = normalize(b - a + 1e-5), Z = normalize(cross(X, vec3(.02, 1., .03))), Y = cross(Z, X);
      float size = (.14 + .17 * aB.y) * smoothstep(.55, 1.5, distance(a, uEye)); vec3 l = position; l.z += sin(l.x * 6. + uT * (15. + 6. * aB.x) + aA.x * 60.) * .09 * smoothstep(.45, -.5, l.x); l.x *= mix(1., 1.35, uVortex);
      vec3 q = a + (X * l.x + Y * l.y + Z * l.z) * size; vL = position; vN = normalize(Y * position.y * 3. + Z * position.z * 9. + X * .1); vK = aB.x; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); }`,
      `in vec3 vL, vN; in float vK; out vec4 o; void main(){ vec3 back = mix(C(255.,92.,40.), C(255.,176.,50.), vK) * 1.35, belly = C(255.,226.,190.);
      vec3 c = mix(belly, back, smoothstep(-.09, .05, vL.y)); c = mix(c, C(12.,70.,96.), smoothstep(.02, .0, abs(vL.y - .02)) * .5); c *= mix(1., .7, step(vL.x, -.3));
      float eye = smoothstep(.034, .026, length(vL.xy - vec2(.33, .035))); c = mix(c, vec3(.01), eye); vec3 n = normalize(vN); o = vec4(c * (mix(seaLight(n), vec3(1.), .45) * 1.1 + .1), 1.); }`,
      { side: THREE.DoubleSide },
    ),
  );
  solid.add(fish);

  /* ---------- 水母：自己发光，画在水的后面一道（above） ---------- */
  const glow = {
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    side: THREE.DoubleSide,
  };
  const JELLY = [
    [-2.6, 2.7, -2.2, 0.62, 0],
    [2.3, 3.0, -2.6, 0.8, 1],
    [3.9, 0.4, -3.6, 0.5, 2],
    [-0.6, 4.6, -4, 0.55, 2],
    [-4.4, 0.9, -3.4, 0.6, 1],
    [7.6, 5, -2.6, 0.7, 0],
    [1.4, 7.6, -2.6, 0.9, 2],
    [7.9, 10.5, -3, 0.9, 1],
    [1.2, 14, -3.2, 1, 0],
    [8.4, 20, -1.6, 1.1, 2],
    [0.8, 25, 0.6, 1.1, 1],
  ];
  const each = (i) => [JELLY[i].slice(0, 4), [i * 1.7, JELLY[i][4], (i % 3) * 0.2 - 0.2, 0]];
  const bob = `vec3 home(){ return aA.xyz + vec3(sin(uT * .5 + aB.x) * .15, uT * .12 + .16 * sin(uT * 2.6 + aB.x), 0.); } float beat(float lag){ return pow(.5 + .5 * sin(uT * 2.6 + aB.x - lag), 1.6); }
    vec3 tint(float k){ return k < .5 ? C(255.,120.,196.) : k < 1.5 ? C(150.,120.,255.) : C(96.,214.,255.); }`;
  const bell = new THREE.SphereGeometry(1, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.56);
  above.add(
    many(
      bell,
      JELLY.length,
      each,
      material(
        uniforms,
        `in vec3 normal; in vec4 aA, aB; ${bob} out vec3 vN, vP, vL, vC; out float vZ;
    void main(){ float b = beat(0.), low = smoothstep(.9, -.1, position.y); vec3 l = position; l.xz *= 1. - .3 * b * low; l.y = l.y * (.86 + .2 * b) - low * low * .12 * cos(atan(position.x, position.z) * 8.);
      vec3 q = home() + l * aA.w; vL = position; vN = normal; vP = q; vC = tint(aB.y); vec4 v = viewMatrix * vec4(q, 1.); vZ = v.z; gl_Position = projectionMatrix * v; }`,
        `${HIDE} in vec3 vN, vP, vL, vC; in float vZ; out vec4 o; void main(){ vec3 v = normalize(uEye - vP); float f = 1. - abs(dot(normalize(vN), v)), a = atan(vL.x, vL.z), rib = pow(.5 + .5 * cos(a * 16.), 6.);
      float d = length(uEye - vP), k = exp(-d * .055) * behind(vZ, .15) * smoothstep(1.4, 3.6, d), spot = smoothstep(.55, .8, textureLod(uNoise, vL * .55, 0.).g);
      vec3 c = vC * (.18 + 1.5 * pow(f, 2.2) + .5 * rib * smoothstep(1., .2, vL.y) + .8 * smoothstep(.12, .0, abs(vL.y + .05)) + .5 * spot) + vec3(1.) * pow(f, 6.) * .9;
      o = vec4(c * k, (.22 + .3 * f) * k); }`,
        glow,
      ),
    ),
  );
  const ribbon = new THREE.PlaneGeometry(1, 1, 1, 22).translate(0, -0.5, 0);
  const LEGS = 12;
  above.add(
    many(
      ribbon,
      JELLY.length * LEGS,
      (i) => {
        const [a, b] = each(Math.floor(i / LEGS));
        return [a, [b[0], b[1], ((i % LEGS) / LEGS) * 6.283, i % 2 ? 1 : 0.62]];
      },
      material(
        uniforms,
        `in vec2 uv; in vec4 aA, aB; ${bob} out vec3 vP, vC; out vec2 vUv; out float vZ;
    void main(){ float u = 1. - uv.y, b = beat(u * 3.4); vec2 d = vec2(sin(aB.z), cos(aB.z)); float rad = (aB.w > .8 ? .8 : .3) * (1. - .3 * beat(0.)) * (1. - .45 * u) + .1 * u * sin(u * 9. - uT * 3. + aB.z * 3.);
      vec3 l = vec3(d.x * rad, -.08 - u * (aB.w > .8 ? 2.6 : 1.7) * (1. - .1 * b), d.y * rad); l.x += .16 * u * sin(u * 6. - uT * 2.4 + aB.x);
      l.x += position.x * (aB.w > .8 ? .035 : .16 * (1. + .5 * sin(u * 24. + aB.z * 5.))) * (1. - u * .7); vec3 q = home() + l * aA.w; vP = q; vC = tint(aB.y); vUv = vec2(uv.x, u); vec4 v = viewMatrix * vec4(q, 1.); vZ = v.z; gl_Position = projectionMatrix * v; }`,
        `${HIDE} in vec3 vP, vC; in vec2 vUv; in float vZ; out vec4 o; void main(){ float k = exp(-length(uEye - vP) * .055) * behind(vZ, .1) * smoothstep(1.4, 3.6, length(uEye - vP)) * (1. - vUv.y) * smoothstep(.5, .2, abs(vUv.x - .5)); o = vec4(vC * k * .9, .15 * k); }`,
        glow,
      ),
    ),
  );

  /* ---------- 水泡：龙游过的地方留下的（gpu），和人嘴里冒的（cpu 给位置） ---------- */
  const quad = new THREE.PlaneGeometry(2, 2),
    round = `${HIDE} in vec2 vUv; in vec3 vP; in float vZ, vA; out vec4 o; void main(){ float r = length(vUv); if (r > 1. || vA <= 0.) discard; vec3 n = vec3(vUv, sqrt(1. - r * r));
      float rim = smoothstep(.6, 1., r), hot = smoothstep(.34, .1, length(vUv - vec2(-.36, .42))), low = smoothstep(.55, .95, r) * smoothstep(0., -.8, vUv.y); float k = vA * behind(vZ, .1) * exp(-length(uEye - vP) * .06);
      o = vec4((C(170.,245.,240.) * (rim * .6 + low * .6) + vec3(1.6) * hot + C(30.,120.,130.) * .16) * k, (.12 + .3 * rim) * k); }`,
    face = `vUv = position.xy; vec4 v = viewMatrix * vec4(q, 1.); v.xy += position.xy * size; vP = q; vZ = v.z; gl_Position = projectionMatrix * v;`;
  above.add(
    many(
      quad,
      1300,
      () => [
        [r(), r(), r(), r()],
        [r(), r(), r(), r()],
      ],
      material(
        uniforms,
        `${PATH} uniform float uS, uV, uVortex; in vec4 aA, aB; out vec2 vUv; out vec3 vP; out float vZ, vA;
    void main(){ float gap = mix(16., 30., uVortex), s = uS - mod(uS - aA.x * gap, gap), age = (uS - s) / max(uV, 1.5); vec3 p = onPath(s, 0); float a = aA.y * 6.283 + age * 2.5 * uVortex, rad = .15 + (.35 + 1.1 * aA.z) * min(1., age * 1.6);
      vec3 T = normalize(onPath(s + .3, 0) - p), U = onPath(s, 1), N = normalize(cross(U, T)); vec3 q = p + (cos(a) * U + sin(a) * N) * rad + vec3(sin(uT * 6. + aB.x * 9.) * .04, age * 1.3, 0.);
      float size = (.008 + .05 * aB.y * aB.y * aB.y) * smoothstep(0., .12, age) * smoothstep(.25, 1.2, distance(q, uEye)); vA = smoothstep(2.4, 1., age) * mix(.45, 1., uVortex); ${face} }`,
        round,
        glow,
      ),
    ),
  );
  const mouth = many(
    quad,
    48,
    () => [
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
    material(
      uniforms,
      `in vec4 aA, aB; out vec2 vUv; out vec3 vP; out float vZ, vA; void main(){ vec3 q = aA.xyz; float size = aA.w; vA = aB.x; ${face} }`,
      round,
      glow,
    ),
  );
  above.add(mouth);
  // 浮尘：一直在镜头周围一圈，冲得快的时候拉成丝
  uniforms.uGo = { value: new THREE.Vector3() };
  above.add(
    many(
      quad,
      700,
      () => [
        [r(), r(), r(), r()],
        [r(), r(), r(), r()],
      ],
      material(
        uniforms,
        `uniform vec3 uGo; in vec4 aA, aB; out vec2 vUv; out float vA; void main(){ vec3 box = vec3(9., 14., 9.), q = uEye + (fract(aA.xyz + vec3(0., uT * .01, 0.) - uEye / box) - .5) * box;
      vec4 v = viewMatrix * vec4(q, 1.), w = viewMatrix * vec4(q + uGo * .02, 1.); vec2 d = w.xy - v.xy; float l = length(d); vec2 x = l > 1e-4 ? d / l : vec2(1., 0.); float size = .006 + .012 * aA.w * aA.w;
      v.xy += x * position.x * (size + l) + vec2(-x.y, x.x) * position.y * size; vUv = position.xy; vA = .6 * smoothstep(.4, 1.4, -v.z) / (1. + l * 9.) * (.4 + aB.x); gl_Position = projectionMatrix * v; }`,
        `in vec2 vUv; in float vA; out vec4 o; void main(){ float k = smoothstep(1., 0., length(vUv)) * vA; o = vec4(C(170.,240.,220.) * k, 0.); }`,
        glow,
      ),
    ),
  );
  return { mouth };
}
