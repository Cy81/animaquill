// 收尾：镜头从满屏的那一刻猛地往后拉，才看见它只是一小块；几百块真界面从身边飞过去，拼成一个“有”。最后一块由“人”踩着飞来，咔。
// 界面的图是提前拍好的（图 all-atlas，每一块在图的哪里见 atlas.js）；一块一块的位置在这里逐个算，画的办法在 word-glsl.js。
import * as THREE from "three";
import { clamp, ease, lerp, noise, quake, random, seg, smooth, spring } from "../../code/motion.js";
import { createRen, crouch, mix, STAND } from "../../code/ren.js";
import { movable } from "../../code/stage.js";
import { boxOf, thing } from "../../code/things.js";
import { LIVE, PAGE, SIZE, SLOTS } from "./atlas.js";
import { box } from "./eight.js";
import { BURST, CLICK, LENGTH, OFF, PULL } from "./times.js";
import { BLUR, BRIGHT, DUST_F, DUST_V, FINISH, FULL, RAYS, TILE_F, TILE_V } from "./word-glsl.js";
import { CENTER, STROKES } from "./you.js";

const W = 1080,
  H = 1920,
  FOV = 40;
/** 镜头退到最后离字多远：这么远的时候，世界里的 1 正好是画面上的 1 像素。 */
const FAR = H / 2 / Math.tan((FOV * Math.PI) / 360);
const K = 0.88, // 字放大几倍（千分之一个字 → 世界）
  MID = [0, 10], // 字的正中在世界的哪里
  CELL = 20, // 拼字的格子，单位是千分之一个字
  COLS = 48,
  ROWS = 48,
  LOW = -100;
const HERO = { col: 13, row: 11, w: 4, h: 7 }, // 镜头退出来的那一块
  LAST = { col: 17, row: 44, w: 8, h: 3 }; // 最后嵌进去的那一块，在撇的顶上
/** 几种大小的块各最多多少个，从大往小摆，剩下的缝用小块填满。 */
const KINDS = [
  [5, 3, 12],
  [4, 3, 22],
  [3, 4, 12],
  [3, 3, 18],
  [4, 2, 20],
  [3, 2, 36],
  [2, 3, 22],
  [2, 2, 60],
  [2, 1, 999],
  [1, 2, 999],
  [1, 1, 999],
];
const at = ({ col, row, w, h }) => ({
  x: MID[0] + ((col + w / 2) * CELL - CENTER[0]) * K,
  y: MID[1] + (LOW + (row + h / 2) * CELL - CENTER[1]) * K,
  w: w * CELL * K - 2.4,
  h: h * CELL * K - 2.4,
});

/** 一行字从头一个到最后一个有多宽。 */
const widthOf = ({ firstChild: a, lastChild: b }) =>
  a ? b.offsetLeft + b.offsetWidth - a.offsetLeft : 0;

/** 把“有”铺满大大小小的块。 */
function tiles() {
  const pen = new OffscreenCanvas(4, 4).getContext("2d"),
    paths = STROKES.map((d) => new Path2D(d)),
    free = Array.from({ length: ROWS }, (_, j) =>
      Array.from({ length: COLS }, (cell, i) =>
        paths.some((p) => pen.isPointInPath(p, (i + 0.5) * CELL, LOW + (j + 0.5) * CELL)),
      ),
    ),
    r = random(20),
    fits = (i, j, w, h) => {
      for (let a = 0; a < w; a++)
        for (let b = 0; b < h; b++) if (!free[j + b]?.[i + a]) return false;
      return true;
    },
    out = [];
  const take = (one) => {
    for (let a = 0; a < one.w; a++)
      for (let b = 0; b <= (one === LAST ? one.h : one.h - 1); b++)
        if (free[one.row + b]) free[one.row + b][one.col + a] = false;
    out.push({ ...one, ...at(one), cols: one.w, rows: one.h });
  };
  take(HERO);
  take(LAST);
  const spots = [];
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) spots.push([r(), i, j]);
  spots.sort((a, b) => a[0] - b[0]);
  for (const [w, h, most] of KINDS) {
    let n = 0;
    for (const [, col, row] of spots)
      if (n < most && fits(col, row, w, h)) {
        take({ col, row, w, h });
        n++;
      }
  }
  return out;
}

