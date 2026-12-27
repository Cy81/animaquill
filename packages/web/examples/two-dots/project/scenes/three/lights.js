// 光：扫来扫去的光柱、灯头对着镜头时的光斑、天，还有满天的彩纸和火花。
import * as THREE from "three";
import { clamp, random } from "../../code/motion.js";
import { COMMON } from "./glsl.js";

const raw = (vertexShader, fragmentShader, uniforms, more) =>
  new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader,
    fragmentShader,
    uniforms,
    ...more,
  });
const ADD = {
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
};

/* ---------- 光柱：一片顺着光的长条，一直侧着身子对着镜头；里面有烟在飘 ---------- */
const BEAM_V = `${COMMON} in vec3 position; in vec3 aFrom, aTo; in vec4 aColor, aShape; uniform mat4 viewMatrix, projectionMatrix; out vec2 vQ; out vec3 vP; out vec4 vC; out float vFace, vSeed; out vec2 vW;
void main(){ vec3 d = aTo - aFrom, p = aFrom + d * position.y; vec3 dir = normalize(d), eye = normalize(uEye - p), side = cross(dir, eye); float l = length(side); side /= max(l, .02);
  float w = mix(aShape.x, aShape.y, position.y) * 2.2; p += side * position.x * w; vQ = vec2(position.x * w, position.y); vW = aShape.xy * 2.2; vP = p; vC = aColor; vFace = smoothstep(.02, .3, l); vSeed = aShape.w; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
const BEAM_F = `${COMMON} in vec2 vQ, vW; in vec3 vP; in vec4 vC; in float vFace, vSeed; out vec4 o;
void main(){ float y = vQ.y, x = abs(vQ.x) / mix(vW.x, vW.y, y); float core = exp(-x * x * 26.), body = exp(-x * x * 7.) * smoothstep(1., .75, x);
  float smoke = texture(uNoise, vP.xy * .11 + vec2(uT * .05, -uT * .03) + vP.z * .07).r * .75 + texture(uNoise, vP.xy * .33 + vec2(-uT * .09, uT * .02) + vSeed).g * .55; smoke = smoothstep(.3, 1.05, smoke);
  float far = exp(-y * 2.6) * smoothstep(0., .012, y) * smoothstep(1., .7, y);
  float near = smoothstep(.8, 6., distance(vP, uEye));
  o = vec4(vC.rgb * vC.a * (body * .55 + core * .75) * far * (.35 + 1.15 * smoke) * vFace * near, 0.); }`;
/* ---------- 灯头的光斑 ---------- */
const FLARE_V = `${COMMON} in vec3 position; in vec3 aFrom, aTo; in vec4 aColor, aShape; uniform mat4 viewMatrix, projectionMatrix; out vec2 vQ; out vec4 vC; out float vHot;
void main(){ vec4 c = projectionMatrix * viewMatrix * vec4(aFrom, 1.); float hot = pow(max(dot(normalize(aTo - aFrom), normalize(uEye - aFrom)), 0.), 18.); vHot = hot; float size = aShape.z * (.55 + 2.6 * hot);
  c.xy += position.xy * vec2(1., -1.) * size * vec2(1920. / 1080., 1.) * .5; vQ = position.xy; vC = aColor; gl_Position = c; }`;
const FLARE_F = `${COMMON} in vec2 vQ; in vec4 vC; in float vHot; out vec4 o;
void main(){ float r = length(vQ), core = exp(-r * r * 130.) * 5., halo = exp(-r * 7.) * .7, streak = exp(-abs(vQ.y) * 90.) * exp(-abs(vQ.x) * 4.5) * (.4 + 2.2 * vHot);
  float a = atan(vQ.y, vQ.x), star = pow(abs(cos(a * 3.)), 60.) * exp(-r * 6.) * vHot; float k = (core + halo + streak + star) * smoothstep(1., .75, r);
  o = vec4(mix(vC.rgb, vec3(1.), clamp(core * .3, 0., .8)) * k * vC.a * (.25 + 1.3 * vHot), 0.); }`;

/** 最多 max 根光柱。draw 收一个清单：{ from, to, color, power, narrow（根部半径）, wide（末端半径）, flare（光斑多大） }。 */
export function createBeams(shared, max = 40) {
  const group = new THREE.Group(),
    buffers = { aFrom: 3, aTo: 3, aColor: 4, aShape: 4 },
    data = Object.fromEntries(
      Object.entries(buffers).map(([name, n]) => [
        name,
        new THREE.InstancedBufferAttribute(new Float32Array(max * n), n),
      ]),
    );
  const quad = (points) => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    for (const [name, a] of Object.entries(data)) g.setAttribute(name, a);
    return g;
  };
  const beams = quad([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]),
    flares = quad([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]);
  const a = new THREE.Mesh(beams, raw(BEAM_V, BEAM_F, shared, { ...ADD, side: THREE.DoubleSide })),
    b = new THREE.Mesh(flares, raw(FLARE_V, FLARE_F, shared, { ...ADD, side: THREE.DoubleSide }));
  a.frustumCulled = b.frustumCulled = false;
  a.renderOrder = 20;
  b.renderOrder = 21;
  group.add(a, b);
  const tint = new THREE.Color();
  return {
    group,
    draw(list) {
      const some = list.filter((l) => l.power > 0.003).slice(0, max);
      some.forEach((l, i) => {
        data.aFrom.array.set(l.from, i * 3);
        data.aTo.array.set(l.to, i * 3);
        tint.set(l.color);
        data.aColor.array.set([tint.r, tint.g, tint.b, l.power], i * 4);
        data.aShape.array.set([l.narrow ?? 0.05, l.wide ?? 0.5, l.flare ?? 0.35, i * 0.37], i * 4);
      });
      beams.instanceCount = flares.instanceCount = some.length;
      for (const one of Object.values(data)) one.needsUpdate = true;
      group.visible = some.length > 0;
    },
  };
}

/* ---------- 天：傍晚（接上一场）到夜里，天边有一座亮着灯的城 ---------- */
export function createSky(shared) {
  const own = {
      uInv: { value: new THREE.Matrix4() },
      uCam: { value: new THREE.Matrix4() },
      uNight: { value: 0 },
      uCity: { value: 1 },
    },
    sky = new THREE.Mesh(
      new THREE.BufferGeometry().setAttribute(
        "position",
        new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
      ),
      raw(
        `in vec3 position; out vec2 vUv; void main(){ vUv = position.xy; gl_Position = vec4(position.xy, 1., 1.); }`,
        `${COMMON} in vec2 vUv; out vec4 o; uniform mat4 uInv, uCam; uniform float uNight, uCity;
        const vec2 SUN = vec2(608., 700.);
        #define D(k) (texture(uNoise, (k) * .31).a * .68 + texture(uNoise, (k) * .83 + .37).a * .32)
        vec4 bank(vec2 p, float base, float size, float seed, float deep){
          float t = 16. + uT, scroll = t * .62 + .018 * (t - 5.86) * (t - 5.86);
          vec2 q = vec2(p.x + scroll * 1080. * mix(.9, .05, deep), p.y) / size + vec2(seed, seed * .37); float up = (base - p.y) / size; if (up > 1.2) return vec4(0.); // 云顶到不了这么高
          float room = smoothstep(.3, .6, texture(uNoise, vec2(q.x * .13, seed * .61)).r);
          float here = D(q), d = here + room * 1.15 - .42 - max(up, 0.) * 1.05 - min(up, 0.) * .2, a = smoothstep(0., .035, d - .5); if (a <= 0.) return vec4(0.);
          vec2 l = normalize(SUN - p); float lit = clamp(.5 + (here - D(q + l * .05)) * 3.4 + (here - D(q + l * .16)) * 1.7 + up * .3 - .1, 0., 1.);
          vec3 c = mix(c3(0xb0628e), c3(0xffe6c0), smoothstep(.12, .82, lit)); c += c3(0xffd07a) * (1. - smoothstep(0., .13, d - .5)) * .7 * (.3 + exp(-length(SUN - p) / 420.) * 1.6);
          return vec4(mix(c, c3(0xffcf8a), deep * .55 + .25 * smoothstep(0., -1.2, up)), a); }
        void main(){ vec4 v = uInv * vec4(vUv, 0., 1.); vec3 d = normalize(mat3(uCam) * (v.xyz / v.w)); float az = atan(d.x, -d.z), el = d.y;
          float h = clamp(el * 1.35 + .05, 0., 1.);
          // 上一场结尾的晚霞：颜色、太阳、云都照它的数，换到这边的镜头里（1 弧度 2637 像素）
          vec2 q = vec2(540. + 2637. * tan(az), 960. - 2637. * el / sqrt(max(1. - el * el, .01))), to = q - SUN; float y = q.y / 1920., ds = length(to);
          vec3 dusk = vec3(0.), night = vec3(0.);
          if (uNight < 1.) { // 天全黑了就不用算晚霞
          // 从最前面那层云往后算，被挡严了的就不算
          vec4 k1 = vec4(0.), k2 = k1, k3 = bank(q, 1583., 760., .81, .42); if (k3.a < 1.) { k2 = bank(q, 1323., 640., .47, .72); if (k2.a < 1.) k1 = bank(q, 1203., 520., .13, .92); }
          dusk = mix(mix(c3(0x4a3590), c3(0xd9708c), smoothstep(0., .42, y)), c3(0xffcf8a), smoothstep(.36, .74, y));
          dusk += c3(0xffd07a) * ((exp(-ds / 304.) * .5 + exp(-ds / 950.) * .2) * .7 + .5 * pow(texture(uNoise, vec2(atan(to.y, to.x) * .9, .32 + uT * .02)).r, 3.) * exp(-ds / 900.) * .9);
          dusk *= mix(.78, 1.4, smoothstep(.1, .5, y));
          dusk = mix(mix(mix(dusk, k1.rgb, k1.a), k2.rgb, k2.a), k3.rgb, k3.a); }
          if (uNight > 0.) { night = mix(c3(0x3a1f62), c3(0x0b0f2a), smoothstep(0., .5, h)); night += c3(0x6a2a78) * exp(-abs(el) * 9.) * .7;
          vec2 g = vec2(az, el) * 46., i = floor(g), f = fract(g) - .5; float r = h1(dot(i, vec2(1.3, 7.7))); night += vec3(.8,.86,1.) * step(.8, r) * smoothstep(.09 + .1 * fract(r * 31.), 0., length(f - (vec2(fract(r * 91.), fract(r * 53.)) - .5) * .7)) * (.4 + .6 * sin(uT * 3. + r * 80.) * .5 + .3) * smoothstep(.04, .3, el); }
          vec3 c = mix(dusk, night, uNight);
          float col = floor(az * 34.), tall = .03 + .13 * h1(col + 3.) * h1(floor(col / 5.) + 9.) * 1.4; // 城
          if (uCity > 0.01 && el < tall && el > -.08) { vec3 b = mix(c3(0x120f2c), c3(0x2b1a48), .5); vec2 w = vec2(az * 34. * 3., el * 150.); float on = step(.52, h1(dot(floor(w), vec2(3.1, 17.7)))) * step(.25, fract(w.x)) * step(.35, fract(w.y)); b += mix(c3(0xffc46b), c3(0xff8fb0), h1(col)) * on * .75; c = mix(c, b, uCity); }
          o = vec4(c * 1., 1.); }`,
        { ...shared, ...own },
        { depthWrite: false },
      ),
    );
  sky.frustumCulled = false;
  sky.renderOrder = 100; // 实心的东西都画完才画天，被挡住的地方不用算
  return {
    mesh: sky,
    night: own.uNight,
    city: own.uCity,
    aim(camera) {
      own.uInv.value.copy(camera.projectionMatrixInverse);
      own.uCam.value.copy(camera.matrixWorld);
    },
  };
}

/* ---------- 彩纸和火花：几时从哪喷、多快，全是算出来的，时刻不走它就挂在半空 ---------- */
const PAPER = ["#ff4f7b", "#ffc53d", "#37c8ff", "#9a6cff", "#ff8a3d", "#ff7ad1", "#22d3a5"];
const PAPER_V = `${COMMON} in vec3 position; in vec3 aO, aV, aTint; in vec4 aInfo; uniform mat4 viewMatrix, projectionMatrix; out vec3 vC; out float vA; out vec2 vQ;
void main(){ float s = uT - aInfo.x, seed = aInfo.y, size = aInfo.z; vQ = position.xy; if (s <= 0. || s > aInfo.w) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float spark = step(size, 0.), k = mix(2.6, .8, spark), e = (1. - exp(-s * k)) / k; vec3 p = aO + aV * e;
  if (spark < .5) { p.y -= .62 * (s - e); p += vec3(sin(s * 3. + seed * 40.), 0., cos(s * 2.6 + seed * 70.)) * .12 * min(s, 1.);
    float a = seed * 40. + s * (4. + 9. * fract(seed * 7.)), b = seed * 90. + s * (3. + 7. * fract(seed * 13.)); vec3 u = vec3(cos(a), sin(a) * .5, sin(a) * .8), v = normalize(cross(u, vec3(sin(b), cos(b), .3)));
    size *= smoothstep(1., 2.6, distance(p, uEye)) * smoothstep(0., .25, aInfo.w - s); p += (u * position.x + v * position.y * .55) * size; float lit = .45 + .75 * abs(v.y) + .5 * pow(abs(sin(b + a)), 8.); vC = aTint * lit * (.25 + uPower * .9); vA = 1.;
  } else { vec3 vel = aV * exp(-s * k) - vec3(0., 4.4 * s, 0.); p.y -= 2.2 * s * s; vec3 dir = normalize(vel), side = normalize(cross(dir, uEye - p)); p += side * position.x * -size + dir * position.y * (.03 + .05 * length(vel)); vC = aTint * 5. * exp(-s * 3.2); vA = 0.; }
  p.y = max(p.y, .02); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
export function createPaper(shared, bursts) {
  const lists = { aO: [], aV: [], aTint: [], aInfo: [] },
    c = new THREE.Color(),
    roll = random(9);
  for (const b of bursts)
    for (let i = 0; i < b.count; i++) {
      const a = roll() * 6.2832,
        spread = (b.spread ?? 0.35) * Math.sqrt(roll()),
        speed = (b.speed ?? 9) * (0.45 + 0.55 * roll()),
        [dx, dy, dz] = b.dir;
      // 往 dir 那边喷，散开一点
      const v = new THREE.Vector3(dx, dy, dz).normalize(),
        s = new THREE.Vector3(v.y + 0.01, -v.x, v.z * 0.2).normalize(),
        w = new THREE.Vector3().crossVectors(v, s);
      v.addScaledVector(s, Math.cos(a) * spread)
        .addScaledVector(w, Math.sin(a) * spread)
        .multiplyScalar(speed);
      const area = b.area ?? [0, 0, 0];
      lists.aO.push(
        b.at[0] + (roll() - 0.5) * area[0],
        b.at[1] + (roll() - 0.5) * area[1],
        b.at[2] + (roll() - 0.5) * area[2],
      );
      lists.aV.push(v.x, v.y, v.z);
      c.set(b.spark ? "#ffb040" : PAPER[Math.floor(roll() * PAPER.length)]);
      lists.aTint.push(c.r, c.g, c.b);
      lists.aInfo.push(
        b.t + roll() * (b.over ?? 0.08),
        roll(),
        b.spark ? -0.008 - 0.008 * roll() : 0.03 + 0.035 * roll(),
        b.spark ? 0.9 : (b.life ?? 7),
      );
    }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3),
  );
  g.setIndex([0, 1, 2, 2, 1, 3]);
  for (const [name, list] of Object.entries(lists))
    g.setAttribute(
      name,
      new THREE.InstancedBufferAttribute(new Float32Array(list), name === "aInfo" ? 4 : 3),
    );
  g.instanceCount = lists.aInfo.length / 4;
  const mesh = new THREE.Mesh(
    g,
    raw(
      PAPER_V,
      `precision highp float; in vec3 vC; in float vA; in vec2 vQ; out vec4 o; void main(){ o = vec4(vC, vA); }`,
      shared,
      { ...ADD, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, depthWrite: false },
    ),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 18;
  return mesh;
}

