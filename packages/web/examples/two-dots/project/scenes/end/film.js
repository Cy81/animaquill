// 第一段：上半屏预览、下半屏时间轴（和上一场的最后一帧一样）。抓住播放头往左一甩，片子从尾倒回头；
// 点“导出”，整条时间轴被一根进度条吸进去，打钩；进度条缩成一粒光，交给第二段的灯笼。
// 界面是真的（code/bigline.js 的时间轴和播放条，code/ui/title-bar 的“导出”），进度条照真界面的样子放大。
import { TOTAL } from "../../code/film.js";
import { createCursor } from "../../code/hands.js";
import { clamp, ease, lerp, quake, seg, smooth, spring } from "../../code/motion.js";
import { createSay } from "../../code/say.js";
import { movable } from "../../code/stage.js";
import { piece } from "../../code/ui.js";
import { createBigLine, JOIN } from "../../code/bigline.js";
import { T } from "./times.js";

/** 倒回去看见的九张，和素材 film-back 里的先后一样：播放头在全片第几秒、映在四周的光。 */
const BACK = [
  [JOIN.at, "#5a2a8a"], // 火
  [90, "#6a4a2a"], // 包子
  [75.5, "#4a30b8"], // 有
  [62, "#7a2a6a"], // 演唱会
  [54.4, "#b06a50"], // 一万条
  [37, "#4a3a78"], // 大
  [27, "#3a3a80"], // 月亮
  [12, "#702a6a"], // 海
  [0, "#1f6a4a"], // 龙
];
const LAST = BACK.length - 1,
  [PX, PY, PW, PH] = JOIN.picture,
  LINE = JOIN.line[0],
  HANDLE = LINE + 38, // 播放头的尖角，手抓在这里
  START = 90; // 倒到头，播放头停在这个 x

/** 进度条：从左到右、正中的高度、多粗。 */
const BAR = { left: 90, right: 990, y: 752, h: 34 };
const EXPORT = [856, 208]; // 标题栏落稳以后，箭头点“导出”的这里，不挡字
const TITLE = { k: 2.9, wide: 1440, right: 80 }; // 标题栏：放大几倍、原来多宽、右边让出多少（“导出”别顶着边）

