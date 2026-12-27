// 三维里的软件窗口。4.3 秒静下来的那一刻，网页界面换成贴着同一张图的它，位置、大小、颜色都对得上，所以看不出来；
// 从这以后它能被声浪推弯、能裂、能漂在夜里，龙能从它的预览里钻出来、绕到它后面去。
//   const win = await createWindow(); scene.add(win.group, win.loose);
//   win.set(t, { at: [x, y, z], turn: [前后, 左右, 歪] })   t 是 eyes 的秒；接着往后的场景继续用同一个 t（8 以后）就接得上
// 贴图是两张截图：eyes-screen 是第 4.3 秒的界面，eyes-pieces 是飞出来的菜单和面板；界面改了要重截。aq.asset 里的名字要直接写出来，编辑器才知道要带上它。
import * as THREE from "three";
import { clamp, lerp, noise, random, spring } from "../motion.js";
import { flow, UNIT } from "./path.js";
import { T } from "./times.js";

const ROAR = T.roar,
  BURST = T.burst;
/** 预览在图里的位置（像素），窗口比屏幕多出来的一圈边。 */
const HOLE = [0, 110, 1080, 1130],
  RIM = 22;
const X = (x) => (x - 540) / UNIT,
  Y = (y) => (960 - y) / UNIT;
/** 预览那个洞，窗口自己的坐标：[左, 下, 右, 上]。 */
export const hole = [X(HOLE[0]), Y(HOLE[3]), X(HOLE[2]), Y(HOLE[1])];

/** 界面上会被吹飞的东西，在图里的 [左, 上, 宽, 高]。 */
const LOOSE = [
  [24, 18, 76, 76],
  [150, 22, 100, 66],
  [272, 22, 100, 66],
  [394, 22, 100, 66],
  [516, 22, 138, 66],
  [676, 22, 100, 66],
  [814, 22, 62, 66],
  [890, 22, 62, 66],
  [278, 1172, 524, 160],
  [54, 1364, 960, 76],
  [54, 1440, 960, 76],
  [54, 1516, 960, 76],
];
/** 飞出来的菜单和面板：在 bits 里的 [左, 上, 宽, 高]，放大几倍，从哪里出来（像素），hang 是先挂在顶栏上让风吹着。 */
const BITS = [
  { of: [0, 0, 330, 612], big: 1.15, from: [330, 104], hang: 0.02, tear: 4.72 },
  { of: [340, 0, 330, 429], big: 1.15, from: [430, 104], hang: 0.07, tear: 4.8, last: true },
  { of: [680, 0, 330, 899], big: 1, from: [560, 104], hang: 0.12, tear: 4.84 },
  { of: [0, 920, 585, 638], big: 1.05, from: [800, 104], hang: 0.17, tear: 4.76 },
  { of: [340, 440, 330, 365], big: 1.1, from: [860, 104], hang: 0.22, tear: 4.88 },
  { of: [600, 920, 470, 347], big: 1.2, from: [180, 760], tear: 4.62 },
  { of: [600, 1280, 456, 185], big: 1.3, from: [900, 820], tear: 4.66 },
  { of: [0, 1570, 700, 332], big: 1.1, from: [540, 1000], tear: 4.82 },
  { of: [720, 1480, 337, 420], big: 1.1, from: [220, 420], tear: 4.86 },
];

/** 窗口被它冲出来时往后一顶，慢慢歪着漂；7.84 挨了一尾巴，转起来。下一场（sea）接着用它，t 从 8 往后数，窗口慢慢停下来。 */
export const windowAt = (t) => {
  const slap = Math.max(0, t - T.slap),
    k = (1 - Math.exp(-slap * 3)) / 3,
    place = flow(t, [
      [T.burst, [0, 0, 0]],
      [5.1, [0, 0.02, -0.3]],
      [5.7, [0, 0.12, -0.25]],
      [8, [0, 0.16, -0.2]],
    ]),
    turn = flow(t, [
      [T.burst, [0, 0, 0]],
      [5.12, [0.1, -0.08, 0.02]],
      [5.8, [0.02, -0.26, 0.07]],
      [6.8, [0, -0.2, 0.09]],
      [8, [0.03, -0.12, 0.06]],
    ]);
  return {
    at: [place[0] + 0.7 * k, place[1] + 0.2 * k, place[2] - 1.2 * k],
    turn: [turn[0] + 0.4 * k, turn[1] - 1.5 * k, turn[2] - 1.5 * k],
  };
};

