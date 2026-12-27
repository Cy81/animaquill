// 包子的奢侈品广告。包子是一张雕出来的网格：十八个褶子往顶上拧，着色器里做出面皮透光的感觉。
// 一镜到底：从上往下看，顶上的收口、一整圈褶子、冒着热气 → 横着摇过去，落到正面，大理石转台上的一只包子 → “鲜肉。” → 缺了一口，露出馅，汤漫出来 → 价签。
import * as THREE from "three";
import { clamp, ease, lerp, noise, random, seg, smooth, spring } from "../../code/motion.js";
import { createPost } from "../../code/post.js";
import { boxOf } from "../../code/things.js";
import { isLive, PARTS, put } from "./parts.js";

const PLEATS = 18;
const renderer = new THREE.WebGLRenderer({
  antialias: false,
  alpha: false,
  preserveDrawingBuffer: true,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(1);
renderer.setSize(1080, 1920, false);
const scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(26, 1080 / 1920, 0.05, 40);
scene.background = new THREE.Color(0);

/* ---------- 包子：绕一圈 A 份，从底到顶 V 份 ---------- */
const bunGeometry = (() => {
  const A = 720,
    V = 190,
    at = new Float32Array((A + 1) * (V + 1) * 3),
    deep = new Float32Array((A + 1) * (V + 1)),
    index = new Uint32Array(A * V * 6);
  const dome = (v) => {
    // 侧面的轮廓：[半径, 高]。底是平的，肚子鼓，顶上往里收，收口一圈微微翘起来
    const a = lerp(-0.98, Math.PI / 2, v),
      r = Math.cos(a) ** 0.82 * 1.0,
      y = 0.47 + (a < 0 ? Math.sin(a) * 0.56 : Math.sin(a) ** 0.94 * 0.5);
    return [
      Math.max(0, r),
      y + 0.09 * Math.exp(-(((r - 0.13) / 0.12) ** 2)) - 0.2 * Math.exp(-((r / 0.075) ** 2)),
    ];
  };
  let n = 0,
    m = 0;
  for (let i = 0; i <= V; i++) {
    const v = i / V,
      [r, y] = dome(v),
      [r1, y1] = dome(Math.min(1, v + 0.004)),
      [r0, y0] = dome(Math.max(0, v - 0.004)),
      far = Math.hypot(r1 - r0, y1 - y0) || 1,
      nr = (y1 - y0) / far, // 轮廓往外的方向
      ny = -(r1 - r0) / far,
      grow = smooth((v - 0.36) / 0.32), // 褶子从肚子往上才开始
      twist = 0.95 * smooth((v - 0.45) / 0.55) + 1.1 * smooth((v - 0.86) / 0.14);
    for (let j = 0; j <= A; j++) {
      const round = (j / A) * Math.PI * 2,
        th = round - twist - 0.02 * Math.sin(round * 3 + 1), // 网格跟着褶子一起拧，折线才干净；手工包的，宽窄不一样
        q = (round / (Math.PI * 2)) * PLEATS,
        f = q - Math.floor(q),
        // 一道褶：慢慢鼓起来，到边上折下去，压着下一道
        ridge =
          f < 0.8
            ? Math.sin((f / 0.8) * Math.PI * 0.5) ** 0.75
            : Math.cos(((f - 0.8) / 0.2) * Math.PI * 0.5) ** 0.7,
        amp =
          0.09 * grow * Math.min(1, 0.06 + r * 1.9) * (1 + 0.15 * Math.sin(Math.floor(q) * 2.4)),
        lump = 0.012 * Math.sin(th * 2 + v * 5) + 0.009 * Math.sin(th * 5 - v * 7 + 2),
        d = amp * (ridge - 0.72) + lump * (1 - grow * 0.6),
        rr = Math.max(0.0005, r + nr * d);
      at[m++] = Math.cos(th) * rr;
      at[m++] = y + ny * d;
      at[m++] = Math.sin(th) * rr;
      deep[n++] = lerp(1, ridge, grow); // 褶子底 0，褶子顶 1
    }
  }
  let k = 0;
  for (let i = 0; i < V; i++)
    for (let j = 0; j < A; j++) {
      const a = i * (A + 1) + j;
      index.set([a, a + A + 1, a + 1, a + 1, a + A + 1, a + A + 2], k);
      k += 6;
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(at, 3));
  g.setAttribute("aDeep", new THREE.BufferAttribute(deep, 1));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeVertexNormals();
  // 接缝的两列法线合成一样的
  const N = g.attributes.normal;
  for (let i = 0; i <= V; i++) {
    const a = i * (A + 1),
      b = a + A,
      v = new THREE.Vector3()
        .fromBufferAttribute(N, a)
        .add(new THREE.Vector3().fromBufferAttribute(N, b))
        .normalize();
    N.setXYZ(a, v.x, v.y, v.z);
    N.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
})();
const shared = {
  uLight: { value: new THREE.Vector3(1, 1, 1) },
  uBack: { value: new THREE.Vector3(-1, 0.4, -1) },
  uPower: { value: 1 },
  uRim: { value: 1 },
  uSweep: { value: 0 },
  uWide: { value: 0.5 },
  uFill: { value: 0 },
  uEye: { value: new THREE.Vector3() },
  uBite: { value: 0 },
};
/* 咬的那一口：一大口，边上一圈浅浅的牙印。写在包子自己的坐标里：BITE_AT 是这一口的正中，BITE_R 多大。 */
const TURN = 1.2, // 拉出来的时候转台转到哪
  MOUTH = Math.PI / 2 - 0.3 + TURN + 0.2, // 朝着镜头偏右
  BITE_AT = [Math.cos(MOUTH) * 1.04, 0.56, Math.sin(MOUTH) * 1.04],
  BITE_R = 0.47;
const BITE = `uniform float uBite;
float biteR(vec3 q) { vec3 s = vec3(${(-Math.sin(MOUTH)).toFixed(4)}, 0., ${Math.cos(MOUTH).toFixed(4)}); float e = dot(q, s), k = smoothstep(.55, .85, length(vec2(q.y, e)) / max(length(q), 1e-4)); return ${BITE_R} * (.965 + .05 * k * abs(sin(atan(q.y, e) * 4.5))); }
float bitten(vec3 p) { if (uBite < .01) return 1.; vec3 q = p - vec3(${BITE_AT.map((v) => v.toFixed(4)).join(", ")}); return length(q) - biteR(q); }`;
const skin = (mirror) =>
  new THREE.ShaderMaterial({
    side: mirror ? THREE.BackSide : THREE.FrontSide,
    uniforms: { ...shared, uDim: { value: mirror ? 0.42 : 1 } },
    vertexShader: `attribute float aDeep; varying vec3 vN, vP, vO; varying float vDeep; void main() { vec4 p = modelMatrix * vec4(position, 1.); vO = position; vP = p.xyz; vN = normalize(mat3(modelMatrix) * normal); vDeep = aDeep; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `
${BITE}
uniform vec3 uLight, uBack, uEye; uniform float uPower, uRim, uSweep, uWide, uFill, uDim; varying vec3 vN, vP, vO; varying float vDeep;
float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float grain(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1., 0., 0.)), f.x), mix(hash(i + vec3(0., 1., 0.)), hash(i + vec3(1., 1., 0.)), f.x), f.y), mix(mix(hash(i + vec3(0., 0., 1.)), hash(i + vec3(1., 0., 1.)), f.x), mix(hash(i + vec3(0., 1., 1.)), hash(i + vec3(1.)), f.x), f.y), f.z); }
void main() {
  if (bitten(vO) < 0.) discard; // 被咬掉的地方
  if (uDim < .5) { vec3 q = mix(uEye, vP, uEye.y / (uEye.y - vP.y)); if (length(q.xz) > 1.6) discard; } // 倒影只在台面里看得见
  float g = grain(vO * 26.) * .6 + grain(vO * 70.) * .4;                 // 面皮上细细的颗粒
  vec3 n = normalize(vN + (vec3(grain(vO * 34. + 7.), grain(vO * 34. + 19.), grain(vO * 34. + 31.)) - .5) * .11 + (vec3(grain(vO * 9. + 3.), grain(vO * 9. + 13.), grain(vO * 9. + 23.)) - .5) * .05), v = normalize(uEye - vP);
  vec3 l = normalize(uLight), b = normalize(uBack);
  float crease = smoothstep(0., .62, vDeep), hole = smoothstep(.03, .2, length(vO.xz)), occ = mix(.50, 1., crease) * mix(.55, 1., hole) * mix(.55, 1., smoothstep(-.02, .26, vP.y * sign(uDim - .5) + (uDim < .5 ? .3 : 0.)));
  // 光带：只有扫到的那一条亮
  float band = smoothstep(uWide, uWide * .2, abs(dot(vP, normalize(vec3(l.x, .25, l.z))) - uSweep));
  float d = dot(n, l), wrap = clamp((d + .42) / 1.42, 0., 1.);
  vec3 lit = vec3(1.0, .965, .90) * pow(wrap, 1.25);
  vec3 bleed = vec3(.80, .74, .68) * (smoothstep(-.42, .12, d) * smoothstep(.62, .02, d)) * .22;     // 明暗交界不发黑：光在面里走
  float thin = pow(clamp(dot(v, -normalize(b + n * .35)), 0., 1.), 2.) + .35 * pow(1. - abs(dot(n, v)), 2.);
  vec3 through = vec3(1., .88, .74) * thin * uRim * .30 * mix(.5, 1., crease);
  float rim = pow(1. - max(dot(n, v), 0.), 3.2) * smoothstep(-.2, .6, dot(n, b));
  vec3 h = normalize(l + v), hb = normalize(b + v);
  // 发面是哑的；只有褶子的棱上沾了薄薄一层油，亮一线
  float lip = smoothstep(.80, .97, vDeep) * smoothstep(.18, .5, vO.y), oil = lip * (.45 + .55 * smoothstep(.3, .7, g));
  float spec = pow(max(dot(n, h), 0.), 9.) * .05 + oil * (pow(max(dot(n, h), 0.), 48.) * .95 + pow(max(dot(n, h), 0.), 12.) * .12);
  vec3 dough = mix(vec3(.88, .86, .85), vec3(.97, .965, .955), crease) * (.90 + .14 * g);
  vec3 c = dough * (lit + bleed) * uPower * mix(.10, 1., band) * occ;
  c += vec3(1., .96, .88) * spec * uPower * band * occ;
  c += dough * through * occ + vec3(1., .90, .74) * (rim * .55 + oil * pow(max(dot(n, hb), 0.), 30.) * .6) * uRim;
  c += dough * uFill * occ * (.6 + .4 * n.y) * vec3(.86, .92, 1.); // 天光，偏冷，白的才白
  gl_FragColor = vec4(c * uDim, 1.);
}`,
  });
const bun = new THREE.Mesh(bunGeometry, skin(false)),
  ghost = new THREE.Mesh(bunGeometry, skin(true)); // 大理石里的倒影
ghost.scale.y = -1;

/* ---------- 咬开的里面：一圈暄软的面，中间是肉馅，汪着汁 ---------- */
const inside = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  uniforms: shared,
  vertexShader: `varying vec3 vN, vP, vO; void main() { vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; vO = position; vN = -normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * p; }`,
  fragmentShader: `${BITE}
