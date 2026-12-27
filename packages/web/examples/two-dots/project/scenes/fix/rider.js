// 三维里的“人”：形状还是 code/ren.js 那两笔，直接铺成网格，所以长到几十层楼高边缘也不糊；正对镜头，和龙、楼有真的前后遮挡。
//   rider.set({ at, h, pose, rot, look, mood, blink, camera, fill, rim, side, dot, eye })
// upright 1 是直直立在地上（巨人用，镜头仰着看有近大远小），0 是正对镜头。at 是脚下那一点；h 是字高；dot 是“太”的那一点出来多少（0 到 1，可以过头），dotAt 挪多远 [x, y, 往前]，dotFlat 压扁多少，dotFlash 边上亮多少；side 是亮边在哪边 [x, y]。
import * as THREE from "three";
import { clamp } from "../../code/motion.js";
import { STROKES, strokePoints } from "../../code/glyphs.js";
import { REN_TALL, shape, STAND } from "../../code/ren.js";

const VERTEX = `precision highp float; in vec3 position; in vec3 aSide; uniform mat4 projectionMatrix, modelViewMatrix; out vec3 vSide; out float vY;
void main(){ vSide = aSide; vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const FRAGMENT = `precision highp float; in vec3 vSide; in float vY; out vec4 o; uniform vec3 uFill, uRim, uEyeInk, uLow; uniform vec2 uRimAt; uniform float uRound, uDotFlash; uniform vec3 uDot;
void main(){
  if (vSide.z > 2.5) { float r = length(vSide.xy); o = vec4(uDot * mix(.75, 1.1, sqrt(max(1. - r * r, 0.))) + uDot * uDotFlash * 3. * smoothstep(.6, 1., r), 1.); return; }     // “太”的那一点：AI 加的是它的绿，最后落在河面上的也是
  if (vSide.z > 1.5) { o = vec4(uEyeInk, 1.); return; }
  vec2 n = vSide.xy; float r = length(n), z = sqrt(max(1. - r * r, 0.));
  vec3 c = uFill * mix(vec3(1.), mix(vec3(.90, .94, 1.08), vec3(.50, .56, .94), smoothstep(80., 900., vY)), uRound) * mix(mix(.80, .46, uRound), 1., z) * mix(1., .74, step(.5, vSide.z)) + uLow * smoothstep(46., 0., vY);
  c += uRim * smoothstep(.55, 1., r) * smoothstep(-.1, .9, dot(n / max(r, .001), uRimAt));
  o = vec4(c, 1.); }`;
/** “太”下面那一点，一圈点，换到自己的中心是原点。 */
const DOT = strokePoints(STROKES["太"][1], 40);
const DOT_AT = [0, 1].map((k) => DOT.reduce((sum, p) => sum + p[k], 0) / DOT.length);

const DOT_LOW = Math.min(...DOT.map((p) => p[1])); // 压扁的时候底边不动

export function createRider() {
  const MOST = 420,
    at = new Float32Array(MOST * 3),
    side = new Float32Array(MOST * 3),
    index = new Uint16Array(MOST * 6),
    geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.BufferAttribute(at, 3).setUsage(THREE.DynamicDrawUsage),
  );
  geometry.setAttribute(
    "aSide",
    new THREE.BufferAttribute(side, 3).setUsage(THREE.DynamicDrawUsage),
  );
  geometry.setIndex(new THREE.BufferAttribute(index, 1).setUsage(THREE.DynamicDrawUsage));
  const color = (hex) => ({ value: new THREE.Color(hex) });
  const uniforms = {
    uFill: color("#fff"),
    uRim: color("#000"),
    uLow: color("#000"),
    uEyeInk: color("#0c0c14"),
    uRimAt: { value: new THREE.Vector2(0, 1) },
    uRound: { value: 0 },
    uDot: color("#fff"),
    uDotFlash: { value: 0 },
  };
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms,
      side: THREE.DoubleSide,
    }),
  );
  mesh.frustumCulled = false;
  const group = new THREE.Group();
  group.add(mesh);
  const turned = new THREE.Quaternion(),
    level = new THREE.Euler();
  let n = 0,
    m = 0;
  const point = (x, y, z, sx, sy, kind) => {
    at.set([x, y, z], n * 3);
    side.set([sx, sy, kind], n * 3);
    return n++;
  };
  const face = (...list) => {
    index.set(list, m);
    m += list.length;
  };
  /** 一笔：前一半是一条边，后一半是另一条边倒着，正好配成一对一对。 */
  const stroke = (points, z, kind) => {
    const half = points.length / 2;
    let was;
    for (let i = 0; i < half; i++) {
      const a = points[i],
        b = points[points.length - 1 - i],
        j = Math.min(Math.max(i, 3), half - 4), // 两头是斜着切断的，朝向照里面一点的算，不然脚边会亮出一小块
        [c, d] = half > 12 ? [points[j], points[points.length - 1 - j]] : [a, b],
        far = Math.hypot(c[0] - d[0], c[1] - d[1]) || 1,
        s = [(c[0] - d[0]) / far, (c[1] - d[1]) / far],
        now = [point(...a, z, ...s, kind), point(...b, z, -s[0], -s[1], kind)];
      if (was) face(was[0], was[1], now[1], was[0], now[1], now[0]);
      was = now;
    }
  };
  /** 一团：中心连着一圈。 */
  const blob = (points, z, kind, round = 0) => {
    const c = [0, 1].map((k) => points.reduce((sum, p) => sum + p[k], 0) / points.length),
      middle = point(...c, z, 0, 0, kind);
    const ring = points.map((p) => {
      const far = Math.hypot(p[0] - c[0], p[1] - c[1]) || 1;
      return point(...p, z, (round * (p[0] - c[0])) / far, (round * (p[1] - c[1])) / far, kind);
    });
    ring.forEach((one, i) => face(middle, one, ring[(i + 1) % ring.length]));
  };
  const eyes = (head, look, blink, mood) => {
    const [ux, uy] = head.up,
      [sx, sy] = [uy, -ux],
      open = 1 - clamp(blink);
    for (const s of [-1, 1]) {
      const x = s * 37 + look[0] * 24,
        y = 92 - look[1] * 34,
        thin = 1 - Math.max(0, s * look[0]) * 0.22,
        put = (a, b) => [
          head.top[0] + sx * (x + a * thin) - ux * (y - b),
          head.top[1] + sy * (x + a * thin) - uy * (y - b),
        ];
      if (mood === "happy" || open < 0.12) {
        // 弯弯的一道：高兴是朝上拱，闭眼是朝下
        const way = mood === "happy" ? 1 : -0.7,
          line = [];
        for (let i = 0; i <= 10; i++)
          line.push(put(-30 + 6 * i, way * (14 - 26 * ((i - 5) / 5) ** 2) + 6));
        for (let i = 10; i >= 0; i--)
          line.push(put(-30 + 6 * i, way * (14 - 26 * ((i - 5) / 5) ** 2) - 6));
        stroke(line, 6, 2);
        continue;
      }
      const [rx, ry] = { wide: [28, 41], small: [14, 19] }[mood] ?? [21, 33];
      const points = Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * 6.2832;
        let up = Math.sin(a) * Math.max(3.4, ry * open);
        // 委屈、发狠：上眼皮斜着压下来
        if (mood === "sad" || mood === "angry")
          up = Math.min(up, (mood === "sad" ? -1 : 1) * s * Math.cos(a) * 14 + 8);
        return put(Math.cos(a) * rx, up);
      });
      blob(points, 6, 2);
    }
  };
  return {
    group,
    set({
      at: [x, y, z],
      h = 1,
      pose = STAND,
      rot = 0,
      sx = 1,
      sy = 1,
      look = [0, 0],
      mood = "plain",
      blink = 0,
      camera,
      upright = 0,
      dot = 0,
      dotAt = [0, 0],
      dotFlat = 0,
      dotFlash = 0,
      dotInk = "#ffffff",
      fill = "#ffffff",
      bright = 1.25,
      rim = "#000000",
      rimPower = 1,
      side: from = [0, 1],
      low = "#000000",
      lowPower = 0,
      eye = "#0c0c14",
      eyePower = 1,
      round = 0,
    }) {
      n = m = 0;
      const s = shape(pose);
      stroke(s.na, -8, pose.far > 0.3 ? 1 : 0);
      if (s.joint.length) blob(s.joint, -4, 0);
      stroke(s.pie, 0, 0);
      if (s.arms) stroke(s.arms, 3, 0);
      eyes(s.head, look, blink, mood);
      if (dot > 0.01)
        blob(
          DOT.map((p) => [
            DOT_AT[0] + dotAt[0] + (p[0] - DOT_AT[0]) * dot * (1 + dotFlat),
            DOT_AT[1] + dotAt[1] + (DOT_LOW + (p[1] - DOT_LOW) * (1 - dotFlat) - DOT_AT[1]) * dot,
          ]),
          dotAt[2] ?? 9,
          3,
          1,
        );
      geometry.setDrawRange(0, m);
      geometry.attributes.position.needsUpdate =
        geometry.attributes.aSide.needsUpdate =
        geometry.index.needsUpdate =
          true;
      const k = h / REN_TALL;
      group.position.set(x, y, z);
      group.quaternion
        .copy(camera.quaternion)
        .slerp(turned.setFromEuler(level.set(0, camera.rotation.y, 0)), upright);
      group.rotateZ((-rot * Math.PI) / 180);
      group.scale.set(k * sx, k * sy, k);
      uniforms.uFill.value.set(fill).multiplyScalar(bright);
      uniforms.uRim.value.set(rim).multiplyScalar(rimPower);
      uniforms.uLow.value.set(low).multiplyScalar(lowPower);
      uniforms.uEyeInk.value.set(eye).multiplyScalar(eyePower);
      uniforms.uRound.value = round;
      uniforms.uDot.value.set(dotInk);
      uniforms.uDotFlash.value = dotFlash;
      uniforms.uRimAt.value.set(from[0], from[1]).normalize();
    },
    /** “太”的那一点挪了 dotAt 以后，中心在世界的哪里。 */
    dotPoint([x, y, near]) {
      group.updateMatrixWorld();
      return group.localToWorld(new THREE.Vector3(DOT_AT[0] + x, DOT_AT[1] + y, near));
    },
  };
}
