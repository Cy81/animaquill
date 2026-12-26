// 后期：从太阳往外散的光束、泛光、压高光、防色带的细颗粒。
import * as THREE from "three";

/** 铺满画面的一个三角形，vUv 是 0 到 1 的位置，左下角是 0、0。 */
const vertexShader = `
  out vec2 vUv;
  in vec3 position;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;
/** 一遍后期：body 是着色器的正文，uniforms 是它的参数。 */
const pass = (body, uniforms) =>
  new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader,
    fragmentShader: `precision highp float; in vec2 vUv; out vec4 o; ${body}`,
    uniforms,
    depthTest: false,
    depthWrite: false,
  });
const val = (value = null) => ({ value });

/** 给回 render(场景, 这一刻的几个量)，直接画到画布上。 */
export function createPost(renderer, width, height) {
  const target = (w, h, more) =>
    new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...more });
  const full = target(width, height, { depthBuffer: true, samples: 4 });
  /** 泛光从小到大三层，每层两张来回倒。 */
  const levels = [4, 12, 36].map((k) => [
    target(Math.ceil(width / k), Math.ceil(height / k)),
    target(Math.ceil(width / k), Math.ceil(height / k)),
  ]);
  /** 光束的两张，来回倒。 */
  const beams = [target(width / 4, height / 4), target(width / 4, height / 4)];
  // 光束的料：只有看得见天的地方，越靠近太阳越亮
  const source = pass(
    `
      uniform sampler2D map;
      uniform vec3 sun;
      void main() {
        vec4 c = vec4(0.0);
        vec2 p = 1.0 / vec2(1080.0, 1920.0);
        for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++)
          c += texture(map, vUv + (vec2(x, y) * 2.0 - 1.0) * p);
        c *= 0.25;
        float r = length((vUv - sun.xy) * vec2(1080.0, 1920.0));
        o = vec4(min(c.rgb, vec3(3.0)) * c.a * exp(-r / 210.0), 1.0);
      }
    `,
    { map: val(), sun: val(new THREE.Vector3()) },
  );
  // 从太阳往外拉长，拉两遍就没有一格一格的
  const smear = pass(
    `
      uniform sampler2D map;
      uniform vec3 sun;
      uniform float reach;
      void main() {
        vec3 s = vec3(0.0);
        float a = 0.0;
        for (int i = 0; i < 24; i++) {
          float k = float(i) / 24.0, w = 1.0 - 0.6 * k;
          s += texture(map, mix(vUv, sun.xy, k * reach)).rgb * w;
          a += w;
        }
        o = vec4(s / a, 1.0);
      }
    `,
    { map: val(), sun: val(new THREE.Vector3()), reach: val(1) },
  );
  // 泛光的料：只留亮过 low 的
  const pick = pass(
    `
      uniform sampler2D map;
      uniform float low;
      void main() {
        vec2 p = 1.0 / vec2(textureSize(map, 0));
        vec3 c = vec3(0.0);
        for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++)
          c += min(texture(map, vUv + (vec2(x, y) * 2.0 - 1.0) * p).rgb, vec3(5.0));
        c *= 0.25;
        o = vec4(max(c - low, 0.0), 1.0);
      }
    `,
    { map: val(), low: val(1) },
  );
  // 缩小一张
  const shrink = pass(
    `
      uniform sampler2D map;
      void main() {
        vec2 p = 0.75 / vec2(textureSize(map, 0));
        o = 0.25 * (texture(map, vUv + p) + texture(map, vUv - p)
          + texture(map, vUv + vec2(p.x, -p.y)) + texture(map, vUv + vec2(-p.x, p.y)));
      }
    `,
    { map: val() },
  );
  // 往 go 的方向抹开
  const blur = pass(
    `
      uniform sampler2D map;
      uniform vec2 go;
      void main() {
        vec2 s = go / vec2(textureSize(map, 0));
        vec3 c = texture(map, vUv).rgb * 0.1964;
        c += (texture(map, vUv + s * 1.41).rgb + texture(map, vUv - s * 1.41).rgb) * 0.2969;
        c += (texture(map, vUv + s * 3.29).rgb + texture(map, vUv - s * 3.29).rgb) * 0.0945;
        c += (texture(map, vUv + s * 5.2).rgb + texture(map, vUv - s * 5.2).rgb) * 0.0104;
        o = vec4(c, 1.0);
      }
    `,
    { map: val(), go: val(new THREE.Vector2()) },
  );
  // 合到一起：原画、泛光、光束，压暗四角，转成屏幕的颜色，撒细颗粒
  const mix = pass(
    `
      uniform sampler2D map, b0, b1, b2, ray;
      uniform float bloom, grain, edge, shafts;
      float hash(vec2 p) {
        vec3 q = fract(vec3(p.xyx) * 0.1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      void main() {
        vec3 c = texture(map, vUv).rgb;
        c += bloom
          * (texture(b0, vUv).rgb * 0.34 + texture(b1, vUv).rgb * 0.34
            + texture(b2, vUv).rgb * 0.32);
        c += texture(ray, vUv).rgb * shafts * mix(0.25, 1.0, texture(map, vUv).a);
        vec2 q = vUv - vec2(0.5, 0.52);
        c *= 1.0 - edge * smoothstep(0.10, 0.60, dot(q, q) * 1.6);
        c = mix(c, 1.0 - 0.10 * exp(-(c - 0.90) / 0.10), step(0.90, c)); // 只压 0.90 以上：纸白和墨黑一点不变
        c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
        o = vec4(c + (hash(gl_FragCoord.xy) + hash(gl_FragCoord.xy + 71.0) - 1.0) * grain, 1.0);
      }
    `,
    {
      map: val(),
      b0: val(),
      b1: val(),
      b2: val(),
      ray: val(),
      bloom: val(0),
      grain: val(0),
      edge: val(0),
      shafts: val(0),
    },
  );
  const screen = new THREE.BufferGeometry();
  screen.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
  );
  const quad = new THREE.Mesh(screen, mix),
    scene = new THREE.Scene(),
    camera = new THREE.Camera();
  quad.frustumCulled = false;
  scene.add(quad);
  /** 用 kind 这一遍画到 to（null 是画布）。 */
  const draw = (kind, to, values) => {
    for (const k in values) kind.uniforms[k].value = values[k];
    quad.material = kind;
    renderer.setRenderTarget(to);
    renderer.render(scene, camera);
  };
  return {
    /** sun 是太阳在屏幕上的位置；shafts、bloom、grain、edge 是光束、泛光、颗粒、暗角各有多强；low 是多亮的才泛光。 */
    render(world, { sun, shafts, bloom, low, grain, edge }) {
      renderer.setRenderTarget(full);
      renderer.clear();
      renderer.render(world, camera);
      const at = new THREE.Vector3(sun[0] / width, 1 - sun[1] / height, 0);
      if (shafts > 0.001) {
        draw(source, beams[0], { map: full.texture, sun: at });
        draw(smear, beams[1], { map: beams[0].texture, sun: at, reach: 0.9 });
        draw(smear, beams[0], { map: beams[1].texture, sun: at, reach: 0.12 });
      }
      let from = full.texture;
      if (bloom > 0.001)
        levels.forEach(([a, b], i) => {
          draw(i ? shrink : pick, a, i ? { map: from } : { map: from, low });
          for (const k of [1, 1.7]) {
            draw(blur, b, { map: a.texture, go: new THREE.Vector2(k, 0) });
            draw(blur, a, { map: b.texture, go: new THREE.Vector2(0, k) });
          }
          from = a.texture;
        });
      draw(mix, null, {
        map: full.texture,
        b0: levels[0][0].texture,
        b1: levels[1][0].texture,
        b2: levels[2][0].texture,
        ray: beams[0].texture,
        bloom,
        grain,
        edge,
        shafts,
      });
    },
  };
}
