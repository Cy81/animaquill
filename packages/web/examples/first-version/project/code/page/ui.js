// 片子里的软件界面，画成贴图：整个编辑器（editor）、音乐的波形（wave）、输入框的零件（parts）、巨字的字模（letters）。
// 编辑器照真的画在一张大画布上，按 1080 × 1920 量，左上角是原点；每个面板从上面取自己的那一块。
import { LOGO_SHAPE } from "../logo.js";
import { WISH } from "../story.js";
import { random } from "../motion.js";

/** 贴图比量的大几倍：镜头推近了也清楚。 */
export const SHARP = 2;
/** 输入框上的字。 */
export const CHAT = { title: "新对话", model: "你的模型 · 自动", hint: "说说要做什么" };
/** 面板在编辑器里的位置：[x, y, 宽, 高]。 */
export const BOX = {
  top: [0, 0, 1080, 96],
  left: [10, 104, 258, 1026],
  mid: [276, 104, 528, 1026],
  right: [812, 104, 258, 1026],
  line: [10, 1138, 1060, 500],
  chat: [10, 1646, 1060, 264],
};
/** 预览里的画面，正好是竖屏的比例。 */
export const PICTURE = { x: 540, y: 605, w: 504, h: 896 };
/** 时间轴上放片段的地方：从哪里起，多宽。 */
export const LANE = { x: 150, w: 910 };
/** 时间轴上的四轨，字幕、画面、音乐、音效：[y, 高]。 */
export const ROWS = { sub: [1254, 92], pic: [1352, 132], music: [1490, 72], sfx: [1568, 60] };

/** 图标的线条，24 × 24 的格子。 */
const ICON = {
  search: '<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>',
  up: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  play: '<path d="M6 4.5v15l13-7.5z"/>',
  prev: '<path d="M19 5v14L8 12z"/><path d="M4 20V4"/>',
  next: '<path d="M5 5v14l11-7z"/><path d="M20 4v16"/>',
  export:
    '<path d="M12 3v12"/><path d="m17 8-5-5-5 5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  screen:
    '<path d="M12 17v4"/><path d="M8 21h8"/><rect x="2" y="3" width="20" height="14" rx="2"/><path d="m10 7 5 3-5 3z"/>',
  scissors:
    '<circle cx="6" cy="6" r="3"/><path d="M8.12 8.12 12 12"/><path d="M20 4 8.12 15.88"/><circle cx="6" cy="18" r="3"/><path d="M14.8 14.8 20 20"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12"/><circle cx="12" cy="12" r="3"/>',
  pointer: '<path d="M4 4l7 17 2.5-7.5L21 11z"/>',
  trim: '<path d="M4 4v16"/><path d="M9 12h11"/><path d="m16 8 4 4-4 4"/>',
  magnet:
    '<path d="m12 15 4 4"/><path d="m5 8 4 4"/><path d="M6 15l-4-4 7-7a7 7 0 0 1 11 11l-7 7-4-4 7-7a1.4 1.4 0 0 0-3-3z"/>',
};
/** 变好的图标，下次直接用。 */
const shapes = {};
/** 画一个图标，正中在 x、y：把 SVG 的几种形状变成 Path2D，用画布画。 */
function icon(g, name, x, y, size, color = "#ababab", width = 1.8) {
  const path = (shapes[name] ??= [...ICON[name].matchAll(/<(\w+) ([^>]*)\/>/g)].reduce(
    (all, [, tag, rest]) => {
      const a = Object.fromEntries(
          [...rest.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]),
        ),
        one = new Path2D(tag === "path" ? a.d : undefined);
      if (tag === "circle") one.arc(+a.cx, +a.cy, +a.r, 0, 7);
      if (tag === "rect") one.roundRect(+a.x, +a.y, +a.width, +a.height, +(a.rx ?? 0));
      all.addPath(one);
      return all;
    },
    new Path2D(),
  ));
  g.save();
  g.translate(x - size / 2, y - size / 2);
  g.scale(size / 24, size / 24);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = g.lineJoin = "round";
  g.stroke(path);
  g.restore();
}

