// 巨大的输入框，和开头那个是同一个：从下面冲上来，打一行长一截，发送键跟在字的下面；字一个一个砸进来，光标照亮这一切；发送以后框沉下去。
import { clamp, ease, seg, smooth, spring } from "../../code/motion.js";
import {
  HITS,
  SOFT,
  THREE,
  dust,
  glow,
  glyph,
  glyphShadow,
  light,
  rgb,
  shadow,
  silhouettes,
  slab,
} from "../../code/page/gfx.js";
import { HALF, UNIT, toWorld } from "../../code/page/reply.js";
import { PARTS, parts } from "../../code/page/ui.js";
import { camera, pageDown } from "./camera.js";
import { ENTER, LEAVE, bump, caretAt, font, stem, tall, typed } from "./typing.js";

/** 输入框多宽。 */
export const WIDTH = 950;
/** 发送键多大，中心离框的右边、下边多远。 */
export const KEY = 150;
export const INSET = 130;
/** 后面的面板：比输入框宽，上面多出一截放标题，下面多出一大截。 */
const PANEL = { w: 1090, above: 190, below: 910 };
/** 面板的四边：[左, 上, 右, 下]。 */
export const panelAt = (t) => [
  WIDTH / 2 - PANEL.w / 2,
  -PANEL.above,
  WIDTH / 2 + PANEL.w / 2,
  tall(t) + PANEL.below,
];

/** 输入框离它该在的地方还有多远：开头带着重量推上来，发送以后原路沉下去，比镜头走得还快。 */
export const sunk = (t) => 2060 * (1 - spring(t, { freq: 9.5, damping: 0.9 })) + 5000 * pageDown(t);
/** 输入框里的一点，这一刻在世界的哪里。 */
export const inChat = (t) => {
  const down = sunk(t);
  return (x, y, z = 0) => toWorld(x, y + down, z);
};
/** 发送以后，过这么久框就沉出画面了。 */
const GONE = LEAVE + 0.2;
/** 这一刻还画不画输入框。 */
export const isHere = (t) => t < GONE;

const GREY = rgb("#6a6a6a"),
  tip = new THREE.Vector3(),
  root = new THREE.Vector3();
/** 一个字要叠几层：看得见多宽的侧壁就叠多少。 */
function setLayers(mesh) {
  mesh.updateMatrixWorld();
  const at = (z, v) => v.set(0.45, 0.45, z).applyMatrix4(mesh.matrixWorld).project(camera);
  at(0, root);
  at(mesh.u.uDepth.value, tip).sub(root);
  mesh.count = mesh.u.uN.value =
    Math.round(clamp(2 + Math.hypot(tip.x * 540, tip.y * 960) / 1.8, 3, SOFT ? 14 : 48)) || 3;
}

