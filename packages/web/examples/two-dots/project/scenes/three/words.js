// 歌词：一个字一块牌子，立在镜头前面，人、龙、光、彩纸都盖不住它。没唱到的是暗的空心字，唱到就亮，跳一下。
import * as THREE from "three";
import { clamp, ease, lerp, seg, spring } from "../../code/motion.js";
import { BAR, LINES, STOP, sungAt } from "./times.js";

const CELL = 256,
  GRID = 5;
/** 每一句怎么排：一行（150 像素）或者两行大字。x、y 是每个字的中心，像素。 */
const one = (y) => (n) => [132 + n * 150 + (n > 2 ? 28 : 0), y, 150];
const two = (n) => (n < 3 ? [178 + n * 236, 246, 232] : [296 + (n - 3) * 236, 480, 232]);
const LAYOUT = [one(250), two, one(250), two];
const TINTS = ["#ff6fb0", "#ffb03a", "#38c6ff", "#ff7a4d"];

const V = `in vec3 position; in vec2 uv; out vec2 vUv; uniform mat4 modelViewMatrix, projectionMatrix; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const F = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uAtlas; uniform vec4 uCell; uniform vec3 uTint; uniform float uLit, uHot, uShow;
float ink(vec2 q, float l){ q = (q - .5) * 1.5 + .5; if (any(lessThan(q, vec2(0.))) || any(greaterThan(q, vec2(1.)))) return 0.; return textureLod(uAtlas, uCell.xy + q * uCell.zw, l).a; }
void main(){ vec2 q = vUv; float a = ink(q, 0.), soft = 0., wide = 0.;
  for (int i = 0; i < 8; i++) { float k = float(i) * .7854; vec2 d = vec2(cos(k), sin(k)); soft = max(soft, ink(q + d * .017, 1.)); wide += ink(q + d * .06, 3.5) / 8.; }
  float line = 1.; for (int i = 0; i < 8; i++) { float k = float(i) * .7854; line = min(line, ink(q + vec2(cos(k), sin(k)) * .016, 0.)); } line = clamp(a - line, 0., 1.);   // 空心字的边
  float dark = clamp(soft + wide * .9, 0., 1.);                                // 字后面垫一圈暗，亮的灯前面也读得清
  float body = mix(max(line, a * .16), a, uLit); vec3 face = mix(vec3(.62,.60,.86), mix(uTint * .35 + .65, vec3(1.), smoothstep(.12, .5, q.y)) * (1.05 + 1.3 * uHot), uLit);
  vec3 halo = uTint * wide * (.3 * uLit + 1.5 * uHot) * (1. - soft * .6);
  float A = max(body, dark * .9); vec3 c = mix(vec3(.015,.008,.04) * dark + halo, face, body);
  o = vec4(c, A) * uShow; }`;

export function createWords(text) {
  // 参数里写的四句，用空格隔开；逗号只是断句
  const lines = String(text)
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 4)
      .map((l) => [...l].filter((c) => !/[，,]/.test(c)).slice(0, 6)),
    chars = [...new Set(lines.flat().filter((c) => c !== "○"))].slice(0, GRID * GRID),
    canvas = Object.assign(document.createElement("canvas"), {
      width: CELL * GRID,
      height: CELL * GRID,
    }),
    ctx = canvas.getContext("2d");
  ctx.font = `900 ${CELL * 0.78}px "Noto Sans SC"`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#fff";
  chars.forEach((c, i) =>
    ctx.fillText(c, ((i % GRID) + 0.5) * CELL, (Math.floor(i / GRID) + 0.79) * CELL),
  );
  const atlas = new THREE.CanvasTexture(canvas);
  Object.assign(atlas, {
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    anisotropy: 4,
  });
  const group = new THREE.Group();
  group.matrixAutoUpdate = false;
  const plane = new THREE.PlaneGeometry(1, 1);
  const letters = lines.map((line, l) =>
    line.map((c) => {
      if (c === "○") return null;
      const i = chars.indexOf(c),
        mesh = new THREE.Mesh(
          plane,
          new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3,
            vertexShader: V,
            fragmentShader: F,
            transparent: true,
            depthWrite: false,
            depthTest: false,
            premultipliedAlpha: true,
            blending: THREE.CustomBlending,
            blendSrc: THREE.OneFactor,
            blendDst: THREE.OneMinusSrcAlphaFactor,
            uniforms: {
              uAtlas: { value: atlas },
              uCell: {
                value: new THREE.Vector4(
                  (i % GRID) / GRID,
                  1 - (Math.floor(i / GRID) + 1) / GRID,
                  1 / GRID,
                  1 / GRID,
                ),
              },
              uTint: { value: new THREE.Color(TINTS[l]) },
              uLit: { value: 0 },
              uHot: { value: 0 },
              uShow: { value: 0 },
            },
          }),
        );
      mesh.renderOrder = 30; // 永远在最前面，彩纸和光都盖不住
      group.add(mesh);
      return mesh;
    }),
  );
  return {
    group,
    lines,
    /** 这一刻第 line 句第 n 个字在画面的哪：[x, y, 字号]，跳着的话跟着跳。 */
    spot(t, line, n) {
      const [x, y, size] = LAYOUT[line](n);
      return [x, y - hop(t, line, n), size];
    },
    draw(t, camera, far = 3) {
      const low = camera.view?.offsetY ?? 0, // 画面中心往上挪了多少，字要补回来
        unit = (2 * far * Math.tan((camera.fov * Math.PI) / 360)) / 1920;
      group.matrix
        .copy(camera.matrixWorld)
        .multiply(new THREE.Matrix4().makeTranslation(0, 0, -far));
      group.matrixWorldNeedsUpdate = true;
      letters.forEach((line, l) =>
        line.forEach((mesh, n) => {
          if (!mesh) return;
          const from = LINES[l] - (l ? 0.02 : 0) + n * 0.018,
            to = l === 3 ? 99 : LINES[l] + BAR - 0.02,
            on = t >= from && t < to;
          mesh.visible = on;
          if (!on) return;
          const at = sungAt(l, n),
            [x, y, size] = LAYOUT[l](n),
            come = spring(t - from, { freq: 4.6, damping: 0.62 }),
            hot = t < at ? 0 : Math.exp(-(t - at) * 7),
            u = mesh.material.uniforms,
            big =
              1 +
              (t >= at && t < at + 0.2 ? 0.1 : 0) * Math.min(1, (at + 0.2 - t) * 20) +
              0.26 * hot * Math.cos((t - at) * 20);
          u.uLit.value = clamp((t - at) / 0.03 + 1);
          if (t < at - 0.03) u.uLit.value = 0;
          u.uHot.value = hot;
          u.uShow.value = clamp((t - from) / 0.05) * (1 - seg(t, to - 0.08, to));
          mesh.scale.setScalar(size * 1.5 * unit * big * lerp(0.6, 1, come));
          mesh.position.set(
            (x - 540) * unit,
            (960 - y - low + hop(t, l, n) - (1 - come) * 90) * unit,
            0,
          );
          mesh.rotation.z = t < at ? 0 : 0.1 * (n % 2 ? 1 : -1) * hot * Math.sin((t - at) * 24);
        }),
      );
    },
  };
}
/** 唱到的那个字往上跳多少像素。 */
const hop = (t, line, n) => {
  const u = t - sungAt(line, n);
  if (u < 0 || u > 0.26 || t > STOP + 0.3) return 0;
  return 34 * 4 * (u / 0.26) * (1 - u / 0.26) * ease.outQuad(1);
};
