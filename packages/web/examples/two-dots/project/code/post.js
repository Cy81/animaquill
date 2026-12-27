// 画完以后的一道工：亮的地方晕开（泛光）、整张蒙一层柔光、四角压暗、一点颗粒。对象（pair）和包子广告（talk）都用它。
import * as THREE from "three";

const FULL = `void main() { gl_Position = vec4(position.xy, 0., 1.); }`;
const BLUR = `
uniform sampler2D uMap; uniform vec2 uStep, uPixel;
void main() {
  vec3 c = vec3(0.); float all = 0.;
  for (int i = -7; i <= 7; i++) { float w = exp(-float(i * i) / 18.); c += min(texture2D(uMap, gl_FragCoord.xy * uPixel + uStep * float(i)).rgb, vec3(6.)) * w; all += w; }
  gl_FragColor = vec4(c / all, 1.);
}`;
const FINISH = `
uniform sampler2D uMap, uNear, uFar; uniform float uBloom, uSoft, uDark, uGrain, uT, uGray; uniform vec2 uSize; uniform vec3 uTint;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uT * 3.1) * 43758.5453); }
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  vec3 c = texture2D(uMap, uv).rgb, near = texture2D(uNear, uv).rgb, far = texture2D(uFar, uv).rgb;
  c += (max(near - .95, 0.) * .5 + max(far - .8, 0.) * .7) * uBloom; // 泛光：只有亮的地方
  vec3 soft = 1. - (1. - clamp(c, 0., 1.)) * (1. - clamp(mix(near, far, .5) * .75, 0., 1.)); // 柔光：滤色叠一层糊的
  c = mix(c, soft, uSoft);
  c = mix(c, vec3(dot(c, vec3(.3, .59, .11))) , uGray) * uTint;
  vec2 q = uv - .5; c *= 1. - uDark * smoothstep(.2, .85, length(q * vec2(.9, 1.05)));
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb += (hash(gl_FragCoord.xy) - .5) * uGrain;
}`;

export function createPost(renderer, width = 1080, height = 1920) {
  const target = (w, h, more = {}) =>
    new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...more });
  const main = target(width, height, { samples: 4, depthBuffer: true }),
    [w1, h1, w2, h2] = [width / 4, height / 4, width / 12, height / 12].map(Math.round),
    near = [target(w1, h1), target(w1, h1)],
    far = [target(w2, h2), target(w2, h2)];
  const flat = new THREE.Scene(),
    eye = new THREE.Camera(),
    sheet = new THREE.Mesh(
      new THREE.BufferGeometry().setAttribute(
        "position",
        new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
      ),
    );
  sheet.frustumCulled = false;
  flat.add(sheet);
  const make = (fragmentShader, uniforms) =>
    new THREE.ShaderMaterial({
      vertexShader: FULL,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
    });
  const blur = make(BLUR, {
      uMap: { value: null },
      uStep: { value: new THREE.Vector2() },
      uPixel: { value: new THREE.Vector2() },
    }),
    finish = make(FINISH, {
      uMap: { value: main.texture },
      uNear: { value: near[1].texture },
      uFar: { value: far[1].texture },
      uSize: { value: new THREE.Vector2(width, height) },
      uBloom: { value: 1 },
      uSoft: { value: 0 },
      uDark: { value: 0.3 },
      uGrain: { value: 0.03 },
      uGray: { value: 0 },
      uTint: { value: new THREE.Vector3(1, 1, 1) },
      uT: { value: 0 },
    });
  const pass = (material, to) => {
    sheet.material = material;
    renderer.setRenderTarget(to);
    renderer.render(flat, eye);
  };
  const smear = (from, [a, b], w, h) => {
    blur.uniforms.uPixel.value.set(1 / w, 1 / h);
    blur.uniforms.uMap.value = from;
    blur.uniforms.uStep.value.set(1.1 / w, 0);
    pass(blur, a);
    blur.uniforms.uMap.value = a.texture;
    blur.uniforms.uStep.value.set(0, 1.1 / h);
    pass(blur, b);
  };
  return {
    /** 泛光 uBloom、柔光 uSoft、四角暗 uDark、颗粒 uGrain、褪色 uGray、整体偏色 uTint。 */
    set: (values) =>
      Object.entries(values).forEach(([k, v]) =>
        Array.isArray(v) ? finish.uniforms[k].value.set(...v) : (finish.uniforms[k].value = v),
      ),
    render(scene, camera) {
      renderer.setRenderTarget(main);
      renderer.clear();
      renderer.render(scene, camera);
      smear(main.texture, near, w1, h1);
      smear(near[1].texture, far, w2, h2);
      pass(finish, null);
    },
  };
}
