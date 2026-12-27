// 台子：台面、伸出来的小台、两座塔、横梁、大屏、音箱、灯、鼓、话筒架。每一样是单独的一块，照 times.js 的 DROPS 一样一样砸下来。
// 单位和龙一样：龙的头长 1，人海里的一个人高 0.5 左右。台面高 0.6，台口在 z = 1.2，人海在 z > 1.4 那边。
import * as THREE from "three";
import { clamp, ease, seg, spring } from "../../code/motion.js";
import { COMMON, SOLID_F, SOLID_V } from "./glsl.js";
import { DARK, DROPS } from "./times.js";

const DECK = 0.6;
/** 大屏：中心和大小。 */
const WALL = { y: 2.42, z: -3, w: 4.3, h: 2.9 };
/** 灯在哪：横梁上一排，台后地上一排。 */
export const HEADS = [-2.3, -1.55, -0.78, 0, 0.78, 1.55, 2.3].map((x) => [x, 4.32, -0.2]),
  FLOOR_HEADS = [-2.35, -1.6, -0.85, 0.85, 1.6, 2.35].map((x) => [x, 0.75, -2.7]);

/** 把一堆小零件拼成一个网格：每个零件有自己的颜色和 glow（见 glsl.js 的 SOLID）。 */
function kit() {
  const at = [],
    normal = [],
    color = [],
    glow = [],
    m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    up = new THREE.Vector3(0, 1, 0);
  const add = (shape, place, tint, shine = 0) => {
    const g = shape.toNonIndexed().applyMatrix4(place),
      c = new THREE.Color(tint),
      n = g.attributes.position.count;
    at.push(...g.attributes.position.array);
    normal.push(...g.attributes.normal.array);
    for (let i = 0; i < n; i++) {
      color.push(c.r, c.g, c.b);
      glow.push(shine);
    }
  };
  const one = {
    box: (size, p, tint, shine, turn = 0) =>
      add(new THREE.BoxGeometry(...size), m.makeRotationZ(turn).setPosition(...p), tint, shine),
    /** 从 a 到 b 的一根管子。r2 是另一头的粗细。 */
    rod(a, b, r, tint, shine, sides = 6, r2 = r) {
      const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)),
        far = d.length();
      q.setFromUnitVectors(up, d.normalize());
      add(
        new THREE.CylinderGeometry(r2, r, far, sides),
        m.compose(
          new THREE.Vector3(...a).addScaledVector(d, far / 2),
          q,
          new THREE.Vector3(1, 1, 1),
        ),
        tint,
        shine,
      );
      return one;
    },
    /** 方的桁架：四根主杆，中间打斜撑。 */
    truss(a, b, wide = 0.26, tint = "#8f95ad") {
      const A = new THREE.Vector3(...a),
        d = new THREE.Vector3(...b).sub(A),
        far = d.length(),
        steps = Math.round(far / wide),
        side = Math.abs(d.y) > far * 0.5 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0),
        other = new THREE.Vector3().crossVectors(d, side).normalize(),
        point = (k, s, o) =>
          A.clone()
            .addScaledVector(d, k)
            .addScaledVector(side, (s * wide) / 2)
            .addScaledVector(other, (o * wide) / 2)
            .toArray();
      const corners = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ];
      corners.forEach(([s, o], c) => {
        one.rod(point(0, s, o), point(1, s, o), 0.022, tint, 0, 5);
        const [s2, o2] = corners[(c + 1) % 4];
        for (let i = 0; i < steps; i++)
          one.rod(
            point(i / steps, ...(i % 2 ? [s, o] : [s2, o2])),
            point((i + 1) / steps, ...(i % 2 ? [s2, o2] : [s, o])),
            0.011,
            tint,
            0,
            4,
          );
      });
      return one;
    },
    done() {
      const g = new THREE.BufferGeometry();
      for (const [name, list, size] of [
        ["position", at, 3],
        ["normal", normal, 3],
        ["color", color, 3],
        ["aGlow", glow, 1],
      ])
        g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
      return g;
    },
  };
  return one;
}

