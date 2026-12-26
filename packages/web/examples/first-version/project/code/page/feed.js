// 上下划着看的一页一页：输入框那一页先画在一张大图上，再整张往上划，底下露出“下一条视频”（一只猫），上面按着一根手指。
// 最后合到屏幕上的也是这里。坐标都是屏幕上的像素，1080 × 1920，左上角是原点。
import { clamp } from "../motion.js";
import { THREE, SOFT, plane, blend } from "./gfx.js";
import { paintCat, catPose, EARS, EYES, MOUTH } from "./cat.js";

/** 平铺在屏幕上的顶点：位置就是像素。 */
const FLAT = /* glsl */ `
  uniform vec2 uSize;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 w = modelMatrix * vec4(position.xy * uSize, 0., 1.);
    gl_Position = vec4(w.x / 540. - 1., 1. - w.y / 960., 0., 1.);
  }
`;
/** 屏幕上的一块方的，自己带着色器。u.uSize 是多大，position 是正中在哪。 */
const quad = (fragmentShader, uniforms, order, mode = blend) => {
  const m = new THREE.Mesh(
    plane,
    new THREE.ShaderMaterial({
      ...mode,
      side: THREE.DoubleSide,
      uniforms: { uSize: { value: new THREE.Vector2(1080, 1920) }, ...uniforms },
      vertexShader: FLAT,
      fragmentShader,
    }),
  );
  m.renderOrder = order;
  m.frustumCulled = false;
  m.u = m.material.uniforms;
  return m;
};
/** 一张画布当贴图。 */
const sprite = (canvas, order, w = canvas.width, h = canvas.height) => {
  const t = new THREE.CanvasTexture(canvas);
  t.premultiplyAlpha = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  const m = quad(
    /* glsl */ `
      uniform sampler2D uMap;
      varying vec2 vUv;
      void main() {
        gl_FragColor = texture2D(uMap, vec2(vUv.x, 1. - vUv.y));
      }
    `,
    { uMap: { value: t } },
    order,
  );
  m.u.uSize.value.set(w, h);
  return m;
};

/**
 * “下一条视频”：虚掉的房间，和一只把脸怼到镜头上的猫。
 * pose(时刻, 这一页的顶在屏幕多高, 往哪看, 吓到了多少, 凑近多少, 嘴张多大) 摆好它，给回猫露出来的那一块：[左, 上, 右, 下]。
 * moved 是只装着猫的一组，挪它，房间不动。
 */
function createCat() {
  const next = new THREE.Group(),
    closer = new THREE.Group(),
    moved = new THREE.Group(),
    body = new THREE.Group(),
    cat = paintCat();
  const room = sprite(cat.room, 0, 2060, 2026),
    head = sprite(cat.head, 3),
    ears = cat.ears.map((c) => sprite(c, 2)),
    pupils = EYES.map(() => sprite(cat.pupil, 4)),
    sparks = EYES.map(() => sprite(cat.spark, 5)),
    mouth = sprite(cat.mouth, 4);
  const { width, height } = cat.head;
  room.position.set(540, 960, 0);
  head.position.set(540, height / 2, 0);
  // 猫只画到胸口。被挪上来时，下面接着最底下的一行毛往下铺，不露出切口
  const chest = quad(
    /* glsl */ `
      uniform sampler2D uMap;
      varying vec2 vUv;
      void main() {
        gl_FragColor = texture2D(uMap, vec2(vUv.x, .004));
      }
    `,
    { uMap: head.u.uMap },
    1,
  );
  chest.u.uSize.value.set(width, 6000);
  chest.position.set(540, height + 2990, 0);
  body.add(head, chest, ...ears, ...pupils, ...sparks, mouth);
  closer.add(body);
  moved.add(closer);
  moved.matrixAutoUpdate = false;
  next.add(room);
  const pose = (t, y, look, scare, near = 0, meow = 0) => {
    const p = catPose(t, look, scare),
      zoom = 0.88 * p.zoom;
    for (const each of [next, closer]) {
      each.scale.set(1 + near, 1 + near, 1);
      each.position.set(-540 * near, y, 0);
    }
    body.scale.set(zoom, zoom, 1);
    body.rotation.z = p.turn;
    body.position.set(540 + p.x - 540 * zoom, p.y + 20 - 90 * zoom, 0);
    mouth.visible = meow > 0.01;
    mouth.scale.set(0.82 + 0.18 * meow, meow, 1);
    mouth.position.set(540, MOUTH + (cat.mouth.height / 2) * meow, 0); // 从上嘴唇往下张
    ears.forEach((m, i) => {
      const ear = EARS[i],
        { pivot } = ear,
        dx = ear.x + ear.w / 2 - pivot[0],
        dy = ear.y + ear.h / 2 - pivot[1],
        cos = Math.cos(p.ears[i]),
        sin = Math.sin(p.ears[i]);
      m.position.set(pivot[0] + dx * cos - dy * sin, pivot[1] + dx * sin + dy * cos, 0);
      m.rotation.z = p.ears[i];
    });
    EYES.forEach(([x, eyeY], i) => {
      pupils[i].position.set(x + p.pupil.x, eyeY + p.pupil.y, 0);
      pupils[i].scale.set(p.pupil.s, p.pupil.s, 1);
      sparks[i].position.set(x, eyeY, 0);
    });
    const middle = 540 + p.x * (1 + near),
      half = (500 + 50 * scare) * zoom * (1 + near),
      top = y + (body.position.y + (70 + 80 * scare) * zoom) * (1 + near);
    return [middle - half, Math.max(y, top), middle + half, 1920];
  };
  return { room: next, moved, chest, pose };
}

