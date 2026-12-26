// 满屏荧光绿的这一页，和砸在上面的两行黑色巨字。整页先画成一张图，再当橡皮一样往上推：
// 整页只抬起不到十分之一就顶死了，底下露出一条平直的硬边；手指一松，整页弹回来。
import { WIDTH, HEIGHT, boxOf } from "../../code/things.js";
import { clamp, lerp, ease, seg, smooth, quake, speedOf } from "../../code/motion.js";
import { THREE, SOFT, LAYERS, plane, blend, rgb, glyph, glyphShadow } from "../../code/page/gfx.js";
import { letters } from "../../code/page/ui.js";
import { createFinger } from "../../code/page/feed.js";
import { AT, short, knock, stagger } from "./times.js";
import { union } from "./svg.js";

/** 纸的颜色，原样写进图里，不转颜色空间。 */
const LIME = new THREE.Color().setRGB(...rgb("#c8e98c").toArray());
/** 纸抬起来以后底下的深色，和后面“划不走”的底几乎一个颜色。 */
const VOID = new THREE.Color("#1b1b1b");
/** 镜头的视角（度），和离纸多远：这个距离上，一个单位正好是一个像素。 */
const VIEW = 46;
const DISTANCE = 960 / Math.tan(((VIEW / 2) * Math.PI) / 180);
/** 手指最多把页面推走这么远。 */
const PUSH = 190;
/** 这个高度以下，整块平着走；往上越挤越紧。 */
const FLAT_BELOW = 1500;
/** 手指按在哪。 */
const HAND = [700, 1700];
/** 字的厚度，按字号算。 */
const THICK = 0.11;

/** 手指把页面推走了多远：正好在拍上顶死，弹一下，然后绷着抖；一松手就弹回来。 */
export function pull(t) {
  const push = (u) => {
    const come = clamp((u - AT.touch) / (AT.jam - AT.touch));
    const stuck = Math.max(u - AT.jam, 0); // 顶死以后过了多久
    const bounce = 26 * Math.exp(-stuck * 40) * Math.sin(stuck * 95);
    const tremble = 6 * smooth(stuck / 0.02) * Math.sin(2 * Math.PI * 30 * stuck);
    return PUSH * (1 - (1 - come) ** 1.5) - bounce + tremble + 90 * stuck;
  };
  if (t < AT.touch || t >= AT.home) return 0;
  if (t < AT.let) return push(t);
  const back = (t - AT.let) / (AT.home - AT.let);
  return push(AT.let) * Math.cos((Math.PI / 2) * back);
}
/** 撞回原位以后往下冲过头多少：正的是压下去，负的是又弹起来一点。页底不动。 */
export function squash(t) {
  const after = t - AT.home;
  const swing = Math.sin(2 * Math.PI * 7 * after);
  return after <= 0 ? 0 : 0.085 * Math.exp(-after * 13) * swing;
}
/** 撞回来的时候巨字被压扁多少，1 是最扁，三四帧就弹平。 */
function dent(t) {
  const after = t - AT.home + 0.008;
  const swing = Math.sin(2 * Math.PI * 9 * after);
  return after <= 0 ? 0 : 1.62 * Math.exp(-after * 20) * swing;
}
/** 页面被推走 pulled 时，高度 y 的地方往上走多少。下半页整块平着抬，越往上越挤：顶在了上面。 */
export function lift(y, pulled) {
  return 0.92 * pulled * (1 - 0.4 * smooth((FLAT_BELOW - y) / FLAT_BELOW));
}
/** 同样的算法，写给着色器。 */
const LIFT = `
  uniform float uPull, uSquash;
  float lift(vec2 p) { float k = clamp((${FLAT_BELOW}. - p.y) / ${FLAT_BELOW}., 0., 1.); return .92 * uPull * (1. - .4 * k * k * (3. - 2. * k)); }`;