const WAVE = `uniform float uT;
float ring(vec2 p){ float h = 0.; for (int i = 0; i < 4; i++) { float r = (uT - float(i) * .1) * 4.6; if (r <= 0.) continue; float d = (length(p - vec2(0., .42)) - r) / .2; h += exp(-d * d) * exp(-r * .28); } return h * smoothstep(1.1, .7, uT); }`;
const linear = (hex) => new THREE.Color(hex);

export async function createWindow() {
  const load = async (address) => {
    const map = await new THREE.TextureLoader().loadAsync(address);
    Object.assign(map, { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 });
    return map;
  };
  const [ui, bits] = await Promise.all([
    load(aq.asset("eyes-screen")),
    load(aq.asset("eyes-pieces")),
  ]);
  const group = new THREE.Group(), // 窗口自己
    loose = new THREE.Group(), // 被吹到外面去的，不跟着窗口转
    time = { value: 0 },
    burst = { value: 0 };

  /* ---- 窗口的板：顶栏、聊天、左右两条窄边。一格一格的，声浪过来能弯 ---- */
  const spots = [],
    index = [];
  const sheet = (x0, y0, x1, y1, nx, ny) => {
    const first = spots.length / 3;
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        let x = lerp(x0, x1, i / nx),
          y = lerp(y0, y1, j / ny);
        // 四个角是圆的
        const R = 46,
          cx = clamp(x, -RIM + R, 1080 + RIM - R),
          cy = clamp(y, -RIM + R, 1920 + RIM - R),
          far = Math.hypot(x - cx, y - cy);
        if (x !== cx && y !== cy && far > R)
          [x, y] = [cx + ((x - cx) * R) / far, cy + ((y - cy) * R) / far];
        spots.push(X(x), Y(y), 0);
        if (i < nx && j < ny) {
          const n = first + j * (nx + 1) + i;
          index.push(n, n + nx + 1, n + 1, n + 1, n + nx + 1, n + nx + 2);
        }
      }
  };
  // 话框飞走时，它在底下的影子也要一起没（uAt 里放大了一圈）
  sheet(-RIM, -RIM, 1080 + RIM, HOLE[1], 60, 10);
  sheet(-RIM, HOLE[3], 1080 + RIM, 1920 + RIM, 60, 46);
  sheet(-RIM, HOLE[1], 0, HOLE[3], 2, 50);
  sheet(1080, HOLE[1], 1080 + RIM, HOLE[3], 2, 50);
  const board = new THREE.BufferGeometry();
  board.setAttribute("position", new THREE.Float32BufferAttribute(spots, 3));
  board.setIndex(index);
  const gone = LOOSE.map(() => 0),
    face = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        uMap: { value: ui },
        uT: time,
        uGone: { value: gone },
        uAt: {
          value: LOOSE.map(([x, y, w, h]) =>
            y === 1172
              ? new THREE.Vector4(x - 120, HOLE[3] + 12, x + w + 120, y + h + 110)
              : new THREE.Vector4(x, y, x + w, y + h),
          ),
        },
        uBar: { value: linear("#171717") },
      },
      vertexShader: `${WAVE} varying vec2 vPx; varying float vSlope; varying vec3 vN, vEye;
void main(){ vec3 p = position; vPx = vec2(p.x * ${UNIT}. + 540., 960. - p.y * ${UNIT}.);
  float h = ring(p.xy), e = .02; vec2 g = vec2(ring(p.xy + vec2(e, 0.)) - h, ring(p.xy + vec2(0., e)) - h) / e;
  p.z += h * .26; p.xy += normalize(p.xy - vec2(0., .42)) * h * .05; vSlope = dot(g, normalize(p.xy - vec2(0., .42)));
  vec4 w = modelViewMatrix * vec4(p, 1.); vN = normalize(normalMatrix * vec3(-g * .26, 1.)); vEye = w.xyz; gl_Position = projectionMatrix * w; }`,
      fragmentShader: `uniform sampler2D uMap; uniform vec4 uAt[${LOOSE.length}]; uniform float uGone[${LOOSE.length}]; uniform vec3 uBar; varying vec2 vPx; varying float vSlope; varying vec3 vN, vEye;
void main(){ vec3 base = texture2D(uMap, vec2(vPx.y < 620. ? .985 : .008, 1. - vPx.y / 1920.)).rgb, c;
  if (vPx.x < 0. || vPx.x > 1080. || vPx.y < 0. || vPx.y > 1920.) c = uBar; else c = texture2D(uMap, vec2(vPx.x / 1080., 1. - vPx.y / 1920.)).rgb;
  for (int i = 0; i < ${LOOSE.length}; i++) if (uGone[i] > .5 && all(greaterThan(vPx, uAt[i].xy)) && all(lessThan(vPx, uAt[i].zw))) c = base;
  if (!gl_FrontFacing) c = vec3(.006, .008, .012);
  c *= 1. - .16 * vSlope; c += vec3(.55, .9, .4) * max(-vSlope, 0.) * .012;
  // 边上那一圈细细的亮线：漂在夜里看得清它是一块屏
  vec2 q = abs(vPx - vec2(540., 960.)) - vec2(${540 + RIM - 46}., ${960 + RIM - 46}.); float d = length(max(q, 0.)) - 46.;
  c += vec3(.35, .52, .30) * smoothstep(-7., -2., d);
  gl_FragColor = vec4(c, 1.); }`,
    });
  const plate = new THREE.Mesh(board, face);
  plate.frustumCulled = false;

  /* ---- 预览：里面透着光的一个洞。龙全出来以后它才挡得住后面的东西 ---- */
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(hole[2] - hole[0], hole[3] - hole[1]),
    new THREE.ShaderMaterial({
      uniforms: { uMap: { value: ui }, uB: burst, uT: time },
      vertexShader: `varying vec2 vPx; void main(){ vPx = vec2(uv.x * 1080., ${HOLE[3]}. - uv.y * ${HOLE[3] - HOLE[1]}.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform sampler2D uMap; uniform float uB, uT; varying vec2 vPx;
void main(){ vec3 c = texture2D(uMap, vec2(vPx.x / 1080., 1. - vPx.y / 1920.)).rgb; vec2 q = (vPx - vec2(540., 620.)) / 600.; float r = length(q);
  vec2 m = q * 2.2; for (int i = 0; i < 4; i++) { m += vec2(sin(m.y * 1.7 + uT * .7 + float(i)), cos(m.x * 1.5 - uT * .5)) * .55; }
  float mist = .5 + .5 * sin(m.x + m.y); vec3 deep = vec3(.012, .090, .085) * exp(-r * r * 1.3) + vec3(.005, .010, .040) + mist * mist * vec3(.020, .150, .100) * exp(-r * r * 1.6) + pow(mist, 6.) * vec3(.10, .24, .09) * exp(-r * r * 2.6);
  gl_FragColor = vec4(mix(c, deep, uB), 1.); }`,
    }),
  );
  glass.position.y = (hole[1] + hole[3]) / 2;
  glass.renderOrder = -10;

  /* ---- 预览的玻璃：先裂，再炸。从龙嘴那里往外一圈圈裂开 ---- */
  const roll = random(21),
    from = [540, 640],
    RAYS = 19,
    RINGS = [0, 150, 330, 560, 900],
    angle = Array.from(
      { length: RAYS },
      (_, i) => ((i + (roll() - 0.5) * 0.7) / RAYS) * Math.PI * 2,
    );
  const corner = (ray, ringNo) => {
    const a = angle[ray % RAYS],
      far = RINGS[ringNo] * (1 + 0.36 * Math.sin(ray * 12.9898 + ringNo * 4.1));
    return [
      clamp(from[0] + Math.cos(a) * far, 0, 1080),
      clamp(from[1] + Math.sin(a) * far, HOLE[1], HOLE[3]),
    ];
  };
  const place = [],
    middle = [],
    edge = [],
    seed = [];
  const shard = (a, b, c, rim) => {
    const m = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3],
      s = [roll(), roll(), rim && roll() > 0.35 ? -1 : roll()]; // 第三个是 -1 的留在框上不掉
    [a, b, c].forEach((p, i) => {
      place.push(X(p[0]), Y(p[1]), 0.004);
      middle.push(X(m[0]), Y(m[1]), 0.004);
      edge.push(...[0, 1, 2].map((n) => (n === i ? 1 : 0)));
      seed.push(...s);
    });
  };
  for (let i = 0; i < RAYS; i++)
    for (let j = 0; j < RINGS.length - 1; j++) {
      const [a, b, c, d] = [corner(i, j), corner(i + 1, j), corner(i, j + 1), corner(i + 1, j + 1)];
      if (j) shard(a, c, b, false);
      shard(b, c, d, j === RINGS.length - 2);
    }
  const broken = new THREE.BufferGeometry();
  for (const [name, list] of Object.entries({
    position: place,
    aMiddle: middle,
    aEdge: edge,
    aSeed: seed,
  }))
    broken.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
  const shards = new THREE.Mesh(
    broken,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uT: time },
      vertexShader: `${WAVE} attribute vec3 aMiddle, aEdge, aSeed; varying vec3 vEdge, vN; varying float vFar, vGo, vStay; varying vec2 vPx;
mat3 spin(vec3 a, float r){ a = normalize(a); float s = sin(r), c = cos(r), k = 1. - c; return mat3(k*a.x*a.x+c, k*a.x*a.y+a.z*s, k*a.z*a.x-a.y*s, k*a.x*a.y-a.z*s, k*a.y*a.y+c, k*a.y*a.z+a.x*s, k*a.z*a.x+a.y*s, k*a.y*a.z-a.x*s, k*a.z*a.z+c); }
void main(){ vEdge = aEdge; vPx = vec2(position.x * ${UNIT}. + 540., 960. - position.y * ${UNIT}.); vec2 out2 = aMiddle.xy - vec2(0., .53); vFar = length(position.xy - vec2(0., .53));
  float go = aSeed.z < 0. ? 0. : max(0., uT - ${(BURST - ROAR).toFixed(2)} - aSeed.z * .03); vGo = go; vStay = step(aSeed.z, -.5); float k = (1. - exp(-go * 2.2)) / 2.2;
  mat3 m = spin(aSeed - .5, (1. - exp(-go * 1.3)) * (4. + 9. * aSeed.x)); vN = normalMatrix * (m * vec3(0., 0., 1.));
  vec3 p = aMiddle + m * (position - aMiddle) * (1. - .25 * step(.001, go));
  p += vec3(normalize(out2 + .001) * (1.6 + 3.6 * aSeed.y), 2.5 + 8. * aSeed.x) * k; p.y -= .16 * go * go; p.z += ring(position.xy) * .24 * step(go, 0.);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
      fragmentShader: `uniform float uT; varying vec3 vEdge, vN; varying float vFar, vGo, vStay; varying vec2 vPx;
