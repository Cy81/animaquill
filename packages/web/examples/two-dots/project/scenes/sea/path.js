// 龙游的那条线：先贴着海底往右，拐个弯往上，再盘着往上冲。身子、鱼群、水泡都沿着它走。
import * as THREE from "three";
import { smooth } from "../../code/motion.js";

export const FLOOR = -2.7;
const TURN = 1.7, // 从哪开始拐
  R = 3, // 拐多大的弯
  ARC = (R * Math.PI) / 2;

const curve = (s) => {
  if (s <= TURN) return [s, 0, s < 0 ? -0.05 * s * s * (1 / (1 - s * 0.05)) : 0];
  if (s <= TURN + ARC) {
    const a = (s - TURN) / R;
    return [TURN + R * Math.sin(a), R - R * Math.cos(a), 0];
  }
  const up = s - TURN - ARC,
    k = 0.85 * smooth(up / 12);
  return [TURN + R + k * Math.sin(up * 0.33), R + up, k * (Math.cos(up * 0.33) - 1)];
};
const v = (a) => new THREE.Vector3(...a);
/** 沿线走了 s，在哪（at）、朝哪（ahead）、背朝哪（up）、旁边是哪（side）。往上冲的时候慢慢把背转向镜头。 */
export function frameOf(s) {
  const at = v(curve(s)),
    ahead = v(curve(s + 0.05))
      .sub(v(curve(s - 0.05)))
      .normalize(),
    flat = new THREE.Vector3(-ahead.y, ahead.x, 0).normalize(),
    up = flat.sub(ahead.clone().multiplyScalar(flat.dot(ahead))).normalize();
  // 冲的时候背转向镜头；出水前再转回去，背在画面左边
  up.applyAxisAngle(
    ahead,
    (Math.PI / 2) * (smooth((s - TURN - ARC * 0.4) / 12) - 0.95 * smooth((s - 37) / 2.6)),
  );
  return { at, ahead, up, side: new THREE.Vector3().crossVectors(up, ahead) };
}
/** 高度是 y 的时候走了多远（已经在往上冲的那一段）。 */
export const distanceAt = (y) => y - R + TURN + ARC;

/** 身子的中线：沿着线，加上自己的游动。wave 是摆多大，phase 是摆到哪。 */
export const swim =
  (s, phase, wave = 1, length = 14) =>
  (u) => {
    const f = frameOf(s - u * length),
      k = wave * Math.min(1, u * 2.6);
    return f.at
      .addScaledVector(f.up, 0.62 * k * Math.sin(u * 10 - phase))
      .addScaledVector(f.side, 0.5 * k * Math.cos(u * 7.5 - phase * 0.8))
      .toArray();
  };

const FROM = -40,
  STEP = 0.25,
  COUNT = 640;
/** 同一条线写进一张贴图，给着色器里的鱼和水泡用：第 0 行是位置，第 1 行是背的方向。 */
export function pathMap() {
  const data = new Float32Array(COUNT * 2 * 4);
  for (let i = 0; i < COUNT; i++) {
    const f = frameOf(FROM + i * STEP);
    data.set([...f.at.toArray(), 1], i * 4);
    data.set([...f.up.toArray(), 0], (COUNT + i) * 4);
  }
  const map = new THREE.DataTexture(data, COUNT, 2, THREE.RGBAFormat, THREE.FloatType);
  map.needsUpdate = true;
  return map;
}
export const PATH = `
uniform sampler2D uPath;
vec3 onPath(float s, int row){ float x = clamp((s + ${-FROM}.) / ${STEP}, 0., ${COUNT - 2}.); int i = int(x); return mix(texelFetch(uPath, ivec2(i, row), 0).xyz, texelFetch(uPath, ivec2(i + 1, row), 0).xyz, x - float(i)); }`;