/** 当橡皮的那张细网格，贴着画好的一页。 */
function createSheet(warp) {
  return new THREE.Mesh(
    new THREE.PlaneGeometry(1080, 1920, 36, 72),
    new THREE.ShaderMaterial({
      ...blend,
      blending: THREE.NoBlending,
      uniforms: warp,
      vertexShader: `${LIFT} uniform vec2 uShake; varying vec2 vUv; varying float vLong;
        void main() {
          vUv = uv; vec2 p = vec2(position.x + 540., 960. - position.y);
          float a = lift(p), b = lift(p + vec2(0., 12.)); vLong = (a - b) / 12.;
          p.y -= a; p.y = 1920. - (1920. - p.y) * (1. - uSquash);
          gl_Position = vec4((p.x + uShake.x) / 540. - 1., 1. - (p.y + uShake.y) / 960., 0., 1.);
        }`,
      // 拉得越长越薄，透一点光；挤在一起的地方暗一点
      fragmentShader: `uniform sampler2D uMap; varying vec2 vUv; varying float vLong;
        void main() {
          vec3 c = texture2D(uMap, vUv).rgb; float k = clamp(vLong, -1., 1.5);
          c = k > 0. ? c + (1. - c) * k * .16 * step(.3, c.g) : c * (1. + k * .35);
          gl_FragColor = vec4(c, 1.);
        }`,
    }),
  );
}
/** 页底那条平直的硬边：先是纸的厚度，再往底下的深色上投一条影子。 */
function createLip(warp) {
  return new THREE.Mesh(
    new THREE.PlaneGeometry(1080, 1, 36, 1),
    new THREE.ShaderMaterial({
      ...blend,
      uniforms: { ...warp, uTall: { value: 150 } },
      vertexShader: `${LIFT} uniform float uTall; varying float vK;
        void main() {
          vK = position.y + .5; vec2 p = vec2(position.x + 540., 1920. + (1. - vK) * uTall);
          p.y -= lift(vec2(p.x, 1920.)); gl_Position = vec4(p.x / 540. - 1., 1. - p.y / 960., 0., 1.);
        }`,
      fragmentShader: `varying float vK;
        void main() {
          float d = (1. - vK) * 150.; float wall = clamp(14.5 - d, 0., 1.); vec3 c = vec3(.42, .55, .23) * wall;
          gl_FragColor = vec4(c, max(wall, vK * vK * .85));
        }`,
    }),
  );
}
/** 垫在最底下的一张荧光绿：页面震的时候，四边不露底。 */
function createSpare() {
  return new THREE.Mesh(
    plane,
    new THREE.ShaderMaterial({
      ...blend,
      uniforms: { uColor: { value: rgb("#c8e98c") } },
      vertexShader: `void main() { gl_Position = vec4(position.xy * 2., 0., 1.); }`,
      fragmentShader: `uniform vec3 uColor; void main() { gl_FragColor = vec4(uColor, 1.); }`,
    }),
  );
}

/** 手指在这一刻的样子：在哪、多大、压得多扁、多实。 */
function handAt(t) {
  const down = (u) => seg(u, AT.touch - 0.15, AT.touch - 0.03, ease.outCubic);
  const off = seg(t, AT.let, AT.let + 0.06, ease.outQuad);
  const firm = seg(t, AT.touch - 0.03, AT.jam, smooth) * (1 - seg(t, AT.let, AT.let + 0.03));
  // 页面不动了，手指还在往上蹭；顶不动，就在原地松手，不往字上走
  const slip = (u) => 34 * seg(u, AT.jam, AT.let, ease.inQuad);
  const y = (u) =>
    HAND[1] +
    200 * (1 - down(u)) -
    (u < AT.let ? pull(u) + slip(u) : pull(AT.let - 1e-4) + slip(AT.let));
  return {
    x: HAND[0],
    y: y(t),
    size: 1.25 * (1 + 0.5 * (1 - down(t)) + 0.45 * off) * (1 - 0.1 * firm),
    flat: 1 - 0.18 * firm,
    alpha: down(t) * (1 - off),
    tail: 50 * firm - speedOf(y, t) * 0.05,
    ring: seg(t, AT.jam - 0.01, AT.jam + 0.16),
    dark: 1,
  };
}