const DARKISH = "#2b2944",
  STEEL = "#8f95ad",
  GOLD = "#e8b04a";

const SHAPES = {
  deck() {
    const k = kit();
    k.box([5.4, DECK, 4.4], [0, DECK / 2, -1], "#33304f");
    k.box([1.5, DECK, 1.5], [0, DECK / 2, 1.9], "#33304f"); // 伸到人海里的小台
    for (const y of [0.16, 0.34, 0.52]) {
      for (const s of [-1, 1]) {
        k.box([1.92, 0.035, 0.03], [s * 1.73, y, 1.22], "#ffd27a", 1);
        k.box([0.03, 0.035, 1.42], [s * 0.765, y, 1.92], "#ffd27a", 1);
      }
      k.box([1.5, 0.035, 0.03], [0, y, 2.665], "#ffd27a", 1);
    }
    return k.done();
  },
  towerL: () => tower(-1),
  towerR: () => tower(1),
  roof() {
    const k = kit();
    k.truss([-2.95, 4.62, -0.2], [2.95, 4.62, -0.2], 0.3).truss(
      [-2.95, 4.62, -2.9],
      [2.95, 4.62, -2.9],
      0.3,
    );
    for (const x of [-2.75, 0, 2.75]) k.truss([x, 4.62, -0.35], [x, 4.62, -2.75], 0.2);
    k.box([5.6, 0.03, 0.03], [0, 4.44, -0.03], "#ffd27a", 1);
    return k.done();
  },
  boxL: () => speakers(-1),
  boxR: () => speakers(1),
  lamps() {
    const k = kit();
    for (const [x, y, z] of HEADS) {
      k.box([0.13, 0.1, 0.13], [x, y + 0.1, z], "#1d1c2b");
      k.rod([x, y + 0.06, z], [x, y - 0.12, z + 0.05], 0.075, "#1d1c2b", 0, 12, 0.095);
      k.rod([x, y - 0.12, z + 0.05], [x, y - 0.13, z + 0.053], 0.085, "#ffffff", 1, 12);
    }
    for (const [x, y, z] of FLOOR_HEADS) {
      k.box([0.2, 0.09, 0.18], [x, y - 0.1, z], "#1d1c2b");
      k.rod([x, y - 0.06, z], [x, y + 0.1, z + 0.02], 0.08, "#1d1c2b", 0, 12, 0.1);
      k.rod([x, y + 0.1, z + 0.02], [x, y + 0.112, z + 0.02], 0.09, "#ffffff", 1, 12);
    }
    return k.done();
  },
  drums() {
    const k = kit(),
      drum = ([x, y, z], r, h, tint, lean = 0) => {
        k.rod([x, y, z], [x, y + h, z + lean], r, tint, 2, 28);
        for (const e of [0.03, h - 0.03])
          k.rod(
            [x, y + e - 0.02, z + (lean * e) / h],
            [x, y + e + 0.02, z + (lean * e) / h],
            r * 1.05,
            "#d8dcea",
            2,
            28,
          );
        k.rod([x, y + h, z + lean], [x, y + h + 0.008, z + lean], r * 0.97, "#fff1d8", 0, 28);
      };
    // 底鼓：正对着观众，鼓面上两圈
    k.rod([0, 1.02, -0.95], [0, 1.02, -0.5], 0.4, "#c02b62", 2, 40);
    k.rod([0, 1.02, -0.52], [0, 1.02, -0.47], 0.425, "#e8ecff", 2, 40);
    k.rod([0, 1.02, -0.47], [0, 1.02, -0.462], 0.385, "#ffe9c4", 0, 40);
    k.rod([0, 1.02, -0.462], [0, 1.02, -0.458], 0.2, "#c02b62", 0, 40);
    k.rod([0, 1.02, -0.458], [0, 1.02, -0.455], 0.14, "#ffc24d", 0, 40);
    drum([-0.3, 1.46, -0.7], 0.2, 0.22, "#c02b62", 0.06);
    drum([0.3, 1.46, -0.7], 0.2, 0.22, "#c02b62", 0.06);
    drum([-0.92, 0.95, -0.55], 0.24, 0.24, "#c02b62", 0.03);
    drum([0.92, 0.68, -0.6], 0.29, 0.48, "#c02b62", 0.02);
    for (const [x, y, z, r] of CYMBALS) {
      k.rod([x, DECK, z], [x, y, z], 0.014, STEEL, 0, 6);
      k.rod([x, y, z], [x, y + 0.03, z], r, GOLD, 2, 32, r * 0.25);
    }
    return k.done();
  },
  mic() {
    const k = kit();
    k.rod([0, DECK, 1.9], [0, DECK + 0.03, 1.9], 0.13, "#1d1c2b", 0, 20).rod(
      [0, DECK, 1.9],
      [0, DECK + 0.82, 1.9],
      0.013,
      STEEL,
      0,
      6,
    );
    k.rod([0, DECK + 0.8, 1.9], [0, DECK + 0.93, 1.98], 0.03, "#1d1c2b", 0, 12, 0.045);
    return k.done();
  },
};
const CYMBALS = [
  [-1.25, 1.95, -0.75, 0.33],
  [1.3, 1.85, -0.75, 0.36],
  [0.72, 2.0, -1.0, 0.24],
];
function tower(s) {
  const k = kit();
  k.truss([s * 2.86, 0, -0.2], [s * 2.86, 4.8, -0.2], 0.32).truss(
    [s * 2.86, 0, -2.9],
    [s * 2.86, 4.8, -2.9],
    0.32,
  );
  k.box([0.5, 0.08, 0.5], [s * 2.86, 0.04, -0.2], DARKISH);
  k.box([0.045, 4.2, 0.03], [s * 2.86, 2.4, -0.02], "#ffd27a", 1);
  return k.done();
}
function speakers(s) {
  const k = kit(),
    x = s * 2.28;
  for (let i = 0; i < 4; i++) {
    const y = DECK + 0.24 + i * 0.47;
    k.box([0.68, 0.44, 0.5], [x, y, 0.55], "#1e1d2c");
    for (const [dx, r] of i < 2
      ? [[0, 0.19]]
      : [
          [-0.16, 0.13],
          [0.16, 0.13],
        ]) {
      k.rod([x + dx, y, 0.8], [x + dx, y, 0.815], r, "#5a5f7d", 2, 24);
      k.rod([x + dx, y, 0.81], [x + dx, y, 0.822], r * 0.84, "#12121c", 0, 24, r * 0.3);
    }
  }
  k.box([0.7, 0.03, 0.02], [x, DECK + 2.02, 0.81], "#ffd27a", 1);
  return k.done();
}