void main(){ float near = min(vEdge.x, min(vEdge.y, vEdge.z)), w = fwidth(near), line = 1. - smoothstep(w * .6, w * 2., near);
  float grown = smoothstep(vFar - .05, vFar, (uT - .14) * 3.4), flat_ = step(vGo, 0.);
  float facing = pow(abs(normalize(vN).z), 6.);
  float a = flat_ * line * grown * .95 + (1. - flat_) * (.26 + line * .7) * (1. - smoothstep(.35, 1.3, vGo));
  float left = vStay * step(0.40, uT); a = mix(a, .35 + line * .5, left);
  vec3 c = mix(vec3(.02, .09, .08) + vec3(.55, .85, .7) * facing * .5, vec3(1.0, 1.35, .85), line);
  gl_FragColor = vec4(c, a); }`,
    }),
  );
  shards.frustumCulled = false;
  shards.renderOrder = 5;

  /* ---- 飞出来的界面：顶栏上的字、话框、步骤、菜单、面板 ---- */
  const flat = new THREE.PlaneGeometry(1, 1, 10, 10);
  const card = (map, size, [x, y, w, h], uniforms) => {
    const one = new THREE.Mesh(
      flat,
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: {
          uMap: { value: map },
          uAt: {
            value: new THREE.Vector4(x / size[0], 1 - (y + h) / size[1], w / size[0], h / size[1]),
          },
          uBend: { value: 0 },
          uEdge: { value: new THREE.Vector2(3 / w, 3 / h) },
          ...uniforms,
        },
        vertexShader: `uniform float uBend; varying vec2 vUv; varying vec3 vN;