/** 一行字从镜头前面砸到纸上，每个字的影子跟着收拢。zoom 是这组字被放大了几倍。 */
export function slam(row, t, camera, zoom) {
  const { line, group, glyphs, at, lower } = row;
  const away = short(t, at, { lead: 0.09, freq: 4.4, damping: 0.6 });
  const on = t > at - 0.09;
  group.visible = on;
  for (const each of glyphs) each.shade.visible = on;
  if (!on) return;
  const jolt = lower ? 0 : 30 * knock(t, AT.bottom - 0.012); // 第二行砸下来，第一行跟着一跳
  const grow = 1 + 0.025 * (t - at) + 0.45 * Math.min(away, 0);
  const flat = dent(t);
  const sink = (lower ? 0.09 : 0.26) * line.h * flat;
  const rise = (lower ? -150 : 60) * away + jolt - sink;
  group.position.set(line.cx - 540, 960 - line.cy + rise, 1150 * Math.max(away, 0) ** 1.15);
  group.scale.set(grow * (1 + 0.04 * flat), grow * (1 - 0.18 * flat), 1);
  if (lower) group.rotation.set(0.7 * away, -0.35 * away, -0.12 * away);
  else group.rotation.set(-0.5 * away, 0.4 * away, 0.14 * away);
  const step = stagger(0.018, glyphs.length);
  const front = new THREE.Vector3();
  const side = new THREE.Vector3();
  glyphs.forEach(({ mesh, shade, em, spot, off }, k) => {
    const lag = short(t, at + step * (k + 1), { lead: 0.075, freq: 5, damping: 0.42 });
    const tall = 1 - 0.1 * lag;
    const small = Math.min(1, em[0] / 300); // 字小了，厚度和影子也跟着小
    mesh.scale.set(em[0], em[1] * tall, 520 * small);
    const above = 60 * Math.max(lag, 0);
    mesh.position.set(spot[0] - off[0], spot[1] - off[1] * tall, above);
    mesh.u.uDepth.value = THICK;
    mesh.u.uAlpha.value = lower ? seg(t, at - 0.09, at - 0.06) : 1;
    mesh.updateWorldMatrix(true, false);
    front.set(0, 0, 0).applyMatrix4(mesh.matrixWorld);
    const [right, below] = [16 * small + front.z * 0.2, 26 * small + front.z * 0.34];
    shade.position.set(front.x + right, front.y - below, 0);
    shade.scale.set(em[0] * grow, em[1] * grow * (1 - 0.18 * flat), 1);
    shade.u.uSoft.value = 0.012 + 0.1 * clamp(front.z / 900);
    shade.u.uAlpha.value = 0.42 / (1 + front.z / 260);
    // 看得见多宽的侧壁就叠多少层
    front.set(0, 0, 0).applyMatrix4(mesh.matrixWorld).project(camera);
    side.set(0, 0, THICK).applyMatrix4(mesh.matrixWorld).project(camera).sub(front);
    const wall = Math.hypot(side.x * 540, side.y * 960) * zoom;
    mesh.count = mesh.u.uN.value = Math.round(clamp(4 + wall / 2, 8, Math.min(LAYERS, 28)));
  });
}