/** 大屏的着色器：平时放跟着拍子转的光芒，人画画的时候放那张画。近看有一颗颗灯珠。 */
const WALL_V = `${COMMON} in vec3 position; in vec2 uv; out vec2 vUv; out vec3 vP; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vUv = uv; gl_Position = projectionMatrix * viewMatrix * w; }`;
const WALL_F = `${COMMON} in vec2 vUv; in vec3 vP; out vec4 o; uniform sampler2D uPic; uniform float uShow, uPicK, uNew; uniform vec3 uLedA, uLedB;
void main(){ vec2 q = (vUv - vec2(.5, .42)) * vec2(1.48, 1.), g = vUv * vec2(172., 116.); float r = length(q), a = atan(q.y, q.x), n = floor(uT / .4), ph = fract(uT / .4);
  float ray = smoothstep(-.12, .12, sin(a * 9. + n * .7 + smoothstep(0., .5, ph) * .7)), ring = smoothstep(.1, 0., abs(r - ph * 1.25)) * (1. - ph);
  float bars = step(vUv.y, .06 + .34 * texture(uNoise, vec2(floor(vUv.x * 22.) * .137, n * .31)).g * (1. - ph * .55)) * step(.16, fract(vUv.x * 22.));
  vec3 c = mix(uLedA, uLedB, ray) * (.32 + .3 * (1. - ph)) * smoothstep(.02, .5, r + .12) + (uLedA + uLedB) * ring * .9; c = mix(c, uLedB * 1.4 + .1, bars * .7);
  vec3 pic = pow(texture(uPic, vUv).rgb, vec3(2.2)); c = mix(c, pic * 1.05, uPicK); c *= uShow;
  float dotk = smoothstep(.55, .2, length(fract(g) - .5)), near = smoothstep(6.5, 3., distance(vP, uEye)); c *= mix(1., .55 + .75 * dotk, near * .8);
  c += vec3(.35,.9,.18) * uNew * .6 + .004; o = vec4(fogged(c, vP), 1.); }`;

