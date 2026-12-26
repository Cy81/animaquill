// 巨字：一个一个砸进输入框；最后一行从镜头前砸下来，溅起渣；满屏荧光绿时变成黑字；裁开以后飞进时间轴，变成一格一格的片段。
import { clamp, ease, lerp, smooth, spring } from "../../code/motion.js";
import {
  HITS,
  LAYERS,
  THREE,
  glyph,
  glyphShadow,
  light,
  ribbons,
  rgb,
  silhouettes,
  slab,
  sparks,
} from "../../code/page/gfx.js";
import { CHAT_UNIT, fromChat, fromEditor, texture } from "./space.js";
import { CUT, PRESS, SENT, THREE_AT, bump } from "./times.js";
import { EM, PITCH, SHRINK, clips, font, landed, typed } from "./wish.js";

/** 字在世界里的字号；一格荧光绿刚裁开时有多高。 */
const SIZE = EM * CHAT_UNIT,
  STRIP = PITCH * CHAT_UNIT;
/** 光带一条有几个点。 */
const TAIL = 12;
/** 白字、黑字；荧光绿底上黑字的侧壁，平时的侧壁。 */
const WHITE = rgb("#f7f7f7"),
  INK = rgb("#141414"),
  MOSS = rgb("#3f5522"),
  NONE = new THREE.Vector3();
const LIME = rgb("#c8e98c");

const start = new THREE.Vector3(),
  corner = new THREE.Vector3(),
  edge = new THREE.Vector3(),
  side = new THREE.Vector3();
/** 这一点在屏幕上哪里，像素。 */
export const onScreen = (point, camera) => {
  corner.copy(point).project(camera);
  return [540 + corner.x * 540, 960 - corner.y * 960];
};
/** 一个字要叠几层：看得见多宽的侧壁就叠多少，正对着看时几层就够。 */
function thicken(mesh, camera) {
  mesh.updateWorldMatrix(true, false);
  const seen = (into, x, y, z) => into.set(x, y, z).applyMatrix4(mesh.matrixWorld).project(camera);
  seen(corner, 0, 0, 0);
  seen(side, 0.45, 0.45, mesh.u.uDepth.value).sub(corner);
  seen(edge, 0.45, 0.45, 0).sub(corner);
  const wide = Math.hypot((side.x - edge.x) * 540, (side.y - edge.y) * 960);
  mesh.count = mesh.u.uN.value = Math.round(clamp(2 + wide / 2.6, 3, LAYERS)) || 3;
}

/**
 * from、to 是两个组：字从输入框里出发，落到时间轴上，两边各被人挪到了哪里。
 * pose(t, whole, wave) 摆成这一刻的样子，wave 是荧光绿荡开到哪里：{ at: 屏幕上从哪里, reach: 多远, full: 铺满要多远 }。
 * spray(t) 摆好溅起的渣：和正在砸下来的字一样，在镜头的第 1 层，画在两页上面。
 */
