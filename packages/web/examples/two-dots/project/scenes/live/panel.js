// 屏幕下面的东西：一句话框、细细的时间轴、手动调的那两块真面板和“你”的箭头。
import { createBubble } from "../../code/bubble.js";
import { createCursor } from "../../code/hands.js";
import { clamp, ease, lerp, seg, smoother, spring } from "../../code/motion.js";
import { movable } from "../../code/stage.js";
import { createTimeline, timecode } from "../../code/timeline.js";
import { piece } from "../../code/ui.js";
import { GLOW, HEAT, LENGTH, PUSH, SPLIT, SWARM, toyAt, TOYS, WORLDS } from "./times.js";

const SCALE = 2.4, // 真面板放大几倍
  BAR = { y: 1494, h: 118 }, // 时间轴那一条
  START = 634, // 播放头第 0 秒在哪一列，一秒走多少像素
  PACE = 22.5,
  PANEL = { x: 137, y: 1151 },
  NOTE = { bottom: 1474, from: 0.75, until: 5.5 }; // 时间轴上面那行小字：底边在哪；只在左右对比的时候有
const layer = (css, parent = document.body) => {
  const el = document.createElement("div");
  el.style.cssText = `position:absolute;${css}`;
  parent.append(el);
  return el;
};

// 片段里的画面：一条龙游过去的样子，底色跟着世界换
const WAVES = {
    src: `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="100"><path d="M10 60q22-60 50-18t50 6 48-22" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round" opacity=".85"/><circle cx="166" cy="26" r="17" fill="#fff" opacity=".85"/><path d="M239 0v100" stroke="#0006" stroke-width="2"/></svg>')}")`,
    ratio: 2.4,
  },
  BEDS = [
    "#2d2766",
    "#2f8fe8",
    "#8fb2ea",
    "#f08db4",
    "#8d8676",
    "#38b764",
    "#a01f86",
    "#f0245f",
    "#c65a72",
  ];

/** 色温拖到了多少，0 到 1。 */
export const heat = (t) => smoother(seg(t, ...HEAT));