export function createStage(shared, picture) {
  const group = new THREE.Group(),
    strip = { value: 0 },
    stripC = { value: new THREE.Color("#ffd27a") },
    spot = { value: new THREE.Vector4(0, 1.9, 0.6, 0) },
    parts = {};
  for (const name of Object.keys(DROPS)) {
    if (name === "wall") continue;
    const uNew = { value: 0 },
      mesh = new THREE.Mesh(
        SHAPES[name](),
        new THREE.RawShaderMaterial({
          glslVersion: THREE.GLSL3,
          vertexShader: SOLID_V,
          fragmentShader: SOLID_F,
          uniforms: { ...shared, uNew, uStrip: strip, uStripC: stripC, uSpot: spot, uSpotB: spot },
        }),
      );
    parts[name] = { mesh, uNew };
    group.add(mesh);
  }
  // 大屏分三条，一条一条插进去
  const led = {
      uPic: { value: picture },
      uShow: { value: 0 },
      uPicK: { value: 0 },
      uLedA: { value: new THREE.Color() },
      uLedB: { value: new THREE.Color() },
      uNew: { value: 0 },
    },
    wall = [0, 1, 2].map((i) => {
      const g = new THREE.PlaneGeometry(WALL.w / 3 - 0.02, WALL.h),
        uv = g.attributes.uv;
      for (let n = 0; n < uv.count; n++) uv.setX(n, (uv.getX(n) + i) / 3);
      const mesh = new THREE.Mesh(
        g,
        new THREE.RawShaderMaterial({
          glslVersion: THREE.GLSL3,
          vertexShader: WALL_V,
          fragmentShader: WALL_F,
          uniforms: { ...shared, ...led },
        }),
      );
      mesh.position.set((i - 1) * (WALL.w / 3), WALL.y, WALL.z);
      group.add(mesh);
      return mesh;
    });

  /** 一样东西砸下来：先从高处掉，落地往下一挫，弹回来。给回 [往上多少, 压扁多少]。 */
  const fall = (t, at) => {
    const u = t - at;
    if (u < 0) return [7 * (1 - ease.inQuad(clamp(1 + u / 0.17))), 1];
    const s = 1 - spring(u, { freq: 5, damping: 0.32 });
    return [0, 1 - 0.2 * s * Math.exp(-u * 3)];
  };
  return {
    group,
    led,
    strip,
    stripC,
    spot,
    /** shown 是哪些机位里要藏掉的零件。 */
    draw(t, { hide = [] } = {}) {
      for (const [name, { mesh, uNew }] of Object.entries(parts)) {
        const at = DROPS[name],
          [y, sy] = fall(t, at);
        mesh.visible = t > at - 0.17 && !hide.includes(name);
        const low =
          name === "drums" || name.startsWith("box") || name === "mic"
            ? DECK
            : name === "roof" || name === "lamps"
              ? 4.6
              : 0;
        mesh.scale.set(1 + (1 - sy) * 0.3, sy, 1 + (1 - sy) * 0.3);
        mesh.position.y = y + low * (1 - sy);
        uNew.value = t < at ? 0 : 1.5 * Math.exp(-(t - at) * 9) * (1 - seg(t, DARK - 0.1, DARK));
      }
      wall.forEach((mesh, i) => {
        const at = DROPS.wall + i * 0.06,
          [y, sy] = fall(t, at);
        mesh.visible = t > at - 0.17 && !hide.includes("wall");
        mesh.position.y = WALL.y + y;
        mesh.scale.y = sy;
      });
      led.uNew.value = t < DROPS.wall ? 0 : Math.exp(-(t - DROPS.wall - 0.1) * 9);
    },
  };
}