/** 每一块贴大图上的哪里：挑有东西的地方，不要一片空白。 */
async function cuts(list, picture) {
  const small = new OffscreenCanvas(SIZE[0] / 8, SIZE[1] / 8),
    pen = small.getContext("2d", { willReadFrequently: true });
  pen.drawImage(picture, 0, 0, small.width, small.height);
  const { data } = pen.getImageData(0, 0, small.width, small.height),
    r = random(8);
  for (let k = 0; k < data.length; k += 4)
    if (data[k] > 235 && data[k + 1] < 30 && data[k + 2] > 235)
      throw new Error(
        "素材 all-atlas 里有洋红色的空格子：那几格没贴上界面，照 atlas.js 里的 SLOTS 把图补上",
      );
  const busy = (x, y, w, h) => {
    let sum = 0,
      square = 0,
      color = 0,
      n = 0;
    for (let j = y / 8; j < (y + h) / 8; j++)
      for (let i = x / 8; i < (x + w) / 8; i++) {
        const k = (Math.floor(j) * small.width + Math.floor(i)) * 4,
          [a, b, c] = [data[k], data[k + 1], data[k + 2]],
          v = (a + b + c) / 3;
        sum += v;
        square += v * v;
        color += Math.max(a, b, c) - Math.min(a, b, c);
        n++;
      }
    return Math.sqrt(Math.max(0, square / n - (sum / n) ** 2)) + 0.12 * (color / n);
  };
  const hero = SLOTS.find((s) => s.shot === "hero"),
    rest = SLOTS.filter((s) => s !== hero);
  return list.map((one, i) => {
    let got,
      best = -1;
    // 大多数块是会动的：在一格里裁出它的长宽比（小块只裁一角，看得清），记下从第几格开始放。剩下的在着色器里慢慢滚
    if (i > 0 && r() < 0.85) {
      const k =
          Math.min((LIVE.w - 4) / one.w, (LIVE.h - 4) / one.h) *
          (one.cols * one.rows > 3 ? 1 : 0.62),
        w = one.w * k,
        h = one.h * k,
        x = 2 + (LIVE.w - 4 - w) * 0.4,
        y = 2 + (LIVE.h - 4 - h) * 0.3;
      const pick = r(); // 大多是界面，小画面零星几块
      one.live = [
        LIVE.starts[
          pick < 0.86 ? Math.floor((pick / 0.86) * 6) : 6 + Math.floor(((pick - 0.86) / 0.14) * 6)
        ],
        Math.floor(r() * LIVE.each),
      ];
      return [x, y, x + w, y + h];
    }
    if (i === 0) got = [hero.page * PAGE[0] + hero.x, hero.y, hero.w, hero.h];
    else
      for (let n = 0; n < 9; n++) {
        const s = rest[Math.floor(r() * rest.length)],
          k = Math.min(s.w / one.w, s.h / one.h, one.cols * one.rows > 5 ? 2.6 : 3.4),
          w = one.w * k,
          h = one.h * k,
          x = s.page * PAGE[0] + s.x + r() * (s.w - w),
          y = s.y + r() * (s.h - h),
          score = busy(x, y, w, h) * (0.6 + 0.8 * r()) * (s.name ? 1 : 0.12);
        if (score > best) [best, got] = [score, [x, y, w, h]];
      }
    const [x, y, w, h] = got;
    return [x / SIZE[0], y / SIZE[1], (x + w) / SIZE[0], (y + h) / SIZE[1]];
  });
}

