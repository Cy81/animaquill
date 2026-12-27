// 海：一整块平的，浪是着色器里的。最要紧的是倒影：视线碰到海面弹起来，弹到“火”字那块板上，就照着字的样子亮。
import * as THREE from "three";
import { COMMON, GLYPH } from "./glsl.js";

const SEA_V = `${COMMON}
in vec3 position; uniform mat4 projectionMatrix, viewMatrix; uniform float uLevel; out vec3 vP;
void main(){ vP = vec3(position.x, uLevel, position.y); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
const SEA_F = `${COMMON}${GLYPH}
in vec3 vP; out vec4 o;
vec2 slope(vec2 p, float far){                                                          // 浪的坡：大涌、中浪、碎波，越远越看不见碎的
  vec2 a = texture(uNoise, vec3(p * .008 + vec2(uT * .010, uT * .018), uT * .02)).ab - .5;
  vec2 b = texture(uNoise, vec3(p * .021 + vec2(-uT * .02, uT * .035), .3 + uT * .03)).ba - .5;
  vec2 c = texture(uNoise, vec3(p * .075 + vec2(uT * .05, uT * .06), .6 + uT * .05)).ba - .5;
  return a * .10 + b * .20 * (.35 + .65 * exp(-far * .008)) + c * .26 * exp(-far * .018); }
void main(){
  vec3 d = vP - uEye; float far = length(d); vec3 v = d / far;
  vec2 s = slope(vP.xz, far); float ring = length(vP.xz) - uWave * .55; s += normalize(vP.xz + 1e-4) * exp(-ring * ring * .05) * sin(ring * 1.6) * .22 * exp(-uU * .8);
  vec3 n = normalize(vec3(s.x, 1., s.y)), r = reflect(v, n); r.y = abs(r.y) + .004; r = normalize(r);
  float fres = .05 + .95 * pow(1. - max(dot(-v, n), 0.), 4.);
  vec3 c = C(5.,8.,30.) * uSky * .7 + sky(r) * fres * .8;
  // 月亮在水里碎成一条路
  vec2 q = vec2(turn(bearing(r) - uMoon.x), (asin(r.y) - uMoon.y) * .35); c += C(214.,218.,255.) * uMoon.w * uSky * smoothstep(uMoon.z * .75, 0., length(q)) * fres * .42;
  // “火”的倒影：往上取几下，越往远拉得越长
  vec3 p1 = turned(vP) / uSize, r1 = turned(r); float k = -p1.z / (abs(r1.z) < 1e-4 ? 1e-4 : r1.z);
  if (k > 0.) { vec3 sum = vec3(0.); vec2 at = p1.xy + r1.xy * k; float lod = 1.2 + 2.4 * clamp(k * .5, 0., 1.);
    for (int i = -3; i <= 3; i++) { vec4 g = textureLod(uGlyph, onGlyph(at + vec2(float(i) * .012 * s.x * 8., float(i) * .035)), lod);
      sum += C(255.,196.,96.) * smoothstep(.46, .58, g.r) * 1.9 + C(255.,86.,20.) * g.g * g.g * .9 + C(255.,74.,24.) * g.b * .10; }
    c += sum / 7. * uFire * (.22 + .70 * fres) * smoothstep(-.08, .02, at.y) * exp(-k * .10); }
  // 火光落在浪尖上
  float l = length(vP.xz); c += mix(C(255.,110.,46.), C(255.,184.,96.), uCalm) * uFire * (1. - .5 * uCalm) * (.05 + 1.4 * max(dot(n, normalize(vec3(-vP.x, uSize * .4, -vP.z))) - .35, 0.) * .12) * 1. / (1. + pow(l / (uSize * .8), 2.));
  // 岸边的灯一条一条倒在水里
  float lane = texture(uNoise, vec3(vP.x * .05 + s.x * .5, .4, .2)).a; c += mix(C(255.,170.,90.), C(255.,90.,170.), fract(lane * 9.)) * smoothstep(.55, .85, lane) * .30 * uSky * smoothstep(16., 40., abs(vP.x)) * smoothstep(20., 90., vP.z + 40.);
  c += C(255.,214.,150.) * exp(-pow((l - uWave * .55) * .5, 2.)) * 1.1 * exp(-uU * 1.6);    // 浪头
  o = vec4(fogged(c, vP), 1.); }`;

export function createSea(scene, uniforms) {
  const one = new THREE.Mesh(
    new THREE.PlaneGeometry(2600, 2600),
    new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: SEA_V,
      fragmentShader: SEA_F,
      uniforms,
      side: THREE.DoubleSide,
    }),
  );
  one.frustumCulled = false;
  scene.add(one);
}
