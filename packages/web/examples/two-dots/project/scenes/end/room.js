// 第二段的那个晚上：山坡上，脚边一盏纸灯笼，坡下是一整座城虚成的光斑。人坐着，小龙盘在旁边打呼噜。
// 地、天、光斑、影子都在一块着色器里；灯笼、鼻涕泡、浮着的光点、有光影的“人”各是一个小零件。
import * as THREE from "three";
import { paintRen, shape } from "../../code/ren.js";
import { random } from "../../code/motion.js";
import { FULL } from "./studio.js";

/** 龙身子当成一串球来挡光，最多这么多个。 */
export const BALLS = 34;

const ROOM = `in vec2 vUv; out vec4 o; uniform mat4 uUnproject; uniform vec3 uEye, uLamp; uniform float uT, uLit, uShow; uniform vec4 uBalls[${BALLS}];
#define C(r,g,b) pow(vec3(r,g,b)/255., vec3(2.2))
float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h1(i), h1(i+vec2(1,0)), f.x), mix(h1(i+vec2(0,1)), h1(i+vec2(1,1)), f.x), f.y); }
// 虚掉的灯：一格一个圆片，边上比中间亮一点，像镜头里的光斑
vec3 bokeh(vec2 p, float size, float seed, float keep){ vec3 sum = vec3(0.); vec2 g = p / size, i = floor(g);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec2 c = i + vec2(x, y); float r = h1(c + seed); if (r > keep) continue;
    vec2 at = c + .5 + (vec2(h1(c + seed + 3.), h1(c + seed + 7.)) - .5) * .9; float R = .30 + .30 * h1(c + seed + 5.), d = length(g - at) / R;
    float a = smoothstep(1., .9, d) * (.55 + .45 * smoothstep(.3, .95, d)); float hue = h1(c + seed + 11.);
    vec3 k = hue < .58 ? C(255.,178.,84.) : hue < .74 ? C(255.,120.,96.) : hue < .88 ? C(120.,150.,255.) : C(170.,235.,150.);
    sum += k * a * (.35 + .65 * h1(c + seed + 13.)) * (.86 + .14 * sin(uT * (1. + 2. * r) + r * 90.)); }
  return sum; }
void main(){
  vec4 f = uUnproject * vec4(vUv * 2. - 1., 1., 1.); vec3 dir = normalize(f.xyz / f.w - uEye);
  float e = dir.y, az = atan(dir.x, -dir.z);
  // 天：下面是城映出来的暖紫，上面是深蓝
  vec3 sky = mix(C(62.,42.,90.), C(32.,27.,80.), smoothstep(-.05, .1, e)); sky = mix(sky, C(12.,15.,46.), smoothstep(.06, .34, e));
  sky += C(255.,150.,90.) * .10 * exp(-pow((e + .02) * 13., 2.));
  float band = exp(-pow((e + .035) * 15., 2.)), far = exp(-pow((e + .005) * 40., 2.));
  vec3 c = sky + bokeh(vec2(az, e * 1.02), .062, 1., .62) * band * .42 + bokeh(vec2(az + 3., e), .032, 9., .7) * far * .5 + bokeh(vec2(az + 7., e), .1, 21., .3) * band * .2;
  // 星星
  vec2 sg = vec2(az, e) * 46., si = floor(sg); float sr = h1(si + 5.); if (sr > .8) c += vec3(.8,.86,1.) * smoothstep(.09, .02, length(fract(sg) - .5 - (vec2(h1(si), h1(si + 2.)) - .5) * .7)) * (sr - .78) * 3.2 * smoothstep(.06, .2, e) * (.7 + .3 * sin(uT * 2. + sr * 400.));
  // 山坡：近处看得见地，远的那条边虚着，融进光斑里
  if (dir.y < 0.) { float s = -uEye.y / dir.y; vec3 p = uEye + dir * s; float edge = smoothstep(-4.4 + .5 * sin(p.x * .8), -2.3, p.z);
    if (edge > 0.) { float n = ns(p.xz * 5.) * .5 + ns(p.xz * vec2(23., 15.)) * .3 + ns(p.xz * vec2(70., 34.)) * .2;
      vec3 alb = mix(C(74.,58.,58.), C(150.,112.,84.), n);
      vec3 L = uLamp - p; float d2 = dot(L, L), nl = L.y / sqrt(d2), dark = 1., ao = 1.;
      for (int i = 0; i < ${BALLS}; i++) { vec4 b = uBalls[i]; if (b.w <= 0.) continue; vec3 m = b.xyz - p; float along = clamp(dot(m, L) / d2, 0., 1.), gap = length(m - L * along);
        float soft = .1 + .5 * along * .4; dark *= mix(smoothstep(b.w * .2, b.w * 1.6 + soft, gap), 1., step(along, .001) * .6); float r2 = dot(m, m); ao *= 1. - .5 * clamp(b.w * b.w / r2, 0., 1.); }
      vec3 g = alb * (C(255.,150.,66.) * uLit * 4.6 * nl / (.35 + d2) * mix(.12, 1., dark) + C(70.,66.,140.) * .32) * ao;
      g = mix(g, sky * .5, smoothstep(-1.4, -4., p.z) * .7); c = mix(c, g, edge); } }
  vec3 toLamp = uLamp - uEye; float halo = length(cross(dir, toLamp)); c += C(255.,146.,62.) * uLit * (.24 * exp(-halo * 2.6) + .04 * exp(-halo * .8));   // 灯笼周围的空气也亮着
  o = vec4(c * uShow, 1.); }`;

