// 每个世界自己的小东西：雪花、花瓣、彩纸、糖豆。全在显卡上算，几千片也不费事。
// swirl 是有多少片跟着龙转成一股风（顺着身子的中线绕），其余的在空中飘，被风往左带。
import * as THREE from "three";

const POINTS = 24; // 中线取多少个点交给着色器

export function createDrift(count = 3600) {
  const shape = new THREE.InstancedBufferGeometry(),
    id = new Float32Array(count).map((_, i) => i);
  shape.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  shape.setIndex([0, 1, 2, 0, 2, 3]);
  shape.setAttribute("id", new THREE.InstancedBufferAttribute(id, 1));
  const uniforms = {
    uT: { value: 0 },
    uScroll: { value: 0 },
    uKind: { value: 0 }, // 1 雪 2 花瓣 3 彩纸 4 糖豆
    uSwirl: { value: 0 },
    uSize: { value: 0.05 },
    uShow: { value: 1 },
    uSpine: { value: Array.from({ length: POINTS }, () => new THREE.Vector3()) },
  };
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms,
    vertexShader: `attribute float id; uniform float uT, uScroll, uKind, uSwirl, uSize, uShow; uniform vec3 uSpine[${POINTS}]; varying vec2 vP; varying float vR, vLight;
float h(float n){ return fract(sin(n * 127.1 + 3.7) * 43758.5453); }
vec3 on(float u){ float k = clamp(u, 0., .999) * ${(POINTS - 1).toFixed(1)}; int i = int(k); return mix(uSpine[i], uSpine[i + 1], fract(k)); }
void main(){ float r1 = h(id), r2 = h(id + .31), r3 = h(id + .67), r4 = h(id + .83); vec3 at; float size = uSize * (.55 + .9 * r4);
  if (r1 < uSwirl) { float u = fract(r2 + uT * (.32 + .22 * r3)), a = u * 26. + r3 * 6.2832 + uT * 2., far = (.5 + 1.5 * r4 * r4) * (.7 + 1.6 * u); vec3 c = on(u), n = normalize(on(u + .03) - c + 1e-4), s = normalize(cross(n, vec3(0., 1., .2))), w = cross(s, n); at = c + (s * cos(a) + w * sin(a)) * far; }
  else { vec3 box = vec3(13., 17., 15.); at = vec3(r1 * 7.3, r2, r3) * box; float slow = uKind < 1.5 ? .55 : .8; at += vec3(-uScroll * 6. - uT * 1.2, -uT * slow * (1. + r4), 0.) + .4 * vec3(sin(uT * 1.7 + r1 * 40.), 0., cos(uT * 1.3 + r2 * 40.)); at = mod(at, box) - box * vec3(.5, .5, .72); }
  vec3 e = vec3(uT * (2. + 3. * r2) + r1 * 9., uT * (1.5 + 3. * r3) + r2 * 9., r3 * 6.); vec2 q = position.xy * (uKind > 2.5 ? vec2(1., uKind > 3.5 ? .36 : .56) : vec2(1.));
  vec3 p = vec3(q, 0.); vec4 v;
  if (uKind < 1.5 || uKind > 3.5) { float c = cos(e.z + e.x * .3), s = sin(e.z + e.x * .3); v = viewMatrix * vec4(at, 1.); v.xy += mat2(c, s, -s, c) * q * size; vLight = 1.; }
  else { float a = cos(e.x), b = sin(e.x); p = vec3(p.x, p.y * a, p.y * b); a = cos(e.y); b = sin(e.y); p = vec3(p.x * a + p.z * b, p.y, p.z * a - p.x * b); vLight = .72 + .4 * abs(a); v = viewMatrix * vec4(at + p * size, 1.); }
  vP = position.xy; vR = h(id + .5); if (v.z > -4.6 || r4 > uShow) v = vec4(0., 0., 9., 1.); gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform float uKind; varying vec2 vP; varying float vR, vLight;
vec3 c3(int h){ return pow(vec3(float((h >> 16) & 255), float((h >> 8) & 255), float(h & 255)) / 255., vec3(2.2)); }
void main(){ vec3 c; if (uKind < 1.5) { if (length(vP) > .8 + .2 * cos(atan(vP.y, vP.x) * 6.)) discard; c = vec3(1.05); }
  else if (uKind < 2.5) { vec2 q = vP; q.x *= 1.25 - .35 * q.y; float notch = length(vec2(vP.x * 2.2, vP.y - 1.05)); if (length(q) > .95 || notch < .34) discard; c = mix(c3(0xff86b4), c3(0xffe3ec), smoothstep(-1., .7, vP.y + vR * .6)); }
  else if (uKind < 3.5) { float k = floor(vR * 6.); c = k < 1. ? c3(0xff4d5e) : k < 2. ? c3(0xffc52e) : k < 3. ? c3(0x38b6ff) : k < 4. ? c3(0xff8ad0) : k < 5. ? c3(0x5fe08a) : c3(0xa77bff); }
  else { vec2 q = vec2(max(abs(vP.x) - .64, 0.) / .36, vP.y); if (length(q) > 1.) discard; float k = floor(vR * 5.); c = k < 1. ? c3(0xff3f7f) : k < 2. ? c3(0xffd02e) : k < 3. ? c3(0x2fb8ff) : k < 4. ? c3(0xfff6ee) : c3(0x3fdc9a); c *= .75 + .4 * smoothstep(-.8, .6, vP.y); c += smoothstep(.2, .0, abs(vP.y - .45)) * step(abs(vP.x), .6) * .5; }
  gl_FragColor = vec4(c * vLight, 1.); }`,
  });
  const mesh = new THREE.Mesh(shape, material);
  mesh.frustumCulled = false;
  shape.instanceCount = count;
  return {
    mesh,
    set({ kind = 0, swirl = 0, size = 0.05, show = 1, t, scroll, spine }) {
      mesh.visible = kind > 0 && show > 0;
      if (!mesh.visible) return;
      uniforms.uT.value = t;
      uniforms.uScroll.value = scroll;
      uniforms.uKind.value = kind;
      uniforms.uSwirl.value = swirl;
      uniforms.uSize.value = size;
      uniforms.uShow.value = show;
      for (let i = 0; i < POINTS; i++) uniforms.uSpine.value[i].set(...spine(i / (POINTS - 1)));
    },
  };
}
