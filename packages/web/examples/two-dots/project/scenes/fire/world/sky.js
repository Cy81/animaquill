// 天：星、银河、占满半个天的大月亮（code/moon.js，和前面几场是同一个月亮）。画在最远处，整幅一次画完。
import { COMMON, RAY } from "./glsl.js";
import { MOON_GLSL } from "../../../code/moon.js";

export const SKY = `${COMMON}${RAY}${MOON_GLSL}
in vec2 vUv; out vec4 o;
vec3 stars(vec3 dir){
  float el = asin(clamp(dir.y, -1., 1.)), az = bearing(dir); vec3 sum = vec3(0.);
  float band = el - .55 - turn(az - uMoon.x) * .6; band = exp(-band * band * 7.);
  float dust = texture(uNoise, vec3(az * .5, el * .5, .3)).b;
  sum += mix(C(80.,84.,190.), C(200.,120.,190.), dust) * band * smoothstep(.3, .8, dust) * .34;
  for (int k = 0; k < 3; k++) {
    float n = 26. + float(k) * 26.; vec2 g = vec2(az, el) * n, i = floor(g), f = fract(g);
    float r = hash2(i + float(k) * 17.); if (r < .5 - band * .3) continue;
    vec2 q = vec2(hash2(i + 3.1), hash2(i + 7.7)) * .7 + .15; float d = length(f - q) / n * 2059.;
    float m = pow(hash2(i + 11.3), 6.), size = .8 + 1.9 * m;
    sum += mix(C(170.,196.,255.), C(255.,224.,200.), hash2(i + 5.)) * smoothstep(size + .9, size - .5, d) * (.25 + 3.4 * m) * (.7 + .3 * sin(uT * 5. + r * 80.));
  }
  return sum * smoothstep(-.01, .12, el); }
void main(){
  vec3 dir = rayAt(vUv), c = sky(dir); vec2 px = vec2(vUv.x * 1080., (1. - vUv.y) * 1920.); float d = length(px - uMoonAt.xy) / uMoonAt.z, over = smoothstep(-.004, .004, dir.y);
  c += stars(dir) * smoothstep(1., 1.7, d);
  vec4 m = moon(px); m.rgb *= .54 * uMoon.w * mix(vec3(.86,.80,1.12), vec3(1.), smoothstep(.0, .26, dir.y)); c = mix(c, m.rgb, m.a * over); c += moonHalo(px) * 1.1 * uMoon.w * over * (1. - m.a);
  o = vec4(c * uSky, 1.); }`;
