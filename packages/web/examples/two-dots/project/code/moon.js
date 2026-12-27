// 月亮：一轮环形山看得清的圆月。表面开场算一次，存成一张图（法线和深浅），以后每一帧只打光，所以从 90 像素到占满天都是同一张脸，都便宜。
// sky、fix、live、fire 四场是同一个月亮，都从这里取。用法：
//   const moon = createMoon(renderer);                 // three.js 的 WebGLRenderer；只画一次
//   把 MOON_GLSL 拼进你画天的片元着色器，uniforms 里放上 moon.uniforms（uMoonMap、uMoonAt、uMoonPhase）
//   moon.uniforms.uMoonAt.value.set(800, 330, 45);     // 中心 x、y 和半径，画面的像素（1080×1920，y 向下）
//   vec4 m = moon(px); c = mix(c, m.rgb, m.a);          // px 也是画面的像素；颜色是线性的，外面还要自己收成屏幕的颜色
//   c += moonHalo(px);                                  // 周围一圈光晕，要就加
import * as THREE from "three";

const BAKE = `precision highp float; uniform vec2 uSize; out vec4 o;
vec3 h3(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float soft(vec3 p){ vec3 i = floor(p) + 50., f = fract(p), u = f * f * (3. - 2. * f);
  #define G(a) dot(h3(i + a) * 2. - 1., f - a)
  return mix(mix(mix(G(vec3(0,0,0)),G(vec3(1,0,0)),u.x),mix(G(vec3(0,1,0)),G(vec3(1,1,0)),u.x),u.y),mix(mix(G(vec3(0,0,1)),G(vec3(1,0,1)),u.x),mix(G(vec3(0,1,1)),G(vec3(1,1,1)),u.x),u.y),u.z); }
float rough(vec3 p){ return soft(p) + .5 * soft(p * 2.1 + 3.) + .25 * soft(p * 4.3 + 7.) + .12 * soft(p * 8.7 + 1.); }
// 一层大小差不多的坑：碗、鼓起来的边、大坑中间的小山
float pits(vec3 p, float n, float many){ p = p * n + 40.; vec3 i = floor(p), f = fract(p); float h = 0.;
  for (int a=-1;a<2;a++) for (int b=-1;b<2;b++) for (int c=-1;c<2;c++){ vec3 g = vec3(a,b,c), s = h3(i + g + n); if (fract(s.x * 7.31) > many) continue;
    float r = .16 + .34 * s.y * s.y, d = length(g + .2 + .6 * s - f) / r; if (d > 2.2) continue;
    h += (d < 1. ? max(d * d * 1.25 - .85, -.62) + .30 * exp(-d * d * 26.) * step(.36, r) : .4 * exp(-(d - 1.) * 4.5)) * r / n; }
  return h; }
float land(vec3 p){ return pits(p + 3.7, 2.1, .55) * 1.1 + pits(p, 4.3, .6) + pits(p + 1.3, 8.7, .6) + pits(p + 5.1, 17., .6) * .9 + pits(p + 8., 35., .55) * .8 + rough(p * 5.) * .012 + rough(p * 19.) * .004; }
void main(){
  vec2 q = (gl_FragCoord.xy / uSize * 2. - 1.) * 1.02; float r2 = min(dot(q, q), .9995); vec3 n = vec3(q, sqrt(1. - r2));
  if (dot(q, q) > 1.) n = vec3(normalize(q) * .9997, .02);
  vec3 a = normalize(cross(vec3(0., 1., .001), n)), b = cross(n, a); float e = .0022, h = land(n);
  vec2 g = vec2(land(normalize(n + a * e)) - h, land(normalize(n + b * e)) - h) / e;
  vec3 m = normalize(n - (a * g.x + b * g.y) * .72);
  float sea = smoothstep(-.10, .34, rough(n * 1.25 + vec3(4.3, 1.2, 8.4)));                                   // 大片的暗平原
  o = vec4(m.xy * .5 + .5, clamp(mix(.95, .42, sea) + rough(n * 9.) * .12 + clamp(h * 1.6, -.09, .12), 0., 1.), 1.); }`;

export const MOON_GLSL = `
uniform sampler2D uMoonMap; uniform vec3 uMoonAt; uniform float uMoonPhase;
vec4 moon(vec2 px){
  vec2 q = (px - uMoonAt.xy) / uMoonAt.z; q.y = -q.y; float r = length(q), edge = smoothstep(1. + .7 / uMoonAt.z, 1. - .7 / uMoonAt.z, r); if (r > 1.05) return vec4(0.);
  float small = smoothstep(260., 50., uMoonAt.z); vec4 t = texture(uMoonMap, q / 1.02 * .5 + .5); vec3 n = vec3(t.xy * 2. - 1., 0.); n.z = sqrt(max(1. - dot(n.xy, n.xy), 0.));
  vec3 s = vec3(-.80 * sin(uMoonPhase), .60 * sin(uMoonPhase), cos(uMoonPhase)); float ball = smoothstep(-.10, .30, dot(vec3(q, sqrt(max(1. - r * r, 0.))), s));
  vec3 c = mix(vec3(.70, .80, 1.), vec3(1., .97, .90), smoothstep(.3, .9, t.z)) * t.z * pow(max(dot(n, s), 0.), .72) * ball * 1.3;
  c += vec3(.008, .014, .05) * t.z + vec3(.55, .72, 1.) * .20 * pow(r, 14.) * ball;                              // 暗的那一边隐约看得见，边上一圈冷光
  return vec4(c * mix(1., 2.3, small), edge); }                                                              // 小的时候亮一点，才像灯
vec3 moonHalo(vec2 px){ float d = max(length(px - uMoonAt.xy) - uMoonAt.z, 0.), w = 34. + uMoonAt.z * .10; return vec3(.60, .72, 1.) * (mix(.10, .30, smoothstep(300., 50., uMoonAt.z)) * exp(-d / w) + .025 * exp(-d / (w * 3.))); }
`;

export function createMoon(renderer, { size = 1400, phase = 0.62 } = {}) {
  const map = new THREE.WebGLRenderTarget(size, size, {
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      anisotropy: 4,
    }),
    tri = new THREE.BufferGeometry(),
    material = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: "in vec3 position; void main(){ gl_Position = vec4(position, 1.); }",
      fragmentShader: BAKE,
      uniforms: { uSize: { value: new THREE.Vector2(size, size) } },
      depthTest: false,
    }),
    scene = new THREE.Scene(),
    before = renderer.getRenderTarget();
  tri.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
  );
  const mesh = new THREE.Mesh(tri, material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  renderer.setRenderTarget(map);
  renderer.render(scene, new THREE.Camera());
  renderer.setRenderTarget(before);
  material.dispose();
  tri.dispose();
  return {
    uniforms: {
      uMoonMap: { value: map.texture },
      uMoonAt: { value: new THREE.Vector3(800, 330, 45) },
      uMoonPhase: { value: phase },
    },
  };
}
