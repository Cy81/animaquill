// 破水：海面、被龙带起来的一座水的山、撕开的水冠、像镜头一样的水珠。uW 是慢动作的时间（见 main.js 的 slow），uH 是水山多高。
import * as THREE from "three";
import { random } from "../../code/motion.js";
import { many, material } from "./life.js";
import { HIDE } from "./glsl.js";

/** 水面上任意一点有多高：平常的浪，加上中间拔起来的山。 */
const HEIGHT = `
float ridges(vec2 d, float r){ return n3(vec3(d * .42 + 2., r * .035 - uW * .12)); }
float high(vec2 p, out float peak){ vec2 q = p - uAxis; float r = length(q); vec2 d = q / max(r, .001);
  float w = n3(vec3(p * .035, uW * .1)) * 2.2 + n3(vec3(p * .12, uW * .22 + .3)) * .8 + n3(vec3(p * .33, uW * .4 + .6)) * .28 - 1.6; w *= .75;
  float k = ridges(d, r), wide = 1.7 + 2.6 * k, front = mix(1., .1, smoothstep(-.35, .6, d.y)); // 镜头这边矮一点，别挡住龙
  peak = exp(-pow(r / wide, 1.7)) * (.3 + .8 * k) * mix(.35, 1., smoothstep(.3, 1.6, r)) * front;
  float ring = uW * 10. + 1.5, swell = exp(-pow((r - ring) / 2.2, 2.)) * 1.5 * exp(-uW * .7);
  return w * smoothstep(0., 9., r) * (1. - peak) + peak * (textureLod(uNoise, vec3(p * .45, uW * .5), 0.).g - .4) * uH * .3 + min(uH, 5.) * .42 * peak + swell * front; }`;

const LIGHT = `
vec3 glint(vec3 r){ return sky(vec3(r.x, abs(r.y) + .01, r.z)); }`;