export function createWords(scene, camera, renderer, from, to) {
  const map = texture(font.canvas);
  map.anisotropy = 2;
  const masks = silhouettes(
    renderer,
    map,
    typed.map((c) => font.cells[c.ch]),
  );
  const letters = typed.map((c) => {
    const cell = font.cells[c.ch],
      group = new THREE.Group(),
      mesh = glyph(map, cell, 70),
      shade = glyphShadow(map, cell, 64),
      clip = clips.find((each) => each.c === c);
    group.matrixAutoUpdate = false;
    group.add(shade, mesh);
    scene.add(group);
    if (!clip) return { c, group, mesh, shade };
    // 每一格先是荧光绿的底、黑的字，和刚才满屏的样子一样；落进轨道才变成片段自己的颜色
    const block = slab({ w: clip.w, h: clip.h, radius: 3, fill: "#c8e98c", top: 6, order: 40 });
    group.add(block);
    const home = fromEditor(clip.x + clip.w / 2, clip.y + clip.h / 2, 2);
    return { c, group, mesh, shade, clip, block, home, fill: rgb(clip.fill) };
  });
  const trails = ribbons(clips.length, TAIL, 69);
  trails.u.uI.value = 0.22;
  scene.add(trails);
  const tail = Array.from({ length: TAIL }, () => new THREE.Vector3());
  const grit = typed
    .filter((c) => c.heavy)
    .map((c) => {
      const mesh = sparks(70, 92, {
        color: "#ffffff",
        far: [60, 520],
        life: [0.16, 0.42],
        size: 0.45,
        fall: 900,
      });
      mesh.layers.set(1);
      mesh.u.uFrom.value.copy(fromChat(c.x, c.y, 10));
      mesh.u.uI.value = 0.9;
      scene.add(mesh);
      return { c, mesh };
    });

  /** 刚落下的几个字荡开的涟漪。 */
  function ripple(t) {
    const count = landed(t);
    for (let i = 0; i < HITS; i++) {
      const c = typed[count - 1 - i],
        hit = light.uHits.value[i];
      if (c) {
        const { x, y } = fromChat(c.x, c.y);
        hit.set(x, y, t - c.at, (c.heavy ? 1.9 : 1.15) * c.force);
      } else hit.set(0, 0, 9, 0);
    }
  }

  /** 还没发送：从镜头这边砸下来；落地那一刻正好在拍上，压进去一点再弹平。 */
  function typing({ c, mesh, shade }, i, t, place, inked) {
    const u = mesh.u,
      since = t - c.at,
      lead = c.heavy ? 0.07 : 0.066,
      suck = ease.inCubic(clamp((t - PRESS) / (SENT - PRESS)));
    const fall =
        since < 0 ? (c.heavy ? 1 - (1 + since / lead) ** 3 : ease.inQuad(-since / lead)) : 0,
      press = since >= 0 ? Math.exp(-since * 26) * Math.cos(since * 62) : 0;
    mesh.position.copy(place).setZ(place.z + (c.heavy ? 0 : fall * 250 * SHRINK));
    if (c.heavy) {
      // 顺着镜头看过去的那条线砸下来：从 2.2 倍大到正好，不左右乱飞
      mesh.position.lerp(camera.position, fall * 0.545);
      mesh.position.y += fall * 60 * SHRINK;
      mesh.rotation.set(-0.3 * fall, 0, 0);
    } else {
      const lean = i % 2 ? 1 : -1;
      mesh.rotation.set(fall * 0.5, fall * 0.35 * lean, fall * 0.12 * lean);
    }
    // 落地压扁，停两三帧，再弹平
    const flat = c.heavy && since >= 0 ? 1 - spring(since - 0.038, { freq: 8, damping: 0.45 }) : 0;
    mesh.scale.set(
      SIZE * (1 + 0.05 * press + 0.1 * flat),
      SIZE * (1 - 0.03 * press - 0.16 * flat),
      SIZE * (1 - 0.6 * press),
    );
    mesh.position.y -= 0.09 * flat * SIZE;
    u.uFace.value.lerpVectors(WHITE, INK, inked);
    u.uWall.value.copy(inked > 0.5 ? MOSS : NONE);
    u.uAlpha.value = c.heavy ? clamp((1 - fall) * 9) : clamp(1.15 - fall * 1.1);
    u.uGlow.value = since >= 0 ? Math.exp(-since * 18) * (1 - inked) : 0;
    u.uDim.value = 1 - 0.18 * suck;
    u.uDepth.value = 0.15 - 0.07 * fall;
    masks.put(i, place.x, place.y, SIZE * 0.98, (1 - fall) * (1 - suck));
    shade.visible = since < 0;
    shade.renderOrder = 64;
    shade.position.set(place.x + 10 * fall * SHRINK, place.y - 26 * fall * SHRINK, place.z);
    shade.scale.set(SIZE * (1 + fall * 0.2), SIZE * (1 + fall * 0.2), 1);
    shade.u.uSoft.value = 0.02 + fall * 0.12;
    shade.u.uAlpha.value = 0.7 * (1 - fall);
  }

  /** 发出去以后：荧光绿铺到谁，谁变成黑字，跟着跳一下（hop）；裁开以后落进时间轴。 */
  function flying(letter, i, t, whole, place, inked, hop) {
    const { c, group, mesh, shade, clip, block, home, fill } = letter,
      u = mesh.u;
    const way = clamp((t - CUT) / (clip ? clip.at - CUT : 0.05)), // 走了多少，0 到 1
      fly = 0.45 * way + 0.55 * way * way,
      since = clip ? t - clip.at : 0;
    // “3”砸下来的时候，荧光绿从左到右褪成片段自己的颜色，黑字翻成白字
    const faded = clip ? smooth((t - THREE_AT - 0.012 * clip.n) / 0.035) : 0;
    u.uAlpha.value = 1;
    u.uGlow.value = 0;
    u.uDim.value = 1;
    u.uDepth.value = 0.15;
    u.uFace.value.lerpVectors(WHITE, INK, inked * (1 - smooth((faded - 0.4) / 0.2)));
    u.uWall.value.copy(inked > 0.5 && faded < 0.5 ? MOSS : NONE);
    mesh.rotation.set(0, 0, 0);
    mesh.position.copy(place);
    mesh.position.z += 34 * hop * SHRINK;
    mesh.scale.setScalar(SIZE * (1 + 0.05 * hop));
    shade.visible = inked > 0 && t < CUT;
    shade.renderOrder = 69;
    shade.position.set(place.x + (5 + 8 * hop) * SHRINK, place.y - (9 + 14 * hop) * SHRINK, 0);
    shade.scale.setScalar(SIZE);
    shade.u.uSoft.value = (0.025 + 0.05 * hop) * (clip ? 1 : 0.3);
    shade.u.uAlpha.value = 0.4 * inked;
    if (t > CUT) group.matrix.copy(blend(from.matrix, to.matrix, clip ? fly : 0));
    if (!clip) {
      // 标点不用剪，缩没了
      mesh.scale.multiplyScalar(1 - ease.inQuad(way));
      mesh.visible = way < 1;
      return;
    }
    block.visible = t > CUT;
    if (!block.visible) return;
    // 裁成一格：满屏的荧光绿按字裁开，每一格从原来的位置走一条弧线落进自己的轨道，字跟着变小。
    // 先横着散开，各自对准自己那一格，再砸下去
    const goal = home.clone().multiplyScalar(whole),
      swing = 4 * fly * (1 - fly),
      turn = Math.sin(i * 2.4);
    const along = (k, into) => {
      const arc = 4 * k * (1 - k);
      return into.set(
        lerp(place.x, goal.x, 1 - (1 - k) ** 1.7),
        lerp(place.y, goal.y, k) + 40 * clip.side * arc,
        lerp(place.z, goal.z, k) + 120 * arc,
      );
    };
    const less = 1 - (1 - way) ** 2.4,
      punch = since > 0 ? Math.exp(-since * 22) * Math.cos(since * 36) : 0;
    along(fly, block.position);
    block.rotation.set(-0.45 * swing, 0.35 * turn * swing, 0.07 * turn * swing);
    block.scale.setScalar(since > 0 ? 1 + 0.1 * punch : 1);
    block.u.uSize.value.set(
      lerp(Math.max(c.wide * CHAT_UNIT - 5, 1), clip.w * whole, less),
      lerp(Math.max(STRIP - 5, 1), clip.h * whole, less),
    );
    block.u.uRadius.value = lerp(7, 3, fly);
    block.u.uFill.value.set(
      lerp(LIME.x, fill.x, faded),
      lerp(LIME.y, fill.y, faded),
      lerp(LIME.z, fill.z, faded),
      1,
    );
    block.u.uLit.value = faded;
    block.u.uGlow.value = since > 0 ? 0.32 * Math.exp(-since * 26) : 0;
    mesh.rotation.copy(block.rotation);
    mesh.position.copy(block.position);
    mesh.position.z += 3;
    mesh.scale.setScalar(lerp(SIZE, clip.em * whole, less) * (1 + 0.22 * punch));
    u.uDepth.value = lerp(0.12, 0.02, fly);
    block.renderOrder = since > 0 ? 40 : 70 + i * 0.02;
    mesh.renderOrder = since > 0 ? 50 : 70.01 + i * 0.02;
    // 身后的光带：它前一会儿在哪里
    trails.lay(
      clips.indexOf(clip),
      camera,
      tail.map((point, n) => {
        const k = clamp((t - n * 0.005 - CUT) / (clip.at - CUT)),
          then = 0.45 * k + 0.55 * k * k;
        return along(then, point).applyMatrix4(blend(from.matrix, to.matrix, then));
      }),
      since < 0.05 && way > 0.15 ? lerp(STRIP, clip.h, fly) * 0.8 : 0,
    );
  }

  const mixed = new THREE.Matrix4();
  /** 两种挪法中间的一种：k 是 0 就全是 a，1 就全是 b。 */
  function blend(a, b, k) {
    a.elements.forEach((v, n) => (mixed.elements[n] = lerp(v, b.elements[n], k)));
    return mixed;
  }

  function pose(t, whole, wave) {
    ripple(t);
    letters.forEach((letter, i) => {
      const { c, group, mesh, shade, block } = letter,
        since = t - c.at;
      group.matrix.identity();
      mesh.layers.set(c.heavy && since < 0 ? 1 : 0);
      masks.put(i, 0, 0, 1, 0);
      if (block) block.visible = false;
      shade.visible = false;
      mesh.visible = since > (c.heavy ? -0.07 : -0.066);
      if (!mesh.visible) return;
      mesh.renderOrder = 70;
      start.copy(fromChat(c.x, c.y, 2));
      const [x, y] = onScreen(start, camera),
        away = Math.hypot(x - wave.at[0], y - wave.at[1]),
        inked = smooth((wave.reach - away) / 120);
      if (t < SENT) typing(letter, i, t, start, inked);
      else {
        const felt = t - SENT + 0.03 - 0.052 * (1 - Math.sqrt(Math.max(1 - away / wave.full, 0)));
        flying(letter, i, t, whole, start, inked, bump(felt, 0.03));
      }
      group.matrixWorldNeedsUpdate = true;
      if (mesh.visible) thicken(mesh, camera);
    });
    trails.visible = t > CUT && t - CUT < 0.25;
    for (const { c, mesh } of grit) {
      const since = t - c.at;
      mesh.visible = since > 0 && since < 0.45 && t < SENT;
      mesh.u.uT.value = since;
    }
  }
  return { pose, drawMasks: masks.draw };
}
