// 编辑器：几块面板、预览里的倒数、时间轴上的音乐和音效、播放头。时间轴上的片段是字飞过去变的，在 words.js。
import { clamp, ease, lerp, smooth, spring } from "../../code/motion.js";
import { BEAT, S16 } from "../../code/beat.js";
import { THREE, countdown, light, shadow, slab } from "../../code/page/gfx.js";
import {
  BOX,
  LANE,
  PARTS,
  PICTURE,
  ROWS,
  SHARP,
  canvas,
  editor,
  parts,
  wave,
} from "../../code/page/ui.js";
import { DIGIT, digits } from "./digits.js";
import { fromEditor, texture } from "./space.js";
import { CUT, FIRST_CLIP, LAST_CLIP, ONE_AT, SENT, THREE_AT, TWO_AT } from "./times.js";

/** 每块面板：字落进时间轴的时候压到多暗，画的先后。预览和它里面的东西总在最前。 */
const PANELS = {
  mid: { dim: 1, order: 28 },
  line: { dim: 1, order: 12 },
  left: { dim: 0.35, order: 14 },
  right: { dim: 0.35, order: 16 },
  top: { dim: 0.35, order: 18 },
};
/** 预览、时间轴被挪开以后，压到别的面板上面来：还在输入框下面。 */
const LIFTED = { preview: 58, timeline: 38 };

/** 贴图上的一块：[x, y, 宽, 高] 换成着色器用的左、下、宽、高，0 到 1。 */
const cut = ([x, y, w, h], sheet) => [
  (x * SHARP) / sheet.width,
  1 - ((y + h) * SHARP) / sheet.height,
  (w * SHARP) / sheet.width,
  (h * SHARP) / sheet.height,
];

/** 整个编辑器一起弹进来：这一刻放大多少。 */
export const wholeAt = (t) =>
  t > CUT ? lerp(0.92, 1, spring(t - CUT, { freq: 5.5, damping: 0.62 })) : 1;