/**
 * 按在屏幕上的手指：半透明的圆点。pose 摆好它：正中在哪、多大（1 是半径 68）、多实、后面的尾巴多长、
 * 按下去荡开的一圈走到哪（0 到 1）；dark 是在浅底上换成深色的描边，flat 是压扁多少。
 */
export function createFinger() {
  const finger = quad(
    /* glsl */ `
      uniform float uRadius, uTail, uAlpha, uRing, uDark, uFlat;
      uniform vec2 uSize;
      varying vec2 vUv;
    void main() {
      vec2 p = (vUv - .5) * uSize;
      float d = length(p * vec2(1., 1. / uFlat)), edge = clamp(uRadius - d + .5, 0., 1.);
      float shade = exp(-max(length(p - vec2(0., 10.)) - uRadius, 0.) / 26.) * .34 * (1. - edge);
      float rim = edge * smoothstep(uRadius - 9., uRadius - 5., d), lens = edge * (.46 + .22 * smoothstep(uRadius * .2, uRadius, d) + .16 * smoothstep(uRadius, -uRadius, p.y));
      float k = clamp(p.y / max(uTail, 1.), 0., 1.), wide = uRadius * .92 * pow(1. - k, .7), tail = p.y > 0. && uTail > 1. ? clamp(wide - abs(p.x) + .5, 0., 1.) * pow(1. - k, 1.6) * .42 * (1. - edge) : 0.;
      float ring = uRing > 0. && uRing < 1. ? clamp(9. * (1. - uRing) - abs(d - uRadius * (1. + 1.7 * uRing)), 0., 1.) * (1. - uRing) * .8 : 0.;
      float w = max(max(lens, rim * .96), max(tail * (1. - uDark), ring * (1. - uDark)));
      // 浅底上：外面一圈深的，两道深色的压力环，深色的尾巴
      float band = clamp(uRadius * 1.13 - d + .5, 0., 1.) * (1. - edge), press = 0.;
      for (int i = 0; i < 2; i++) {
        float k = uRing * 1.25 - float(i) * .25;
        if (k > 0. && k < 1.) press = max(press, clamp(16. * (1. - k) - abs(d - uRadius * (1.1 + 1.9 * k)), 0., 1.) * (1. - k));
      }
      float ink = uDark * max(band * .95, max(press * .9, tail * 1.1)); w = mix(w, max(w, edge * .93), uDark);
      gl_FragColor = vec4(vec3(w), w + max(shade * (1. + .5 * uDark), ink) * (1. - w)) * uAlpha;
    }
    `,
    {
      uRadius: { value: 68 },
      uTail: { value: 0 },
      uAlpha: { value: 0 },
      uRing: { value: 0 },
      uDark: { value: 0 },
      uFlat: { value: 1 },
    },
    30,
  );
  finger.u.uSize.value.set(1200, 1200);
  return {
    mesh: finger,
    pose({ x, y, size, alpha, tail, ring, dark = 0, flat = 1 }) {
      finger.u.uDark.value = dark;
      finger.u.uFlat.value = flat;
      finger.visible = alpha > 0.001;
      finger.position.set(x, y, 0);
      finger.u.uRadius.value = 68 * size;
      finger.u.uTail.value = clamp(tail, 0, 540);
      finger.u.uAlpha.value = alpha;
      finger.u.uRing.value = ring;
    },
  };
}

/**
 * page 是输入框那一页要画上去的大图。moves 是人把猫和手指挪到了哪：{ cat, finger }，things.js 的 thing。
 * draw 把几层合到屏幕上，顺便说猫和手指这一帧在哪里。
 */
