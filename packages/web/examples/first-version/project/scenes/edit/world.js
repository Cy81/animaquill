// 立体的那一半：天、平原、石碑、太阳，一个着色器算出来（shaders.js），鸟叠在上面，最后过一遍后期。
// 这里把每一刻的镜头、光、石碑、窗写进着色器的参数（uniform，每个是什么写在着色器里）。
import * as THREE from "three";
import { hit } from "../../code/beat.js";
import { clamp, ease, keys, lerp, seg, smooth, spring } from "../../code/motion.js";
import { HEIGHT, WIDTH } from "../../code/things.js";
import { GRAB, NIGHT, NOON, PICK, RETURNED, TENFOLD, TIP, rightOf } from "./plan.js";
import { fragment, vertex } from "./shaders.js";
import { createBirds } from "./birds.js";
import { createPost } from "./post.js";
import { paintSky, skyUniforms } from "./sky.js";
import { toward } from "./camera.js";
import { stretch } from "./stones.js";
import { TAPS } from "./hands.js";
import { settled } from "./seal.js";

/** 从这一刻起，天上那个亮的不再是太阳，是要摘的星星。 */
const STARLIT = 4.98;
/** 四行都亮了，水上的灯从句号那儿漫开。 */
const SPREAD = 4.98;
/** 鸟群自己的时间：每次多十倍都往前冲一下。 */
const flow = (t) =>
  1.7 * t + TENFOLD.reduce((sum, at) => sum + 0.42 * spring(t - at, { freq: 1.6, damping: 1 }), 0);

const v3 = (...a) => ({ value: new THREE.Vector3(...a) }),
  v4 = (...a) => ({ value: new THREE.Vector4(...a) }),
  number = (value = 0) => ({ value });