/** 建好输入框，放进 scene。给回一整组（group）、每一帧怎么摆（pose）、怎么画字的剪影（drawMasks）。 */
export function createChat(scene, renderer) {
  const group = new THREE.Group(),
    add = (mesh, parent = group) => (parent.add(mesh), mesh);
  scene.add(group);

  // 框和零件：正中是原点，按输入框自己的单位
  const kit = new THREE.CanvasTexture(parts());
  kit.premultiplyAlpha = true;
  kit.anisotropy = 8;
  kit.minFilter = THREE.LinearMipmapLinearFilter;
  const frame = add(new THREE.Group());
  const part = (name, order, lit = 1) => {
    const [x, y, w, h] = PARTS[name];
    const uv = [x / 1024, 1 - (y + h) / 340, w / 1024, h / 340];
    return add(slab({ w, h, alpha: 0, map: kit, uv, lit, order }), frame);
  };
  const panelShadow = add(shadow({ order: 8 })),
    panel = add(
      slab({ radius: 14, fill: "#161616", edge: 3, edgeColor: "#333333", order: 10 }),
      frame,
    ),
    box = add(
      slab({ radius: 22, fill: "#0d0d0d", edge: 3.5, edgeColor: "#484848", top: 7, order: 11 }),
      frame,
    ),
    head = part("head", 12),
    plus = part("plus", 12),
    model = part("model", 12),
    button = add(
      slab({ w: KEY, h: KEY, radius: KEY / 2, fill: "#c8e98c", lit: 0, order: 13 }),
      frame,
    ),
    arrow = part("arrow", 14, 0);

  // 字、光标、发送键上的光、微尘
  const letters = typed.map((each) => ({
    ...each,
    shade: add(glyphShadow(font.map, font.cells[each.ch], 20)),
    mesh: add(glyph(font.map, font.cells[each.ch], 30, { both: true })),
  }));
  const masks = silhouettes(
    renderer,
    font.map,
    typed.map((each) => font.cells[each.ch]),
  );
  const caret = add(slab({ w: 12, h: 1, radius: 6, fill: "#ffffff", lit: 0, order: 32 })),
    caretGlow = add(glow({ order: 33, color: "#ffffff" })),
    spark = add(glow({ order: 40 })),
    motes = add(dust(110, 60, [-230, -720, 12, 460, 860, 330]));

  /** 框、标题、加号、模型、发送键。 */
  function poseFrame(t, place) {
    const high = tall(t);
    frame.position.copy(place(WIDTH / 2, high / 2));
    frame.scale.setScalar(UNIT);
    box.u.uSize.value.set(WIDTH, high);
    const panelHigh = high + PANEL.above + PANEL.below,
      lower = (PANEL.below - PANEL.above) / 2; // 面板的正中比框的低多少
    panel.u.uSize.value.set(PANEL.w, panelHigh);
    panel.position.set(0, -lower, -4);
    panelShadow.position.copy(place(WIDTH / 2, high / 2 + lower + 28, -6));
    panelShadow.u.uSize.value.set(PANEL.w * UNIT, panelHigh * UNIT);
    panelShadow.u.uSoft.value = 34;
    panelShadow.u.uAlpha.value = 0.7;
    const keyX = WIDTH / 2 - INSET,
      keyY = INSET - high / 2;
    head.position.set(500 - WIDTH / 2, high / 2 + 84, 2);
    plus.position.set(100 - WIDTH / 2, keyY, 2);
    head.u.uAlpha.value = 1 - smooth((t - ENTER) / 0.02);
    model.position.set(keyX - KEY / 2 - 14 - 240, keyY - 2, 2);
    button.position.set(keyX, keyY, 3);
    arrow.position.set(keyX, keyY, 4);

    // 按下去，攒一团光，弹回来
    const press = seg(t, ENTER - 0.012, ENTER + 0.028, ease.outQuad),
      charge = bump(t - ENTER + 0.012, 0.045),
      sent = smooth((t - ENTER) / 0.04);
    const pushed = 1 - 0.2 * press + 0.2 * spring(t - ENTER - 0.03, { freq: 5, damping: 0.5 });
    button.scale.setScalar(pushed);
    arrow.scale.setScalar(pushed);
    button.u.uGlow.value = 0.7 * charge;
    box.u.uTopColor.value.lerpVectors(GREY, light.uAi.value, sent);
    const key = place(WIDTH - INSET, high - INSET);
    light.uBtn.value.set(
      key.x,
      key.y,
      (0.5 + 0.85 * charge) * (1 - smooth((t - LEAVE - 0.05) / 0.12)),
      50 + 70 * charge,
    );
    spark.position.copy(key).setZ(4);
    spark.u.uSize.value = 84 + 330 * charge;
    spark.u.uI.value = 0.3 + 0.5 * charge;
    spark.u.uHot.value = 0.4 * charge;
    spark.visible = button.visible = arrow.visible = t < LEAVE;
  }

  /** 光标，也是照亮这一切的灯；刚落下的几个字各荡开一圈光。 */
  function poseCaret(t, place) {
    const [x, y] = caretAt(t),
      half = stem(t),
      off = smooth((t - ENTER) / 0.022),
      hit = typed.reduce((sum, each) => sum + bump(t - each.at, 0.02), 0),
      on = smooth(t / 0.06);
    const top = place(x, y - half),
      low = place(x, y + half);
    light.uCaret.value.set(top.x, top.y, low.x, low.y);
    light.uCaretI.value = on * (0.6 + 0.3 * hit) * (1 - off);
    light.uReach.value = 11000;
    caret.visible = caretGlow.visible = off < 1;
    caret.u.uSize.value.y = half * 2;
    caret.position.copy(place(x, y, 14));
    caret.scale.set(UNIT * (1 - 0.6 * off), UNIT * (1 - off), 1);
    caretGlow.position.copy(caret.position);
    caretGlow.u.uSize.value = 240 * UNIT;
    caretGlow.u.uI.value = 0.2 * on * (1 - off);
    const newest = typed.findLastIndex((each) => t >= each.at - 1e-6);
    for (let i = 0; i < HITS; i++) {
      const each = typed[newest - i],
        ring = light.uHits.value[i];
      if (each) {
        const p = place(each.x, each.y);
        ring.set(p.x, p.y, t - each.at, 0.95 * (1 - off));
      } else ring.set(0, 0, 9, 0);
    }
  }

  /** 每个字：从镜头这边落进输入框，压一下就稳住。 */
  function poseLetters(t, place) {
    const early = 0.06; // 提前多久开始落
    letters.forEach((each, i) => {
      const since = t - each.at,
        { mesh, shade } = each,
        u = mesh.u;
      mesh.visible = since > -early && t < LEAVE;
      shade.visible = mesh.visible && since < 0;
      if (!mesh.visible) {
        masks.put(i, 0, 0, 1, 0);
        return;
      }
      const fall = since < 0 ? ease.inQuad(-since / early) : 0,
        dent = since >= 0 ? Math.exp(-since * 24) * Math.cos(since * 52) : 0,
        size = each.em * UNIT,
        p = place(each.x, each.y, 2);
      mesh.position.copy(p).setZ(p.z + fall * 210);
      mesh.rotation.set(fall * 0.5, fall * (i % 2 ? 0.3 : -0.3), fall * (i % 2 ? 0.1 : -0.1));
      mesh.scale.set(size * (1 + 0.045 * dent), size * (1 - 0.03 * dent), size * (1 - 0.6 * dent));
      u.uAlpha.value = clamp(1.15 - fall * 1.1);
      u.uGlow.value = since >= 0 ? 0.8 * Math.exp(-since * 18) : 0;
      u.uDepth.value = (0.15 - 0.07 * fall) * (264 / each.em);
      masks.put(i, p.x, p.y, size * 0.98, 1 - fall);
      shade.position.copy(p);
      shade.position.x += 8 * fall;
      shade.position.y -= 22 * fall;
      shade.scale.set(size * (1 + fall * 0.2), size * (1 + fall * 0.2), 1);
      shade.u.uSoft.value = 0.02 + fall * 0.12;
      shade.u.uAlpha.value = 0.7 * (1 - fall);
      setLayers(mesh);
    });
  }

  return {
    group,
    drawMasks: () => masks.draw(),
    /** 摆到这一刻，连同它照出来的光。k 是镜头放大多少，微尘的虚实按它算。 */
    pose(t, k) {
      const place = inChat(t);
      frame.visible = panelShadow.visible = motes.visible = isHere(t);
      poseFrame(t, place);
      motes.u.uT.value = t;
      motes.u.uI.value = smooth((t - 0.02) / 0.1) * (1 - smooth((t - LEAVE) / 0.08)) * 0.3;
      motes.u.uFar.value = HALF / (k / UNIT);
      poseCaret(t, place);
      poseLetters(t, place);
    },
  };
}
