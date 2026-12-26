// 后期，自己写的：四分之一大小做三层泛光，再合成一遍（压高光、暗角、一点色散、防色带的细颗粒）。
import * as THREE from "three";

/** 铺满画面的一张。 */
export const quadVertex = `out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
/** 后期一遍用的材质。 */
const material = (fragmentShader, uniforms) =>
  new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: quadVertex,
    fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
  });

/** 整套后期：画倒影、画正片、泛光、合成。 */
export class Post {
  constructor(renderer, width, height) {
    this.renderer = renderer;
    // 一张画在显卡里的图
    const target = (w, h, more) =>
      new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...more });
    const small = { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type }; // 没有透明度的高动态格式，省一半带宽
    this.full = target(width, height, { depthBuffer: true, samples: 4, ...small });
    this.mirror = target(width / 3, height / 3, { depthBuffer: true, samples: 4, ...small }); // 路面的倒影：三分之一大小
    this.soft = [1, 2].map(() => target(width / 8, height / 8)); // 散开的倒影：没积水的路面
    this.levels = [4, 12, 36].map((k) => [
      target(Math.ceil(width / k), Math.ceil(height / k)),
      target(Math.ceil(width / k), Math.ceil(height / k)),
    ]);
    // 挑出亮的地方，顺便缩小
    this.pick = material(
      `precision highp float; uniform sampler2D map; uniform vec2 px; in vec2 vUv; out vec4 o;
      void main() { vec3 c = vec3(0.0); for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) c += min(texture(map, vUv + (vec2(x, y) * 2.0 - 1.0) * px).rgb, vec3(6.0));
        c *= 0.25; float l = max(c.r, max(c.g, c.b)); o = vec4(c * smoothstep(0.10, 0.9, l), 1.0); }`,
      { map: { value: null }, px: { value: new THREE.Vector2(1 / width, 1 / height) } },
    );
    // 缩小
    this.shrink = material(
      `precision highp float; uniform sampler2D map; in vec2 vUv; out vec4 o;
      void main() { vec2 p = 0.75 / vec2(textureSize(map, 0)); o = 0.25 * (texture(map, vUv + p) + texture(map, vUv - p) + texture(map, vUv + vec2(p.x, -p.y)) + texture(map, vUv + vec2(-p.x, p.y))); }`,
      { map: { value: null } },
    );
    // 朝一个方向糊开
    this.blur = material(
      `precision highp float; uniform sampler2D map; uniform vec2 go; in vec2 vUv; out vec4 o;
      void main() { vec3 c = texture(map, vUv).rgb * 0.1964; vec2 s = go / vec2(textureSize(map, 0));
        c += (texture(map, vUv + s * 1.41).rgb + texture(map, vUv - s * 1.41).rgb) * 0.2969;
        c += (texture(map, vUv + s * 3.29).rgb + texture(map, vUv - s * 3.29).rgb) * 0.0945;
        c += (texture(map, vUv + s * 5.2).rgb + texture(map, vUv - s * 5.2).rgb) * 0.0104; o = vec4(c, 1.0); }`,
      { map: { value: null }, go: { value: new THREE.Vector2() } },
    );
    // 合成
    this.mix = material(
      `precision highp float; uniform sampler2D map, b0, b1, b2; uniform float bloom, split, light, flare, rays; uniform vec2 sun, from, core; in vec2 vUv; out vec4 o;
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main() {
        vec2 q = vUv - vec2(0.5, 0.552), away = q * split;
        vec3 c = split > 0.0001 ? vec3(texture(map, vUv - away).r, texture(map, vUv).g, texture(map, vUv + away).b) : texture(map, vUv).rgb;
        c += bloom * (texture(b0, vUv).rgb * 0.42 + texture(b1, vUv).rgb * 0.30 + texture(b2, vUv).rgb * 0.25);
        if (rays > 0.003) { // 从 from 往外拉的光：沿着那条线把泛光取十四次
          vec2 step_ = (from - vUv) * 0.034, at = vUv + step_ * hash(gl_FragCoord.xy); vec3 sum = vec3(0.0); float keep = 1.0;
          for (int i = 0; i < 14; i++) { sum += texture(b0, at).rgb * keep; keep *= 0.88; at += step_; }
          vec2 e = abs(vUv - from) / max(core, vec2(1e-3)); c += sum * rays * 0.16 * (core.x > 0.0 ? smoothstep(0.92, 1.25, max(e.x, e.y)) : 1.0);
        }
        vec2 s = abs(vUv - sun); c += flare * vec3(0.55, 0.75, 0.6) * (exp(-s.y * 420.0) * exp(-s.x * 4.5) + 0.25 * exp(-s.y * 60.0) * exp(-s.x * 6.0));
        c *= light * (1.0 - dot(q * vec2(0.9, 1.0), q * vec2(0.9, 1.0)) * 1.9);
        c = 1.0 - exp(-1.4 * (max(c, 0.0) + 0.0011)); // 最黑停在 #050505
        c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
        o = vec4(c + (hash(gl_FragCoord.xy) - 0.5) / 160.0, 1.0);
      }`,
      {
        map: { value: null },
        b0: { value: null },
        b1: { value: null },
        b2: { value: null },
        bloom: { value: 1 },
        split: { value: 0 },
        flare: { value: 0 },
        rays: { value: 0 },
        from: { value: new THREE.Vector2() },
        core: { value: new THREE.Vector2() },
        sun: { value: new THREE.Vector2() },
        light: { value: 1 },
      },
    );
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mix);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    this.camera = new THREE.Camera();
  }
  /** 用一种材质把整张 to 画一遍。to 是 null 就画到画面上。 */
  pass(kind, to, values) {
    for (const k in values) kind.uniforms[k].value = values[k];
    this.quad.material = kind;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.scene, this.camera);
  }
  /** 画倒影，再竖着糊开一份。 */
  reflect(scene, camera) {
    this.renderer.setRenderTarget(this.mirror);
    this.renderer.clear();
    this.renderer.render(scene, camera);
    const [a, b] = this.soft;
    this.pass(this.shrink, a, { map: this.mirror.texture });
    this.pass(this.blur, b, { map: a.texture, go: new THREE.Vector2(0, 1.4) });
    this.pass(this.blur, a, { map: b.texture, go: new THREE.Vector2(0.7, 3) });
  }
  /** 画正片，加上泛光和合成。look 是合成要用的数：光从哪来、多亮。 */
  render(scene, camera, look) {
    this.renderer.setRenderTarget(this.full);
    this.renderer.clear();
    this.renderer.render(scene, camera);
    let from = this.full.texture;
    this.levels.forEach(([a, b], i) => {
      this.pass(i ? this.shrink : this.pick, a, { map: from });
      this.pass(this.blur, b, { map: a.texture, go: new THREE.Vector2(1.6, 0) });
      this.pass(this.blur, a, { map: b.texture, go: new THREE.Vector2(0, 1.6) });
      from = a.texture;
    });
    const [b0, b1, b2] = this.levels.map((l) => l[0].texture);
    this.pass(this.mix, null, { map: this.full.texture, b0, b1, b2, ...look });
  }
}