export function createFeed(renderer, moves) {
  const options = {
    depthBuffer: false,
    generateMipmaps: false,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  };
  const page = new THREE.WebGLRenderTarget(1080, 1920, { ...options, samples: SOFT ? 0 : 4 }),
    small = [0, 1].map(() => new THREE.WebGLRenderTarget(270, 480, options));
  const eye = new THREE.Camera(),
    out = new THREE.Scene(),
    wash = new THREE.Scene();

  // 亮的地方往外晕一点：先横着糊，再竖着糊
  const blur = quad(
    /* glsl */ `
      uniform sampler2D uFrom;
      uniform vec2 uStep;
      uniform float uCut;
      varying vec2 vUv;
      void main() {
        vec3 s = vec3(0.);
        float n = 0.;
        for (int i = -9; i <= 9; i++) {
          float x = float(i), k = exp(-x * x / 34.);
          vec3 c = texture2D(uFrom, vec2(vUv.x, 1. - vUv.y) + uStep * x).rgb;
          s += k * (uCut > 0. ? max(c - uCut, 0.) / (1. - uCut) : c);
          n += k;
        }
        gl_FragColor = vec4(s / n, 1.);
      }
    `,
    { uFrom: { value: null }, uStep: { value: new THREE.Vector2() }, uCut: { value: 0 } },
    0,
  );
  blur.position.set(540, 960, 0);
  wash.add(blur);

  const cat = createCat(),
    finger = createFinger();
  const hand = new THREE.Group();
  hand.matrixAutoUpdate = false;
  hand.add(finger.mesh);
  out.add(cat.room, cat.moved, hand);

  // 输入框那一页，整张贴上来
  const sheet = quad(
    /* glsl */ `
      uniform sampler2D uMap, uSoft;
      uniform float uBloom;
      varying vec2 vUv;
    void main() {
      vec2 p = vec2(vUv.x, 1. - vUv.y);
      vec3 c = texture2D(uMap, p).rgb;
      if (uBloom > 0.) {
        vec3 b = texture2D(uSoft, p).rgb * uBloom;
        c += b * (1. - c);
      }
      gl_FragColor = vec4(c, 1.);
    }
    `,
    { uMap: { value: page.texture }, uSoft: { value: small[1].texture }, uBloom: { value: 0 } },
    10,
    { ...blend, blending: THREE.NoBlending },
  );
  const above = quad(
    /* glsl */ `
      uniform sampler2D uMap;
      varying vec2 vUv;
      void main() {
        gl_FragColor = vec4(texture2D(uMap, vec2(vUv.x, .9995)).rgb, 1.);
      }
    `,
    { uMap: { value: page.texture } },
    10,
  ); // 拽过头时上面露出来的一条
  out.add(sheet, above);

  /** 人把它挪到哪，这一组就在哪。 */
  const place = (group, thing) => {
    if (thing.moved()) {
      const [a, b, c, d, e, f] = thing.matrix();
      group.matrix.set(a, c, 0, e, b, d, 0, f, 0, 0, 1, 0, 0, 0, 0, 1);
    } else group.matrix.identity();
    group.matrixWorldNeedsUpdate = true;
  };
  /** 糊一遍：从 from 糊到 to，一步走 x、y，只留比 cut 亮的。 */
  const pass = (from, to, x, y, cut) => {
    blur.u.uFrom.value = from;
    blur.u.uStep.value.set(x, y);
    blur.u.uCut.value = cut;
    renderer.setRenderTarget(to);
    renderer.render(wash, eye);
  };
  return {
    page,
    /**
     * t 时刻；off 这一页挪了多少像素（往上是负的）；bloom 亮的地方晕多少；look、scare、near、meow 是猫往哪看、吓到多少、
     * 凑近多少、嘴张多大；touch 是手指（createFinger 的 pose）；over 画压在两页上面的东西。
     */
    draw({ t, off, bloom, look, scare, near, meow = 0, touch, over }) {
      if (bloom > 0) {
        pass(page.texture, small[0], 1 / 270, 0, 0.55);
        pass(small[0].texture, small[1], 0, 1 / 480, 0);
      }
      cat.room.visible = cat.moved.visible = off < -0.01;
      if (cat.room.visible) {
        const box = cat.pose(t, 1920 + off, look, scare, near, meow),
          seen = box[3] - box[1] > 48; // 只露一条缝的时候不算有它
        if (seen) moves.cat.at(box, [540, 1920]); // 绕着画面底边正中缩放，胸口总在画面外面
        cat.moved.visible = seen || !moves.cat.moved();
        cat.chest.visible = moves.cat.moved();
        place(cat.moved, moves.cat);
      }
      sheet.position.set(540, 960 + off, 0);
      sheet.u.uBloom.value = bloom;
      above.visible = off > 0;
      above.u.uSize.value.set(1080, off + 1);
      above.position.set(540, off / 2, 0);
      finger.pose(touch);
      if (touch.alpha > 0.2) {
        const { x, y, size } = touch,
          radius = 68 * size;
        moves.finger.at([x - radius, y - radius, x + radius, y + radius]);
      }
      place(hand, moves.finger);
      renderer.setRenderTarget(null);
      renderer.autoClear = true;
      renderer.render(out, eye);
      if (over) {
        renderer.autoClear = false;
        over();
        renderer.autoClear = true;
      }
    },
  };
}
