// AnimaQuill 的编辑器，竖着排，1080 × 1920，比真的界面大一倍：标题栏、预览、时间轴、对话，时间轴上是这条片子自己（film.js）。
// 全是 HTML 和 SVG，放多大都清楚。一直在变的只有播放头、时间码、信号线和片段上的灯，值没变就不碰元素。
import { icon } from "./editor/icons.js";
import { CSS } from "./editor/style.js";
import { wavePath } from "./editor/waves.js";
import { LENGTH, MARKERS, TRACKS } from "./film.js";
import { LOGO_LIT } from "./logo.js";
import { LINES, WISH } from "./story.js";

/* ── 版面：都从编辑器的左上角量起 ── */
/** 预览里的画面在哪，正好 9:16。 */
export const MONITOR = { x: 324, y: 152, w: 432, h: 768 };
/** 时间轴从哪里到哪里：[左, 上, 右, 下]。 */
export const TIMELINE = [0, 996, 1080, 1448];
/** 轨道头的宽。 */
const HEAD = 216;
/** 轨道的宽，和片尾后面留的一点。 */
const LANES = 1080 - HEAD;
const TAIL = 32;
/** 第一条轨道的上边，和所有轨道一共多高。 */
const LANES_Y = 1112;
const LANES_HEIGHT = 336;
/** 每种轨道多高。画面最高：成片才是主角。 */
const ROW_HEIGHT = { text: 52, scene: 128, music: 78, sfx: 78 };
/** 片段上名字条的高。 */
const BAR = 32;
/** 比这宽的片段，灯不整条一起亮。 */
const WIDE = 400;
/** 对话里两行进度从多高开始。 */
const STEPS_Y = 1508;

/** 一秒在时间轴上多宽。 */
const PER_SECOND = (LANES - TAIL) / LENGTH;
/** 第几秒在时间轴上的哪里。 */
export const timeX = (seconds) => HEAD + (seconds / LENGTH) * (LANES - TAIL);

/* ── 写什么 ── */
/** 对话的标题：开头那句要求的前两行。 */
const CHAT = WISH.slice(0, 2).join("").replace(/，$/, "");
/** 对话里 AI 的进度：做完的一行，正在做的一行。 */
const STEPS = [
  { text: LINES.line6, state: "done" },
  { text: "正在导出 1080×1920 · 60 帧", state: "now" },
];
/** 片段的颜色：名字条、底、波形。 */
const COLORS = {
  scene: ["#6d5f86", "#38323f"],
  text: ["#5a5a5a", "#5a5a5a"],
  music: ["#764e5e", "#3b2a31", "#e4a1ba"],
  sfx: ["#6f6236", "#3c3623", "#d0bc7e"],
};
/** 声音的轨道有喇叭和“独奏”，别的有眼睛。 */
const isSound = ({ kind }) => kind === "music" || kind === "sfx";

/** 要放进 HTML 里的字：尖括号照原样写出来。 */
const plain = (text) => text.replace(/[&<]/g, (char) => `&#${char.charCodeAt(0)};`);
/** 时间码：分:秒/帧，一秒 60 帧。 */
function timecode(seconds) {
  const all = Math.max(0, Math.floor(seconds * 60 + 1e-4)),
    two = (n) => String(n).padStart(2, "0");
  return `${Math.floor(all / 3600)}:${two(Math.floor(all / 60) % 60)}/${two(all % 60)}`;
}

/* ── 片段 ── */
/** 24 像素的字，一行大概多宽。 */
const widthOf = (text) =>
  [...text].reduce((sum, char) => {
    if (char.codePointAt(0) > 0x2e80) return sum + 24;
    if (char === " ") return sum + 5.4;
    return sum + (/[A-Z]/.test(char) ? 16 : 13.4);
  }, 0);