uniform vec3 uLight, uBack, uEye; uniform float uPower, uRim; varying vec3 vN, vP, vO;
float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
vec3 hash3(vec3 p) { return vec3(hash(p), hash(p + 17.3), hash(p + 41.9)); }
float grain(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1., 0., 0.)), f.x), mix(hash(i + vec3(0., 1., 0.)), hash(i + vec3(1., 1., 0.)), f.x), f.y), mix(mix(hash(i + vec3(0., 0., 1.)), hash(i + vec3(1., 0., 1.)), f.x), mix(hash(i + vec3(0., 1., 1.)), hash(i + vec3(1.)), f.x), f.y), f.z); }
vec3 cells(vec3 p) { vec3 i = floor(p), f = fract(p); float a = 9., b = 9., id = 0.; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 o = vec3(float(x), float(y), float(z)); float d = length(o + hash3(i + o) - f); if (d < a) { b = a; a = d; id = hash(i + o); } else b = min(b, d); } return vec3(a, b - a, id); }
float lump(vec3 p) { vec3 k = cells(p * 24. + (grain(p * 22.) - .5) * 1.2), q = cells(p * 47.); return (1. - k.x * k.x) * .7 + (1. - q.x) * .34 + .12 * grain(p * 70.); }
void main() {
  if (bitten(vO) < -.004) discard;
  float r = length(vO.xz), y = vO.y - .47, f = pow(r, 2.44) + pow(abs(y) / (y > 0. ? .5 : .56), 2.13);   // 1 是包子皮
  if (f > 1.09 || vO.y < .012) discard;
  vec3 v = normalize(uEye - vP), l = normalize(uLight), n = normalize(vN);
  float edge = f + .10 * (grain(vO * 9.) - .5), meat = 1. - smoothstep(.60, .618, edge);
  // 面：白，软，大大小小不匀的气孔
  vec3 q = vO * vec3(24., 20., 24.) + (vec3(grain(vO * 14.), grain(vO * 14. + 5.), grain(vO * 14. + 9.)) - .5) * 2.4, big = cells(q), small = cells(q * 2.3 + 7.);
  float pore = min(smoothstep(.0, .16 + .30 * big.z, big.x + (1. - big.z) * .16), smoothstep(.0, .3, small.x + (1. - small.z) * .3)) * (.86 + .28 * grain(vO * 30.));
  n = normalize(n + (vec3(grain(vO * 16.), grain(vO * 16. + 8.), grain(vO * 16. + 15.)) - .5) * .5); // 撕开的面，毛茸茸的
  float d = clamp((dot(n, l) + .55) / 1.55, 0., 1.);
  vec3 dough = mix(vec3(.80, .76, .70), vec3(1., .985, .96), clamp(pore, 0., 1.05)) * mix(.72, 1., smoothstep(.56, .80, edge));
  float sponge = grain(vO * 38.) * .55 + grain(vO * 85.) * .45; dough *= mix(vec3(.90, .88, .85), vec3(1.03), smoothstep(.15, .75, sponge));
  vec3 c = dough * vec3(1., .97, .91) * (d * 1.02 * uPower + .14) + dough * vec3(1., .86, .70) * .10 * uRim;
  // 肉馅：一粒一粒，油亮，夹着葱花；越往下汁越多
  if (meat > 0.) {
    float e = .012, h0 = lump(vO); vec3 g = vec3(lump(vO + vec3(e, 0., 0.)), lump(vO + vec3(0., e, 0.)), lump(vO + vec3(0., 0., e))) - h0;
    vec3 m = normalize(n - g * 1.5), kind = cells(vO * 24. + (grain(vO * 22.) - .5) * 1.2), leaf = cells(vO * vec3(13., 16., 13.) + 3.), fat = cells(vO * 15. + 11.);
    vec3 pork = mix(vec3(.40, .22, .12), vec3(.68, .47, .29), mix(kind.z, grain(vO * 18.), .5)) * (.22 + .95 * smoothstep(.15, 1.05, h0)); // 熟肉末，酱色
    pork = mix(pork, vec3(.90, .78, .60) * (.6 + .5 * h0), step(.88, fat.z) * smoothstep(.30, .16, fat.x + .25 * grain(vO * 50.)));        // 肥的
    pork = mix(pork, mix(vec3(.42, .66, .20), vec3(.10, .36, .06), leaf.x * 2.2), step(.68, leaf.z) * smoothstep(.46, .40, leaf.x + .12 * grain(vO * 44.))); // 葱花
    float wet = .55 + .45 * smoothstep(.55, .2, vO.y), s = max(dot(m, normalize(l + v)), 0.), sb = max(dot(m, normalize(normalize(vec3(.5, .9, .7)) + v)), 0.);
    vec3 fill = pork * (d * 1.15 * uPower + .22) + vec3(1., .80, .50) * (pow(s, 60.) * .9 + pow(sb, 80.) * .9) * wet;
    float soup = smoothstep(.40, .30, vO.y + .05 * grain(vO * 12.)); // 底下汪着的一洼汤，亮亮的
    fill = mix(fill, vec3(.80, .46, .13) * (.35 + .6 * d * uPower) + vec3(1., .90, .66) * pow(max(dot(normalize(n + vec3(0., .5, 0.)), normalize(l + v)), 0.), 24.) * .9, soup * .62);
    fill *= .45 + .55 * smoothstep(.0, .12, abs(edge - .61));                                             // 馅和皮之间一道暗缝
    c = mix(c, fill, meat);
  }
  gl_FragColor = vec4(c, 1.);
}`,
});
const hollow = new THREE.Mesh(new THREE.SphereGeometry(1, 180, 120), inside);
{
  // 球的顶点直接写成包子坐标里的位置，半径和着色器里的 biteR 一样带牙印
  const p = hollow.geometry.attributes.position,
    [sx, sz] = [-Math.sin(MOUTH), Math.cos(MOUTH)];
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)],
      e = x * sx + z * sz,
      r =
        BITE_R *
        (0.965 +
          0.05 *
            smooth((Math.hypot(y, e) - 0.55) / 0.3) *
            Math.abs(Math.sin(Math.atan2(y, e) * 4.5))); // 牙印只在口子边上，越往里越平
    p.setXYZ(i, x * r + BITE_AT[0], y * r + BITE_AT[1], z * r + BITE_AT[2]);
  }
  hollow.geometry.computeBoundingSphere();
  bun.add(hollow);
}
/* 汤：从包子底下漫出来，在台面上汪成一小洼，边是圆鼓鼓的 */
const soup = new THREE.Mesh(
  new THREE.PlaneGeometry(1.5, 1.1).rotateX(-Math.PI / 2),
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ...shared, uGrow: { value: 0 } },
    vertexShader: `varying vec2 vQ; varying vec3 vP; void main() { vQ = position.xz; vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `uniform vec3 uLight, uEye; uniform float uGrow; varying vec2 vQ; varying vec3 vP;
float edge(vec2 q) { float a = atan(q.y, q.x); return length(q / vec2(.56, .46)) / uGrow + .07 * sin(a * 3. + .6) + .045 * sin(a * 5. + 2.); }
void main() {
  float d = edge(vQ), soft = fwidth(d); if (d > 1.) discard;
  vec2 slope = vec2(edge(vQ + vec2(.01, 0.)) - d, edge(vQ + vec2(0., .01)) - d) / .01;
  vec3 n = normalize(vec3(slope.x * .5 * smoothstep(.72, 1., d), 1., slope.y * .5 * smoothstep(.72, 1., d))), v = normalize(uEye - vP);
  float s = pow(max(dot(n, normalize(normalize(uLight) + v)), 0.), 60.) + .6 * pow(max(dot(n, normalize(normalize(vec3(.4, .8, .8)) + v)), 0.), 90.);
  float f = pow(1. - max(dot(n, v), 0.), 3.);
  gl_FragColor = vec4(mix(vec3(.80, .44, .12), vec3(.46, .20, .04), smoothstep(.6, 1., d)) * (.75 + .3 * f) + vec3(1., .92, .74) * s, mix(.7, .92, smoothstep(.5, 1., d)) * smoothstep(1., 1. - 2. * soft, d));
}`,
  }),
);
soup.position.set(Math.cos(MOUTH) * 0.6, 0.006, Math.sin(MOUTH) * 0.6);
soup.rotation.y = Math.PI / 2 - MOUTH;
soup.renderOrder = 3;
bun.add(soup);