/** 界面用的字：多大，多粗。 */
export const sans = (size, weight = 500) => `${weight} ${size}px "Noto Sans SC", sans-serif`;
/** 时间码和刻度用的字。 */
const num = (size, weight = 400) => `${weight} ${size}px "AQ B612", "Noto Sans SC", sans-serif`;
/** 写一行字，y 是基线；给回它有多宽。 */
function text(g, s, x, y, font, color = "#d6d6d6", align = "left") {
  g.font = font;
  g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = "alphabetic";
  g.fillText(s, x, y);
  return g.measureText(s).width;
}

/** 字太长就缩小：最大 size，正好放进 room 那么宽。给回字体。 */
function fitted(g, s, room, size, weight) {
  g.font = sans(size, weight);
  return sans(size * Math.min(1, room / Math.max(g.measureText(s).width, 1)), weight);
}

/** 圆角的方块，可以填色、可以描边。 */
function card(g, x, y, w, h, r, fill, line) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  if (fill) {
    g.fillStyle = fill;
    g.fill();
  }
  if (line) {
    g.strokeStyle = line;
    g.lineWidth = 1.5;
    g.stroke();
  }
}

/** 一张画布和它的画笔，按 w × h 量，实际大 k 倍。 */
export function canvas(w, h, k = 1) {
  const c = document.createElement("canvas");
  c.width = w * k;
  c.height = h * k;
  const g = c.getContext("2d");
  g.scale(k, k);
  return [c, g];
}

/** 素材里的缩略图，四种画面：0 荧光绿的“3秒”，1 落日，2 楼群，3 标。 */
function thumb(g, x, y, w, h, kind) {
  g.save();
  g.beginPath();
  g.roundRect(x, y, w, h, 3);
  g.clip();
  const cx = x + w / 2,
    cy = y + h / 2;
  if (kind === 0) {
    g.fillStyle = "#c8e98c";
    g.fillRect(x, y, w, h);
    text(g, "3秒", cx, cy + h * 0.16, sans(h * 0.46, 900), "#141414", "center");
  }
  if (kind === 1) {
    const s = g.createLinearGradient(0, y, 0, y + h);
    s.addColorStop(0, "#1b1440");
    s.addColorStop(1, "#d8553a");
    g.fillStyle = s;
    g.fillRect(x, y, w, h);
    g.fillStyle = "#ffd9a0";
    g.beginPath();
    g.arc(cx, cy + h * 0.06, h * 0.26, 0, 7);
    g.fill();
    g.fillStyle = "#120d24";
    g.fillRect(x, y + h * 0.72, w, h);
  }
  if (kind === 2) {
    g.fillStyle = "#07090d";
    g.fillRect(x, y, w, h);
    for (let i = -7; i < 8; i++) {
      const t = Math.abs(i) / 7;
      g.fillStyle = `rgba(200,233,140,${0.25 + t * 0.6})`;
      const bh = h * (0.12 + 0.6 * t * t);
      g.fillRect(cx + i * w * 0.066 - w * 0.02, cy + h * 0.3 - bh, w * 0.04, bh);
    }
  }
  if (kind === 3) {
    g.fillStyle = "#f4f4f2";
    g.fillRect(x, y, w, h);
    g.translate(cx - h * 0.3, cy - h * 0.3);
    g.scale((h * 0.6) / 24, (h * 0.6) / 24);
    g.fillStyle = "#171717";
    g.fill(LOGO_SHAPE);
  }
  g.restore();
}