/** 写得下就写全名，写不下换短名；很长的名字还能剩四个字以上才截，后面带省略号。 */
function fitName({ name, short }, room) {
  if (widthOf(name) <= room) return name;
  if (short && widthOf(short) <= room) return short;
  const letters = [...name];
  let n = letters.length;
  while (n > 0 && widthOf(letters.slice(0, n).join("")) + 24 > room) n--;
  return n < 4 ? "" : `${letters.slice(0, n).join("")}…`;
}
/** 整片的缩略图：每隔几秒一格，一格的宽高比，一共几格。 */
const THUMBS = { every: 0.5, ratio: 72 / 128, count: 66 };
/** 画面片段上的胶片条：按高排满，每一格放它露出来那一段正中的一刻；最后一格不够宽时裁两边，留中间。 */
function createFilm(clip, width, height, src) {
  const el = document.createElement("div"),
    exact = height * THUMBS.ratio,
    step = Math.max(Math.round(exact), 4),
    frames = [];
  el.className = "ed-film";
  for (let left = 0; left < width - 0.5; left += step) {
    const shown = Math.min(step, width - left),
      at = clip.from + ((left + shown / 2) / width) * (clip.to - clip.from),
      slot = Math.min(
        Math.max(Math.floor(Math.min(at, clip.to - 0.001) / THUMBS.every), 0),
        THUMBS.count - 1,
      );
    const img = document.createElement("img");
    img.alt = "";
    img.src = src;
    img.style.cssText = `left:${left}px;width:${shown}px;object-position:${(-slot * exact - (exact - shown) / 2).toFixed(2)}px 0`;
    el.append(img);
    frames.push({ img, slot, left, width: shown, height, crop: shown / exact });
  }
  return { el, frames };
}
/** 一个片段。track 是它的轨道，index 是它在轨道上第几个，y、height 是轨道的位置。 */
function createClip(clip, { kind }, index, { y, height }, src) {
  const [bar, bed, ink] = COLORS[kind];
  // 落在整像素上，边才利
  const x = Math.round(timeX(clip.from)),
    rect = { x, y: y + 4, w: Math.max(Math.round(timeX(clip.to)) - x - 2, 4), h: height - 10 },
    tall = rect.h - BAR;
  const el = document.createElement("div");
  el.className = "ed-clip";
  const wide = rect.w > WIDE;
  if (wide) el.dataset.wide = "";
  el.style.cssText = `left:${x - HEAD}px;top:${rect.y - LANES_Y}px;width:${rect.w}px;height:${rect.h}px;background:${bed}`;
  // 记号和名字放不下时，先留名字
  const beside = rect.w >= 110 ? fitName(clip, rect.w - 48) : "",
    name = beside || (rect.w < 40 ? "" : fitName(clip, rect.w - 16)),
    marked = beside !== "" || (name === "" && rect.w >= 24);
  const head = document.createElement("div");
  head.className = "ed-name";
  head.textContent = name;
  head.style.backgroundColor = bar;
  if (name === "") head.dataset.mark = "";
  if (marked) head.dataset.glyph = isSound({ kind }) ? "sound" : kind;
  el.append(head);
  let frames = [];
  if (kind === "text") head.style.height = head.style.lineHeight = `${rect.h}px`;
  else if (kind === "scene") {
    const film = createFilm(clip, rect.w, tall, src);
    el.append(film.el);
    frames = film.frames;
  } else {
    el.dataset.sound = "";
    el.style.setProperty("--line", `${(BAR + tall * 0.38).toFixed(1)}px`);
    el.insertAdjacentHTML(
      "beforeend",
      `<svg class="ed-wave" width="${rect.w}" height="${tall}"><path fill="${ink}" d="${wavePath(clip, kind, index, rect.w, tall)}"/></svg>`,
    );
  }

  const last = {};
  return {
    el,
    kind,
    /** 从第几秒开始；是不是很长的一条。 */
    from: clip.from,
    wide,
    /** 名字条下面那一块在编辑器里的左上角，和里面一格一格的画面。 */
    film: { x, y: rect.y + BAR },
    frames,
    /** 片段上的灯：dark 罩暗几分（0 到 1），glow 荧光闪几分。 */
    lamp(dark, glow) {
      const dim = dark.toFixed(3),
        bright = glow.toFixed(3);
      if (last.dim !== dim) el.style.setProperty("--dark", dim);
      if (last.bright !== bright) {
        // 面上的光收得快，画面马上看得清；边上的光留得久，还洒到旁边
        el.style.setProperty("--glow", (wide ? glow ** 0.6 : glow ** 2.2).toFixed(3));
        el.style.setProperty("--edge", (glow ** 0.6).toFixed(3));
        if (wide) el.style.setProperty("--at", `${(100 * (1 - glow ** 0.7)).toFixed(2)}%`);
        el.toggleAttribute("data-lit", glow > 0.004);
      }
      Object.assign(last, { dim, bright });
    },
  };
}

