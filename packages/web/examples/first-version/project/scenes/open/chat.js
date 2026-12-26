// 巨大的输入框：外面的面板、放字的框、标和标题、发送键、光标。发出去以后，它回到编辑器最下面它自己的位置。
import { clamp, ease, lerp, seg, smooth, spring } from "../../code/motion.js";
import { THREE, glow, light, rgb, shadow, slab } from "../../code/page/gfx.js";
import { BOX, PARTS, SHARP, parts } from "../../code/page/ui.js";
import { CHAT, CHAT_UNIT, fromChat, fromEditor, texture } from "./space.js";
import { CUT, PRESS, SENT, bump } from "./times.js";
import { SHRINK, caretAt, heights, landed, pulls, tall, typed } from "./wish.js";

/** 发送键多大；它的正中离框的右边、下边多远。 */
const KEY = 150;
const INSET = [200, 130];
/** 荧光绿从哪里荡开：按下去那一刻的发送键。 */
export const SPARK = fromChat(CHAT.w - INSET[0], heights.at(-1) - INSET[1]);

const GREY = rgb("#6a6a6a"),
  LIME = rgb("#c8e98c");

/** 按下以后攒了多少劲，0 到 1。 */
export const charging = (t) => (t > CUT ? 0 : ease.inQuad(clamp((t - PRESS) / (SENT - PRESS))));

/**
 * 零件放进 scene。pose(t, whole) 摆成这一刻的样子，whole 是整个编辑器放大多少；给回发送键在世界里的位置。
 */