/** 整个编辑器，时间轴上的片段和预览里的画面除外：那些是会动的。 */
export function editor() {
  const [c, g] = canvas(1080, 1920, SHARP);
  for (const id of ["top", "left", "mid", "right", "line", "chat"]) {
    const [x, y, w, h] = BOX[id];
    g.fillStyle = id === "top" ? "#171717" : "#252525";
    g.fillRect(x, y, w, h);
  }

  // 最上面一条
  g.save();
  g.translate(26, 26);
  g.scale(44 / 24, 44 / 24);
  g.fillStyle = "#f7f7f7";
  g.fill(LOGO_SHAPE);
  g.restore();
  ["文件", "编辑", "视图"].forEach((s, i) => text(g, s, 96 + i * 76, 58, sans(26), "#d6d6d6"));
  icon(g, "undo", 346, 48, 28);
  card(g, 412, 24, 92, 48, 5, "#4a4a4a");
  text(g, "创作", 458, 58, sans(26), "#f7f7f7", "center");
  ["剪辑", "动画", "音频"].forEach((s, i) =>
    text(g, s, 552 + i * 84, 58, sans(26), "#ababab", "center"),
  );
  icon(g, "search", 862, 48, 28);
  card(g, 912, 20, 146, 56, 6, "#f7f7f7");
  icon(g, "export", 946, 48, 26, "#141414", 2.2);
  text(g, "导出", 970, 58, sans(26, 700), "#141414");

  // 左边：素材
  {
    const [x, y, w] = BOX.left;
    text(g, "本项目", x + 18, y + 40, sans(25, 700), "#f7f7f7");
    g.fillStyle = "#f7f7f7";
    g.fillRect(x + 18, y + 54, 76, 3);
    text(g, "内置", x + 116, y + 40, sans(25), "#ababab");
    icon(g, "plus", x + w - 30, y + 31, 26);
    card(g, x + 14, y + 72, w - 28, 48, 5, "#181818");
    icon(g, "search", x + 38, y + 96, 22, "#8a8a8a");
    text(g, "搜索", x + 60, y + 105, sans(22), "#8a8a8a");
    text(g, "场景 4", x + 18, y + 160, sans(23), "#ababab");
    ["三秒到了", "十六个世界", "时间轴之城", "再大一点"].forEach((s, i) => {
      const ty = y + 178 + i * 172;
      thumb(g, x + 14, ty, w - 28, 122, i);
      g.fillStyle = "#c4b1ee";
      g.fillRect(x + 16, ty + 134, 4, 22);
      g.fillStyle = "#c8e98c";
      g.beginPath();
      g.arc(x + 34, ty + 145, 5, 0, 7);
      g.fill();
      text(g, s, x + 50, ty + 153, sans(22), "#d6d6d6");
    });
    text(g, "声音 2", x + 18, y + 892, sans(23), "#ababab");
    for (let i = 0; i < 2; i++) {
      card(g, x + 14 + i * 118, y + 910, 112, 84, 3, "#181818");
      g.strokeStyle = "#ababab";
      g.lineWidth = 4;
      g.lineCap = "round";
      [10, 22, 36, 20, 30, 12].forEach((h, k) => {
        g.beginPath();
        g.moveTo(x + 42 + i * 118 + k * 11, y + 952 - h / 2);
        g.lineTo(x + 42 + i * 118 + k * 11, y + 952 + h / 2);
        g.stroke();
      });
    }
  }
  // 中间：预览
  {
    const [x, y, w, h] = BOX.mid;
    icon(g, "screen", x + 28, y + 24, 24, "#d6d6d6");
    text(g, "预览", x + 48, y + 33, sans(24), "#f7f7f7");
    icon(g, "x", x + 122, y + 25, 18);
    g.fillStyle = "#0a0a0a";
    g.fillRect(x, y + 46, w, 912);
    ["prev", "play", "next"].forEach((n, i) =>
      icon(g, n, x + w / 2 - 52 + i * 52, y + h - 34, 28, "#d6d6d6"),
    );
    text(g, "0:33/00", x + w - 18, y + h - 25, num(22), "#ababab", "right");
  }
  // 右边：AI 做了什么
  {
    const [x, y, w] = BOX.right;
    text(g, "这一轮", x + 18, y + 40, sans(25, 700), "#f7f7f7");
    icon(g, "down", x + 112, y + 32, 20);
    g.fillStyle = "#383838";
    g.fillRect(x, y + 57, w, 1.5);
    card(g, x + 40, y + 76, w - 54, 104, 7, "#3a3a3a");
    // 那句要求，分两行写；只有一行就写在正中
    const said = [WISH.slice(0, 2).join(""), WISH.slice(2).join("")].filter(Boolean);
    said.forEach((line, i) => {
      const middle = said.length > 1 ? 118 + i * 38 : 137;
      text(g, line, x + 56, y + middle, fitted(g, line, w - 80, 23, 700), "#f7f7f7");
    });
    text(g, "改了 44 处", x + 18, y + 232, sans(24, 700), "#f7f7f7");
    text(g, "对比", x + w - 16, y + 232, sans(21), "#ababab", "right");
    [
      ["一句话", "新场景"],
      ["三秒到了", "新场景"],
      ["十六个世界", "新场景"],
      ["配乐", "160 BPM"],
      ["主线", "33 秒"],
      ["字幕", "14 条"],
      ["封面帧", "改了"],
      ["标", "写出来"],
      ["音效", "踩在拍上"],
      ["颜色", "荧光绿"],
      ["检查", "没有问题"],
    ].forEach(([a, b], i) => {
      const ry = y + 256 + i * 68;
      g.fillStyle = "#c8e98c";
      g.fillRect(x + 18, ry + 6, 4, 42);
      text(g, a, x + 36, ry + 35, sans(23, 600), "#e8e8e8");
      text(g, b, x + w - 16, ry + 35, sans(19), "#8f8f8f", "right");
    });
  }
  // 时间轴
  {
    const [x, y, w, h] = BOX.line;
    text(g, "时间轴", x + 18, y + 38, sans(24, 700), "#f7f7f7");
    ["pointer", "scissors", "trim", "magnet"].forEach((n, i) => {
      if (!i) card(g, 178, y + 10, 42, 42, 4, "#4a4a4a");
      icon(g, n, 199 + i * 54, y + 31, 24, i ? "#ababab" : "#f7f7f7");
    });
    g.strokeStyle = "#8a8a8a";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(870, y + 31);
    g.lineTo(1040, y + 31);
    g.stroke();
    g.fillStyle = "#f7f7f7";
    g.beginPath();
    g.arc(924, y + 31, 9, 0, 7);
    g.fill();
    g.fillStyle = "#171717";
    g.fillRect(x, y + 60, w, h - 60);
    for (let i = 0; i <= 55; i++) {
      const rx = LANE.x + (i * LANE.w) / 55,
        big = i % 5 === 0;
      g.fillStyle = big ? "#7c7c7c" : "#4c4c4c";
      g.fillRect(rx, y + (big ? 92 : 98), 1.6, big ? 18 : 12);
      if (big && i % 10 === 0 && i < 50)
        text(g, `0:${String(i * 0.6).padStart(2, "0")}`, rx + 7, y + 90, num(18), "#ababab");
    }
    for (const [name, [ry, rh]] of [
      ["字幕", ROWS.sub],
      ["画面", ROWS.pic],
      ["音乐", ROWS.music],
      ["音效", ROWS.sfx],
    ]) {
      g.fillStyle = "#252525";
      g.fillRect(x, ry, LANE.x - x - 6, rh);
      g.fillStyle = "#1c1c1c";
      g.fillRect(LANE.x - 4, ry, LANE.w + 14, rh);
      text(g, name, x + 16, ry + rh / 2 + 8, sans(23), "#d6d6d6");
      icon(g, "eye", x + 104, ry + rh / 2, 22, "#8a8a8a");
    }
  }
  return c;
}