export async function createWord(canvas, words, names) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: "high-performance",
  });
  renderer.setSize(W, H, false);
  renderer.autoClear = false;
  const target = (w, h, more) =>
      new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...more }),
    sheet = target(W, H, { samples: 4, depthBuffer: true }),
    [raysTo, bloomA, bloomB] = [0, 1, 2].map(() => target(W / 4, H / 4));
  const picture = await createImageBitmap(await (await fetch(aq.asset("all-atlas"))).blob(), {
      imageOrientation: "none",
    }),
    list = tiles(),
    rects = await cuts(list, picture),
    r = random(77);
  const atlas = new THREE.Texture(picture);
  Object.assign(atlas, {
    flipY: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    anisotropy: 8,
    needsUpdate: true,
  });

  /* ---------- 块 ---------- */
  const [hero, final] = list,
    many = list.length;
  list.forEach((one, i) => {
    const far = Math.hypot(one.x - hero.x, one.y - hero.y) / 1000;
    // 什么时候落下：离镜头退出来的那一块越远越晚，凑到四分之一拍上，一阵一阵的
    const raw = BURST + 0.2 + 0.55 * far + (r() - 0.5) * 0.26,
      beat = Math.round(raw / 0.1) * 0.1;
    one.land =
      i === 0 ? 0 : i === 1 ? CLICK : clamp(lerp(raw, beat, 0.6), BURST + 0.12, CLICK - 0.1);
    one.long = Math.min(0.5 + 0.35 * r(), one.land - BURST + 0.03);
    one.from = { a: r() * 6.283, r: 200 + 1500 * r() ** 0.9, z: lerp(300, FAR * 0.95, r()) };
    if (i > 1 && r() < 0.3)
      Object.assign(one.from, { r: 130 + 420 * r(), z: lerp(-260, 480, r()) }); // 有一些就从眼前冒出来
    // 灯从下往上、从远到近一片一片灭，灭到“人”脚下
    one.off =
      OFF + 0.17 * (1 - clamp(Math.hypot(one.x - final.x, one.y - final.y) / 1150)) + 0.03 * r();
    one.axis = new THREE.Vector3(r() - 0.5, r() - 0.5, (r() - 0.5) * 0.6).normalize();
    one.turns = (r() < 0.5 ? -1 : 1) * (0.5 + 1.1 * r());
    one.z = i < 2 ? 6 : r() * 16;
  });
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  geometry.setAttribute(
    "aCut",
    new THREE.InstancedBufferAttribute(new Float32Array(rects.flat()), 4),
  );
  geometry.setAttribute(
    "aSize",
    new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((one) => [one.w, one.h])), 2),
  );
  const glow = new THREE.InstancedBufferAttribute(new Float32Array(many * 3), 3);
  geometry.setAttribute("aGlow", glow);
  // 边的颜色：大多是冷白，零星几块荧光绿、朱红
  list.forEach((one, i) => {
    const c = r();
    glow.setZ(i, i === 1 ? 1 : c < 0.16 ? 1 : c < 0.23 ? 2 : 0);
  });
  geometry.setAttribute(
    "aLive",
    new THREE.InstancedBufferAttribute(
      new Float32Array(list.flatMap((one, i) => one.live ?? [-1, i && 1 + (i % 7)])),
      2,
    ),
  );
  const raw = (vertexShader, fragmentShader, uniforms, more) =>
    new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader,
      fragmentShader,
      uniforms,
      ...more,
    });
  const whole = thing("big", "拼成的有"),
    CLIP = new THREE.Matrix4(); // 整个字在画面上能挪、能缩放、能转
  const T = {
    uMove: { value: CLIP },
    uT: { value: 0 },
    uGlowUp: { value: 1 },
    uHeart: { value: new THREE.Vector2(540, 1010) },
  };
  const skin = raw(TILE_V, TILE_F, {
      uMove: T.uMove,
      uT: T.uT,
      uAtlas: { value: atlas },
      uEye: { value: new THREE.Vector3() },
      uLit: { value: 0 },
      uFrom: { value: new THREE.Vector2(final.x, final.y) },
    }),
    mesh = new THREE.InstancedMesh(geometry, skin, many);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  // 空气里的亮点
  const dust = new THREE.BufferGeometry(),
    specks = 260;
  dust.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      Array.from({ length: specks }, () => [
        (r() - 0.5) * 2200,
        (r() - 0.5) * 2600 - 200,
        lerp(-300, FAR * 0.9, r()),
      ]).flat(),
      3,
    ),
  );
  dust.setAttribute(
    "aBig",
    new THREE.Float32BufferAttribute(
      Array.from({ length: specks }, () => 0.5 + 1.8 * r() ** 3),
      1,
    ),
  );
  const points = new THREE.Points(
    dust,
    raw(DUST_V, DUST_F, T, {
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.SrcAlphaFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    }),
  );
  points.frustumCulled = false;
  scene.add(points);
  const camera = new THREE.PerspectiveCamera(FOV, W / H, 8, 9000);

  /* ---------- 整屏的几步 ---------- */
  const flat = new THREE.Scene(),
    eye = new THREE.Camera(),
    shape = new THREE.BufferGeometry();
  shape.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
  );
  const paper = new THREE.Mesh(shape);
  paper.frustumCulled = false;
  flat.add(paper);
  const step = (fragment, uniforms) =>
      raw(FULL, fragment, uniforms, { depthTest: false, depthWrite: false }),
    pass = (material, to) => {
      paper.material = material;
      renderer.setRenderTarget(to);
      renderer.render(flat, eye);
    },
    from = { value: sheet.texture };
  const rays = step(RAYS, { ...T, uTiles: from }),
    bright = step(BRIGHT, { uTiles: from }),
    blurX = step(BLUR, {
      uFrom: { value: bloomA.texture },
      uStep: { value: new THREE.Vector2(5.5 / W, 0) },
    }),
    blurY = step(BLUR, {
      uFrom: { value: bloomB.texture },
      uStep: { value: new THREE.Vector2(0, 5.5 / H) },
    }),
    finish = step(FINISH, {
      ...T,
      uTiles: from,
      uRays: { value: raysTo.texture },
      uBloom: { value: bloomA.texture },
      uFlash: { value: 0 },
      uRing: { value: 0 },
      uHit: { value: new THREE.Vector2() },
    });

  /* ---------- 盖在上面的：踩着最后一块的“人”，和大字 ---------- */
  const over = box("width:1080px;height:1920px;overflow:hidden"),
    who = movable("rider", "字顶上的人"),
    text = movable("last", "收尾的话"),
    mark = movable("brand", "软件名"),
    ren = createRen(),
    ride = box("width:1080px;height:1920px;transform-origin:0 0", ren.el); // 字被挪走，站在上面的“人”跟着走
  who.el.append(ride);
  // 字后面垫一层淡淡的暗，飞过的界面不抢字
  const veil = box(
    "width:1080px;height:420px;background:linear-gradient(#0a0828cc, #0a0828b0 62%, #0a082800)",
  );
  over.append(veil, who.el, text.el, mark.el);
  // 两行：软件的名字，它是什么
  const plates = names.map((line, i) => {
    const el = document.createElement("div");
    el.className = i ? "what" : "brand";
    el.innerHTML = [...line].map((c) => `<span>${c}</span>`).join("");
    mark.el.append(el);
    return el;
  });
  const lines = words.map((line, i) => {
    const el = document.createElement("div");
    el.className = "last";
    if (i) el.style.cssText = "font-size:196px;top:150px;left:54px";
    el.innerHTML = [...line].map((c) => `<span>${c}</span>`).join("");
    text.el.append(el);
    return {
      el,
      letters: [...el.children],
      at: i ? CLICK : PULL,
      until: i ? OFF + 0.12 : CLICK - 0.04,
    };
  });

  /* ---------- 动 ---------- */
  const place = new THREE.Matrix4(),
    spin = new THREE.Quaternion(),
    still = new THREE.Quaternion(),
    where = new THREE.Vector3(),
    size = new THREE.Vector3(),
    tilt = new THREE.Euler();
  /** 第 i 块这一刻在哪、怎么歪，写进 where、spin；给回落没落下、刚落下多亮。 */
  function move(one, i, t) {
    const v = t - one.land,
      k = clamp(1 + v / one.long);
    if (i === 0 || v >= 0) {
      const bounce = i === 0 ? 0 : Math.exp(-v * 13) * Math.cos(v * 40) * (i === 1 ? 46 : 30);
      where.set(one.x, one.y, one.z + bounce);
      spin.identity();
      return { size: 1, glow: i === 0 ? 0 : Math.exp(-v * (i === 1 ? 4 : 13)) };
    }
    if (i === 1) {
      // 最后一块：从右上角冲下来，兜一个弯，平平地滑进去
      const u = seg(t, CLICK - 0.72, CLICK),
        e = ease.inOutQuad(u),
        a = 1 - e;
      where.set(
        one.x + 1000 * a - 120 * Math.sin(e * Math.PI),
        one.y - 420 * a * a + 120 * Math.sin(u * Math.PI) * a,
        one.z + 900 * a,
      );
      spin.setFromEuler(tilt.set(0.5 * a, -0.5 * a, -0.55 * Math.sin(u * Math.PI * 1.3) * a));
      return { size: 1 + 0.25 * a, glow: 0.1, hide: t < CLICK - 0.72 };
    }
    const e = k ** 2.4,
      a = one.from.a + (1 - e) * 1.5,
      far = one.from.r * (1 - e);
    where.set(
      lerp(hero.x * 0.5 + Math.cos(a) * far, one.x, e),
      lerp(hero.y * 0.5 + Math.sin(a) * far * 1.25, one.y, e),
      lerp(one.from.z, one.z + 40, e),
    );
    spin
      .setFromAxisAngle(one.axis, one.turns * 6.283 * (1 - e) ** 1.2)
      .slerp(still, smooth((e - 0.7) / 0.3));
    return {
      size: lerp(3.4, 1, e ** 0.7) * smooth((t - one.land + one.long) / 0.07),
      glow: 0,
      hide: k <= 0,
    };
  }
  const NEAR = (FAR * hero.w) / W; // 离这么近时，那一块正好占满画面
  /** 镜头退了几成：先往后一退，看见整张画面只是一小块界面，停一下；再猛地退到底。 */
  const STEP = 0.4,
    HOLD = NEAR * (FAR / NEAR) ** (STEP + 0.012),
    back = (t) =>
      STEP * seg(t, PULL, PULL + 0.1, ease.outCubic) +
      0.012 * seg(t, PULL + 0.1, BURST) +
      (1 - STEP - 0.012) * (1 - (1 - seg(t, BURST, CLICK - 0.02)) ** 2.6);
  const SAME = [1, 0, 0, 1, 0, 0];
  let moved = SAME,
    wide;
  const view = new THREE.Matrix4(),
    model = new THREE.Matrix4();
  const screen = (p) => {
      const q = p.clone().project(camera);
      return [(q.x + 1) * 540, (1 - q.y) * 960];
    },
    shift = ([x, y]) => [
      moved[0] * x + moved[2] * y + moved[4],
      moved[1] * x + moved[3] * y + moved[5],
    ],
    corners = [
      [-0.5, -0.5],
      [0.5, -0.5],
      [-0.5, 0.5],
      [0.5, 0.5],
    ].map(([a, b]) => new THREE.Vector3(MID[0] + a * 900, MID[1] + b * 850, 0));

  return {
    over,
    /** t 是场景的秒。给回满屏的那些东西该缩成什么样（CSS 的 matrix3d）；缩得够小、换成图里的那一块以后，什么也不给。 */
    draw(t) {
      const e = back(t),
        d = NEAR * (FAR / NEAR) ** e * (1 + 0.09 * seg(t, CLICK, LENGTH, ease.inOutQuad)),
        pan = (d - HOLD) / (FAR - HOLD),
        swing = Math.sin(seg(t, BURST, CLICK - 0.06, ease.inOutQuad) * Math.PI),
        q = quake(t, CLICK, { amount: 40, decay: 8 }),
        after = Math.max(0, t - CLICK);
      const cx = lerp(hero.x, 0, clamp(pan)),
        cy = lerp(hero.y, 0, clamp(pan)),
        yaw = -0.62 * swing + 0.3 * seg(t, CLICK + 0.05, LENGTH + 0.3, ease.inOutQuad),
        pitch = -0.2 * swing - 0.1 * seg(t, CLICK + 0.05, LENGTH + 0.3, ease.inOutQuad);
      camera.position.set(
        cx + Math.sin(yaw) * d + q[0],
        cy + Math.sin(pitch) * d + q[1],
        hero.z + 6 + Math.cos(yaw) * Math.cos(pitch) * d,
      );
      camera.up.set(Math.sin(0.12 * swing), Math.cos(0.12 * swing), 0);
      camera.lookAt(cx + q[0], cy + q[1], 0);
      camera.updateMatrixWorld();

      // 人把整个字挪开了：界面飞进来的时候，慢慢从原来的地方过渡到挪过的地方
      const around = t >= BURST && boxOf(corners, camera);
      if (around) whole.at(around);
      const much = whole.moved() ? seg(t, BURST, BURST + 0.4, smooth) : 0;
      moved = much ? whole.matrix().map((v, i) => lerp(SAME[i], v, much)) : SAME;
      const [a, b, c, d2, e2, f2] = moved,
        [w, h] = [W / 2, H / 2];
      CLIP.set(
        a,
        (-c * h) / w,
        0,
        (a * w + c * h + e2) / w - 1,
        (-b * w) / h,
        d2,
        0,
        1 - (b * w + d2 * h + f2) / h,
        0,
        0,
        1,
        0,
        0,
        0,
        0,
        1,
      );

      let rider;
      list.forEach((one, i) => {
        const now = move(one, i, t),
          k = now.hide ? 0 : now.size;
        size.set(one.w * k, one.h * k, 5 * Math.max(k, 0.001));
        mesh.setMatrixAt(i, place.compose(where, spin, size));
        glow.setXY(i, now.glow, 1 - 0.94 * seg(t, one.off, one.off + 0.035));
        if (i === 1 && !now.hide)
          rider = {
            foot: where
              .clone()
              .add(new THREE.Vector3(0, (one.h / 2) * now.size, 8).applyQuaternion(spin)),
            up: new THREE.Vector3(0, 1, 0).applyQuaternion(spin),
            size: now.size,
          };
      });
      mesh.instanceMatrix.needsUpdate = glow.needsUpdate = true;
      skin.uniforms.uEye.value.copy(camera.position);
      skin.uniforms.uLit.value = after;
      T.uT.value = t;
      const dark = seg(t, OFF, LENGTH - 0.03);
      T.uGlowUp.value = lerp(1, 0.5, seg(t, CLICK, CLICK + 0.35, ease.outQuad)) * (1 - 0.95 * dark);
      const heart = shift(screen(new THREE.Vector3(MID[0], MID[1] + 20, -60)));
      T.uHeart.value.set(heart[0], heart[1]);
      const hit = shift(screen(new THREE.Vector3(final.x, final.y, 0)));
      finish.uniforms.uHit.value.set(...hit);
      finish.uniforms.uRing.value = clamp(after / 0.7) % 1;
      finish.uniforms.uFlash.value = after > 0 ? 0.16 * Math.exp(-after * 12) : 0;

      renderer.setRenderTarget(sheet);
      renderer.setClearColor(0, 0);
      renderer.clear();
      renderer.render(scene, camera);
      pass(rays, raysTo);
      pass(bright, bloomA);
      pass(blurX, bloomB);
      pass(blurY, bloomA);
      pass(finish, null);

      // 踩着最后一块的“人”
      ren.set({ show: false });
      who.at();
      if (rider) {
        const [x, y] = screen(rider.foot),
          [ux, uy] = screen(rider.foot.clone().addScaledVector(rider.up, 60)),
          near = FAR / camera.position.distanceTo(rider.foot),
          s = after > 0 ? spring(after, { freq: 3.4, damping: 0.34 }) : 0,
          surf = {
            ...STAND,
            hip: [-30, 470],
            top: [70, 720],
            fl: [-420, 0],
            fr: [380, 0],
            bl: 0.7,
            br: 0.6,
          },
          boss = { ...STAND, fl: [-430, 0], fr: [430, 0], hip: [0, 560], top: [0, 900] }; // 两腿一叉
        ren.set({
          x,
          y: y + 3,
          h: 146 * near,
          pose:
            after > 0
              ? mix(
                  mix(surf, crouch(1), clamp(after / 0.05)),
                  after > 0.4
                    ? mix(
                        { ...STAND, top: [-30, 945] },
                        boss,
                        clamp(spring(after - 0.4, { freq: 3.4, damping: 0.4 }), 0, 1.2),
                      )
                    : { ...STAND, top: [-30, 945] },
                  clamp(s, 0, 1.2),
                )
              : surf,
          rot: (Math.atan2(ux - x, y - uy) * 180) / Math.PI,
          pivot: 0,
          sy: after > 0 ? lerp(0.8, 1, s) : 1,
          sx: after > 0 ? lerp(1.15, 1, s) : 1,
          look:
            t > OFF + 0.08
              ? [0, 0]
              : after > 0.45
                ? [noise(t * 1.4, 4) * 0.5, 1]
                : after > 0.12
                  ? [lerp(-0.9, 0.9, smooth((after - 0.14) / 0.24)), 0.2]
                  : [-0.8, -0.5],
          mood:
            after > 0 && after < 0.12 ? "shut" : t > OFF + 0.08 || after < 0.45 ? "wide" : "happy",
        });
        ride.style.transform = moved === SAME ? "" : `matrix(${moved.join(",")})`;
        const [l, top, right, low] = ren.box(),
          four = [
            [l, top],
            [right, top],
            [l, low],
            [right, low],
          ].map(shift),
          xs = four.map((p) => p[0]),
          ys = four.map((p) => p[1]);
        who.at([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
      }
      for (const { el, letters, at: begin, until } of lines) {
        const on = t >= begin && t < until,
          out = seg(t, until - 0.1, until, ease.inCubic);
        el.style.display = on ? "" : "none";
        if (!on) continue;
        letters.forEach((span, i) => {
          const u = t - begin - i * (begin === PULL ? 0.045 : 0.06),
            k = spring(u, { freq: 4.6, damping: 0.5 });
          span.style.opacity = clamp(u / 0.04) * (1 - out);
          span.style.transform = `translateY(${((1 - k) * 70 - out * 60).toFixed(1)}px) scale(${lerp(1.5, 1, k).toFixed(3)})`;
        });
      }
      veil.style.opacity = seg(t, BURST, BURST + 0.1) * (1 - seg(t, CLICK - 0.35, CLICK));
      text.at(t < CLICK ? [60, 160, 1000, 290] : [60, 150, 860, 350]);

      // 软件的名字、它是什么：跟着“它也有”一个字一个字落在大字的下面，灯灭的时候一起收
      const named = t >= CLICK + 0.06 && t < OFF + 0.12;
      for (const el of plates) {
        el.style.display = named ? "" : "none";
        if (!named) continue;
        [...el.children].forEach((span, i) => {
          const u = t - CLICK - 0.06 - i * 0.018,
            k = spring(u, { freq: 4.6, damping: 0.55 });
          span.style.opacity = clamp(u / 0.04) * (1 - seg(t, OFF + 0.02, OFF + 0.12));
          span.style.transform = `translateY(${((1 - k) * -80).toFixed(1)}px)`;
        });
      }
      if (named) {
        wide ??= Math.max(80, ...plates.map(widthOf));
        mark.at([540 - wide / 2, 1384, 540 + wide / 2, 1552]);
      } else mark.at();

      if (t >= BURST + 0.03) return undefined;
      // 满屏的那些网页元素贴在那一块上，和镜头里看到的一丝不差
      const k = hero.w / W;
      model.set(
        k,
        0,
        0,
        hero.x - 540 * k,
        0,
        -k,
        0,
        hero.y + 960 * k,
        0,
        0,
        1,
        hero.z + 6,
        0,
        0,
        0,
        1,
      );
      view
        .set(540, 0, 0, 540, 0, -960, 0, 960, 0, 0, 1, 0, 0, 0, 0, 1)
        .multiply(camera.projectionMatrix)
        .multiply(camera.matrixWorldInverse)
        .multiply(model);
      return `matrix3d(${view.elements.map((v) => v.toFixed(7)).join(",")})`;
    },
  };
}