export function createSplash(solid, above, uniforms) {
  /* ---------- 海面和水山：一张圆的网，越靠中间越密 ---------- */
  const RINGS = 230,
    AROUND = 260,
    at = [],
    index = [];
  for (let i = 0; i <= RINGS; i++) {
    const r = 0.02 + 14 * (i / RINGS) + 420 * (i / RINGS) ** 7;
    for (let j = 0; j <= AROUND; j++) {
      const a = (j / AROUND) * Math.PI * 2;
      at.push(Math.sin(a) * r, 0, Math.cos(a) * r);
      if (i < RINGS && j < AROUND) {
        const n = i * (AROUND + 1) + j;
        index.push(n, n + AROUND + 1, n + 1, n + 1, n + AROUND + 1, n + AROUND + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  const sea = new THREE.Mesh(
    g,
    material(
      uniforms,
      `${HEIGHT} out vec3 vN, vP; out float vPeak;
    void main(){ vec2 p = position.xz + uAxis; float k, e = .06 + length(position.xz) * .012, h = high(p, vPeak), a = high(p + vec2(e, 0.), k), b = high(p + vec2(0., e), k);
      vN = normalize(vec3(h - a, e, h - b)); vP = vec3(p.x, uSurf + h, p.y); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
      `${LIGHT} in vec3 vN, vP; in float vPeak; out vec4 o;
    void main(){ vec3 v = normalize(uEye - vP), s = normalize(SUN); float d = length(uEye - vP); vec2 q = vP.xz - uAxis; float r = length(q), th = atan(q.x, -q.y), up = vP.y - uSurf;
      // 细浪；山坡上的水被往上拉成一道道
      vec3 n = vN; float flat_ = 1. - smoothstep(.12, .5, vPeak);
      vec2 g1 = vec2(textureLod(uNoise, vec3(vP.xz * .45, uW * .8), 0.).a, textureLod(uNoise, vec3(vP.zx * .45 + 3., uW * .8), 0.).a) - .5, g2 = vec2(textureLod(uNoise, vec3(vP.xz * 1.6, uW * 1.6), 0.).a, textureLod(uNoise, vec3(vP.zx * 1.6 + 5., uW * 1.6), 0.).a) - .5;
      n = normalize(n + vec3(g1.x * .5 + g2.x * .3, 0., g1.y * .5 + g2.y * .3) * flat_ / (1. + d * .03));
      float pull = textureLod(uNoise, vec3(th * 1.7, up * .055 - uW * .5, .4), 0.).a, pull2 = textureLod(uNoise, vec3(th * 5., up * .12 - uW * .9, .8), 0.).a; vec3 across = normalize(vec3(-q.y, 0., q.x) / max(r, .01));
      n = normalize(n + across * ((pull - .5) * .9 + (pull2 - .5) * .6) * (1. - flat_)); if (dot(n, v) < .02) n = normalize(n + v * (.04 - dot(n, v)));
      float f = .03 + .97 * pow(1. - max(dot(n, v), 0.), 5.); vec3 c = mix(C(5.,34.,58.), C(8.,72.,88.), max(n.y, 0.));
      // 逆着光，水薄的地方透亮
      float back = pow(max(dot(-v, s), 0.), 2.), thin = smoothstep(.15, .95, vPeak * (.6 + .8 * pull)); c += (C(14.,168.,156.) * .6 + C(255.,190.,90.) * .25 * thin) * thin * (.35 + .9 * back);
      c = mix(c, glint(reflect(-v, n)) * mix(1., .8, flat_), f); vec3 half_ = normalize(v + s); c += C(255.,190.,110.) * pow(max(dot(n, half_), 0.), 180.) * 9.;
      // 白沫
      float lace = textureLod(uNoise, vec3(vP.xz * .42, up * .12 - uW * .6), 0.).g * .6 + textureLod(uNoise, vec3(vP.zx * 1.3, up * .4 - uW), 0.).g * .45;
      float foam = smoothstep(.62, .84, lace + vPeak * .1 - .04) * (1. - flat_);
      // 平一点的水面上，白沫是一张一张的网
      vec3 w1 = vec3(vP.xz * .5, uW * .8); float vein = 1. - abs(textureLod(uNoise, w1, 0.).a * 2. - 1.) * 3.4, vein2 = 1. - abs(textureLod(uNoise, w1 * 2.3 + .4, 0.).a * 2. - 1.) * 3.; foam += (pow(max(vein, 0.), 2.5) + .5 * pow(max(vein2, 0.), 3.)) * smoothstep(8., 1., r) * .5;
      vec3 white = mix(C(96.,168.,186.), C(236.,240.,226.), clamp(.5 + .5 * dot(n, normalize(vec3(-.4, .7, .1))) + back * .2, 0., 1.)); c = mix(c, white, clamp(foam, 0., 1.) * .92);
      c = mix(c, sky(normalize(vec3(-v.x, .015, -v.z))), 1. - exp(-max(d - 14., 0.) * .012)); o = vec4(c, 1.); }`,
      { side: THREE.DoubleSide },
    ),
  );
  sea.frustumCulled = false;
  solid.add(sea);

  /* ---------- 水冠：四层往外翻的水帘，越往上越碎 ---------- */
  uniforms.uWhole = { value: null };
  uniforms.uHead = { value: new THREE.Vector2(0.5, 0.6) };
  const sheet = new THREE.PlaneGeometry(1, 1, 260, 46);
  for (let i = 0; i < 4; i++) {
    const own = { ...uniforms, uK: { value: i } };
    const crown = new THREE.Mesh(
      sheet,
      material(
        own,
        `uniform float uK; in vec2 uv; out vec3 vP, vN; out vec2 vUv; out float vZ;
      vec3 at(vec2 q){ float a = q.x * 6.28318 + uK * 1.3, v = q.y; vec2 d = vec2(sin(a), cos(a)); float f = n3(vec3(d * .5 + uK * .31, .2)), w = max(uW - uK * .015, 0.), front = smoothstep(-.35, .6, d.y);
        float rad = .85 + uK * .5 + pow(v, 1.8) * (.6 + 4.6 * w + uK * .34) * (.5 + f) * mix(1., .35, front) + .3 * (n3(vec3(d * 1.6, v * .5 - uW * .8 + uK)) - .5) * (.4 + 2.4 * v);
        return vec3(uAxis.x + d.x * rad, uSurf - .5 + uH * mix(1.9, .9, uK / 3.) * mix(1., .2, front) * v * (1. - .16 * v * w), uAxis.y + d.y * rad); }
      void main(){ vec3 p = at(uv), a = at(uv + vec2(.002, 0.)), b = at(uv + vec2(0., .02)); vN = normalize(cross(a - p, b - p)); vP = p; vUv = uv; vec4 v = viewMatrix * vec4(p, 1.); vZ = v.z; gl_Position = projectionMatrix * v; }`,
        `${HIDE} ${LIGHT} uniform sampler2D uWhole; uniform float uK; in vec3 vP, vN; in vec2 vUv; in float vZ; out vec4 o;
      // 水冠的上沿：一圈水帘，每隔一段甩出一根水柱，高高矮矮，有几根特别高
      float jets(float x, float many){ float i = floor(x), best = 0.; for (int j = -1; j <= 1; j++) { float id = mod(i + float(j), many) + uK * 37., h = hash1(id + .3), y = (x - i - float(j) - .5 - (hash1(id + 9.) - .5) * .7) / (.13 + .22 * hash1(id + 4.)); best += (.12 + .95 * h * h) * exp(-y * y); } return best; }
      void main(){ float v = vUv.y, a = vUv.x * 6.28318 + uK * 1.3; vec2 d = vec2(sin(a), cos(a)); float many = 17. + uK * 6., x = vUv.x * many + (n3(vec3(d * .8 + uK * .5, v * .5 - uW * .35)) - .5) * 1.5 * v;
        float tip = .16 + .3 * n3(vec3(d * .6 + uK * .4, .1)) + .72 * jets(x, many) - .05 * sin(v * 55. - uW * 30. + uK) * v, hole = n3(vec3(d * 1.1 + uK * .3, v * .7 - uW * .5));
        tip *= 1. - .9 * smoothstep(.3, .75, d.y);   // 正对镜头的一面压到水面，别挡着龙
        float edge = min(tip - v, (hole - mix(.02, .42, smoothstep(.1, .8, v))) * .7), soft = clamp(edge / max(fwidth(edge), 1e-4), 0., 1.); if (edge < 0. || uH < .05) discard;
        vec3 e = normalize(uEye - vP), n = normalize(vN); if (dot(n, e) < 0.) n = -n; float fib = textureLod(uNoise, vec3(d * 4.6, v * .5 - uW * .4), 0.).a - .5; n = normalize(n + vec3(d.y, .3, -d.x) * fib * 1.5);
        float f = .04 + .96 * pow(1. - max(dot(n, e), 0.), 4.), back = pow(max(dot(-e, normalize(SUN)), 0.), 3.); vec2 uv = gl_FragCoord.xy / uFull; vec3 through_ = texture(uWhole, uv + n.xy * .055).rgb;
        float body = smoothstep(.0, .22, edge);   // 离边多远：边上薄、透亮，中间厚、颜色深
        // 水帘：透过来的画面，薄的地方几乎全透，厚的地方是青绿；边上一条细亮线，里面一道道高光
        vec3 c = mix(through_ * 1.04, C(10.,140.,150.) * (.55 + 1.1 * (fib + .5)), .16 + .42 * body) + (C(30.,214.,190.) * .3 + C(255.,176.,96.) * .22 * v) * back * (.2 + fib + .5); c = mix(c, glint(reflect(-e, n)), f * .35);
        c += C(255.,206.,140.) * 5. * pow(max(dot(n, normalize(e + normalize(SUN))), 0.), 90.) + C(210.,255.,246.) * .9 * pow(smoothstep(.12, .34, fib), 3.);
        float foam = smoothstep(.026, .006, edge) * .85 + smoothstep(.5, .95, v / max(tip, .1)) * smoothstep(.05, .3, fib) * .6; c = mix(c, mix(C(130.,214.,214.), C(255.,240.,220.) * 1.25, clamp(.35 + .6 * n.y + .5 * back, 0., 1.)), clamp(foam, 0., 1.) * .85);
        float alpha = soft * (.8 + .2 * clamp(foam + f, 0., 1.)) * behind(vZ, .25) * smoothstep(0., .06, v); o = vec4(c * alpha, alpha); }`,
        {
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.CustomBlending,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.OneMinusSrcAlphaFactor,
        },
      ),
    );
    crown.frustumCulled = false;
    crown.renderOrder = i;
    above.add(crown);
  }

  /* ---------- 水雾：从山脚往外翻的一团团，让太阳照透 ---------- */
  const dice = random(5);
  above.add(
    many(
      new THREE.PlaneGeometry(2, 2),
      130,
      () => [
        [dice() * 6.283, dice(), dice(), dice()],
        [dice(), dice(), dice(), dice()],
      ],
      material(
        uniforms,
        `in vec4 aA, aB; out vec2 vUv; out float vZ, vA, vB; void main(){ float w = max(uW - aA.y * .05, 0.), side = cos(aA.x), rad = (1.4 + (2. + 5. * aA.z) * (1. - exp(-w * 5.))) * mix(1., .4, smoothstep(0., 1., side)); vec3 p = vec3(uAxis.x + sin(aA.x) * rad, uSurf + (.2 + uH * .55 * aA.w * mix(1., .3, smoothstep(0., 1., side))) * (1. - exp(-w * 9.)), uAxis.y + side * rad);
      vec4 v = viewMatrix * vec4(p, 1.); float size = (.4 + 1.1 * aB.x) * (.4 + 2. * w); v.xy += position.xy * size; vUv = position.xy; vZ = v.z; vA = (.2 - .1 * uW) * smoothstep(0., .06, w) * smoothstep(1.2, 3., -v.z); vB = aB.y; gl_Position = projectionMatrix * v; }`,
        `${HIDE} in vec2 vUv; in float vZ, vA, vB; out vec4 o; void main(){ float r = length(vUv); if (r > 1.) discard; float n = textureLod(uNoise, vec3(vUv * .3 + vB * 7., uW * .5 + vB), 0.).r, a = smoothstep(.25, .8, n * 1.1 + .35 - r) * vA * behind(vZ, 1.2);
      o = vec4(mix(C(70.,140.,160.), C(255.,206.,170.), clamp(.5 + .7 * vUv.y + .4 * (n - .5), 0., 1.)) * a, a); }`,
        {
          transparent: true,
          depthWrite: false,
          blending: THREE.CustomBlending,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.OneMinusSrcAlphaFactor,
        },
      ),
    ),
  );

  /* ---------- 水珠：每一颗都是一个小镜头，里面是倒过来的画面，龙就在正中间 ---------- */
  const r = random(21),
    lens = {
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    };
  const bead = `${HIDE} uniform sampler2D uWhole; uniform vec2 uHead; in vec2 vUv; in float vZ, vSee, vZoom; out vec4 o;
    void main(){ float r = length(vUv); if (r > 1.) discard; float z = sqrt(1. - r * r); vec2 bend = -vUv * (.55 + .75 * r * r) * vZoom; vec3 c = texture(uWhole, clamp(uHead + bend * vec2(.62, .35), vec2(.004), vec2(.996))).rgb * 1.12;
      c *= mix(1., .32, smoothstep(.62, .97, r) * smoothstep(-.9, .7, vUv.y)); c += C(255.,176.,110.) * 1.2 * smoothstep(.78, .97, r) * smoothstep(.1, -.8, vUv.y); c += vec3(3.2, 3., 2.8) * smoothstep(.2, .1, length((vUv - vec2(-.42, .5)) * vec2(1., 1.5))) + vec3(1.2) * smoothstep(.08, .03, length(vUv - vec2(.48, -.5)));
      float k = smoothstep(1., 1. - vSee, r) * behind(vZ, .1); o = vec4(c * k, k); }`;
  // 小的：从水冠边上甩出去，抛物线
  above.add(
    many(
      new THREE.PlaneGeometry(2, 2),
      2400,
      () => {
        const a = r() * 6.283,
          fast = r();
        return [
          [Math.sin(a), Math.cos(a), 0.6 + 2.6 * r() * r(), 5 + 13 * fast],
          [1 + 5.5 * r(), 0.01 + 0.06 * r() ** 5, r(), r()],
        ];
      },
      material(
        uniforms,
        `in vec4 aA, aB; out vec2 vUv; out float vZ, vSee, vZoom; void main(){ float w = max(uW - aB.z * .1, 0.) * 1.6; vec3 p = vec3(uAxis.x, uSurf - .4, uAxis.y); p.xz += aA.xy * (aA.z + aB.x * w); p.y += aA.w * w - 7.5 * w * w;
      vec4 v = viewMatrix * vec4(p, 1.); float size = aB.y * step(.001, w); vec2 way = vec2(dot(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), vec3(aA.x * aB.x, 0., aA.y * aB.x)), aA.w - 15. * w) ; float fast = length(way); way /= max(fast, .01); float l = 1. + .035 * fast * aB.w;
      v.xy += (way * position.y * l + vec2(way.y, -way.x) * position.x) * size; vUv = way * position.y + vec2(way.y, -way.x) * position.x; vZ = v.z; vSee = .25; vZoom = .8; gl_Position = projectionMatrix * v; }`,
        bead,
        lens,
      ),
    ),
  );
  // 大的：就在镜头跟前，慢慢飘过去。位置是画面上的比例（左右 -1 到 1，上下 -1 到 1），离镜头几个单位
  uniforms.uShow = { value: 0 };
  const BIG = [
    [-0.66, 0.46, 0.62, 0.46],
    [0.7, -0.1, 0.8, 0.34],
    [-0.8, -0.38, 0.9, 0.3],
    [0.78, 0.62, 0.7, 0.2],
    [0.34, -0.62, 0.7, 0.42],
    [-0.42, -0.72, 0.6, 0.22],
    [-0.3, 0.8, 0.9, 0.14],
    [0.52, 0.28, 0.6, 0.12],
    [-0.9, 0.08, 0.8, 0.14],
    [0.94, 0.3, 0.9, 0.24],
    [-0.52, 0.12, 0.7, 0.09],
    [0.12, -0.42, 0.5, 0.1],
    [-0.12, -0.9, 0.9, 0.28],
    [0.62, 0.86, 0.8, 0.1],
  ];
  const big = many(
    new THREE.PlaneGeometry(2, 2),
    BIG.length,
    (i) => [BIG[i], [r(), r(), r(), r()]],
    material(
      uniforms,
      `uniform float uShow; in vec4 aA, aB; out vec2 vUv; out float vZ, vSee, vZoom;
    void main(){ float w = uW - .3; vec2 c = aA.xy * (1. + w * .9) + vec2(0., -w * (1.5 + aA.z)); float wob = .06 * sin(uW * 60. + aB.x * 9.), size = aA.w * .5 * uShow; vec2 l = position.xy * size * vec2(1. + wob, 1. - wob);
      vUv = position.xy; vZ = -.3; vSee = .06; vZoom = 1.15; gl_Position = vec4(c + l * vec2(1., .5625), 0., 1.); }`,
      bead,
      { ...lens, depthTest: false },
    ),
  );
  big.renderOrder = 9;
  above.add(big);
}