/** 音乐那一条：一根长的波形。 */
export function wave() {
  const w = LANE.w,
    h = ROWS.music[1],
    [c, g] = canvas(w, h, 2),
    rnd = random(5);
  g.fillStyle = "#4d2d3a";
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#7d4f60";
  g.fillRect(0, 0, w, 24);
  g.fillStyle = "#c8e98c";
  g.fillRect(0, 0, w, 4);
  text(g, "♪ 配乐 160 BPM", 10, 20, sans(16, 600), "#ffe3ec");
  g.fillStyle = "#f29ab5";
  for (let i = 0; i < w / 4; i++) {
    const k = (i % 10) / 10,
      a = (1 - k) ** 2 * 18 + rnd() * 5 + 1;
    g.fillRect(i * 4, 48 - a, 2.6, a * 2);
  }
  return c;
}

/** 输入框的零件在 parts 那张图上的哪一块：[x, y, 宽, 高]，按输入框自己的单位（比编辑器的单位大一倍多）。 */
export const PARTS = {
  head: [0, 0, 900, 110],
  plus: [310, 110, 100, 100],
  model: [420, 110, 480, 90],
  hint: [0, 210, 900, 120],
  arrow: [900, 0, 120, 120],
  tag: [900, 130, 120, 70],
};
/** 输入框的零件，画在一张图上：head 标和标题，plus 加号，model 用哪个模型，hint 空着时的提示，arrow 发送键的箭头，tag 预览上的 AI 标签。 */
export function parts() {
  const [c, g] = canvas(1024, 340, 2);
  g.save();
  g.translate(4, 18);
  g.scale(74 / 24, 74 / 24);
  g.fillStyle = "#f7f7f7";
  g.fill(LOGO_SHAPE);
  g.restore();
  text(g, "AnimaQuill", 96, 74, sans(52, 700), "#f7f7f7");
  const title = text(g, CHAT.title, 404, 73, sans(44), "#ababab");
  icon(g, "down", 434 + title, 58, 36);
  g.strokeStyle = "#5a5a5a";
  g.lineWidth = 2.5;
  g.beginPath();
  g.arc(360, 160, 42, 0, 7);
  g.stroke();
  icon(g, "plus", 360, 160, 46, "#d6d6d6", 1.8);
  text(g, CHAT.model, 850, 172, sans(42), "#ababab", "right");
  icon(g, "down", 878, 158, 32);
  text(g, CHAT.hint, 6, 292, sans(54), "#8a8a8a");
  icon(g, "up", 960, 60, 76, "#141414", 2.6);
  card(g, 904, 134, 84, 52, 6, "#c8e98c");
  text(g, "AI", 946, 173, sans(36, 800), "#141414", "center");
  return c;
}