/* ---------- 黑金大理石转台 ---------- */
const NOISE = `float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1.)), f.x), f.y); }
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return s; }`;
const marble = (top) =>
  new THREE.ShaderMaterial({
    transparent: top,
    uniforms: shared,
    vertexShader: `varying vec3 vN, vP, vO; void main() { vec4 p = modelMatrix * vec4(position, 1.); vO = position; vP = p.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `${NOISE}
uniform vec3 uLight, uBack, uEye; uniform float uPower, uRim; varying vec3 vN, vP, vO;
void main() {
  vec2 q = ${top ? "vO.xz * 1.5" : "vec2(vO.x * 1.7 - vO.z * .8, vO.y * 1.6 + vO.z * .9)"}; vec2 w = q + vec2(fbm(q * 1.4), fbm(q * 1.4 + 9.)) * 1.5;
  float vein = pow(1. - abs(fbm(w) * 2. - 1.), 22.) + .5 * pow(1. - abs(fbm(w * 2.1 + 4.) * 2. - 1.), 30.);
  vec3 v = normalize(uEye - vP), n = normalize(vN), l = normalize(uLight), b = normalize(uBack);
  float r = length(vP.xz), shade = ${top ? "smoothstep(.55, 1.35, r)" : "1."}, fres = pow(1. - max(dot(n, v), 0.), 4.);
  vec3 c = vec3(.012, .010, .010) + vec3(.95, .66, .30) * vein * .16;
  c *= .35 + 1.1 * max(dot(n, l), 0.) * uPower * shade + .4 * uRim;
  c += vec3(1., .72, .4) * (pow(max(dot(n, normalize(b + v)), 0.), 60.) * .9 * uRim + pow(max(dot(n, normalize(l + v)), 0.), 90.) * .5 * uPower) * shade + vec3(.9, .55, .25) * fres * .10;
  gl_FragColor = vec4(c, ${top ? "mix(.78, .95, clamp(vein + (1. - fres) * .2, 0., 1.))" : "1."});
}`,
  });
const table = new THREE.Group();
{
  const top = new THREE.Mesh(
      new THREE.CircleGeometry(1.62, 128).rotateX(-Math.PI / 2),
      marble(true),
    ),
    side = new THREE.Mesh(
      new THREE.CylinderGeometry(1.62, 1.62, 0.34, 160, 1, true).translate(0, -0.17, 0),
      marble(false),
    ),
    gold = new THREE.ShaderMaterial({
      uniforms: shared,
      vertexShader: `varying vec3 vN, vP; void main() { vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * p; }`,
      fragmentShader: `uniform vec3 uLight, uBack, uEye; uniform float uPower, uRim; varying vec3 vN, vP; void main() { vec3 v = normalize(uEye - vP), r = reflect(-v, normalize(vN)); float s = pow(max(dot(r, normalize(uLight)), 0.), 10.) * uPower + pow(max(dot(r, normalize(uBack)), 0.), 6.) * uRim + .14 * smoothstep(-.2, 1., r.y); gl_FragColor = vec4(vec3(1., .62, .22) * (s * 1.7 + .05) + vec3(1., .9, .7) * pow(s, 3.) * .5, 1.); }`,
    });
  top.renderOrder = 2;
  for (const [r, y] of [
    [1.63, -0.02],
    [1.63, -0.33],
  ]) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.016, 12, 200).rotateX(Math.PI / 2),
      gold,
    );
    ring.position.y = y;
    table.add(ring);
  }
  table.add(top, side);
}
/** 包子和它的倒影放一组，能一起拖。 */
const carried = new THREE.Group();
carried.add(bun, ghost);
scene.add(carried, table);

/* ---------- 热气：像丝绸，两层，一层在后面一层在前面 ---------- */
const silk = [-0.55, 0.75].map((z, i) => {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 4.6),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uT: { value: 0 }, uK: { value: 0 } },
      vertexShader: `varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `${NOISE}
uniform float uT, uK; varying vec2 vU;
void main() {
  vec2 p = vec2((vU.x - .5) * 3.4, vU.y * 4.6); float up = vU.y;
  p.x += (fbm(vec2(p.x * .5 + ${i * 5}., p.y * .55 - uT * .55)) - .5) * (.4 + 2.6 * up);           // 整条带子慢慢扭
  float w = fbm(vec2(p.x * 1.3, p.y * .5 - uT * .7) + ${i * 3}.7), s = 0.;
  for (int k = 0; k < 3; k++) { float f = float(k); float fold = abs(sin(p.x * (2.6 + f) + w * (6. + 2. * f) + f * 2.1 - uT * .3)); s += pow(1. - fold, 7.) * (.7 - .16 * f) + pow(1. - fold, 1.8) * .10; } // 一道道亮的褶
  float body = smoothstep(.85 + up * .5, .05, abs(p.x)) * smoothstep(0., .10, up) * smoothstep(1., .35, up);
  gl_FragColor = vec4(vec3(1., .92, .80) * s * body * uK, 1.);
}`,
    }),
  );
  mesh.position.set(0, 2.95, z);
  mesh.renderOrder = 5 + i;
  scene.add(mesh);
  return mesh;
});