export function createRoom(tri) {
  const group = new THREE.Group();
  const u = {
    uUnproject: { value: new THREE.Matrix4() },
    uEye: { value: new THREE.Vector3() },
    uLamp: { value: new THREE.Vector3() },
    uT: { value: 0 },
    uLit: { value: 1 },
    uShow: { value: 1 },
    uBalls: { value: Array.from({ length: BALLS }, () => new THREE.Vector4()) },
  };
  const sheet = new THREE.Mesh(
    tri,
    new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULL,
      fragmentShader: ROOM,
      uniforms: u,
      depthTest: false,
      depthWrite: false,
    }),
  );
  sheet.frustumCulled = false;
  sheet.renderOrder = -10;
  group.add(sheet);

  /* 灯笼：一个扁一点的纸球，竹骨一圈圈，上下两个黑盖 */
  const lamp = new THREE.Group(),
    lit = { uLit: u.uLit };
  const paper = new THREE.Mesh(
    new THREE.SphereGeometry(0.4, 48, 32),
    new THREE.ShaderMaterial({
      uniforms: lit,
      vertexShader: `varying vec3 vN, vP; varying float vY; void main(){ vY = position.y / .4; vN = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `varying vec3 vN, vP; varying float vY; uniform float uLit; void main(){ float f = max(dot(normalize(vN), normalize(-vP)), 0.); float rib = smoothstep(.0, .16, abs(fract(vY * 5.5) - .5));
        vec3 c = mix(vec3(.70,.10,.015), vec3(1.25,.50,.10), pow(f, 1.4)) * (.6 + .4 * rib); c += vec3(1.5,1.02,.46) * pow(f, 5.) * exp(-pow(vY + .1, 2.) * 6.); gl_FragColor = vec4(mix(vec3(.02,.013,.02), c, uLit), 1.); }`,
    }),
  );
  paper.scale.set(1, 0.88, 1);
  const wood = new THREE.ShaderMaterial({
    uniforms: lit,
    vertexShader: `varying vec3 vN; void main(){ vN = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec3 vN; uniform float uLit; void main(){ gl_FragColor = vec4(vec3(.05,.022,.016) * (1. + uLit * 2. * max(0., -vN.y + .3)), 1.); }`,
  });
  for (const y of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 32), wood);
    cap.position.y = y * 0.34;
    lamp.add(cap);
  }
  const grip = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.014, 8, 40, Math.PI), wood);
  grip.position.y = 0.36;
  lamp.add(paper, grip);
  // 挑着它的竹竿：从左边地上弯过来，一根细绳吊着；底下一小撮穗子
  const bend = new THREE.CatmullRomCurve3(
    [
      [-0.75, -2.6, -0.3],
      [-0.72, -1, -0.3],
      [-0.6, 0.55, -0.2],
      [-0.32, 1.02, -0.1],
      [0, 0.98, 0],
    ].map((p) => new THREE.Vector3(...p)),
  );
  lamp.add(new THREE.Mesh(new THREE.TubeGeometry(bend, 40, 0.026, 8), wood));
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.46, 6), wood),
    tuft = new THREE.Mesh(
      new THREE.ConeGeometry(0.05, 0.3, 12),
      new THREE.MeshBasicMaterial({ color: "#7a1c10" }),
    );
  cord.position.y = 0.76;
  tuft.position.y = -0.52;
  lamp.add(cord, tuft);
  group.add(lamp);

  /* 鼻涕泡 */
  const bubble = new THREE.Mesh(
    new THREE.SphereGeometry(1, 40, 28),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec3 vN, vP; void main(){ vN = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `varying vec3 vN, vP; void main(){ vec3 n = normalize(vN), v = normalize(-vP); float f = 1. - max(dot(n, v), 0.), rim = pow(f, 2.2); vec3 h = normalize(normalize(vec3(-.6, .55, .7)) + v), h2 = normalize(normalize(vec3(.5, -.5, .6)) + v);
        float s = smoothstep(.965, .985, dot(n, h)) + .4 * smoothstep(.98, .99, dot(n, h2)); vec3 c = mix(vec3(.55,.85,.95), vec3(1.,.75,.6), n.y * .5 + .5); float a = .20 + .8 * rim + s; gl_FragColor = vec4(c * (.2 + .95 * rim) + vec3(1.,.95,.85) * s, min(a, 1.)); }`,
    }),
  );
  bubble.renderOrder = 8;
  const drops = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 10, 8),
    new THREE.MeshBasicMaterial({ color: "#cfeef2" }),
    9,
  );
  drops.frustumCulled = false;
  const snot = new THREE.Group(); // 拖龙的时候跟着龙走
  snot.add(bubble, drops);
  group.add(snot);

  /* 浮着的光点：近的大而虚，远的小 */
  const COUNT = 54,
    r = random(8),
    seeds = Array.from({ length: COUNT }, () => [r(), r(), r(), r()]),
    dust = new THREE.Points(
      new THREE.BufferGeometry()
        .setAttribute("position", new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3))
        .setAttribute("aLook", new THREE.BufferAttribute(new Float32Array(COUNT * 2), 2)),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { ...lit, uK: { value: 1 } },
        vertexShader: `attribute vec2 aLook; varying float vA; uniform float uK; void main(){ vA = aLook.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_PointSize = aLook.x * uK; }`,
        fragmentShader: `varying float vA; uniform float uLit; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(1.,.62,.26) * smoothstep(1., .55, d) * (.6 + .4 * smoothstep(.4, .9, d)) * vA * uLit, 1.); }`,
      }),
    );
  dust.frustumCulled = false;
  dust.renderOrder = 9;
  dust.material.uniforms.uK.value = globalThis.aq?.view?.pixelRatio ?? 1;
  group.add(dust);

  const m = new THREE.Matrix4();
  return {
    group,
    snot,
    lamp,
    /** balls 是挡光的一串球 [x, y, z, 半径]；light 是灯多亮；bubble 是 { at, r }，pop 是泡泡破了多久。 */
    set({ t, camera, balls, light = 1, show = 1, lampAt, bubble: b, pop = -1, popAt }) {
      camera.updateMatrixWorld();
      u.uUnproject.value.copy(camera.projectionMatrix).multiply(camera.matrixWorldInverse).invert();
      u.uEye.value.copy(camera.position);
      u.uLamp.value.set(...lampAt);
      lamp.position.set(...lampAt);
      u.uT.value = t;
      u.uLit.value = light;
      u.uShow.value = show;
      u.uBalls.value.forEach((v, i) => v.set(...(balls[i] ?? [0, 0, 0, 0])));
      bubble.visible = Boolean(b && b.r > 0.004);
      if (bubble.visible) {
        bubble.position.copy(b.at);
        bubble.scale.set(
          b.r * (1 + 0.05 * Math.sin(t * 9)),
          b.r * (1 - 0.05 * Math.sin(t * 9)),
          b.r,
        );
      }
      drops.visible = pop >= 0 && pop < 0.4;
      if (drops.visible)
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * 6.283 + 0.4,
            v = 1 + 0.5 * ((i * 5) % 3),
            s = 0.026 * (1 - pop / 0.4) * (0.6 + 0.4 * ((i * 7) % 4));
          m.makeScale(s, s, s).setPosition(
            popAt.x + Math.cos(a) * v * pop,
            popAt.y + Math.sin(a) * v * pop - 3.4 * pop * pop,
            popAt.z + 0.1,
          );
          drops.setMatrixAt(i, m);
        }
      drops.instanceMatrix.needsUpdate = true;
      const P = dust.geometry.attributes.position,
        A = dust.geometry.attributes.aLook;
      seeds.forEach(([a, c, d, e], i) => {
        const near = i < 9,
          y = ((c * 4.6 + t * (0.08 + 0.12 * d)) % 4.6) - 0.1;
        P.setXYZ(
          i,
          (a - 0.5) * (near ? 3 : 6) + 0.25 * Math.sin(t * 0.7 + e * 20),
          y,
          near ? 3.4 + 3 * d : -2.5 + 4.5 * d,
        );
        A.setXY(
          i,
          near ? 26 + 46 * e : 5 + 10 * e,
          (near ? 0.16 : 0.75) *
            (0.5 + 0.5 * Math.sin(t * (1 + 2 * e) + a * 30)) *
            Math.min(1, y * 3 + 0.2) *
            Math.min(1, 4.5 - y),
        );
      });
      P.needsUpdate = A.needsUpdate = true;
    },
  };
}

/** 有光影的“人”：code/ren.js 画出形状，再按边上的厚薄算出圆鼓鼓的光。light 是朝灯的方向（屏幕上）。 */
export function createActor() {
  const SIZE = 1024,
    canvas = Object.assign(document.createElement("canvas"), { width: SIZE, height: SIZE }),
    ctx = canvas.getContext("2d"),
    map = new THREE.CanvasTexture(canvas),
    u = {
      uMap: { value: map },
      uLight: { value: new THREE.Vector3(-0.6, 0, 0.6) },
      uLit: { value: 1 },
      uBounce: { value: 1 },
    };
  Object.assign(map, {
    premultiplyAlpha: true,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    anisotropy: 4,
  });
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: u,
      transparent: true,
      premultipliedAlpha: true,
      vertexShader: `out vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `in vec2 vUv; out vec4 o; uniform sampler2D uMap; uniform vec3 uLight; uniform float uLit, uBounce;
      float hgt(vec2 p){ return textureLod(uMap, p, 3.4).a * .25 + textureLod(uMap, p, 5.).a * .5 + textureLod(uMap, p, 6.).a * .8; }
      void main(){ vec4 c = texture(uMap, vUv); if (c.a < .02) discard; vec3 alb = pow(c.rgb / c.a, vec3(2.2)); float e = 14. / 1024.;
        vec2 g = vec2(hgt(vUv + vec2(e, 0.)) - hgt(vUv - vec2(e, 0.)), hgt(vUv + vec2(0., e)) - hgt(vUv - vec2(0., e))) * 1.7;
        vec3 n = normalize(vec3(-g, .55)), L = normalize(uLight); float l = clamp(dot(n, L) * .6 + .4, 0., 1.), edge = 1. - n.z;
        vec3 shade = mix(vec3(.16, .10, .24), vec3(.13, .12, .34), n.y * .5 + .5);                    // 背光的一面是夜的紫
        vec3 warm = mix(vec3(.55, .20, .09), vec3(.84, .60, .36), smoothstep(.2, .85, l)) * smoothstep(.0, .8, l);
        vec3 k = alb * (shade + warm * uLit);
        k += alb * vec3(1., .66, .32) * pow(edge, 1.6) * smoothstep(.1, .8, dot(normalize(n.xy + 1e-4), normalize(L.xy))) * .55 * uLit;     // 灯那边的亮边
        k += alb * vec3(.06, .34, .18) * pow(edge, 1.4) * smoothstep(.2, .9, dot(normalize(n.xy + 1e-4), vec2(.9, -.4))) * uBounce * uLit; // 龙身上反过来的一点绿
        o = vec4(k * c.a, c.a); }`,
    }),
  );
  mesh.renderOrder = 6;
  return {
    mesh,
    u,
    /** at 是脚下那一点，h 是“人”字多高，转向镜头。 */
    set({ at, h, camera, light, lit = 1, ...look }) {
      ctx.clearRect(0, 0, SIZE, SIZE);
      paintRen(ctx, { x: SIZE / 2, y: SIZE * 0.8, h: SIZE * 0.62, ...look });
      // 眼睛里一点灯笼的光
      const { head } = shape(look.pose),
        k = (SIZE * 0.62) / 949,
        [ux, uy] = head.up,
        [a, b] = look.look;
      ctx.fillStyle = "#fff";
      if (look.blink < 0.3)
        for (const side of [-1, 1]) {
          const w = side * 37 + a * 24 - 7,
            v = 92 - b * 34 - 12;
          ctx.beginPath();
          ctx.arc(
            SIZE / 2 + (head.top[0] + uy * w - ux * v) * k,
            SIZE * 0.8 - (head.top[1] - ux * w - uy * v) * k,
            6.5 * k,
            0,
            7,
          );
          ctx.fill();
        }
      map.needsUpdate = true;
      const s = h / 0.62;
      mesh.quaternion.copy(camera.quaternion);
      mesh.scale.setScalar(s);
      mesh.position
        .set(0, 0.3 * s, 0)
        .applyQuaternion(camera.quaternion)
        .add(new THREE.Vector3(...at));
      u.uLight.value.set(...light);
      u.uLit.value = lit;
    },
  };
}
