// 小东西：雨丝、闪电的枝杈、飘着的冰晶。位置都由时刻算出来。
import * as THREE from "three";
import { random } from "../../code/motion.js";

const light = (more) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: 2,
    ...more,
  });

/** 一把线段：每段两个端点，宽几个像素，两头尖。at(i) 在着色器里算。 */
function strokes(count, seed) {
  const g = new THREE.InstancedBufferGeometry(),
    r = random(seed);
  g.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3),
  );
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute(
    "aSeed",
    new THREE.InstancedBufferAttribute(
      Float32Array.from({ length: count * 4 }, () => r()),
      4,
    ),
  );
  g.instanceCount = count;
  return g;
}

/** 雨：绕着镜头的一个盒子，出了下边从上边再进来。顺着风斜；近处又宽又虚，远处又细又密。 */
export function createRain(count = 620) {
  const uniforms = {
    uFall: { value: 0 },
    uEyeAt: { value: new THREE.Vector3() },
    uInk: { value: new THREE.Color() },
    uLong: { value: 1 },
  };
  const mesh = new THREE.Mesh(
    strokes(count, 5),
    light({
      uniforms,
      vertexShader: `attribute vec4 aSeed; uniform float uFall, uLong; uniform vec3 uEyeAt; varying vec2 vAt; varying float vK;
const vec3 WIND = vec3(.27, 1., .05);
void main(){ vec3 box = vec3(17., 26., 24.); vec3 p = aSeed.xyz * box; p -= WIND * uFall * (.8 + .4 * aSeed.w);
  p = mod(p - uEyeAt + box * vec3(.5, .5, 0.), box) - box * vec3(.5, .5, 1.) + uEyeAt;
  vec4 a = viewMatrix * vec4(p, 1.), b = viewMatrix * vec4(p + WIND * uLong * (.5 + .8 * aSeed.w), 1.); float near = smoothstep(-6., -1.5, a.z);
  vK = smoothstep(-.8, -2., a.z) * smoothstep(-25., -13., a.z) * step(b.z, -.3) * mix(.35 + .65 * aSeed.w, .13, near);
  vec4 A = projectionMatrix * a, B = projectionMatrix * b; vec2 d = normalize((B.xy / B.w - A.xy / A.w) * vec2(1080., 1920.)); vec4 q = mix(A, B, position.x);
  q.xy += vec2(-d.y, d.x) * position.y * mix(1.15, 8., near * near) / vec2(1080., 1920.) * 2. * q.w; vAt = position.xy; gl_Position = vK > 0. ? q : vec4(2.); }`,
      fragmentShader: `uniform vec3 uInk; varying vec2 vAt; varying float vK; void main(){ float x = 1. - vAt.y * vAt.y; gl_FragColor = vec4(uInk * vK * x * x * vAt.x * (1. - vAt.x) * 4., 1.); }`,
    }),
  );
  mesh.frustumCulled = false;
  return {
    mesh,
    set: ({ fall, eye, ink, long }) => {
      mesh.visible = ink[0] + ink[2] > 0.004;
      uniforms.uFall.value = fall;
      uniforms.uEyeAt.value.copy(eye);
      uniforms.uInk.value.setRGB(...ink);
      uniforms.uLong.value = long;
    },
  };
}

/** 一道闪电：一根主干，杈上再分杈，越走越细，细到没有。from 劈到 to。
    每一小段都画“离这条线多远”，重叠的地方只取最亮的，所以接头看不出来。 */