/* ---------- 金粉 ---------- */
const COUNT = 420,
  dust = (() => {
    const r = random(77),
      at = new Float32Array(COUNT * 3),
      seed = new Float32Array(COUNT * 2);
    for (let i = 0; i < COUNT; i++) {
      at.set([(r() - 0.5) * 5, r() * 4, (r() - 0.5) * 5], i * 3);
      seed.set([r(), r()], i * 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(at, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 2));
    const points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uT: { value: 0 }, uK: { value: 1 }, uPx: { value: 1 } },
        vertexShader: `attribute vec2 aSeed; uniform float uT, uPx; varying float vA, vSoft;
void main() { vec3 p = position; p.y = mod(p.y + uT * (.10 + .16 * aSeed.x), 4.) - .3; p.x += .16 * sin(uT * .8 + aSeed.y * 40.); p.z += .16 * cos(uT * .7 + aSeed.x * 40.);
  vec4 q = viewMatrix * vec4(p, 1.); float far = -q.z; gl_Position = projectionMatrix * q; vSoft = smoothstep(3., 1.2, far); gl_PointSize = uPx * mix(16., 34., aSeed.y * aSeed.y) / far * (1. + vSoft * 3.); vA = (.25 + .75 * pow(max(0., sin(uT * (2. + 3. * aSeed.x) + aSeed.y * 60.)), 5.)) * mix(1., .16, vSoft); }`,
        fragmentShader: `uniform float uK; varying float vA, vSoft; void main() { float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(1., .70, .30) * vA * uK * mix(exp(-d * d * 38.), smoothstep(.5, .42, d), vSoft), 1.); }`,
      }),
    );
    points.frustumCulled = false;
    points.renderOrder = 7;
    scene.add(points);
    return points;
  })();