/**
 * 巨字的字模：chars 里每个字一格，只用它的透明度。size 字号，cell 一格多大，cols 一行几格，gap 格子之间空多少。
 * cells[字] 是这个字在哪：uv 是贴图上的哪一块，ink 是格子里有墨的那一块（左、下、右、上，0 到 1），
 * box 是一格有几个字号大，advance 是字占多宽（字号 = 1），px 是格子的左上角。
 */
export function letters(chars, { size, cell, cols, gap = 0 }) {
  const rows = Math.max(Math.ceil(chars.length / cols), 1),
    step = cell + gap,
    [c, g] = canvas(cols * step, rows * step),
    cells = {},
    baseline = cell / 2 + size * 0.38,
    pad = 6;
  g.font = `900 ${size}px "Noto Sans SC"`;
  g.fillStyle = "#fff";
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  chars.forEach((ch, i) => {
    const x = (i % cols) * step + gap / 2,
      y = Math.floor(i / cols) * step + gap / 2,
      wide = g.measureText(ch);
    g.fillText(ch, x + cell / 2, y + baseline);
    cells[ch] = {
      ink: [
        (cell / 2 - wide.actualBoundingBoxLeft - pad) / cell,
        1 - (baseline + wide.actualBoundingBoxDescent + pad) / cell,
        (cell / 2 + wide.actualBoundingBoxRight + pad) / cell,
        1 - (baseline - wide.actualBoundingBoxAscent - pad) / cell,
      ],
      uv: [x / c.width, 1 - (y + cell) / c.height, cell / c.width, cell / c.height],
      box: cell / size,
      px: [x, y],
      advance: wide.width / size,
    };
  });
  return { canvas: c, g, cells };
}