/* ── 时间尺 ── */
/** 时间尺上的刻度和数字：长的刻度隔开得够写时间码，短的不挤成一片。 */
function ruler() {
  const long = [1, 2, 5, 10, 15, 30, 60].find((s) => s * PER_SECOND >= 220) ?? 120,
    parts = [10, 5, 3, 2].find((n) => (long / n) * PER_SECOND >= 14) ?? 1;
  let ticks = "",
    labels = "";
  for (let i = 0; (i * long * PER_SECOND) / parts <= LANES; i++) {
    const seconds = (i * long) / parts,
      x = timeX(seconds) - HEAD,
      numbered = i % parts === 0;
    ticks += `M${x.toFixed(2)} 50v${numbered ? -20 : -10}`;
    if (numbered && x + 100 <= LANES)
      labels += `<text x="${(x + 8).toFixed(2)}" y="24">${timecode(seconds)}</text>`;
  }
  return { ticks, labels };
}

/* ── 信号线：AI 在做事时，一小段波沿着线从左走到右 ── */
/** 这段波的宽，走完一趟几秒。 */
const BURST = 72;
const CROSSING = 2.4;
/** 波的右头走到 right 时的样子。 */
function burstPath(seconds, right) {
  const points = [];
  for (let x = 0; x <= BURST; x += 1.5) {
    const behind = (BURST - x) / 46,
      swell = Math.exp(-(((behind - 0.75) / 0.4) ** 2)),
      at = seconds * 9;
    const wave = Math.sin(x * 0.62 - at) * 0.62 + Math.sin(x * 0.27 - at * 0.6 + 1) * 0.42;
    points.push(
      `${(right + (x - BURST) * 2).toFixed(2)} ${(18 + 2 * 16 * 0.46 * swell * wave).toFixed(2)}`,
    );
  }
  return `M${points.join("L")}`;
}

/* ── 按钮 ── */
/** 一个按钮。more 是它的状态，tail 接在图标后面。 */
const tool = (name, more = "", tail = "") =>
  `<div class="ed-tool"${more}>${icon(name, 32)}${tail}</div>`;
/** 按钮右边表示还有选项的小箭头。 */
const arrow = icon("down", 20);