/* ---------- 镜头：u 是片子里的秒 ---------- */
const BUN = { out: 0.98, whole: 1.38, title: 1.54, bite: 1.94, price: 2.26 };
const toward = new THREE.Vector3();
function shot(u) {
  const S = shared,
    set = (k, v) => (S[k].value = v),
    glide = clamp(u / BUN.out),
    down = seg(u, BUN.out - 0.12, BUN.whole, ease.inOutCubic), // 从上面落到正面
    v = u - BUN.whole,
    chew = u - BUN.bite,
    spin = u < BUN.whole ? TURN - 0.24 * (BUN.whole - u) : TURN + v * 0.2;
  /* 先从斜上方看：顶上的收口、一整圈褶子、四周的黑都在画面里；一边横着摇，一边慢慢近 */
  const around = lerp(-0.95, -0.35, glide) * (1 - down),
    tall = lerp(lerp(0.92, 0.8, glide), 0.162, down), // 俯角
    far = lerp(
      lerp(8.6, 7.7, glide),
      lerp(8.35, 7.55, ease.outCubic(clamp(v / 1.6))) -
        0.5 * spring(chew, { freq: 2, damping: 0.6 }),
      down,
    );
  toward.set(0, lerp(0.55, 0.72, down), 0);
  camera.fov = 27;
  camera.position.set(
    Math.sin(around) * Math.cos(tall) * far,
    toward.y + Math.sin(tall) * far + noise(u * 0.5, 42) * 0.02,
    Math.cos(around) * Math.cos(tall) * far,
  );
  camera.up.set(0, 1, 0);
  camera.lookAt(toward);
  camera.aspect = 1080 / 1920;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  S.uEye.value.copy(camera.position);
  // 主光从左前上方来，跟着镜头走一点；背后一道暖边
  S.uLight.value.set(
    lerp(lerp(-1.9, -1.2, glide), -0.85, down),
    lerp(1.05, 1.3, down),
    lerp(0.35, 1.5, down),
  );
  S.uBack.value.set(1.2, 0.75, -1.5);
  set("uPower", lerp(0.92 * smooth(u / 0.1), 0.86, down));
  set("uRim", lerp(0.5, 0.8, down));
  set("uSweep", 0.3);
  set("uWide", 2.8);
  set("uFill", 0.13);
  /* 咬一口：先瘪一下，再弹回来 */
  const bite = chew >= 0 ? 1 : 0,
    squash = chew > 0 ? 0.1 * Math.exp(-chew * 9) * Math.cos(chew * 26) : 0;
  set("uBite", bite);
  bun.rotation.y = ghost.rotation.y = table.rotation.y = spin;
  bun.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5);
  hollow.visible = bite === 1;
  soup.visible = chew > 0.06;
  soup.material.uniforms.uGrow.value = Math.max(0.01, ease.outCubic(clamp((chew - 0.06) / 0.7)));
  // 热气从第一帧就有；从上面看的时候转过来对着镜头
  silk.forEach((one, i) => {
    one.rotation.y = around;
    one.position.set(
      Math.sin(around) * [-0.55, 0.75][i],
      2.95,
      Math.cos(around) * [-0.55, 0.75][i],
    );
    one.material.uniforms.uT.value = u + 3;
    one.material.uniforms.uK.value =
      lerp([0.26, 0.16][i], [0.34, 0.1][i], down) *
      (1 + 0.8 * (chew > 0 ? Math.exp(-chew * 2) : 0));
  });
  dust.material.uniforms.uT.value = u + 5;
  dust.material.uniforms.uK.value = lerp(0.5, 0.9, down);
}

