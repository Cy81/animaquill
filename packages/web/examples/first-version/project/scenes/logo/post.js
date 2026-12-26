// 收尾：一点点景深（像在拍模型）、泛光、最后一点漏出来的光、压高光、防色带的细颗粒。
import * as THREE from "three";

/** 画满整个画面。 */
const vertexShader = `
  out vec2 vUv;
  in vec3 position;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;
/** 一遍收尾用的材质。 */
const material = (fragmentShader, uniforms) =>
  new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader,
    fragmentShader: `precision highp float; in vec2 vUv; out vec4 o; ${fragmentShader}`,
    uniforms,
    depthTest: false,
    depthWrite: false,
  });
/** 着色器的一个数。 */
const value = (v = null) => ({ value: v });

/** 先把整个场景画进一张带远近的图，再一遍一遍收尾，最后画到画面上。light 是用处理器画，少取几份样。 */
export class Post {
  constructor(renderer, width, height, light) {
    this.renderer = renderer;
    const target = (w, h, more) =>
      new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...more });
    // 模板里记着哪儿是标，云不往它上面盖
    this.full = target(width, height, { depthBuffer: true, stencilBuffer: true, samples: 4 });
    this.sharp = target(width, height);
    // 泛光的三级，一级比一级小、比一级散
    this.levels = [4, 12, 36].map((k) => [
      target(Math.ceil(width / k), Math.ceil(height / k)),
      target(Math.ceil(width / k), Math.ceil(height / k)),
    ]);
    // 景深：比标远的、近的各糊一点。透明度那一格是远近的倒数，标那里是 1
    this.lens = material(
      `
        uniform sampler2D map;
        uniform float farBlur, nearBlur;
        const vec2 PX = vec2(${1 / width}, ${1 / height});
        // 糊开多少像素：q 是远近的倒数
        float blurOf(float q) {
          return q < 1.0 ? (1.0 - q) * farBlur : min((q - 1.0) * nearBlur, 13.0);
        }
        void main() {
          // 一圈一圈往外取样，只收糊得到这里来的
          vec4 c = texture(map, vUv);
          vec3 sum = c.rgb;
          float all = 1.0, own = blurOf(c.a);
          if (farBlur + nearBlur > 0.01) for (int i = 1; i < ${light ? 12 : 56}; i++) {
            float r = sqrt(float(i) / ${light ? "12.0" : "56.0"}) * 13.0, a = float(i) * 2.399963;
            if (r > max(own, nearBlur > 0.01 ? 13.0 : 9.0)) break;
            vec4 s = texture(map, vUv + vec2(cos(a), sin(a)) * r * PX * ${light ? "0.55" : "1.0"});
            float k = s.a > c.a + 0.05 ? blurOf(s.a) : min(blurOf(s.a), own);
            float w = smoothstep(r - 1.5, r + 1.5, k);
            sum += s.rgb * w;
            all += w;
          }
          o = vec4(sum / all, c.a);
        }
      `,
      { map: value(), farBlur: value(0), nearBlur: value(0) },
    );
    // 挑出比 floor 亮的，缩小
    this.pick = material(
      `
        uniform sampler2D map;
        uniform float floor_;
        void main() {
          vec2 p = 1.0 / vec2(textureSize(map, 0));
          vec3 c = vec3(0.0);
          for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) c += min(texture(map,
            vUv + (vec2(x, y) * 2.0 - 1.0) * p).rgb,
            vec3(4.0));
          c *= 0.25;
          o = vec4(max(c - floor_, 0.0), 1.0);
        }
      `,
      { map: value(), floor_: value(1) },
    );
    // 再缩小一级
    this.shrink = material(
      `
        uniform sampler2D map;
        void main() {
          vec2 p = 0.75 / vec2(textureSize(map, 0));
          o = 0.25 * (texture(map, vUv + p) + texture(map, vUv - p)
            + texture(map, vUv + vec2(p.x, -p.y)) + texture(map, vUv + vec2(-p.x, p.y)));
        }
      `,
      { map: value() },
    );
    // 往 go 的方向糊开
    this.blur = material(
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
      { map: value(), go: value(new THREE.Vector2()) },
    );
    // 合到一起
    this.mix = material(
      `
        uniform sampler2D map, b0, b1, b2; // 画面，三级泛光
        uniform float bloom, grain, edge; // 泛光多亮，颗粒多重，四边压多暗
        uniform vec3 star; // 太阳被盖住前的最后一点光：在哪个像素，多亮
        float hash(vec2 p) {
          vec3 q = fract(vec3(p.xyx) * 0.1031);
          q += dot(q, q.yzx + 33.33);
          return fract((q.x + q.y) * q.z);
        }
        void main() {
          vec3 c = texture(map, vUv).rgb;
          c += bloom
            * (texture(b0, vUv).rgb * 0.30 + texture(b1, vUv).rgb * 0.34
              + texture(b2, vUv).rgb * 0.36);
          // 最后一点光：一个尖峰，几道细芒
          if (star.z > 0.001) {
            vec2 d = vec2(vUv.x, 1.0 - vUv.y) * vec2(1080.0, 1920.0) - star.xy;
            float r = length(d), z = star.z;
            c += z * (vec3(9.0, 8.6, 8.0) * exp(-r * r / (260.0 * z + 40.0))
              + vec3(1.0, 0.86, 0.66)
                * (0.9 * exp(-r / (26.0 + 30.0 * z)) + 0.20 * exp(-r / 190.0)));
            for (int i = 0; i < 3; i++) {
              float a = 0.42 + float(i) * 1.0472;
              vec2 e = vec2(cos(a), sin(a));
              float k = abs(dot(d, e));
              c += z * vec3(1.0, 0.93, 0.82) * 1.1
                * exp(-abs(dot(d, vec2(-e.y, e.x))) / (0.8 + 2.4 * exp(-k / 40.0)))
                * exp(-k / (i == 0 ? 90.0 : 48.0));
            }
          }
          vec2 q = vUv - vec2(0.5, 0.55);
          c *= 1.0 - edge * smoothstep(0.12, 0.62, dot(q, q) * 1.6);
          // 压高光，只压 0.91 以上：纸白和墨黑一点不变
          c = mix(c, 1.0 - 0.09 * exp(-(c - 0.91) / 0.09), step(0.91, c));
          // 线性的光换成屏幕的色值
          c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055,
            step(0.0031308, c));
          o = vec4(c + (hash(gl_FragCoord.xy) - 0.5) * grain, 1.0);
        }
      `,
      {
        map: value(),
        b0: value(),
        b1: value(),
        b2: value(),
        bloom: value(0),
        grain: value(0),
        edge: value(0),
        star: value(new THREE.Vector3()),
      },
    );
    // 一个大三角形，正好盖满画面
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
    );
    this.quad = new THREE.Mesh(g, this.mix);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    this.camera = new THREE.Camera();
  }
  /** 用一种材质画一遍，画进 to（null 是画面）。 */
  pass(kind, to, values) {
    for (const k in values) kind.uniforms[k].value = values[k];
    this.quad.material = kind;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.scene, this.camera);
  }
  /** 画一帧。floor 是比多亮才泛光；farBlur、nearBlur 是远处、近处糊多少。 */
  render(scene, { farBlur, nearBlur, bloom, floor, grain, edge, star }) {
    const r = this.renderer;
    r.setRenderTarget(this.full);
    r.clear();
    r.render(scene, this.camera);
    let clear = this.full.texture;
    if (farBlur + nearBlur > 0.01) {
      this.pass(this.lens, this.sharp, { map: clear, farBlur, nearBlur });
      clear = this.sharp.texture;
    }
    if (bloom > 0) {
      let from = clear;
      this.levels.forEach(([a, b], i) => {
        this.pass(i ? this.shrink : this.pick, a, i ? { map: from } : { map: from, floor_: floor });
        for (const k of [1, 1.7]) {
          this.pass(this.blur, b, { map: a.texture, go: new THREE.Vector2(k, 0) });
          this.pass(this.blur, a, { map: b.texture, go: new THREE.Vector2(0, k) });
        }
        from = a.texture;
      });
    }
    const [b0, b1, b2] = this.levels.map((l) => l[0].texture);
    this.pass(this.mix, null, { map: clear, b0, b1, b2, bloom, grain, edge, star });
  }
}