/** 搭好这一页。words 是那两行字、finger 是手指（都是 code/things.js 的 thing）。 */
export function createRubber(canvas, { words, finger }) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(1);
  renderer.setSize(WIDTH, HEIGHT, false);
  // 整页画得比屏幕大一半，拉长了也利
  const target = new THREE.WebGLRenderTarget(SOFT ? 1080 : 1620, SOFT ? 1920 : 2880, {
    samples: SOFT ? 0 : 4,
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
  });
  const page = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(VIEW, WIDTH / HEIGHT, 10, 9000);
  const type = new THREE.Group(); // 两行字和它们的影子，一起挪
  page.add(type);
  let rows = [];
  let atlas;

  const out = new THREE.Scene();
  const eye = new THREE.Camera();
  const warp = {
    uPull: { value: 0 },
    uSquash: { value: 0 },
    uShake: { value: new THREE.Vector2() },
    uMap: { value: target.texture },
  };
  const sheet = createSheet(warp);
  const lip = createLip(warp);
  const spare = createSpare();
  sheet.renderOrder = 10;
  lip.renderOrder = 9;
  spare.renderOrder = 0;
  for (const each of [sheet, lip, spare]) each.frustumCulled = false;
  const dot = createFinger();
  const touch = new THREE.Group(); // 这一层的单位就是画面的像素，手指在里面挪
  touch.matrixAutoUpdate = false;
  touch.add(dot.mesh);
  out.add(sheet, lip, spare, touch);

  /** 镜头一直在慢慢绕，字的厚度看得见；每一砸震一下。 */
  function look(t) {
    let [x, y, turn] = [0, 0, 0];
    [
      [AT.top, 26],
      [AT.bottom, 34],
    ].forEach(([at, amount], i) => {
      const [a, b, c] = quake(t, at, { amount: amount * 0.8, decay: 11, seed: 3 + i });
      x += a;
      y += b - amount * knock(t, at, { freq: 6, decay: 13 });
      turn += c;
    });
    const yaw = lerp(-0.13, 0.07, t / 1.1);
    const pitch = lerp(0.1, 0.05, t / 1.1);
    camera.position.set(
      Math.sin(yaw) * DISTANCE,
      Math.sin(pitch) * DISTANCE,
      DISTANCE * Math.cos(yaw) * Math.cos(pitch),
    );
    camera.up.set(0, 1, 0);
    camera.lookAt(0, 0, 0);
    camera.position.x += x;
    camera.position.y += y;
    camera.rotateZ(turn * 0.012);
    camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
  }
  /** 砸下来的几行字在画面上占多大一块，跟着页面一起抬。 */
  function boxOfWords(t) {
    const boxes = [];
    for (const { line, group } of rows.filter((row) => row.group.visible)) {
      const corners = [-0.5, 0.5].flatMap((x) =>
        [-0.5, 0.5].map((y) =>
          new THREE.Vector3(x * line.w, y * line.h, THICK * 520).applyMatrix4(group.matrixWorld),
        ),
      );
      const box = boxOf(corners, camera);
      if (box) boxes.push(box);
    }
    const onPage = (y) => 1920 - (1920 - (y - lift(y, pull(t)))) * (1 - squash(t));
    return boxes.map(([left, top, right, bottom]) => [left, onPage(top), right, onPage(bottom)]);
  }

  return {
    /** 换上排好的字。lines 是 type.js 排出来的行，多带一个 at（什么时候砸）和 lower（是不是下面那行）。 */
    write(lines) {
      for (const each of rows.flatMap((row) => row.glyphs))
        for (const mesh of [each.mesh, each.shade]) mesh.material.dispose();
      atlas?.dispose();
      type.clear();
      const chars = [...new Set(lines.flatMap((line) => line.glyphs.map((each) => each.char)))];
      const cols = Math.max(2, Math.ceil(Math.sqrt(chars.length)));
      const cell = Math.min(1000, Math.floor(4096 / cols) - 24); // 字多了每个画小一点，一张图放得下
      const font = letters(chars.length ? chars : [" "], { size: cell * 0.9, cell, cols, gap: 24 });
      atlas = new THREE.CanvasTexture(font.canvas);
      atlas.premultiplyAlpha = true;
      atlas.generateMipmaps = true;
      atlas.minFilter = THREE.LinearMipmapLinearFilter;
      atlas.anisotropy = 8;
      rows = lines.map((line) => {
        const group = new THREE.Group();
        type.add(group);
        const glyphs = line.glyphs.map((each) => {
          const place = font.cells[each.char];
          const [u0, v0, u1, v1] = place.ink;
          const em = [each.kx * 1000, each.ky * 1000];
          const mesh = glyph(atlas, place, line.lower ? 21 : 20);
          const shade = glyphShadow(atlas, place, 10);
          mesh.u.uFace.value.copy(rgb("#141414"));
          mesh.u.uWall.value.copy(rgb("#3f5522"));
          type.add(shade);
          group.add(mesh);
          return {
            mesh,
            shade,
            em,
            spot: [each.cx - line.cx, line.cy - each.cy], // 在这一行里的位置
            off: [
              ((u0 + u1) / 2 - 0.5) * place.box * em[0],
              ((v0 + v1) / 2 - 0.5) * place.box * em[1],
            ], // 墨迹的正中离字框的正中多远
          };
        });
        return { line, group, glyphs, at: line.at, lower: line.lower };
      });
    },
    /** 画第 t 秒。header 是字上面那行时间码的框，center 是缩放、转动绕着的地方。 */
    draw(t, header, center) {
      look(t);
      // 先照没挪过的样子砸，再整组挪
      type.matrixAutoUpdate = false;
      type.matrix.identity();
      for (const row of rows) slam(row, t, camera, words.value("scale"));
      if (t < AT.back) words.at(union([header, ...boxOfWords(t)]), center);
      words.carry(type, camera);
      renderer.setClearColor(LIME, 1);
      renderer.setRenderTarget(target);
      renderer.render(page, camera);

      const pulled = pull(t);
      const [x, y] = quake(t, AT.home, { amount: 24, freq: 26, decay: 13, seed: 6 });
      const back = 16 * knock(t, AT.home, { freq: 8, decay: 16 });
      const jam = 14 * knock(t, AT.jam, { freq: 11, decay: 26 });
      warp.uPull.value = pulled;
      warp.uSquash.value = squash(t);
      warp.uShake.value.set(x, y + back - jam);
      spare.visible = pulled <= 0.05;
      lip.visible = pulled > 0.05;
      const hand = handAt(t);
      dot.pose(hand);
      if (hand.alpha > 0.001) {
        const [across, down] = [77 * hand.size, 77 * hand.size * hand.flat];
        finger.at([hand.x - across, hand.y - down, hand.x + across, hand.y + down]);
      }
      const [a, b, c, d, e, f] = finger.matrix();
      touch.matrix.set(a, c, 0, e, b, d, 0, f, 0, 0, 1, 0, 0, 0, 0, 1);
      touch.matrixWorldNeedsUpdate = true;
      renderer.setRenderTarget(null);
      renderer.setClearColor(VOID, 1);
      renderer.render(out, eye);
    },
  };
}