export async function createFilm(atlas, back) {
  const [big, title] = await Promise.all([createBigLine(atlas), piece("title-bar")]);
  const el = Object.assign(document.createElement("div"), { className: "full film" });
  const make = (cls, parent = el) => {
    const one = Object.assign(document.createElement("div"), { className: cls });
    parent.append(one);
    return one;
  };
  /* 预览：九张排成一长条，往右跑，露出更早的 */
  const preview = make("preview"),
    cells = BACK.map((_, i) => {
      const one = make("cell", preview);
      one.style.backgroundImage = `url(${back.src})`;
      one.style.backgroundPosition = `${-(i % 3) * PW}px ${-Math.floor(i / 3) * PH}px`;
      return one;
    });
  preview.style.cssText = `left:${PX}px;top:${PY}px;width:${PW}px;height:${PH}px`;
  const dim = make("dim"),
    under = make("under"); // 大字底下压暗一点，字才清楚
  el.append(big.el);
  const glow = make("cast"), // 画面映在两边黑地上的光
    board = big.line.el.parentElement;

  /* 进度条：上面一行字，下面一根 */
  const progress = make("progress"),
    row = make("row-export", progress),
    what = Object.assign(document.createElement("b"), { textContent: "4K 60 帧" }),
    percent = document.createElement("i"),
    tick = document.createElement("div"),
    track = make("track", progress),
    fill = make("fill", track);
  tick.className = "tick";
  tick.innerHTML = `<svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5" pathLength="1"/></svg><b>导出完成</b>`;
  row.append(what, percent, tick);
  const stroke = tick.querySelector("path");

  /* 标题栏 */
  const head = make("head");
  head.append(title.el);
  const button = title.find("[data-testid=title-export]");
  title.el.style.transform = `translateX(${1080 - TITLE.right - TITLE.wide * TITLE.k}px) scale(${TITLE.k})`;

  /* 大字、手 */
  const words = movable("shout", "开头的大字"),
    say = createSay(),
    says = [
      { at: T.any, until: T.ready - 0.02, text: aq.param("any"), size: 172, y: 636 },
      { at: T.ready, until: T.dark + 0.1, text: aq.param("ready"), size: 112, y: 672 },
    ],
    hand = createCursor();
  words.el.append(say.el);
  el.append(words.el, hand.el);

  /** 播放头这一刻在全片第几秒、在画面哪个 x、是第几张。 */
  const flick = (t) => {
    const p = seg(t, ...T.flick),
      nth = LAST * lerp(p, ease.inOutCubic(p), 0.45),
      i = Math.min(LAST - 1, Math.floor(nth)),
      hit = Math.max(0, t - T.flick[1]); // 撞到头，弹一下
    return {
      nth,
      at: lerp(BACK[i][0], BACK[i + 1][0], nth - i),
      x:
        lerp(JOIN.left, START, ease.inOutCubic(p)) +
        (p < 1 ? 0 : 46 * Math.exp(-hit * 13) * Math.sin(hit * 34)),
    };
  };

  return {
    el,
    /** 画第 t 秒，灯笼亮了就不用画了。 */
    draw(t) {
      const on = t < T.lamp;
      el.style.display = on ? "" : "none";
      if (!on) return;
      const off = seg(t, T.dark, T.dark + 0.12),
        busy = seg(t, T.go + 0.02, T.go + 0.12),
        [qx, qy] = quake(t, T.flick[1], { amount: 16, decay: 16 }),
        [ex, ey] = quake(t, T.done, { amount: 22, decay: 13 }),
        shake = `translate(${(qx + ex).toFixed(2)}px,${(qy + ey).toFixed(2)}px)`;

      /* ---------- 预览：一张停一下，再滑到下一张 ---------- */
      const { nth, at, x } = flick(t),
        whole = Math.min(LAST, Math.floor(nth)),
        slid = whole + smooth((nth - whole - 0.55) / 0.45),
        thump = 1 + 0.05 * Math.exp(-Math.max(0, t - T.flick[1]) * 12) * (t >= T.flick[1] ? 1 : 0);
      cells.forEach((cell, i) => {
        const left = (slid - i) * PW;
        cell.style.display = Math.abs(left) < PW ? "" : "none";
        cell.style.transform = `translateX(${left.toFixed(2)}px) scale(${i === LAST ? thump.toFixed(4) : 1})`;
      });
      preview.style.opacity = 1 - off;
      preview.style.transform = big.el.style.transform = t > T.flick[0] ? shake : "";
      const lit = seg(t, 0.02, 0.2) * (1 - 0.8 * busy) * (1 - off);
      glow.style.background = `radial-gradient(620px 760px at 540px 560px, ${BACK[Math.round(nth)][1]}, #0000)`;
      glow.style.opacity = 0.55 * lit;
      under.style.opacity = seg(t, 0.03, 0.16) * (1 - off);
      dim.style.opacity = 0.8 * busy;

      /* ---------- 时间轴：倒回去；导出的时候往左跑，碰到播放头的一块块飞进进度条 ---------- */
      const eaten = seg(t, ...T.eat, (p) => p * p * (2 - p)),
        out = t > T.eat[0],
        tip = lerp(BAR.left, BAR.right, eaten),
        px = JOIN.px,
        left = out ? lerp(START, 420, seg(t, T.eat[0], T.eat[0] + 0.2, ease.outCubic)) : x,
        now = out ? eaten * TOTAL : at;
      big.draw({ at: now, left });
      board.style.overflow = out ? "visible" : "hidden"; // 飞起来不能被裁掉
      if (out) {
        const far = seg(t, T.eat[1] - 0.06, T.done) * 44; // 走到头了，最后几块接着飞完
        for (const { clip, from, y } of big.clips) {
          const u = clamp((now + far - from) / 40);
          if (u <= 0) continue;
          const k = ease.inQuad(u);
          clip.el.style.display = u < 1 ? "" : "none";
          clip.el.style.transformOrigin = "0 0";
          clip.el.style.transform = `translate(${lerp(Math.min(left, left + (from - now) * px * 0.35), tip, k).toFixed(2)}px,${(lerp(y, BAR.y - LINE, k) - 90 * Math.sin(u * Math.PI)).toFixed(2)}px) scale(${lerp(1, 0.14, k).toFixed(4)},${lerp(1, 0.24, k).toFixed(4)})`;
        }
      }
      big.el.style.opacity = 1 - off;

      /* ---------- 进度条：从按钮里弹出来；跑完打钩；压成一条亮线，缩成一粒光 ---------- */
      const pop = spring(t - T.go - 0.02, { freq: 4, damping: 0.62 }),
        full = t >= T.done,
        thin = seg(t, T.dark, T.dark + 0.08, ease.outQuad),
        dot = seg(t, T.dark + 0.08, T.lamp - 0.04, ease.inCubic),
        jolt = full ? Math.exp(-(t - T.done) * 13) : 0;
      progress.style.display = t > T.go + 0.02 ? "" : "none";
      progress.style.opacity = clamp((t - T.go - 0.02) / 0.05);
      progress.style.transform = `${thin > 0 ? "" : shake} translateY(${(-(1 - pop) * 150).toFixed(2)}px)`;
      row.style.opacity = 1 - clamp(thin * 5);
      row.style.transform = `scale(${(1 + 0.07 * jolt).toFixed(4)})`;
      what.style.display = percent.style.display = full ? "none" : "";
      tick.style.display = full ? "" : "none";
      percent.textContent = `${Math.floor(eaten * 100)}%`;
      stroke.style.strokeDashoffset = 1 - seg(t, T.done, T.done + 0.13, ease.outCubic);
      fill.style.width = `${(eaten * 100).toFixed(2)}%`;
      const h = BAR.h * (1 + 0.5 * jolt) * lerp(1, 0.1, thin);
      track.style.transform = `scale(${lerp(1, 0.01, dot).toFixed(4)},${(h / BAR.h).toFixed(4)})`;
      fill.style.boxShadow = `0 0 ${(20 + 40 * jolt).toFixed(1)}px rgb(255 255 255 / ${(0.35 + 0.5 * jolt).toFixed(3)})`;

      /* ---------- 标题栏落下来，“导出”最大 ---------- */
      const come = spring(t - T.head, { freq: 3.6, damping: 0.7 }),
        up = seg(t, T.go + 0.1, T.go + 0.24, ease.inCubic),
        press = Math.exp(-Math.abs(t - T.go) * 26);
      head.style.display = t > T.head && up < 1 ? "" : "none";
      head.style.transform = `translateY(${((come - 1) * 260 - up * 260).toFixed(2)}px)`;
      button.style.transform = `scale(${((1 + 0.3 * seg(t, T.go - 0.12, T.go - 0.03, ease.outBack)) * (1 - 0.12 * press)).toFixed(4)})`;

      /* ---------- 大字、手 ---------- */
      say.draw(t, says);
      words.at(t < T.any ? undefined : t < T.ready ? [60, 872, 930, 1066] : [60, 908, 960, 1036]);
      if (t >= T.grab && t < T.flick[1] + 0.05)
        hand.draw({
          x: x + 4,
          y: HANDLE - 50 * Math.sin(seg(t, ...T.flick) * Math.PI),
          press: 1,
          since: t - T.grab,
          scale: 1.35,
        });
      else if (t < T.grab)
        hand.go(
          t,
          [
            [0, 1160, 1760],
            [T.grab, JOIN.left + 4, HANDLE],
          ],
          [T.grab],
          { quick: T.grab, scale: 1.35 },
        );
      else
        hand.go(
          t,
          [
            [T.flick[1] + 0.05, START + 4, HANDLE],
            [T.go - 0.03, ...EXPORT],
            [T.go + 0.1, ...EXPORT],
            [T.go + 0.42, 1260, 700],
          ],
          [T.go],
          { quick: 0.32, scale: 1.35 },
        );
    },
    /** 进度条缩成的那一粒光在哪。 */
    spark: [540, BAR.y],
  };
}
