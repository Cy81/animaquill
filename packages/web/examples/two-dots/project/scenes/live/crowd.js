// 看得见脸的那些龙：同一条龙另外画三个姿势（engine.js 的 double），贴在一张张立在空中的片子上，各染一个颜色。
// 再来九条、漩涡里近处的几十条、最后叠成山的那一堆、迟到的那一条，都是它们。
import * as THREE from "three";
import { clamp, ease, lerp, random, seg, spring } from "../../code/motion.js";
import { axis } from "./swarm.js";
import { LATE, NINE, STOP, SWARM } from "./times.js";

// 0 是不染（本来的青玉色）
const TINTS = [
  0xff5a4d, 0xffb52e, 0x3fa4ff, 0, 0xff7fb8, 0xffd23a, 0, 0xff8a3a, 0x8f7bff, 0, 0xffb52e, 0,
  0xff5a4d, 0, 0x3fa4ff,
];
/** 再来九条：各停在哪（世界坐标）、多大。 */
const NINE_AT = [
  [-2.5, 2.6, -3.5, 4.6],
  [2.3, 3.2, -6, 5],
  [-3.0, 0.2, -5, 4.8],
  [3.0, 1.2, -7, 5.2],
  [-2.3, -2.4, -2.5, 4.4],
  [2.2, -2.3, -3.5, 4.6],
  [-0.4, 4.6, -9, 6],
  [-5.4, 1.9, -13, 7],
  [5.4, 5.2, -14, 7],
];
/** 贴着镜头游过去的：[过了几秒开始, 从 x、y, 到 x、y, 歪几度]。都走边上，不挡中间的人和龙。 */
const SWOOPS = [
  [0.04, -6, 3.4, 4.5, 6.2, 0.26],
  [0.36, 6.5, -2.2, -5, -4.4, 0.2],
  [0.7, -6.5, 5.4, 6, 4.2, -0.12],
  [1.02, 6.5, 4, -6, 6, -0.16],
  [1.1, -6.5, -3.4, 6, -3, 0.04],
];
const WHIRL = 62; // 漩涡里近处有多少条
/** 山：从上往下一层比一层多。[层, 这一层的第几个, 这一层几个, 前面 0 还是后面 1] */
const HEAP = [
  ...[2, 3, 4, 5, 5, 6, 6].flatMap((n, row) => Array.from({ length: n }, (_, i) => [row, i, n, 0])),
  ...[2, 4, 6, 7, 8].flatMap((n, row) => Array.from({ length: n }, (_, i) => [row + 1, i, n, 1])),
];