/* ---------- 字 ---------- */
const SERIF = '"Noto Serif SC", serif';
/** 价签：一张米白的卡片，用金线吊着，晃两下停住。 */
function tag(ctx, u, price) {
  if (u < 0) return;
  const down = spring(u, { freq: 1.9, damping: 0.42 }),
    swing = 0.1 * Math.exp(-u * 1.8) * Math.sin(u * 8 + 0.6) + 0.018 * Math.sin(u * 2.2);
  ctx.save();
  ctx.translate(812, -40);
  ctx.rotate(swing);
  const y = lerp(-420, 742, down);
  ctx.strokeStyle = "#d9a54a";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -200);
  ctx.lineTo(0, y - 96);
  ctx.stroke();
  ctx.translate(0, y);
  ctx.scale(1.2, 1.2);
  ctx.shadowColor = "rgb(0 0 0 / .7)";
  ctx.shadowBlur = 50;
  ctx.shadowOffsetY = 26;
  const paper = ctx.createLinearGradient(-170, -110, 170, 120);
  paper.addColorStop(0, "#fff8e8");
  paper.addColorStop(1, "#e3cfa6");
  ctx.fillStyle = paper;
  ctx.beginPath();
  ctx.moveTo(-116, -118);
  ctx.lineTo(116, -118);
  ctx.lineTo(172, -62);
  ctx.lineTo(172, 118);
  ctx.lineTo(-172, 118);
  ctx.lineTo(-172, -62);
  ctx.closePath();
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = "#c08a34";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = "#1a120a";
  ctx.beginPath();
  ctx.arc(0, -92, 11, 0, 7);
  ctx.fill();
  ctx.strokeStyle = "#d9a54a";
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = "#1c130b";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 124px ${SERIF}`;
  ctx.fillText(price, 0, 26);
  ctx.restore();
}
/** 片名：两个大字，金的，一个一个亮起来，再慢慢往外撑开一点。 */
function title(ctx, u, name) {
  if (u < 0) return;
  const chars = [...name],
    open = 1 + 0.05 * ease.outCubic(clamp(u / 1.4));
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 330px ${SERIF}`;
  chars.forEach((c, i) => {
    const g = ctx.createLinearGradient(0, 240, 0, 590);
    g.addColorStop(0, "#fff4d8");
    g.addColorStop(0.5, "#efbd66");
    g.addColorStop(1, "#b0772b");
    ctx.globalAlpha = ease.outQuad(clamp((u - i * 0.14) / 0.22));
    ctx.shadowColor = "rgb(255 170 70 / .5)";
    ctx.shadowBlur = 40;
    ctx.fillStyle = g;
    ctx.fillText(c, 540 + (i - (chars.length - 1) / 2 + 0.12) * 322 * open, 410);
  });
  ctx.restore();
}

