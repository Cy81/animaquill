// 一万条龙。漩涡的中间是太阳，镜头在漩涡里往后退，越退越多；分三层：
//   近处几十条看得见脸（crowd.js 里的贴图片），中间几百条看得见身子的弯，远处几千条是会游的线（这里，code/dragon 的 createFlock）。
// 14.4 秒刹车，整个筒化进晚霞里，背后只剩天、太阳和光；彩龙叠好以后，它们才在山脚后面冒出来，当山坡上的草。
import * as THREE from "three";
import { createFlock } from "../../code/dragon/dragon.js";
import { clamp, ease, lerp, random, seg } from "../../code/motion.js";
import { STOP, SWARM } from "./times.js";

/** 四群，各一种光色：[多少条, 掺多少金, 主光]。合起来一万条。 */
const FLOCKS = [
  [6800, 0, "#e8fff0"],
  [1500, 0.85, "#fff0c8"],
  [900, 1, "#ff7a6a"],
  [800, 0, "#7ab8ff"],
];
/** 筒化没了的时刻；山坡从彩龙背后冒出来的一段。 */
const GONE = STOP + 0.15,
  HILL = [15.05, 15.35];
/** 雾：平时的深紫；刹车那一段是晚霞的颜色，后面的龙退进天色里，不像一丛黑荆棘。 */
const FOG = new THREE.Color("#4a2478"),
  DUSK = new THREE.Color("#a85f86"),
  fog = new THREE.Color();
/** 太阳那一头有多远。 */
const FAR = -150;

/** 漩涡的轴：越远越往上抬，太阳就露在主龙的头顶上。 */
export const axis = (z) => 1.4 - Math.min(0, z) * 0.095;