/** stances 是三个姿势的图，engine.js 里的。 */
export function createCrowd(stances) {
  const group = new THREE.Group(),
    plane = new THREE.PlaneGeometry(2, 1),
    r = random(31),
    one = (n, rnd = { a: r(), b: r(), c: r(), d: r() }) => {
      const color = TINTS[n % TINTS.length],
        uniforms = {
          uFrom: { value: stances[n % 3] },
          uColor: { value: new THREE.Color(color) },
          uOwn: { value: color ? 0 : 1 },
          uFade: { value: 0 },
          uAir: { value: 0 },
        },
        mesh = new THREE.Mesh(
          plane,
          new THREE.ShaderMaterial({
            side: THREE.DoubleSide,
            transparent: true,
            premultipliedAlpha: true,
            uniforms,
            vertexShader: `varying vec2 v; void main(){ v = vec2(uv.x, clamp(uv.y, .004, .996)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
            // 只染身子，眼白和牙不染；远的往空气的颜色里化一点
            fragmentShader: `uniform sampler2D uFrom; uniform vec3 uColor; uniform float uOwn, uFade, uAir; varying vec2 v;
void main(){ vec4 h = texture2D(uFrom, v); if (h.a < .3) discard; vec3 k = h.rgb / h.a; float l = dot(k, vec3(.3,.59,.11)), w = smoothstep(.5, .72, min(k.r, min(k.g, k.b)));
  vec3 c = mix(uColor * .10, uColor, smoothstep(.0, .34, l)) + smoothstep(.35, .95, l) * .35; c = mix(mix(c, k, w), k, uOwn); gl_FragColor = vec4(mix(mix(c, vec3(.16, .07, .28), uFade), vec3(.62, .3, .36), uAir) * h.a, h.a); }`,
          }),
        );
      group.add(mesh);
      return { mesh, uniforms, rnd };
    },
    cards = Array.from({ length: Math.max(WHIRL, HEAP.length) }, (_, n) => one(n)),
    swoops = SWOOPS.map((_, n) => one([12, 3, 1, 2, 9][n])),
    late = one(8),
    whirl = cards.slice(0, WHIRL).map((card, n) => one(n, card.rnd)); // 漩涡里的和叠成山的各用各的，免得刹车时一条龙突然换地方
  /** 贴一张：在哪、多宽、在画面里歪几度（弧度）、往左还是往右。 */
  const put = (card, camera, x, y, z, wide, angle, mirror = 1, squash = 0) => {
    card.mesh.visible = true;
    card.mesh.position.set(x, y, z);
    card.mesh.quaternion.copy(camera.quaternion);
    card.mesh.rotateZ(angle);
    card.mesh.scale.set((wide / 2) * mirror * (1 + squash), (wide / 2) * (1 - squash), 1);
  };

  return {
    group,
    /** 这一刻三个姿势各是什么：给 main.js 去画。没有替身要画就是空的。 */
    poses(t) {
      if (t < NINE) return [];
      if (t < STOP)
        return [0, 1, 2].map((row) => {
          const s = t * 1.1 + row * 2.1;
          return {
            spine: (u) => [
              -0.6 - u * 6,
              1.25 * Math.min(1, u * 3.4) * Math.sin(u * 9.5 - s * 3.6),
              Math.cos(u * 8 - s * 2) * 1.1 * u - 0.4 * u,
            ],
            head: { at: [-0.2, 0.15, 0], look: [5, 0.5, 7] },
            jaw: 0.2 + 0.25 * row,
            eyes: { left: 1, right: 1, mood: ["happy", "wide", "plain"][row] },
            t: s,
          };
        });
      // 山里的三种：眼冒金星的、压得翻白眼吐舌头的、压扁了还在笑的。身子在脸后面盘着
      return [0, 1, 2].map((row) => {
        const s = t + row * 1.7,
          pant = 0.5 + 0.5 * Math.sin(s * 14);
        const coil = (u) => {
          const a = 1.9 + u * 12,
            R = 0.9 + 0.9 * u;
          return [
            Math.cos(a) * R * 1.25,
            -0.35 + 0.5 * Math.sin(u * 9 + row) - 0.5 * u,
            Math.sin(a) * R * 0.6 - 1.6,
          ];
        };
        return {
          near: true,
          spine: coil,
          head: {
            at: [0, 0.08, 0],
            look: [lerp(-1.5, 2.5, row / 2), -0.1 + 0.15 * pant, 7],
            roll: [0.28, -0.12, 0.1][row] + 0.05 * Math.sin(s * 5),
          },
          jaw: [0.35, 0.75 + 0.2 * pant, 0.15][row],
          eyes: {
            left: row === 1 ? 0 : 1,
            right: row === 1 ? 0 : 1,
            mood: ["dizzy", "sad", "happy"][row],
          },
          t: s,
        };
      });
    },
    place(t, camera) {
      for (const each of [...cards, ...whirl, ...swoops, late]) each.mesh.visible = false;
      if (t < NINE) return;
      if (t < SWARM + 0.6)
        NINE_AT.forEach(([x, y, z, wide], n) => {
          const come = spring(t - NINE + 0.05 - n * 0.03, { freq: 2.6, damping: 0.62 }),
            go = ease.inCubic(clamp((t - SWARM) / 0.5));
          put(
            whirl[n],
            camera,
            x * (1 + go * 2.4) + (1 - come) * (n % 2 ? 12 : -10) + 0.35 * Math.sin(t * 2 + n * 2),
            y * (1 + go * 2) + 0.3 * Math.sin(t * 2.6 + n) + (1 - come) * (y > 0 ? 4 : -4),
            z + go * 4,
            wide,
            0.12 * Math.sin(t * 2.2 + n * 1.7) + (1 - come) * 0.5,
          );
        });
      if (t >= SWARM && t < STOP + 0.6)
        for (let n = 9; n < WHIRL; n++) {
          // 漩涡里近的几圈：绕着太阳游，头朝着转的方向；转到左边的翻个面，免得肚子朝天
          const card = whirl[n],
            { a: r1, b, c, d } = card.rnd,
            run = Math.min(t, STOP + 0.15) - SWARM,
            press = 1 + 0.45 * (1 - ease.outCubic(clamp((run + 0.03) / (0.35 + 0.35 * b)))),
            deep = (n - 9) / (WHIRL - 10),
            z = lerp(-62, 0, deep ** 0.7),
            R = (lerp(11, 5.8, deep) + 3 * c) * press,
            a = r1 * 6.2832 + deep * 4 + run * lerp(0.75, 1.15, deep),
            out = 1 + 3.2 * ease.inQuad(seg(t, STOP, STOP + 0.4)); // 刹不住的往外甩出画面;
          const x = Math.cos(a) * R,
            y = axis(z) + Math.sin(a) * R * 1.42,
            way = a + Math.PI / 2,
            left = Math.cos(way) < 0 ? -1 : 1;
          put(
            card,
            camera,
            x * out,
            axis(z) + (y - axis(z)) * out,
            z,
            lerp(10.5, 6, deep) * (0.85 + 0.4 * d),
            left > 0 ? way : way - Math.PI,
            left,
          );
          card.uniforms.uFade.value = 0.45 * (1 - deep) ** 1.4;
        }
      // 最近的几条：贴着镜头边上呼地游过去，脸有半个屏幕大
      if (t >= SWARM && t < STOP + 0.3)
        SWOOPS.forEach(([at, x0, y0, x1, y1, angle], i) => {
          const k = (t - SWARM - at) / 0.62;
          if (k < 0 || k > 1) return;
          put(
            swoops[i],
            camera,
            lerp(x0, x1, k),
            lerp(y0, y1, k) + 0.5 * Math.sin(k * 3.14),
            5.2,
            lerp(6.5, 9.5, k),
            angle,
            x1 > x0 ? 1 : -1,
          );
        });
      if (t >= STOP + 0.1) {
        const crash = t - LATE;
        HEAP.forEach(([row, i, count, behind], n) => {
          // 一条一条从两边扑过来，底下的先到；每到一条，扁一下再弹回来
          const card = cards[n],
            { a, b, c } = card.rnd,
            land = STOP + 0.3 + (6 - row) * 0.075 + 0.05 * a,
            m =
              0.42 * seg(t, Math.max(STOP, land - 0.55), land - 0.3, ease.outCubic) +
              0.58 * seg(t, land - 0.3, land, ease.inQuad); // 先从两边探出头，再扑上来
          if (m <= 0) return;
          const u = t - land,
            wave = crash - row * 0.035,
            jolt =
              wave > 0
                ? Math.exp(-wave * 6) * Math.abs(Math.sin(wave * 15)) * (0.75 - row * 0.09)
                : 0;
          const squash =
            (u > 0 ? 0.34 * Math.exp(-u * 9) * Math.cos(u * 26) : -0.12) +
            (wave > 0 ? 0.14 * Math.exp(-wave * 7) * Math.cos(wave * 24) : 0) +
            (row > 2 ? 0.1 : 0);
          const x = (i - (count - 1) / 2) * 2.05 + (a - 0.5) * 0.5,
            y = -1.9 - row * 1.28 + (b - 0.5) * 0.3,
            z = -0.3 + row * 0.5 + c * 0.3 - behind * 4.5;
          const side = x < 0 ? -1 : 1;
          put(
            card,
            camera,
            x + side * 5.5 * (1 - m),
            y + (1 - m) * 2.4 + jolt,
            z,
            4.5,
            (a - 0.5) * 0.6 +
              (1 - m) * 2 * (b - 0.5) +
              (wave > 0 ? 0.12 * Math.exp(-wave * 6) * Math.sin(wave * 22 + n) : 0),
            (i + row) % 2 ? 1 : -1,
            squash,
          );
          card.uniforms.uFade.value = 0;
          card.uniforms.uFrom.value = stances[n === 6 ? 1 : n % 3]; // 第 6 条是本来的青玉色，正中下面，翻着白眼
          card.uniforms.uAir.value = behind * 0.35 * seg(t, STOP + 0.75, STOP + 1.1); // 飞着的都是实的，落定了远的才蒙一层天色
        });
        // 迟到的那条：从左上角冲进来，一头撞在山顶，贴着往下滑
        if (t > LATE - 0.5) {
          const k = ease.inQuad(seg(t, LATE - 0.45, LATE)),
            u = Math.max(0, crash);
          put(
            late,
            camera,
            lerp(-9.5, -1.95, k) - (u > 0 ? 0.3 * (1 - Math.exp(-u * 9) * Math.cos(u * 26)) : 0),
            lerp(6.5, 0.25, k) - 0.9 * ease.inQuad(clamp(u / 0.7)),
            3.4,
            5,
            lerp(-0.75, -0.25, k) + (u > 0 ? 0.2 * Math.exp(-u * 6) * Math.sin(u * 24) : 0),
            1,
            u > 0 ? -0.34 * Math.exp(-u * 8) * Math.cos(u * 22) : 0,
          );
          late.uniforms.uFrom.value = stances[crash > 0 ? 0 : 1];
        }
      }
    },
  };
}