export function createBolt(from, to, seed) {
  const r = random(seed),
    parts = [];
  const grow = (a, b, wide, thin, deep) => {
    let line = [a, b],
      off = a.distanceTo(b) * 0.15;
    for (let k = 0; k < 6 - (deep > 1); k++) {
      line = line.flatMap((p, i) =>
        i
          ? [
              line[i - 1]
                .clone()
                .lerp(p, 0.4 + 0.2 * r())
                .add(
                  new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.5, r() - 0.5).multiplyScalar(
                    off * 2,
                  ),
                ),
              p,
            ]
          : [p],
      );
      off *= 0.53;
    }
    const last = line.length - 1,
      width = (i) => wide + (thin - wide) * (i / last);
    for (let i = 1; i <= last; i++) parts.push([line[i - 1], line[i], width(i - 1), width(i)]);
    if (deep < 3)
      for (let k = 0; k < [6, 3, 2][deep]; k++) {
        const n = Math.floor((0.1 + 0.7 * r()) * last),
          way = b
            .clone()
            .sub(a)
            .multiplyScalar(0.2 + 0.25 * r())
            .add(new THREE.Vector3((r() - 0.5) * [12, 5, 2.5][deep], 0, (r() - 0.5) * 3));
        grow(line[n], line[n].clone().add(way), width(n) * 0.55, 0, deep + 1);
      }
  };
  grow(from, to, 1, 0.45, 0);
  const g = strokes(parts.length, 1);
  g.setAttribute(
    "aFrom",
    new THREE.InstancedBufferAttribute(
      new Float32Array(parts.flatMap(([a, , w]) => [...a.toArray(), w])),
      4,
    ),
  );
  g.setAttribute(
    "aTo",
    new THREE.InstancedBufferAttribute(
      new Float32Array(parts.flatMap(([, b, , w]) => [...b.toArray(), w])),
      4,
    ),
  );
  const uniforms = { uInk: { value: 0 } };
  const mesh = new THREE.Mesh(
    g,
    light({
      blending: THREE.CustomBlending,
      blendEquation: THREE.MaxEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      uniforms,
      vertexShader: `attribute vec4 aFrom, aTo; varying vec2 vAt; varying float vLong; varying vec2 vWide;
const vec2 HALF = vec2(540., 960.);
void main(){ vec4 A = projectionMatrix * modelViewMatrix * vec4(aFrom.xyz, 1.), B = projectionMatrix * modelViewMatrix * vec4(aTo.xyz, 1.); vec2 a = A.xy / A.w * HALF, b = B.xy / B.w * HALF, d = b - a; vLong = max(length(d), 1e-3); d /= vLong;
  float pad = 10. + 80. * max(aFrom.w, aTo.w); vAt = vec2(mix(-pad, vLong + pad, position.x), position.y * pad); vWide = vec2(aFrom.w, aTo.w);
  gl_Position = vec4((a + d * vAt.x + vec2(-d.y, d.x) * vAt.y) / HALF, 0., 1.); }`,
      // 芯：极细的纯白；晕：外面一圈紫蓝。w 是这一点有多粗，0 就没有了
      fragmentShader: `uniform float uInk; varying vec2 vAt; varying float vLong; varying vec2 vWide;
void main(){ float x = clamp(vAt.x, 0., vLong), w = mix(vWide.x, vWide.y, x / vLong), l = length(vec2(vAt.x - x, vAt.y)), pad = 10. + 80. * max(vWide.x, vWide.y);
  float core = smoothstep(.9 + 1.5 * w, .1 + 1.1 * w, l) * smoothstep(0., .16, w), halo = (.26 * exp(-l / (1.5 + 4. * w)) + .05 * exp(-l / (3. + 22. * w))) * sqrt(w) * smoothstep(pad, pad * .4, l);
  gl_FragColor = vec4((vec3(1.) * core + vec3(.34, .24, 1.) * halo) * uInk, 1.); }`,
    }),
  );
  mesh.frustumCulled = false;
  return {
    mesh,
    set: (ink) => {
      mesh.visible = ink > 0.01;
      uniforms.uInk.value = ink;
    },
  };
}

/** 冰晶：飘在龙四周的亮点，转到迎着月亮时闪一下。 */
export function createIce(count = 420) {
  const g = new THREE.BufferGeometry(),
    r = random(9),
    place = [],
    seed = [];
  for (let i = 0; i < count; i++) {
    place.push((r() - 0.5) * 30, (r() - 0.5) * 34, (r() - 0.5) * 26);
    seed.push(r());
  }
  g.setAttribute("position", new THREE.Float32BufferAttribute(place, 3));
  g.setAttribute("aSeed", new THREE.Float32BufferAttribute(seed, 1));
  const uniforms = {
    uT: { value: 0 },
    uInk: { value: 0 },
    uSlide: { value: 0 },
    uPx: { value: 1 },
  };
  const mesh = new THREE.Points(
    g,
    light({
      depthTest: true,
      uniforms,
      vertexShader: `attribute float aSeed; uniform float uT, uSlide, uPx; varying float vK;
void main(){ vec3 p = position; p.x = mod(p.x - uSlide * (.7 + .6 * aSeed) + 15., 30.) - 15.; p.y += sin(uT * .7 + aSeed * 40.) * .4; vec4 e = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * e;
  float s = pow(max(sin(uT * (2. + 3. * aSeed) + aSeed * 90.), 0.), 6.); vK = (.18 + 2.4 * s) * smoothstep(-.6, -2.5, e.z); gl_PointSize = uPx * clamp((26. + 40. * s) / -e.z, 2., 26.); }`,
      fragmentShader: `uniform float uInk; varying float vK; void main(){ vec2 q = gl_PointCoord - .5; float d = length(q) * 2.; if (d > 1.) discard; gl_FragColor = vec4(vec3(.72, .84, 1.) * uInk * vK * pow(1. - d, 2.), 1.); }`,
    }),
  );
  mesh.frustumCulled = false;
  return {
    mesh,
    set: ({ t, ink, slide }) => {
      mesh.visible = ink > 0.01;
      uniforms.uT.value = t;
      uniforms.uInk.value = ink;
      uniforms.uSlide.value = slide;
      uniforms.uPx.value = globalThis.aq?.view?.pixelRatio ?? 1;
    },
  };
}
