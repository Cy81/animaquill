// 上半屏预览、下半屏放大的时间轴：fire 收在这个样子，end 从这个样子开始。
// 交接的那一帧是哪些数，写在 JOIN 里，两场都照它摆。
// 用法：const big = await createBigLine(atlas)，atlas 是素材 film 的图；页面.append(big.el)；每一帧 big.draw({ at: 121.6 })。
import { CELL, TOTAL, TRACKS } from "./film.js";
import { createTimeline, timecode } from "./timeline.js";
import { piece } from "./ui.js";

/** 交接的那一帧，全是 1080×1920 里的像素。 */
export const JOIN = {
  at: 121.6, // 播放头停在 2:01/36
  picture: [240, 24, 600, 1066.67], // 预览里的画面：左、上、宽、高，9:16；四周是黑的
  bar: [1096, 78], // 播放那一条：上边、多高
  line: [1174, 746], // 时间轴：上边、多高
  px: 20, // 一秒多少像素
  left: 700, // 播放头在画面的哪个 x
};
/** 每条轨道从时间轴的上边数：名字 → [上边, 多高]。没写的不画。 */
const ROWS = {
  大字: [62, 50],
  画面: [116, 200],
  人声: [320, 84],
  唱: [408, 84],
  音乐: [496, 84],
  音效: [584, 84],
};

export async function createBigLine(atlas) {
  const el = document.createElement("div"),
    box = (parent, css) => {
      const one = document.createElement("div");
      one.style.cssText = `position:absolute;${css}`;
      parent.append(one);
      return one;
    },
    [x, y, w, h] = JOIN.picture,
    [barTop, barTall] = JOIN.bar,
    [top, tall] = JOIN.line;
  el.style.cssText = "position:absolute;left:0;top:0;width:1080px;height:1920px";
  // 预览的四周是黑的，当中是空的，露出底下的画面
  box(
    el,
    `left:0;top:0;width:1080px;height:${barTop}px;background:#000;clip-path:path(evenodd,"M0 0H1080V${barTop}H0Z M${x} ${y}h${w}v${h}h${-w}Z")`,
  );
  const bar = box(
      el,
      `left:0;top:${barTop}px;width:1080px;height:${barTall}px;background:#252525;overflow:hidden`,
    ),
    transport = await piece("transport"),
    clock = transport.find("output");
  clock.nextSibling.textContent = `| ${timecode(TOTAL)}`;
  bar.append(transport.el);
  transport.el.style.transform = `scale(${barTall / 34})`;
  const board = box(
      el,
      `left:0;top:${top}px;width:1080px;height:${tall}px;background:#111;overflow:hidden`,
    ),
    line = createTimeline({ zoom: 2.4 });
  board.append(line.el);

  const small = Array.from({ length: 18 }, (_, i) => {
    const c = Object.assign(document.createElement("canvas"), { width: 162, height: 288 });
    c.getContext("2d").drawImage(
      atlas,
      (i % 6) * CELL[0],
      Math.floor(i / 6) * CELL[1],
      ...CELL,
      0,
      0,
      162,
      288,
    );
    return `url(${c.toDataURL("image/jpeg", 0.85)})`;
  });
  const clips = [];
  TRACKS.forEach(([name, , , kind, list], n) => {
    if (!ROWS[name]) return;
    const [rowTop, rowTall] = ROWS[name],
      loud = (s) =>
        (0.3 + 0.7 * Math.abs(Math.sin(s * 7.854))) *
        (0.45 + 0.55 * Math.abs(Math.sin(s * 2.1 + n) * Math.sin(s * 0.37 + n * 2)));
    line.lane().set({ y: rowTop, h: rowTall + 2 });
    for (const [from, to, title, which] of list) {
      const more =
        name === "画面"
          ? { name: title, film: { src: small[which], ratio: 9 / 16 } }
          : kind === "text"
            ? {}
            : { loud };
      const clip = line.clip({ kind, ...more });
      clips.push({ clip, from, to, y: rowTop, h: rowTall, which });
    }
  });
  return {
    el,
    /** 时间轴本身，和上面每一块 { clip, from, to, y, h, which }：要让哪一块亮一下、飞起来，拿 clip.set 再摆一次。 */
    line,
    clips,
    /** at 播放头在全片第几秒；from 是停在 left 那里的那一秒（不写就跟着播放头），px 一秒多少像素。 */
    draw({ at = JOIN.at, px = JOIN.px, left = JOIN.left, from = at } = {}) {
      line.view({ from, px, left });
      line.ruler.set({ y: 0 });
      for (const { clip, from: a, to, y: rowTop, h: rowTall } of clips)
        clip.set({ from: a, to, y: rowTop, h: rowTall });
      line.playhead.set({ at, top: 26, bottom: tall, glow: 0.4 });
      const now = timecode(at);
      if (clock.textContent !== now) clock.textContent = now;
    },
  };
}