/** 零件放进 scene。preview、timeline 是两个能单独挪的组，pose(t, whole) 摆成这一刻的样子。 */
export function createEditor(scene) {
  const sheet = editor(),
    map = texture(sheet);
  const preview = new THREE.Group(),
    timeline = new THREE.Group();
  scene.add(preview, timeline);
  const panels = {};
  Object.entries(PANELS).forEach(([id, { dim, order }], i) => {
    const [x, y, w, h] = BOX[id],
      parent = { mid: preview, line: timeline }[id] ?? scene;
    const group = new THREE.Group(),
      shade = shadow({ order: 2 + i }),
      face = slab({
        w,
        h,
        radius: id === "top" ? 0 : 5,
        map,
        uv: cut(BOX[id], sheet),
        edge: 1.2,
        edgeColor: "#3a3a3a",
        order,
      });
    shade.u.uSoft.value = 16;
    group.add(face);
    parent.add(shade, group);
    const middle = [x + w / 2, y + h / 2];
    panels[id] = { group, shade, face, w, h, dim, middle, home: fromEditor(...middle) };
  });
  /** 放一样东西到面板上，正中在编辑器的 x、y。 */
  const place = (id, mesh, x, y, z = 0) => {
    const { middle, group } = panels[id];
    mesh.position.set(x - middle[0], middle[1] - y, z);
    group.add(mesh);
    return mesh;
  };

  // 预览里的成片，外面是 AI 正在改的荧光框：四个角，一个标签
  const film = place("mid", countdown(PICTURE.w, PICTURE.h, digits, 30), PICTURE.x, PICTURE.y, 1);
  const corners = [];
  for (const sideX of [-1, 1])
    for (const sideY of [-1, 1])
      for (const [w, h] of [
        [5, 46],
        [46, 5],
      ]) {
        const mesh = place("mid", slab({ w, h, fill: "#c8e98c", lit: 0, order: 31 }), 0, 0, 2);
        const x = PICTURE.x - 540 + sideX * (PICTURE.w / 2 + 5 - w / 2),
          y = sideY * (PICTURE.h / 2 + 5 - h / 2);
        corners.push({ mesh, x, y, sideX, sideY });
      }
  const kit = parts(),
    tag = place(
      "mid",
      slab({
        w: PARTS.tag[2],
        h: PARTS.tag[3],
        alpha: 0,
        map: texture(kit),
        uv: cut(PARTS.tag, kit),
        lit: 0,
        order: 32,
      }),
      PICTURE.x - PICTURE.w / 2 + 60,
      PICTURE.y - PICTURE.h / 2 + 2,
      3,
    );
  // 预览底下的时间码
  const [clock, pen] = canvas(220, 48, 2),
    clockMap = texture(clock);
  clockMap.generateMipmaps = false;
  clockMap.minFilter = THREE.LinearFilter;
  place(
    "mid",
    slab({ w: 220, h: 48, alpha: 0, map: clockMap, lit: 0, order: 31 }),
    BOX.mid[0] + 126,
    BOX.mid[1] + BOX.mid[3] - 34,
    1,
  );

  // 时间轴上的音乐、音效、播放头
  const music = place(
    "line",
    slab({ w: LANE.w, h: ROWS.music[1], radius: 3, map: texture(wave()), order: 40 }),
    LANE.x + LANE.w / 2,
    ROWS.music[0] + ROWS.music[1] / 2,
    2,
  );
  const sounds = [0.02, 0.13, 0.24, 0.37, 0.5, 0.58, 0.71, 0.86].map((x, i) => ({
    at: lerp(FIRST_CLIP, LAST_CLIP, x) + 0.05,
    mesh: place(
      "line",
      slab({ w: 56 + (i % 3) * 14, h: 44, radius: 3, fill: "#7a6a34", top: 5, order: 40 }),
      LANE.x + x * LANE.w + 34,
      ROWS.sfx[0] + 30,
      2,
    ),
  }));
  const needle = slab({ w: 4, h: 420, fill: "#ff6a45", lit: 0, order: 56 }),
    knob = slab({ w: 24, h: 26, radius: 5, fill: "#ff6a45", lit: 0, order: 57 });
  place("line", needle, 0, 1424, 4);
  place("line", knob, 0, 1226, 4);

  // 还没做出来的先盖着：左边的场景一个一个出来，右边 AI 改的每一处一条一条列出来
  const covers = [];
  for (let i = 0; i < 11; i++)
    covers.push({
      at: THREE_AT + 0.09 + i * S16 * 0.5,
      mesh: place(
        "right",
        slab({ w: 236, h: 60, fill: "#252525", order: 17 }),
        BOX.right[0] + 130,
        BOX.right[1] + 256 + i * 68 + 27,
        0.2,
      ),
    });
  for (let i = 0; i < 4; i++)
    covers.push({
      at: THREE_AT + 0.05 + i * S16,
      mesh: place(
        "left",
        slab({ w: 240, h: 166, fill: "#252525", order: 15 }),
        BOX.left[0] + 129,
        BOX.left[1] + 178 + i * 172 + 81,
        0.2,
      ),
    });

  // 平时按上面写的先后画；被挪开了，整组换到别的面板上面
  const inPreview = [];
  preview.traverse((mesh) => mesh.u && inPreview.push([mesh, mesh.renderOrder]));
  const lift = (moved) => {
    for (const [mesh, order] of inPreview)
      mesh.renderOrder =
        moved.preview || moved.timeline ? LIFTED.preview + (order - 28) * 0.01 : order;
    const { face, shade } = panels.line;
    face.renderOrder = moved.timeline ? LIFTED.timeline : PANELS.line.order;
    shade.renderOrder = moved.timeline ? LIFTED.timeline - 1 : 3;
  };

  /** 面板：一整块弹进来，时间轴和预览是亮的，别的先暗着；“2”起两边压暗，只剩数字。 */
  function posePanels(t, whole) {
    const wake = smooth((t - THREE_AT - 0.02) / 0.3),
      hush = smooth((t - TWO_AT + 0.04) / 0.14);
    for (const { group, shade, face, w, h, dim, home } of Object.values(panels)) {
      group.visible = shade.visible = t > CUT;
      group.position.copy(home).multiplyScalar(whole);
      group.scale.setScalar(whole);
      face.u.uAlpha.value = dim < 1 ? lerp(lerp(dim, 1, wake * 0.4), 0.22, hush) : 1;
      shade.position.set(group.position.x, group.position.y - 10, -20);
      shade.u.uSize.value.set(w * whole, h * whole);
    }
    for (const { at, mesh } of covers) {
      const gone = ease.outQuint(clamp((t - at) / 0.22));
      mesh.visible = gone < 1;
      mesh.u.uAlpha.value = lerp(1, 0.22, hush);
      mesh.u.uShow.value.set(gone, 2);
    }
  }

  /** 时间轴：播放头先从左扫到右，把片段一块一块按下去；然后回到开头，跟着倒数往前走。 */
  function poseTimeline(t) {
    const swept = (t - FIRST_CLIP) / (LAST_CLIP - FIRST_CLIP);
    music.visible = swept > 0;
    music.u.uShow.value.set(-1, clamp(swept));
    for (const { at, mesh } of sounds) {
      const since = t - at;
      mesh.visible = since > 0;
      mesh.scale.set(
        spring(since, { freq: 5, damping: 0.6 }),
        spring(since, { freq: 6, damping: 0.5 }),
        1,
      );
    }
    const back = spring(t - 1.86, { freq: 4.2, damping: 0.9 }),
      along = clamp(swept) * 0.985 * (1 - back) + back * (0.02 + Math.max(t - 1.86, 0) * 0.4);
    needle.position.x = knob.position.x = LANE.x + LANE.w * along - panels.line.middle[0];
  }

  /** 预览：倒数，和它打在别的东西上的光。 */
  function posePreview(t) {
    const stage = t < THREE_AT ? 0 : t < TWO_AT ? 1 : t < ONE_AT ? 2 : 3,
      since = t - [SENT, THREE_AT, TWO_AT, ONE_AT][stage],
      u = film.u;
    u.uCell.value.set(...digits.cells[["3", "3", "2", "1"][stage]].uv);
    u.uStage.value = stage;
    u.uEm.value =
      DIGIT *
      0.93 *
      (1 + 0.3 * (1 - ease.outExpo(clamp(since / 0.1)))) *
      (1 + 0.05 * smooth(since / BEAT));
    u.uSweep.value = stage === 3 || stage === 0 ? 0 : clamp(since / BEAT) ** 1.15;
    u.uRing.value = ease.outQuart(clamp((t - THREE_AT + 0.02) / 0.2));
    u.uHit.value = stage ? Math.exp(-since * 9) : 0;
    u.uPulse.value = stage === 3 ? ease.inQuad(clamp((since - 0.04) / 0.2)) : 0;
    const middle = fromEditor(PICTURE.x, PICTURE.y).applyMatrix4(preview.matrix);
    light.uPop.value.set(
      middle.x,
      middle.y,
      stage ? since * 2300 : 0,
      stage ? 0.34 * Math.exp(-since * 8) : 0,
    );

    const grab = spring(t - THREE_AT + 0.04, { freq: 4, damping: 0.55 }),
      apart = (1 - grab) * 60 + (stage ? 14 * Math.exp(-since * 10) : 0);
    for (const { mesh, x, y, sideX, sideY } of corners) {
      mesh.visible = t > THREE_AT - 0.04;
      mesh.position.set(x + sideX * apart, y + sideY * apart, 2);
    }
    tag.visible = t > THREE_AT + 0.05;
    tag.scale.setScalar(0.5 * spring(t - THREE_AT - 0.05, { freq: 5, damping: 0.5 }));
    pen.clearRect(0, 0, 220, 48);
    pen.font = '700 27px "AQ B612"';
    pen.fillStyle = "#ff6a45";
    pen.textBaseline = "middle";
    pen.fillText(
      `0:0${Math.floor(t)}/${String(Math.floor((t % 1) * 60 + 1e-6)).padStart(2, "0")}`,
      6,
      25,
    );
    clockMap.needsUpdate = true;
  }

  function pose(t, whole, moved) {
    lift(moved);
    posePanels(t, whole);
    poseTimeline(t);
    posePreview(t);
  }
  return { preview, timeline, pose };
}