void main(){ vUv = uv; vec3 p = position; float d = .5 - p.y; p.z += uBend * d * d; vN = normalize(normalMatrix * vec3(0., 2. * uBend * d, 1.)); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
        fragmentShader: `uniform sampler2D uMap; uniform vec4 uAt; uniform vec2 uEdge; varying vec2 vUv; varying vec3 vN;
void main(){ vec2 uv = gl_FrontFacing ? vUv : vec2(1. - vUv.x, vUv.y); vec3 n = normalize(gl_FrontFacing ? vN : -vN), c = texture2D(uMap, uAt.xy + uv * uAt.zw).rgb;
  c *= gl_FrontFacing ? .72 + .55 * max(0., dot(n, normalize(vec3(-.25, .5, .85)))) : .5; vec2 e = min(uv, 1. - uv); c += vec3(.16, .23, .14) * (1. - step(uEdge.x, e.x) * step(uEdge.y, e.y));
  gl_FragColor = vec4(c, 1.); }`,
      }),
    );
    one.frustumCulled = false;
    loose.add(one);
    return one;
  };
  const chips = LOOSE.map((of) => card(ui, [1080, 1920], of)),
    panels = BITS.map(({ of }) => card(bits, [1080, 1920], of));
  const dice = random(5),
    luck = [...LOOSE, ...BITS].map(() => [dice(), dice(), dice(), dice(), dice(), dice()]);

  /* ---- 夜里的灰尘：一点点亮的，近的大，远的小 ---- */
  const DUST = 1100,
    specks = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST; i++)
    specks.set([(dice() - 0.5) * 22, (dice() - 0.5) * 26, dice() * 26 - 17], i * 3);
  const dust = new THREE.Points(
    new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(specks, 3)),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uT: time,
        uShow: { value: 0 },
        uBig: { value: globalThis.aq?.view?.pixelRatio ?? 1 },
      },
      vertexShader: `uniform float uT, uBig; varying float vA; void main(){ vec3 p = position; float n = position.x * 3.1 + position.y; p += .25 * vec3(sin(uT * .5 + n), cos(uT * .4 + n * 1.7), sin(uT * .3 + n * 2.3)); vec4 w = modelViewMatrix * vec4(p, 1.); float s = 34. / -w.z * (.5 + fract(n * 3.3)); vA = clamp(s * .5, .05, 1.) * (.4 + .6 * fract(n * 7.7)) * smoothstep(.4, 1.6, -w.z); gl_PointSize = clamp(s, 2., 26.) * uBig; gl_Position = projectionMatrix * w; }`,
      fragmentShader: `uniform float uShow; varying float vA; void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = pow(max(0., 1. - d), 2.) * vA * uShow; gl_FragColor = vec4(vec3(.72, .95, .62) * 1.1, a); }`,
    }),
  );
  dust.frustumCulled = false;
  loose.add(dust);
  group.add(glass, plate, shards);

  const turnTo = new THREE.Euler();
  /** 吹飞：从 p 起，速度 v，转得多快 w。空气里慢慢停下来，然后漂着。 */
  const fly = (mesh, u, p, v, w, start, luckNow) => {
    const k = (1 - Math.exp(-u * 2.6)) / 2.6;
    mesh.position.set(
      p[0] + v[0] * k + 0.12 * noise(u * 0.4, 31 + luckNow * 50),
      p[1] + v[1] * k - 0.05 * u * u,
      p[2] + v[2] * k,
    );
    turnTo.set(
      start + w[0] * k + 0.25 * u * (luckNow - 0.5),
      w[1] * k + 0.3 * u * (0.5 - luckNow),
      w[2] * k,
    );
    mesh.quaternion.setFromEuler(turnTo);
  };
  return {
    group,
    loose,
    /** 最后飘下来的那一张菜单。 */
    last: panels[BITS.findIndex((b) => b.last)],
    set(t, { at = [0, 0, 0], turn = [0, 0, 0] } = {}) {
      const u = t - ROAR;
      time.value = u;
      burst.value = clamp((t - BURST) / 0.12);
      group.position.set(...at);
      group.rotation.set(turn[0], turn[1], turn[2]);
      group.updateMatrixWorld(true);
      shards.visible = u > 0.1;
      dust.material.uniforms.uShow.value = clamp((t - 4.9) / 0.5);
      LOOSE.forEach(([x, y, w, h], i) => {
        const [a, b, c, d, e] = luck[i],
          px = X(x + w / 2),
          py = Y(y + h / 2),
          go = ROAR + 0.1 + Math.hypot(px, py - 0.42) / 4.6 + a * 0.1,
          one = chips[i];
        gone[i] = t >= go ? 1 : 0;
        one.visible = t >= go;
        if (!one.visible) return;
        one.scale.set(w / UNIT, h / UNIT, 1);
        const out = Math.hypot(px, py - 0.42) || 1;
        fly(
          one,
          t - go,
          [px, py, 0.05],
          [(px / out) * (2 + 5 * b) + (c - 0.5) * 2, ((py - 0.42) / out) * (2 + 4 * b), 3 + 7 * c],
          [(d - 0.5) * 16, (e - 0.5) * 16, (a - 0.5) * 9],
          0,
          d,
        );
      });
      BITS.forEach((bit, i) => {
        if (bit.last && t > 6.2) {
          // 早吹没影了；龙尾巴一扫又把它带回来，翻着个儿慢慢往下飘（8 秒以后归下一场）
          const one = panels[i],
            [, , w, h] = bit.of;
          one.visible = t > 7.66;
          one.scale.set((w * 0.9) / UNIT, (h * 0.9) / UNIT, 0.6);
          one.position.set(
            ...flow(t, [
              [7.66, [-2.6, 0.1, 0.8]],
              [7.84, [-1.3, 0.95, 0.9]],
              [8.05, [-0.52, 1.3, 0.8]],
              [8.6, [-0.1, 1.2, 0.8]],
              [9.2, [-0.5, 0.75, 0.9]],
              [9.8, [-0.05, 0.2, 1]],
              [10.6, [-0.5, -0.7, 1.1]],
              [11.4, [-0.1, -2.2, 1.2]],
            ]),
          );
          one.rotation.set(
            ...flow(t, [
              [7.66, [2.5, -2, 1.6]],
              [8.05, [-0.35, -0.3, 0.34]],
              [8.6, [-0.5, 0.35, -0.2]],
              [9.2, [-0.35, -0.4, 0.28]],
              [9.8, [-0.5, 0.4, -0.22]],
              [10.6, [-0.4, -0.4, 0.25]],
              [11.4, [-0.5, 0.3, -0.2]],
            ]),
          );
          one.material.uniforms.uBend.value = 0.25 * Math.sin(t * 5);
          return;
        }
        const [a, b, c, d, e] = luck[LOOSE.length + i],
          one = panels[i],
          [, , w, h] = bit.of,
          W = (w * bit.big) / UNIT,
          H = (h * bit.big) / UNIT,
          open = bit.hang === undefined ? bit.tear : ROAR + 0.06 + bit.hang;
        one.visible = t >= open;
        if (!one.visible) return;
        one.scale.set(W, H, W);
        const px = X(bit.from[0]),
          py = Y(bit.from[1]);
        // 挂在顶栏上，被风掀起来，抖
        const lift = (when) =>
          1.25 * spring(when - open, { freq: 2.6, damping: 0.42 }) +
          0.22 * Math.sin((when - open) * 38 + i);
        const hangAt = (when) => {
          const tilt = -lift(when);
          return [px, py - (Math.cos(tilt) * H) / 2, 0.06 - (Math.sin(tilt) * H) / 2];
        };
        one.material.uniforms.uBend.value =
          0.5 * Math.sin((t - open) * 30) * Math.exp(-(t - open) * 1.6) +
          0.12 * Math.sin(t * 2 + i);
        if (t < bit.tear) {
          const k = clamp((t - open) / 0.07);
          one.scale.y = H * k;
          one.position.set(...hangAt(t));
          one.rotation.set(-lift(t), 0, 0);
          return;
        }
        const start = bit.hang === undefined ? [px, py - H / 2, 0.02] : hangAt(bit.tear),
          v = bit.last
            ? [-1.5, 3.6, 3.2]
            : [(px > 0 ? 1 : -1) * (1.5 + 4 * a) + (b - 0.5) * 3, (b - 0.35) * 8, 3 + 9 * c];
        fly(
          one,
          t - bit.tear,
          start,
          v,
          bit.last ? [3, -1.5, 1.2] : [(d - 0.5) * 9, (e - 0.5) * 9, (a - 0.5) * 6],
          bit.hang === undefined ? 0 : -lift(bit.tear),
          d,
        );
      });
      glass.material.depthWrite = t > 5.7; // 尾巴都出来了，预览就是一块实实在在的屏
      return group.matrixWorld.clone().invert();
    },
  };
}