export function createChat(scene) {
  const chat = new THREE.Group(),
    plateShadow = shadow({ order: 59 });
  scene.add(plateShadow, chat);
  const add = (mesh) => (chat.add(mesh), mesh);
  const plate = add(
      slab({ radius: 14, fill: "#252525", edge: 3, edgeColor: "#3d3d3d", order: 60, hole: true }),
    ),
    box = add(
      slab({ radius: 22, fill: "#181818", edge: 3.5, edgeColor: "#4c4c4c", top: 7, order: 61 }),
    );
  const sheet = parts(),
    map = texture(sheet);
  /** 零件：名字见 ui.js 的 PARTS。 */
  const part = (name, order, lit = 1) => {
    const [x, y, w, h] = PARTS[name];
    const uv = [
      (x * SHARP) / sheet.width,
      1 - ((y + h) * SHARP) / sheet.height,
      (w * SHARP) / sheet.width,
      (h * SHARP) / sheet.height,
    ];
    return slab({ w, h, alpha: 0, map, uv, lit, order });
  };
  const head = add(part("head", 62)),
    plus = add(part("plus", 62)),
    model = add(part("model", 62)),
    hint = add(part("hint", 62)),
    button = add(slab({ w: KEY, h: KEY, radius: KEY / 2, fill: "#c8e98c", lit: 0, order: 63 })),
    arrow = add(part("arrow", 64, 0));
  // 光标：一竖白的，外面一团光
  const beam = slab({ w: 12, h: 250, radius: 6, fill: "#ffffff", lit: 0, order: 66 }),
    beamGlow = glow({ order: 67, color: "#ffffff" });
  beamGlow.u.uSize.value = 240 * CHAT_UNIT;
  scene.add(beam, beamGlow);

  function poseCaret(t) {
    const [x, y] = caretAt(t),
      gone = smooth((t - PRESS - 0.01) / 0.05);
    const top = fromChat(x, y - 122 * SHRINK),
      low = fromChat(x, y + 122 * SHRINK);
    light.uCaret.value.set(top.x, top.y, low.x, low.y);
    light.uCaretI.value =
      (1 + 0.4 * typed.reduce((sum, c) => sum + c.force * bump(t - c.at, 0.02), 0)) * (1 - gone);
    light.uReach.value = lerp(20000, 9000, smooth(t / 0.8));
    beam.visible = beamGlow.visible = gone < 1;
    beam.position.copy(fromChat(x, y, 14));
    beam.scale.set(CHAT_UNIT * (1 - gone * 0.6), CHAT_UNIT * (1 - gone) * SHRINK, 1);
    beamGlow.position.copy(beam.position);
    beamGlow.u.uI.value = 0.42 * (1 - gone);
  }

  function pose(t, whole) {
    poseCaret(t);
    const sent = t - SENT,
      green = sent >= 0,
      open = t > CUT;
    const press = seg(t, PRESS - 0.01, PRESS + 0.022, ease.outQuad),
      charge = charging(t),
      after = green ? Math.exp(-sent * 9) : 0;
    // 盖着荧光绿的时候，它已经回到编辑器里它自己的位置（docked）
    const docked = sent > 0.08 ? 1 : 0,
      high = tall(t),
      [boxX, boxY, boxW, boxH] = BOX.chat,
      home = fromEditor(boxX + boxW / 2, boxY + boxH / 2);
    chat.position.set(
      lerp(fromEditor(CHAT.x, 0).x, home.x, docked),
      lerp(fromChat(0, high / 2).y, home.y, docked),
      0,
    );
    chat.position.multiplyScalar(whole);
    chat.scale.setScalar(CHAT_UNIT * whole);
    const w = lerp(CHAT.w, 1024 / CHAT_UNIT, docked),
      h = lerp(high, 228 / CHAT_UNIT, docked),
      plateW = lerp(1090, boxW / CHAT_UNIT, docked),
      plateH = lerp(high + 1100, boxH / CHAT_UNIT, docked),
      plateY = lerp(-360, 0, docked); // 没发送以前，面板一直铺到画面外面
    plate.u.uSize.value.set(plateW, plateH);
    plate.position.set(0, plateY, -4);
    plate.u.uHole.value.set(-w / 2 + 30, -h / 2 - plateY + 30, w / 2 - 30, h / 2 - plateY - 30);
    box.u.uSize.value.set(w, h);
    box.u.uTopColor.value.lerpVectors(GREY, LIME, clamp(charge + (green ? 1 : 0)));
    const plateMiddle = chat.position.y + plateY * CHAT_UNIT;
    plateShadow.position.set(chat.position.x, plateMiddle - 12, -6);
    plateShadow.u.uSize.value.set(plateW * CHAT_UNIT, plateH * CHAT_UNIT);
    plateShadow.u.uSoft.value = 34;
    plateShadow.u.uAlpha.value = 0.55;

    const [left, right, top, bottom] = [-w / 2, w / 2, h / 2, -h / 2],
      keyX = right - lerp(INSET[0], 110, docked),
      keyY = bottom + lerp(INSET[1], 104, docked);
    head.position.set(left + 50 + 450, top + 84, 2);
    head.u.uAlpha.value = 1 - smooth(sent / 0.03);
    head.visible = sent < 0.035;
    plus.position.set(left + 100, keyY, 2);
    model.position.set(keyX - KEY / 2 - 14 - 240, keyY - 2, 2);
    hint.position.set(left + 52 + 450, top - 210, 2);
    hint.visible = open;
    // 发送键：每落一个字轻轻一跳，最后一个字落下就鼓起来等着，按下去压扁，发出去弹回来
    const newest = typed[landed(t) - 1],
      ready =
        (1 + 0.05 * (newest ? bump(t - newest.at, 0.03) : 0)) *
        (1 + 0.12 * seg(t, pulls.at(-1) + 0.02, PRESS - 0.01, ease.outCubic));
    const pushed =
      (1 - 0.2 * press) *
      (green ? 1 / (1 - 0.2 * Math.exp(-sent * 20)) : 1) *
      (green ? lerp(0.8, 1, spring(sent, { freq: 4, damping: 0.5 })) : ready);
    button.position.set(keyX, keyY, 3);
    button.scale.setScalar(pushed);
    button.u.uGlow.value = charge * 0.5 + after * 0.6;
    arrow.position.set(keyX, keyY, 4);
    arrow.scale.setScalar(pushed);

    const key = new THREE.Vector3(keyX, keyY, 6)
      .multiplyScalar(CHAT_UNIT * whole)
      .add(chat.position);
    light.uBtn.value.set(
      key.x,
      key.y,
      0.55 + charge * 1.6 + after * 0.2 - (green ? 0.2 : 0),
      50 + 60 * charge + 50 * after,
    );
    return key;
  }
  /** 面板盖住底板的哪一块：[左, 下, 右, 上]，底板那里不用画。 */
  const covered = () => {
    const { x, y } = plateShadow.position,
      { x: w, y: h } = plateShadow.u.uSize.value;
    return [x - w / 2 + 40, y + 12 - h / 2 + 40, x + w / 2 - 40, y + 12 + h / 2 - 40];
  };
  return { pose, covered };
}
