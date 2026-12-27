// 一个镜头的台子（四边都多画了一截，镜头甩的时候不露底）：上面是画面（编辑器的预览），下面是正在用的那块界面，最上面一层放“人”、箭头和大字。
//   const stage = createStage(); document.body.append(stage.el);
//   stage.world 画面里的东西，stage.panel 界面，stage.over 盖在最上面的。
//   frame((t) => { stage.camera(...); stage.paint({ bg: "#2f5bff" }); … })
import { noise } from "./motion.js";
import { thing } from "./things.js";

/** 画面和界面的分界；画面里的地面。 */
export const SPLIT = 1130;
const FLOOR = 1030;

const CSS = `
.stage { position:absolute; inset:0; overflow:hidden; background:#171717; }
.stage .cam { position:absolute; left:0; top:0; width:1080px; height:1920px; transform-origin:540px 960px; }
.stage .picture { position:absolute; left:-1080px; top:-1000px; width:3240px; overflow:hidden; }
.stage .world { position:absolute; left:1080px; top:1000px; width:1080px; height:1920px; transform-origin:540px 565px; }
.stage .floor { position:absolute; left:-1080px; width:3240px; bottom:-900px; background:#000; }
.stage .panel { position:absolute; left:0; width:1080px; bottom:-1000px; background:#252525; clip-path:inset(0 -1080px); box-shadow:-1080px 0 #252525,1080px 0 #252525; }
.stage .panel::before { content:""; position:absolute; left:-1080px; right:-1080px; top:0; height:10px; background:#171717; z-index:3; }
.stage .glow { position:absolute; left:-1080px; right:-1080px; top:10px; height:420px; opacity:.2; pointer-events:none; z-index:2; mix-blend-mode:screen; }
.stage .over { position:absolute; left:0; top:0; width:1080px; height:1920px; pointer-events:none; }
.stage .grain { position:absolute; left:1080px; top:1000px; pointer-events:none; opacity:.09; mix-blend-mode:overlay; }
`;
let styled = false;

export function createStage({ split = SPLIT } = {}) {
  if (!styled) {
    styled = true;
    document.head.append(Object.assign(document.createElement("style"), { textContent: CSS }));
  }
  const el = document.createElement("div");
  el.className = "stage";
  el.innerHTML = `<div class="cam"><div class="picture"><div class="world"><div class="floor"></div></div><svg class="grain" width="1080" height="1920"><filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="4" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  .9 0 0 0 0"/></filter><rect width="1080" height="1920" filter="url(#grain)"/></svg></div><div class="panel"><div class="glow"></div></div><div class="over"></div></div>`;
  const cam = el.firstChild,
    [picture, panel, over] = cam.children,
    world = picture.firstChild,
    floor = world.firstChild,
    glow = panel.firstChild;
  const cut = (y) => {
    picture.style.height = `${y + 1000}px`;
    panel.style.top = `${y}px`;
  };
  cut(split);
  return {
    el,
    cam,
    picture,
    world,
    panel,
    over,
    /** 分界线挪到哪（像素）：1920 就是画面占满，0 就是界面占满。 */
    split: cut,
    /** 画面的底色，和它映到界面上的光。floor 是地面深几分，0 就没有地面；line 是地平线在哪。 */
    paint({ bg = "#0c0c0c", light = bg, glow: k = 0.2, floor: dark = 0.12, line = FLOOR - 26 }) {
      picture.style.background = bg;
      floor.style.opacity = dark;
      floor.style.top = `${line}px`;
      glow.style.background = `linear-gradient(${light}, transparent)`;
      glow.style.opacity = k;
    },
    /** 镜头：x、y 挪多少，zoom 推多近，turn 歪几度；看着 at 这一点推。 */
    camera({ x = 0, y = 0, zoom = 1, turn = 0, at = [540, 960] } = {}) {
      cam.style.transformOrigin = `${at[0]}px ${at[1]}px`;
      cam.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) rotate(${turn.toFixed(3)}deg) scale(${zoom.toFixed(5)})`;
    },
  };
}

/** 手持的微微晃，让镜头活着。 */
export const breathe = (t, amount = 1) => ({
  x: noise(t * 0.35, 11) * 5 * amount,
  y: noise(t * 0.4, 12) * 5 * amount,
  turn: noise(t * 0.3, 13) * 0.16 * amount,
});

/** 地上的影子：脚下一个压扁的圆，离地越高越淡越小。 */
export function createShadow() {
  const el = document.createElement("div");
  el.style.cssText =
    "position:absolute;left:0;top:0;width:100px;height:100px;border-radius:50%;background:radial-gradient(closest-side,#0009,#0000)";
  return {
    el,
    set({ x, y, w = 420, lift = 0, dark = 0.5, show = 1 }) {
      const k = 1 / (1 + Math.max(0, lift) / 260);
      el.style.opacity = dark * k * show;
      el.style.transform = `translate(${x - (w * k) / 2}px,${y - (w * 0.07 * k) / 2}px) scale(${(w * k) / 100},${(w * 0.07 * k) / 100})`;
      el.style.transformOrigin = "0 0";
    },
  };
}

/** 把一块界面摆到台子上：左上角在 x、y，放大 scale 倍。 */
export const place = (piece, { x = 0, y = 0, scale = 3, turn = "", alpha = 1 } = {}) => {
  piece.el.style.transform = `translate(${x}px,${y}px) ${turn} scale(${scale})`;
  piece.el.style.opacity = alpha;
};

/**
 * 能在编辑器里单独挪的一层：选中片段，在预览里拖它、缩放、转动，也能打关键帧；不动它，画面和原来一样。
 *   const words = movable("words", "大字"); stage.over.append(words.el); words.el.append(say.el);
 *   frame((t) => { …; words.at([左, 上, 右, 下]); }); // 这一帧东西占哪一块；没有它的时候写 words.at()
 * id 用简短的英文，name 是人看的名字。
 */
export function movable(id, name, more) {
  const one = thing(id, name, more),
    el = document.createElement("div");
  el.style.cssText =
    "position:absolute;left:0;top:0;width:1080px;height:1920px;transform-origin:0 0;pointer-events:none";
  return {
    el,
    thing: one,
    at(box, center) {
      if (box) one.at(box, center);
      const css = one.css();
      el.style.transform = css === "none" ? "" : css;
    },
  };
}