/* ---------- 灰：东西砸到地上时扬起来的一圈 ---------- */
export function createDust(shared, hits) {
  const lists = { aO: [], aV: [], aInfo: [] },
    roll = random(4);
  for (const { t, at, wide = 1, count = 16 } of hits)
    for (let i = 0; i < count; i++) {
      const a = (i / count) * 6.2832 + roll();
      lists.aO.push(at[0] + Math.cos(a) * wide * 0.5, at[1], at[2] + Math.sin(a) * wide * 0.3);
      lists.aV.push(
        Math.cos(a) * (0.8 + roll()) * 1.5,
        0.35 + 0.6 * roll(),
        Math.sin(a) * (0.8 + roll()),
      );
      lists.aInfo.push(t, roll(), 0.22 + 0.3 * roll(), 0);
    }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3),
  );
  g.setIndex([0, 1, 2, 2, 1, 3]);
  for (const [name, list] of Object.entries(lists))
    g.setAttribute(
      name,
      new THREE.InstancedBufferAttribute(new Float32Array(list), name === "aInfo" ? 4 : 3),
    );
  g.instanceCount = lists.aInfo.length / 4;
  const mesh = new THREE.Mesh(
    g,
    raw(
      `${COMMON} in vec3 position; in vec3 aO, aV; in vec4 aInfo; uniform mat4 viewMatrix, projectionMatrix; out vec2 vQ; out float vK, vS;
      void main(){ float s = uT - aInfo.x; vQ = position.xy; vS = aInfo.y; if (s <= 0. || s > .9) { gl_Position = vec4(2., 2., 2., 1.); return; } float e = (1. - exp(-s * 5.)) / 5.; vec4 p = viewMatrix * vec4(aO + aV * e * 2.2, 1.); p.xy += position.xy * aInfo.z * (.6 + 2.2 * e * 4.); vK = (1. - s / .9); gl_Position = projectionMatrix * p; }`,
      `${COMMON} in vec2 vQ; in float vK, vS; out vec4 o; void main(){ float r = length(vQ), n = texture(uNoise, vQ * .16 + vS).r; float a = smoothstep(1., .1, r + (n - .5) * .9) * vK * vK * .32; o = vec4((c3(0x9a7fc4) * .8 + uDusk) * a, a); }`,
      shared,
      { ...ADD, blendDst: THREE.OneMinusSrcAlphaFactor },
    ),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 17;
  return mesh;
}
/** 灯跟着拍子打：每一拍换一个角度，头半拍走到位。n 是第几盏。给回 -1 到 1。 */
export const swing = (t, n, seed = 1) => {
  const at = t / 0.4,
    i = Math.floor(at),
    f = clamp((at - i) * 1.9),
    side = (k) => (k % 2 ? 1 : -1) * (0.55 + 0.45 * Math.sin(k * 1.7 + n * 2.1 + seed));
  return side(i) + (side(i + 1) - side(i)) * f * f * (3 - 2 * f);
};