/** letters 是 letters.js 画好的几张图；sun、stones 说太阳和石碑在哪；flock 是「鸟群」，flockMoved 是跟着它走的（见 move.js）。 */
export function createWorld(canvas, { letters, sun, stones, flock, flockMoved }) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(1);
  renderer.setSize(WIDTH, HEIGHT, false);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

  const lens = { uCam: v3(), uRight: v3(), uUp: v3(), uFwd: v3(), uLens: v3() },
    time = { uTime: number(), uFlow: number(), uFlow2: number(), uWind: number() };
  const light = {
    uSunSee: v3(),
    uSun: v3(),
    uSunPos: v3(),
    uSunAt: v4(),
    uRing: v4(),
    uTail: { value: Array.from({ length: 8 }, () => new THREE.Vector3()) },
    uTailK: number(),
    uNear: number(),
    uDim: number(),
    uCast: number(),
    uSoft: number(),
    uSunUp: number(),
    uFlash: number(),
    uCalm: number(),
  };
  const stone = {
    uField: { value: letters.field },
    uRow: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },
    uLift: { value: [0, 0, 0, 0] },
    uLeft: { value: [0, 0, 0, 0] },
    uRoll: { value: new THREE.Vector2(1, 0) },
    uCol: { value: letters.columns },
    uPale: number(),
    uFlat: number(),
  };
  const city = {
    uCity: number(),
    uFill: number(),
    uTap: {
      value: TAPS.map(
        (tap, r) => new THREE.Vector4(tap.x, tap.y, tap.at - (r === 3 ? 0.075 : 0.05), 0),
      ),
    },
    uWho: { value: TAPS.map((tap) => (tap.ai ? 1 : 0)) },
    uBase: v3(SPREAD - 0.05, rightOf(3) + 0.18, 0),
    uSweep: number(),
    uStreet: v3(1.0, 0.62, 0.3),
  };
  const plain = {
    uMarks: { value: letters.ground },
    uMarksFrom: { value: new THREE.Matrix3() },
    uInk: number(),
    uStretch: number(),
    uGrid: number(),
    uShell: number(),
    uWave: number(),
    uWaveAt: v3(),
    uLamp: v4(),
  };
  const u = {
    ...skyUniforms(THREE),
    ...lens,
    ...time,
    ...light,
    ...stone,
    ...city,
    ...plain,
    uBird: v3(0.01, 0.005, 0.012),
    uHaze: v3(),
  };

  const scene = new THREE.Scene(),
    screen = new THREE.BufferGeometry();
  screen.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
  );
  const world = new THREE.Mesh(
    screen,
    new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      defines: {},
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms: u,
      depthFunc: THREE.AlwaysDepth,
    }),
  );
  world.frustumCulled = false;
  world.renderOrder = 0;
  const birds = createBirds(u, flock, flockMoved);
  scene.add(world, birds.mesh);
  const post = createPost(renderer, WIDTH, HEIGHT);

  /** 光从哪来：太阳在屏幕上哪里，光就从哪里来；左右夸张一点，影子才甩得开；抬高的时候多抬一点，影子才缩得短。 */
  function aimLight(t, v, at, night) {
    const see = toward(v, at),
      height = Math.asin(see[1]),
      lift = Math.max(height * (1 + 0.85 * smooth(height / 0.34)), 0.05 + 0.035 * night),
      side = Math.atan2(see[0], -see[2]) * 1.5 - 0.2 * (1 - seg(t, 2.6, 3.4));
    u.uSunSee.value.set(...see);
    u.uSun.value.set(
      Math.sin(side) * Math.cos(lift),
      Math.sin(lift),
      -Math.cos(side) * Math.cos(lift),
    );
    // 刚拎起来的时候它就在跟前，然后退到天上
    const near = 1 - smooth((t - TIP) / 0.26),
      ahead = see[0] * v.fwd[0] + see[1] * v.fwd[1] + see[2] * v.fwd[2],
      reach = (v.R / Math.max(ahead, 0.2)) * lerp(0.93, 0.62, smooth((t - GRAB) / 0.22));
    u.uSunPos.value.set(...v.pos.map((k, i) => k + see[i] * reach));
    u.uNear.value = near;
    u.uDim.value = 0.4 * smooth((t - 1.465) / 0.06) * near;
    u.uCast.value = lerp(0.12, 1, seg(t, 1.66, 1.84, smooth));
    u.uSoft.value = lerp(0.022, 0.012, clamp(height / 0.34));
    u.uSunUp.value = seg(t, 2.4, 3.1) * (1 - seg(t, 4.6, 4.7)) * 1.7;
    u.uFlash.value = t < 4.6 ? 0 : smooth((t - 4.61) / 0.05) * Math.exp(-Math.max(t - 4.66, 0) * 9);
    u.uCalm.value = settled(t);
  }

  /** 天上亮的那一个：先是太阳，最后是那颗星星；拖在后面的光尾跟着它。 */
  function drawDisc(t, at) {
    const star = t > STARLIT;
    if (!star) {
      const glare = keys(t, [
        [2.3, 5],
        [3, 2.3],
        [4.4, 1.75],
      ]);
      u.uSunAt.value.set(...at, sun.size(t), glare);
      u.uRing.value.set(
        0.5 * (1 - seg(t, 1.452, 1.495, ease.inOutQuad)),
        seg(t, 1.452, 1.55),
        1,
        1 - seg(t, 1.66, 1.74),
      );
      u.uTailK.value = seg(t, 1.52, 1.6) * (1 - seg(t, 1.86, 2.0));
    } else {
      const pop = spring(t - PICK + 0.1, { freq: 4, damping: 0.6 }),
        grown = lerp(15, stones.sealSize(t), seg(t, PICK + 0.05, RETURNED, ease.inOutCubic)),
        glare = t < RETURNED ? 3.2 : lerp(1.7, 3.2, Math.exp(-(t - RETURNED) * 9));
      u.uSunAt.value.set(
        ...sun.starAt(t),
        Math.max(grown * pop * (1 + 0.6 * hit(t, RETURNED, 10)), 0.01),
        glare + 4 * hit(t, RETURNED, 8),
      );
      u.uRing.value.set(0.52 * seg(t, RETURNED - 0.1, RETURNED - 0.01), 1, pop > 0 ? 1 : 0, 1);
      u.uDisc.value.set(1, 0.93, 0.8);
      u.uTailK.value =
        0.8 * seg(t, PICK + 0.05, PICK + 0.12) * (1 - seg(t, RETURNED, RETURNED + 0.12));
    }
    u.uTail.value.forEach((point, i) => {
      const then = t - i * 0.022,
        [x, y] = star ? sun.starAt(Math.max(then, PICK)) : sun.at(Math.max(then, GRAB));
      point.set(x, y, u.uSunAt.value.z * (star ? 1.1 : 0.9) * (1 - 0.09 * i));
    });
  }

  /** 四行石碑，和它们脚下的纸。 */
  function placeStones(t) {
    const rows = stones.rows(t),
      turn = stones.turn();
    rows.forEach((row, i) => {
      u.uRow.value[i].set(row.z, row.s, row.a, row.d);
      u.uLift.value[i] = row.h;
      u.uLeft.value[i] = row.left;
    });
    u.uRoll.value.set(Math.cos(turn), Math.sin(turn));
    // 转过的石碑要多算几步，单独编一份着色器；没转过的不受影响
    if ("ROLLED" in world.material.defines !== (turn !== 0)) {
      world.material.defines = turn ? { ROLLED: "" } : {};
      world.material.needsUpdate = true;
    }
    // 纸上的小字跟着海报挪：给着色器的是反过来的
    const [x0, y0] = stones.onPaper(t, [0, 0]),
      [x1, y1] = stones.onPaper(t, [1, 0]),
      [x2, y2] = stones.onPaper(t, [0, 1]);
    u.uMarksFrom.value.set(x1 - x0, x2 - x0, x0, y1 - y0, y2 - y0, y0, 0, 0, 1).invert();
    u.uInk.value = 1 - seg(t, 1.52, 1.7, smooth);
    u.uFlat.value = 1 - seg(t, 1.47, 1.57, smooth);
    u.uStretch.value = stretch(t);
    u.uPale.value = seg(t, 2.92, 3.01, smooth); // 晚霞里字从墨黑变成米白，夜里没轮到的也一直读得出
    return rows[3];
  }

  /** 城里的灯：楼长出来，窗从点的地方亮起，水上的灯漫开；句号落回来，又亮一圈。last 是最前一行石碑。 */
  function lightCity(t, last, night) {
    const back = t - RETURNED;
    u.uCity.value = t < NIGHT ? 0 : 1 + 0.95 * spring(back, { freq: 3, damping: 0.8 });
    u.uFill.value = seg(t, 4.6, 5.02, smooth);
    u.uSweep.value = back < 0 ? 0 : 0.01 + (7.5 * back) / 0.32;
    u.uGrid.value = 0.2 * (1 - night) * seg(t, 1.5, 1.8);
    u.uShell.value = 0.22 * seg(t, 1.7, 2.1) * (1 - 0.8 * night);
    u.uWave.value =
      t < SPREAD - 0.03 ? 0 : 0.2 + 30 * ease.outQuad(clamp((t - SPREAD + 0.03) / 0.42));
    u.uWaveAt.value.set(
      last.left - 0.95,
      last.z + 0.5,
      back < 0 ? -9 : 24 * ease.outQuad(clamp(back / 0.4)),
    );
    const glow =
      t > STARLIT
        ? 0.9 * spring(back + 0.03, { freq: 3, damping: 0.6 }) + 2 * hit(t, RETURNED, 7)
        : 0;
    u.uLamp.value.set(...stones.homeOn(last), last.z + 0.25, glow);
  }

  /** 画 t 这一刻，v 是镜头。 */
  return function draw(t, v) {
    const at = sun.at(t),
      night = seg(t, 4.56, 4.76, smooth);
    paintSky(u, t);
    u.uTime.value = t;
    u.uFlow.value = flow(t);
    u.uFlow2.value = flow(t + 0.008);
    u.uWind.value = 0.35 * t + 1.5 * smooth((t - 1.6) / 1.4);
    u.uCam.value.set(...v.pos);
    u.uRight.value.set(...v.right);
    u.uUp.value.set(...v.up);
    u.uFwd.value.set(...v.fwd);
    u.uLens.value.set(v.f, v.cx, v.cy);
    aimLight(t, v, at, night);
    drawDisc(t, at);
    lightCity(t, placeStones(t), night);
    u.uHaze.value.copy(u.uMid.value).multiplyScalar(0.16);
    birds.fly(t, at, t > STARLIT ? 1 : sun.size(t) * (1 - night));

    const risen = seg(t, 1.82, 2.0),
      noon = smooth(1 - Math.abs(t - NOON) / 0.42),
      low = seg(t, 2.3, 3.0, smooth) * (1 - night);
    post.render(scene, {
      sun: at,
      shafts:
        (0.3 * seg(t, 1.82, 1.95) * (1 - 0.8 * noon) + lerp(0.26, 0.13, seg(t, 3, 3.4)) * low) *
        (1 - night),
      bloom: seg(t, 1.46, 1.54) * lerp(lerp(0.24, 0.44, risen) - 0.26 * noon * risen, 0.6, night),
      low: lerp(1.0, 0.75, night),
      grain: (1.3 / 255) * seg(t, 1.5, 1.8),
      edge: 0.1 * seg(t, 1.6, 2) + 0.16 * night,
    });
  };
}