export function createSwarm() {
  const group = new THREE.Group(),
    r = random(77),
    show = { value: 1 }, // 还剩多少没化掉
    all = FLOCKS.map(([count, tint, keyColor]) => {
      const flock = createFlock(count);
      flock.light({
        key: [0, 0.6, -1],
        keyColor,
        keyPower: 1.5,
        rim: tint ? "#ffd88a" : "#c8e98c",
        rimPower: 1.1,
        sky: "#6f9fc0",
        ground: "#1c4058",
        fog: "#4a2478",
        fogFrom: 40,
        fogTo: 190,
      });
      group.add(flock.group);
      // 群的着色器只会画实的，在这里加一个透明度
      const material = flock.group.children[0].material;
      material.uniforms.uShow = show;
      material.fragmentShader = `uniform float uShow;\n${material.fragmentShader.replace("vec4(fogged(c, vP), 1.)", "vec4(fogged(c, vP), uShow)")}`;
      const own = Array.from({ length: count }, () => {
        const mid = r() < 0.09,
          arm = Math.floor(r() * 4),
          loose = (r() + r() + r()) / 1.5 - 1;
        const deep = mid ? 0.55 + 0.32 * r() : r() ** 0.8 * 0.8; // 0 最远，1 就在镜头跟前
        return {
          mid,
          deep,
          a: (arm / 4) * 6.2832 + loose * (mid ? 0.8 : 0.62),
          out: (r() + r()) / 2 - 0.5,
          size: mid ? 0.5 + 0.35 * r() : 0.15 + 0.15 * r(),
          phase: r() * 40,
          wait: r(),
          side: r() * 6.2832,
          high: r() ** 0.55,
          near: r(),
          pace: 0.85 + 0.3 * r(),
          tint: tint * (0.75 + 0.25 * r()),
        };
      });
      // 由近到远排：先画近的，被挡住的就不用再上色。山坡上另有一个先后；化掉的那一下是透明的，先后不能变
      const close = own.toSorted((a, b) => b.deep - a.deep),
        wide = (one) => (1.6 + (1 - one.high) * 26 * 0.62) * (0.7 + 0.3 * one.near),
        hill = own.toSorted((a, b) => Math.sin(b.side) * wide(b) - Math.sin(a.side) * wide(a));
      return { flock, mesh: flock.group.children[0], own, close, hill };
    }),
    view = new THREE.Matrix4(),
    frustum = new THREE.Frustum();
  // 群里的龙只会绕自己的竖轴转头，所以把整群放倒：竖轴对着镜头，转头就成了绕着太阳转
  const LIE = Math.PI / 2;

  return {
    group,
    /** camera 是这一帧的镜头：画面外的不画。直接写进显卡要的那两张表，一帧少造几万个小数组。 */
    set(t, camera) {
      const landed = t >= HILL[0];
      show.value = landed ? 1 : 1 - seg(t, STOP, GONE);
      group.visible = t >= SWARM && show.value > 0;
      if (!group.visible) return;
      const run = Math.min(t, STOP + 0.2) - SWARM,
        rise = landed ? 6 * (1 - seg(t, ...HILL, ease.outCubic)) : 0,
        lie = landed ? 0 : LIE,
        c = Math.cos(lie),
        s = Math.sin(lie);
      group.rotation.x = lie;
      // 刹车以前彩龙开始在前面乱飞，后面的筒先让一让：蒙一层晚霞色的雾，刹车时雾加满
      const calm = landed ? 0 : seg(t, 14, 14.35, ease.inOutQuad),
        full = landed ? 0 : seg(t, STOP, GONE);
      fog.lerpColors(FOG, DUSK, calm);
      view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(view);
      const planes = frustum.planes.slice(0, 4).map((p) => [...p.normal, p.constant]), // 左右上下
        spin = run * 3;
      for (const { flock, mesh, own, close, hill } of all) {
        flock.light({
          fog,
          fogFrom: lerp(40, -150, calm) - 200 * full,
          fogTo: lerp(190, 170, calm) - 200 * full,
        });
        mesh.material.transparent = show.value < 1;
        mesh.renderOrder = show.value < 1 ? 0 : 1; // 实的时候最后画：被龙和人挡住的不用再上色
        const { one: place, two: more } = mesh.geometry.attributes,
          at = place.array,
          how = more.array;
        let n = 0;
        flock.uniforms.uT.value = t;
        for (const one of landed ? hill : show.value < 1 ? own : close) {
          let x, y, z, size, turn;
          if (landed) {
            const down = (1 - one.high) * 26,
              wide = (1.6 + down * 0.62) * (0.7 + 0.3 * one.near);
            x = Math.cos(one.side) * wide;
            y = -3.6 - down - rise;
            z = -8 + Math.sin(one.side) * wide * 0.1;
            turn = one.side * 3;
            size = 0.24;
          } else {
            // 一条看不到头的筒，太阳在那一头；旋臂拧着，越靠里转得越快，整圈一鼓一收
            const { deep } = one,
              a = one.a + deep * 7 + run * one.pace * lerp(0.75, 1.15, deep),
              R =
                lerp(17, 13.5, deep) * (1 + 0.55 * one.out) +
                1.6 * Math.sin(a * 3 + spin + deep * 9);
            const born = ease.outCubic(clamp((run + 0.03) / (0.4 + 0.5 * one.wait))),
              press = 1 + 0.3 * (1 - born); // 从四周往中间压进来
            z = lerp(FAR, 6, deep);
            x = Math.cos(a) * R * press;
            y = axis(z) + Math.sin(a) * R * 1.3 * press;
            size = one.size * (1 + 0.5 * (1 - deep));
            turn = a + Math.PI / 2 + 0.25;
          }
          // 整条在不在画面里：身子从头往后伸，拿中间那一点和半条身子的长量
          const half = 6.1 * size,
            sn = Math.sin(turn) * half,
            mx = x - Math.cos(turn) * half,
            my = y - sn * s,
            mz = z + sn * c;
          if (planes.some((p) => p[0] * mx + p[1] * my + p[2] * mz + p[3] < -8 * size)) continue;
          const i = n++ * 4;
          // 换到放倒以后的坐标里
          at[i] = x;
          at[i + 1] = y * c + z * s;
          at[i + 2] = z * c - y * s;
          at[i + 3] = size;
          how[i] = one.phase + run * 0.8;
          how[i + 1] = turn;
          how[i + 2] = 0;
          how[i + 3] = one.tint;
        }
        mesh.geometry.instanceCount = n;
        for (const each of [place, more]) {
          each.clearUpdateRanges();
          each.addUpdateRange(0, n * 4);
          each.needsUpdate = true;
        }
      }
    },
  };
}