const full = createPost(renderer),
  tiny = createPost(renderer, 540, 960);
/** 包子的外框：几个点投到画面上。 */
const RIM = Array.from({ length: 24 }, (_, i) =>
  new THREE.Vector3(Math.cos(i * 0.785), [0.02, 0.45, 0.98][i >> 3], Math.sin(i * 0.785)).multiply(
    new THREE.Vector3([0.8, 1.02, 0.2][i >> 3], 1, [0.8, 1.02, 0.2][i >> 3]),
  ),
);
/** 画到 ctx 上，占 1080 × 1920。small 是缩成小格子的时候用，只画四分之一那么多点。 */
export function drawBun(ctx, u, [name, price], little = false) {
  shot(u);
  if (isLive()) PARTS.bun.at(boxOf(RIM, camera));
  PARTS.bun.carry(carried, camera);
  const post = little ? tiny : full,
    [w, h] = little ? [540, 960] : [1080, 1920];
  dust.material.uniforms.uPx.value = little ? 0.5 : 1;
  renderer.setViewport(0, 0, w, h);
  post.set({ uT: u, uBloom: 0.38, uSoft: 0.03, uDark: 0.5, uGrain: 0.03, uTint: [1, 1, 1] });
  post.render(scene, camera);
  ctx.drawImage(renderer.domElement, 0, 1920 - h, w, h, 0, 0, 1080, 1920);
  if (u > BUN.title)
    put(ctx, PARTS.title, [70, 230, 1010, 590], () => title(ctx, u - BUN.title, name));
  if (u > BUN.price)
    put(ctx, PARTS.price, [600, 560, 1020, 850], () => tag(ctx, u - BUN.price, price));
}
/** 先画一遍，着色器都编好，放到这里不会卡。 */
export const warmBun = () => {
  for (const u of [0.3, 1, 2]) {
    shot(u);
    full.render(scene, camera);
  }
};