export async function createPanel(words, note) {
  /* ---- 时间轴：一条轨道，播放头一直走 ---- */
  const strip = movable("timeline", "时间轴"),
    bed = layer(
      `left:0;top:${BAR.y}px;width:1080px;height:${BAR.h}px;background:#171717;border-top:3px solid #383838;border-bottom:3px solid #383838`,
      strip.el,
    ),
    tl = createTimeline({ zoom: 1.7 }),
    clip = tl.clip({ kind: "scene", name: "龙", film: WAVES }),
    // 播放头：粗的一根，头上的把手里跑着时间码
    needle = layer(
      "left:-5px;top:30px;width:10px;height:90px;border-radius:3px;background:#ff6a45;box-shadow:0 0 0 3px #000a,0 0 26px 4px #ff6a4566",
      bed,
    ),
    grip = layer(
      "left:-84px;top:-14px;width:168px;height:50px;border-radius:12px;background:#ff6a45;color:#1a0b06;text-align:center;font:700 32px/50px var(--num);box-shadow:0 0 0 3px #000a",
      bed,
    );
  document.body.append(strip.el);
  bed.prepend(tl.el);
  tl.ruler.el.style.display = tl.playhead.el.style.display = "none";
  const changes = [
    ...TOYS.map((_, n) => toyAt(n)),
    ...WORLDS.slice(1).map((w) => w.at),
    GLOW,
    SWARM,
  ];

  /* ---- 真面板 ---- */
  const holder = movable("panel", "手动调的面板"),
    temperature = await piece("fx-temperature"),
    glow = await piece("fx-glow"),
    you = createCursor();
  document.body.append(holder.el);
  for (const p of [temperature, glow]) {
    p.el.style.background = "#252525";
    p.el.style.borderRadius = "7px";
    p.el.style.boxShadow = "0 0 0 6px #252525, 0 0 0 7px #4a4a4a, 0 14px 40px #000a";
    p.el.style.overflow = "hidden";
    holder.el.append(p.el);
  }
  const where = (p, selector) => {
    const a = p.el.getBoundingClientRect(),
      b = p.find(selector).getBoundingClientRect();
    return [b.left - a.left, b.top - a.top, b.width, b.height];
  };
  const track = where(temperature, '[role=slider][aria-label="色温"]'),
    tick = where(glow, '[class*="effectToggle"]'),
    knob = temperature.find('[role=slider][aria-label="色温"] [class*="sliderKnob"]'),
    number = temperature.find('input[role=spinbutton][aria-label="色温"]'),
    box = glow.find("input[type=checkbox]");

  /* ---- 一句话框 ---- */
  const talk = movable("bubble", "一句话框"),
    bubble = createBubble();
  document.body.append(talk.el);
  // 小字：话框和时间轴之间，一行，正好放进右半边
  const tag = movable("note", "小字"),
    tagEl = layer(
      "left:0;top:0;padding:6px 12px;border-radius:14px;background:#0b0b10a8;color:#fff;text-shadow:0 2px 8px #000a;font:700 44px/52px var(--sans);text-align:center;white-space:nowrap",
      tag.el,
    );
  tagEl.textContent = note;
  document.body.append(tag.el);
  talk.el.append(bubble.el);
  document.body.append(you.el);

  // 右半边的十二句
  const small = TOYS.map((text, n) => ({
    at: SPLIT - 0.1,
    until: PUSH - 0.05,
    text,
    type: [...text].map(() => (n ? toyAt(n) - 0.11 : SPLIT - 0.1)),
    send: toyAt(n),
    done: [[text, toyAt(n)]],
    x: 806,
    y: 1346,
    scale: 0.8,
  }));
  // 满屏以后的九句：字赶在拍子前面打完，落在拍子上
  const beats = [...WORLDS.slice(1).map((w) => w.at), SWARM],
    big = words.map((text, n) => ({
      at: beats[0] - 0.24,
      until: SWARM + 0.75,
      y: 1398,
      text,
      type: [...text].map((_, i, all) => beats[n] - 0.2 + (0.17 * (i + 1)) / all.length),
      send: beats[n],
      done: [[text, beats[n]]],
    }));
  const shown = (t, y, on, off) => {
    const come = spring(t - on, { freq: 4, damping: 0.62 }),
      go = seg(t, off - 0.12, off, ease.inQuad);
    return t < on || t > off
      ? undefined
      : { y: y + (1 - come) * 130 + go * 90, alpha: clamp((t - on) / 0.06) * (1 - go) };
  };
  const put = (p, state) => {
    p.el.style.display = state ? "" : "none";
    if (state) {
      p.el.style.transform = `translate(${PANEL.x}px,${state.y.toFixed(1)}px) scale(${SCALE})`;
      p.el.style.opacity = state.alpha;
    }
  };

  return {
    /** 换世界的那一圈从哪里炸开：发送按钮的中间。 */
    from: [744, 1328],
    draw(t, split) {
      const right = split > 0 ? split + 9 : 0;
      strip.el.style.clipPath = `inset(0 0 0 ${right}px)`;
      // 从头到尾一个速度往右走，一次也不停、不跳；一开始就放在右半边，墙撞过来也挡不住它
      const at = START + t * PACE;
      needle.style.transform = grip.style.transform = `translateX(${at.toFixed(2)}px)`;
      grip.textContent = timecode(40 + t);
      tl.view({ from: 0, px: PACE, left: START });
      const last = changes.filter((when) => t >= when).at(-1) ?? -9;
      clip.set({
        from: -40,
        to: LENGTH + 20,
        y: 34,
        h: 74,
        ai: t > HEAT[0] && t < 7.2 ? 0 : Math.exp(-(t - last) * 6),
      });
      clip.bed.style.backgroundColor =
        t >= SWARM
          ? "#1d6a72"
          : t > HEAT[0] && t < WORLDS[2].at && heat(t) > 0.5
            ? "#e0784a"
            : BEDS[WORLDS.findLastIndex((w) => t >= w.at)];
      strip.at([0, BAR.y - 14, 1080, BAR.y + BAR.h]);

      const one = shown(t, PANEL.y, HEAT[0] - 0.22, HEAT[1] + 0.08),
        two = shown(t, PANEL.y - 58, GLOW - 0.26, GLOW + 0.5);
      put(temperature, one);
      put(glow, two);
      const v = lerp(50, 92, heat(t)),
        held = t > HEAT[0] - 0.05 && t < HEAT[1] + 0.05;
      knob.style.left = `${v.toFixed(2)}%`;
      knob.style.width = held ? "6px" : "4px";
      number.value = `${Math.round((v - 50) * 2)}%`;
      if (box.checked !== t >= GLOW) box.checked = t >= GLOW;
      holder.at(
        one || two ? [PANEL.x, PANEL.y - (two ? 58 : 0), PANEL.x + 336 * SCALE, 1398] : undefined,
      );
      if (one) {
        const come = ease.outCubic(seg(t, HEAT[0] - 0.24, HEAT[0] - 0.02)),
          x = PANEL.x + (track[0] + (track[2] * v) / 100) * SCALE,
          y = one.y + (track[1] + track[3] / 2) * SCALE;
        you.draw({
          x: lerp(1040, x, come),
          y: lerp(1560, y, come),
          press: held ? 1 : 0,
          since: t - HEAT[0],
        });
      } else if (two) {
        const come = ease.outCubic(seg(t, GLOW - 0.26, GLOW - 0.05));
        you.draw({
          x: lerp(560, PANEL.x + (tick[0] + tick[2] * 0.62) * SCALE, come),
          y: lerp(1560, two.y + (tick[1] + tick[3] * 0.62) * SCALE, come),
          press: Math.exp(-Math.abs(t - GLOW) * 16),
          since: t - GLOW,
        });
      } else you.draw({ x: 0, y: 0, show: 0 });

      // 动手的时候话框让开
      const lines = t < PUSH ? small : one || two ? [] : big;
      const now = lines.findLast((l) => t >= l.type[0] - 0.001) ?? lines[0];
      bubble.draw(t, now ? [now] : []);
      const noted = t >= NOTE.from && t < NOTE.until;
      tagEl.style.display = noted ? "" : "none";
      if (noted) {
        const x = 540 + (212 * split) / 540; // 跟着墙走，墙撞过头也不压到左边
        tagEl.style.opacity = clamp((t - NOTE.from) / 0.1) * clamp((NOTE.until - t) / 0.12);
        tagEl.style.transform = `translate(${x.toFixed(1)}px,${NOTE.bottom}px) translate(-50%,-100%)`;
        tag.at([x - 199, NOTE.bottom - 64, x + 199, NOTE.bottom]);
      } else tag.at();
      talk.at(
        now && t > now.at && t < now.until
          ? t < PUSH
            ? [594, 1224, 1018, 1350]
            : [140, 1240, 940, 1402]
          : undefined,
      );
    },
  };
}
