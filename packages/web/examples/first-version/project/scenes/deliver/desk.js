// 开头一秒的编辑器：一块立在三维里的板。上一个镜头的最后一帧从铺满画面退进预览，镜头翻下去贴着时间轴，
// 播放头扫过整条片子，扫到的一格亮起来、翘起来，然后拔走，由画布接着画（cards.js）。
import { TIMELINE, createEditor, timeX } from "../../code/editor.js";
import { clamp, lerp, smooth } from "../../code/motion.js";
import { LIFT_AT, board, boardBox, boardMatrix, lens } from "./space.js";

/** 播放头什么时候动身。 */
const SWEEP_AT = 0.15;
/** 编辑器到什么时候沉进黑里，看不见了。 */
const GONE_AT = 1.2;
/** 灯暗到这时候，看得见的只剩时间轴。 */
const DARK_AT = 0.36;
/** 整个编辑器：[左, 上, 右, 下]。 */
const WHOLE = [0, 0, 1080, 1920];
/** 灯暗下去，只留时间轴：上面一块、下面一块，画面轨自己不压。各自是上边、高、暗几分。 */
const SHADES = [
  { top: -900, height: 1960, dark: 0.72 },
  { top: 1452, height: 1500, dark: 0.78 },
  { top: 1291, height: 161, dark: 0.66 },
];

/** 播放头这一刻在第几秒：一口气扫过开头那几个镜头，刹住，再慢慢往前走，一直留在画面里。 */
const headAt = (t) => {
  const since = Math.max(t - SWEEP_AT, 0),
    p = clamp(since / 0.5);
  return 13.6 * (1 - (1 - p) ** 2.2 * (1 + 0.6 * p)) + 5.5 * Math.max(since - 0.42, 0) ** 1.5;
};
/** 播放头什么时候走到 x；走不到的，拔起来之前一起亮。 */
const reach = (x) => {
  let from = SWEEP_AT,
    to = LIFT_AT - 0.05;
  for (let k = 0; k < 30; k++) {
    const middle = (from + to) / 2;
    if (timeX(headAt(middle)) < x) from = middle;
    else to = middle;
  }
  return from;
};
/** 一个绝对定位的 div，放进 parent，before 是放在谁前面。 */
const box = (css, parent, before = null) => {
  const el = document.createElement("div");
  el.style.cssText = `position:absolute;${css}`;
  parent.insertBefore(el, before);
  return el;
};

/** holder 是放编辑器的那一层，desk 是它后面的底；thing 是能挪的“编辑器”。 */
export function createDesk(desk, holder, thing) {
  const editor = createEditor();
  // 不改大小，只为让浏览器照放大以后的样子画细；去掉，图标和字的边会发糊
  editor.el.style.transform = "scale(1)";
  holder.append(editor.el);
  const shot = new Image();
  shot.style.cssText = "display:block;width:1080px;height:1920px";
  shot.src = aq.asset("editlast");
  editor.monitor.append(shot);

  /* 时间轴上一格一格的画面：翘起来的那一刻从网页里拿掉，露出底下的凹槽，画布上同一个位置的卡片接着动 */
  const tiles = editor.clips.flatMap(({ film, frames }) =>
    frames.map(({ img, slot, left, width, height, crop }) => {
      box(
        `left:${left + 1}px;top:1px;width:${width - 2}px;height:${height - 2}px;border-radius:3px;background:#070707;box-shadow:inset 0 5px 9px #000,inset 0 -1px 0 #4a4a4a`,
        img.parentElement,
        img,
      );
      const x = film.x + left + width / 2;
      return {
        img,
        /** 第几格画面，横着只露出几成。 */
        slot,
        crop,
        /** 正中在编辑器的哪里，多大。 */
        x,
        y: film.y + height / 2,
        w: width,
        h: height,
        /** 拔起来的先后，0 到 1；什么时候亮起来。 */
        order: clamp((x - 250) / 380),
        lit: Math.min(reach(x) + 0.012, 0.63 + 0.09 * clamp((x - 540) / 260)),
      };
    }),
  );
  const shades = SHADES.map(({ top, height, dark }) => ({
    dark,
    el: box(
      `left:-900px;top:${top}px;width:2880px;height:${height}px;z-index:3;background:#0a0a0a`,
      editor.el,
    ),
  }));
  /* 播放头加粗，后面拖一道光 */
  const trail = box(
      "z-index:4;left:0;top:1112px;width:300px;height:340px;background:linear-gradient(90deg,rgba(255,106,69,0),rgba(255,106,69,.1) 60%,rgba(255,150,110,.55))",
      editor.el,
    ),
    needle = box(
      "z-index:4;left:-3px;top:1066px;width:6px;height:386px;background:#ff6a45;box-shadow:0 0 10px 1px rgba(255,106,69,.8)",
      editor.el,
    );

  return {
    tiles,
    ready: shot.decode(),
    draw(t) {
      const place = board(t),
        view = lens(t),
        matrix = t < GONE_AT ? boardMatrix(place, view) : undefined;
      desk.style.display = matrix ? "" : "none";
      if (!matrix) return;
      const area = boardBox(place, t < DARK_AT ? WHOLE : TIMELINE, view);
      if (area) thing.at(area, [540, 960]);
      // 末尾的 scale(1) 同上
      holder.style.transform = thing.moved() ? `${thing.css()} ${matrix}` : `${matrix} scale(1)`;

      const off = smooth((t - 0.08) / 0.28),
        head = headAt(t),
        x = timeX(head),
        going = smooth((t - SWEEP_AT) / 0.05);
      for (const { el, dark } of shades) el.style.opacity = (dark * off).toFixed(3);
      editor.seek(head);
      editor.work(t);
      trail.style.transform = `translateX(${(x - 300).toFixed(2)}px)`;
      trail.style.opacity = (going * lerp(1, 0.35, smooth((t - 0.6) / 0.2))).toFixed(3);
      needle.style.transform = `translateX(${x.toFixed(2)}px)`;
      /* 播放头扫到哪个片段，哪个片段闪一下，然后亮着 */
      for (const clip of editor.clips) {
        const past = (x - timeX(clip.from)) / 832,
          lit = clamp(past / 0.02) * going,
          fade = 1 - smooth((t - LIFT_AT + 0.06) / 0.05),
          flash = clip.wide ? 0 : lit * Math.exp(-Math.max(past, 0) * 9) * fade;
        clip.lamp(0.4 * off * (1 - lit), 0.3 * flash);
      }
      for (const { img, lit } of tiles) {
        img.style.visibility = t >= lit ? "hidden" : "visible";
        img.style.opacity = lerp(1, 0.4, off).toFixed(3);
      }
    },
  };
}