/** 搭出整个界面，给回它的元素和每一帧要改的几样。 */
export function createEditor() {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.append(style);
  const el = document.createElement("div");
  el.className = "ed";
  const total = timecode(LENGTH),
    end = timeX(LENGTH) - HEAD,
    { ticks, labels } = ruler();
  // 轨道多了，一共的高不够，就按比例压扁
  const share = Math.min(
    1,
    LANES_HEIGHT / TRACKS.reduce((sum, { kind }) => sum + ROW_HEIGHT[kind], 0),
  );
  let top = LANES_Y;
  const rows = TRACKS.map((track) => {
    const row = { track, y: top, height: Math.round(ROW_HEIGHT[track.kind] * share) };
    top += row.height;
    return row;
  });

  el.innerHTML = `
<div class="ed-panel ed-flow ed-title"><svg class="ed-logo" width="38" height="38" viewBox="0 0 24 24"><path d="${LOGO_LIT}"/><circle cx="11.4" cy="19.4" r="2.5" fill="#c8e98c"/></svg>
${["文件", "编辑", "视图", "时间轴", "帮助"].map((name) => `<span class="ed-menu">${name}</span>`).join("")}
<div class="ed-tool" style="margin-left:8px">${icon("undo", 32)}</div><div class="ed-tool" data-off>${icon("redo", 32)}</div>
<div class="ed-tool ed-pressed ed-right" style="padding:0 12px 0 18px">剪辑${arrow}</div>
<div class="ed-tool ed-right" style="color:#ababab">${icon("search", 32)}</div><div class="ed-tool" style="color:#ababab">${icon("settings", 32)}</div><div class="ed-export">${icon("upload", 28)}导出</div></div>
<div class="ed-panel" style="top:80px;height:64px"><div class="ed-tab">${icon("monitor", 32)}预览${icon("x", 26, 'style="margin-left:8px"')}</div></div>
<div class="ed-stage"></div><div class="ed-monitor"></div>
<div class="ed-panel ed-flow" style="top:928px;height:64px;justify-content:center;gap:4px"><span class="ed-free ed-digits" style="left:20px;color:#ababab"><span class="ed-now" data-time></span> | ${total}</span>
${["back", "pause", "next", "mic", "camera"].map((name) => tool(name)).join("")}<span class="ed-free" style="right:20px;color:#ababab">画质 全分辨率</span></div>
<div class="ed-timeline"><div class="ed-panel ed-flow" style="top:0;height:64px;border-bottom:2px solid #383838;padding-right:10px"><span class="ed-now ed-digits" data-time style="width:216px;padding-left:20px;font-size:28px"></span>
<div class="ed-zone" style="padding-left:6px">${tool("pointer", " data-on")}${tool("scissors")}${tool("ripple", "", arrow)}</div>
<div class="ed-zone">${tool("magnet", ' data-switch="on"')}${tool("replace", " data-switch")}${tool("insert", " data-switch")}${tool("list", " data-switch")}</div>
<div class="ed-zone">${tool("split")}${tool("link", " data-off")}</div>
<div class="ed-tool ed-right" data-switch="on">${icon("follow", 32)}</div>${tool("zoomOut")}${tool("zoomIn")}${tool("fit")}</div>
<div class="ed-heads"><div class="ed-head" style="height:52px;color:#d6d6d6;gap:8px">${icon("plus", 28, 'style="margin:0"')}添加轨道</div>
${rows.map(({ track, height }) => `<div class="ed-head"${isSound(track) ? " data-solo" : ""} style="height:${height}px"><b>${plain(track.name)}</b>${icon("unlocked", 28)}${icon(isSound(track) ? "volume" : "eye", 28)}</div>`).join("")}</div>
<svg class="ed-free ed-digits" style="left:216px;top:64px;background:#252525;font-size:24px" width="864" height="52"><path d="M0 51h864" stroke="#171717" stroke-width="2"/><path d="${ticks}" stroke="#707070" stroke-width="2"/><path d="${MARKERS.map((at) => `M${(timeX(at) - HEAD).toFixed(2)} 51l-9 -9v-13h18v13z`).join("")}" fill="#e6e6e6" stroke="#252525" stroke-width="2"/><g fill="#ababab">${labels}</g><path d="M${end - 11} 50l11-16 11 16z" fill="#8a8a8a"/></svg>
${rows.map(({ y, height }) => `<div class="ed-lane" style="top:${y - 996}px;height:${height}px"></div>`).join("")}
<div class="ed-free" style="left:${216 + end}px;top:116px;width:${LANES - end}px;height:336px;background:#0000006b;border-left:2px solid #8a8a8a"></div>
<div class="ed-free" data-clips style="left:216px;top:116px;width:864px;height:336px"></div>
<div class="ed-playhead" style="top:92px;height:360px"><svg width="30" height="360"><path d="M12 14h6v346h-6z" fill="#000"/><path d="M3 -1h24v14.6L15 26 3 13.600z" fill="#000" stroke="#000" stroke-width="2"/><path d="M14 12h2v348h-2zM4 0h22v13.200L15 24 4 13.200z" fill="#ff6a45"/></svg></div></div>
<div class="ed-panel" style="top:1452px;height:424px"><div class="ed-flow" style="height:50px;padding:0 22px 0 28px;gap:8px;border-bottom:2px solid #383838;color:#ababab"><b style="font-weight:600;color:#f7f7f7">${plain(CHAT)}</b>${icon("down", 24)}${icon("write", 30, 'style="margin-left:auto"')}${icon("more", 30, 'style="margin-left:22px"')}</div></div>
${STEPS.map(({ text, state }, i) => `<div class="ed-step" data-state="${state}" style="top:${STEPS_Y + i * 36}px">${icon(state === "now" ? "loader" : "check", 26)}<span>${plain(text)}</span></div>`).join("")}
<div class="ed-card"><div class="ed-tag ed-digits">${icon("clock", 24)}<span data-time></span>${icon("x", 22)}</div>
<div class="ed-hint">说说要做什么</div>
<div class="ed-plus">${icon("plus", 30)}</div><div class="ed-model">你的模型 · 自动${icon("down", 24)}</div>
<div class="ed-send">${icon("stop", 30)}</div></div>
<svg class="ed-signal" viewBox="0 0 1024 36"><path stroke="#6e6e6e" stroke-width="2" d="M0 18H1024"/><path stroke="#c8e98c" stroke-width="3" d=""/><circle r="5" cy="18" cx="-20" fill="#c8e98c"/></svg>
<div class="ed-panel ed-flow ed-status"><span>宣传片</span><span class="ed-digits">1080×1920</span><span class="ed-digits">60 帧</span><span>${icon("folder", 24)}已保存</span><span class="ed-digits">${icon("errors", 24)}0 ${icon("warnings", 24)}0</span><span class="ed-digits ed-right"><span data-time></span>| ${total}</span></div>`;

  const $ = (selector) => el.querySelector(selector);
  const src = aq.asset("thumbs"),
    clips = rows.flatMap((row) =>
      row.track.clips.map((clip, i) => createClip(clip, row.track, i, row, src)),
    );
  // 文字的片段放最后：画面片段亮起来的光从它们下面透上来
  const isText = ({ kind }) => kind === "text";
  $("[data-clips]").append(
    ...[...clips.filter((clip) => !isText(clip)), ...clips.filter(isText)].map((clip) => clip.el),
  );

  const times = el.querySelectorAll("[data-time]"),
    playhead = $(".ed-playhead"),
    loader = $('.ed-step[data-state="now"] .ed-icon'),
    [, wave, dot] = $(".ed-signal").children;
  let shown;
  return {
    el,
    /** 预览里的画面放在这里，1080 × 1920，自己缩小。 */
    monitor: $(".ed-monitor"),
    /** 时间轴上所有的片段。 */
    clips,
    /** 播放头走到第几秒。 */
    seek(seconds) {
      const said = timecode(seconds);
      if (shown !== said) for (const each of times) each.textContent = said;
      shown = said;
      playhead.style.transform = `translateX(${timeX(seconds).toFixed(3)}px)`;
    },
    /** AI 在做事：信号线上的波走着，进度前面的圈转着。t 是做了几秒。 */
    work(t) {
      const lap = 1024 + BURST * 2 + 12, // 整个波走出右边再从左边进来，不会突然没了
        right = ((t / CROSSING) * 1024) % lap;
      wave.setAttribute("d", burstPath(t, right));
      dot.setAttribute("cx", right.toFixed(2));
      loader.style.transform = `rotate(${(((t / 1.2) % 1) * 360).toFixed(2)}deg)`;
    },
  };
}
