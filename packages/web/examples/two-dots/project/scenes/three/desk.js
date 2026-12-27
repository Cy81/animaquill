// 软件：顶栏、对话列表（本来一个，再点两下“新对话”，凑成三个绿点）、时间轴；开唱以后只留一条细时间轴在下面一直走。
// 三个绿点从头忙到尾：配乐的踩着音符，搭台的飞去弄灯，上字幕的在歌词上一个字一个字地跳；4.8 秒以前忙完飞走。
import { createBubble } from "../../code/bubble.js";
import { createRing } from "../../code/dots.js";
import { createAi, createCursor } from "../../code/hands.js";
import { clamp, ease, lerp, seg, spring } from "../../code/motion.js";
import { createSay } from "../../code/say.js";
import { movable } from "../../code/stage.js";
import { crouch, proud, run, sit } from "../../code/ren.js";
import { createTimeline, thumbs, timecode } from "../../code/timeline.js";
import { piece } from "../../code/ui.js";
import {
  BORN,
  BUILD,
  CLEAR,
  CLICKS,
  DARK,
  HALF,
  LENGTH,
  LIGHT,
  LINES,
  noteAt,
  PANEL,
  SUNG,
  sungAt,
  TUNE,
  WISH,
} from "./times.js";

/** 预览和下面面板的分界。 */
const SPLIT = 1040;
const LIST = [24, SPLIT + 158, 3], // 对话列表的左、上、放大几倍
  ROW = 27, // 列表一行多高（界面像素）
  PLUS = [858, SPLIT + 78]; // 放大了的“新对话”按钮在哪
/** 开唱以后那条细时间轴：左、上、宽、高，播放头在哪。 */
const STRIP = { x: 28, y: 1326, w: 1024, h: 268, now: 312, text: [12, 98], song: [122, 132] };

const div = (parent, style) => {
  const el = document.createElement("div");
  el.style.cssText = `position:absolute;${style}`;
  parent?.append(el);
  return el;
};
const words = (id) => String(aq.param(id)).split(/\s+/).filter(Boolean);
/** 一条轨上的三样东西：八小片歌词、一段舞台、一段旋律。两条时间轴（大的、细的）都用它。 */
function tracks(zoom, lyrics) {
  const tl = createTimeline({ zoom }),
    texts = lyrics.flatMap((line, l) =>
      [0, 1].map((half) => {
        const clip = tl.clip({ kind: "text", name: line.slice(half * 3, half * 3 + 3).join("") });
        clip.bar.firstChild.remove();
        Object.assign(clip.bar.style, {
          paddingLeft: "0",
          justifyContent: "center",
          fontWeight: 800,
        });
        return {
          clip,
          from: LINES[l] + half * 0.8,
          to: LINES[l] + half * 0.8 + (half ? 0.78 : 0.76),
        };
      }),
    ),
    stage = tl.clip({
      kind: "scene",
      name: "舞台",
      film: thumbs("#4a1e86", [run(0.2), crouch(0.6), proud(1), run(0.7, -1), sit(1)], {
        ground: "#ff5ca055",
      }),
    }),
    song = tl.clip({ kind: "music", name: "副歌" }),
    notes = TUNE.map(([at, long, high]) => ({
      el: div(song.bed, `border-radius:${zoom}px;background:#f3b4cc`),
      at: at * HALF,
      long: long * HALF,
      high,
    }));
  return { tl, texts, stage, song, notes };
}

/** 上一场时间轴里的小画面：一条龙游过去。 */
const WAVES = {
  src: `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="100"><path d="M10 60q22-60 50-18t50 6 48-22" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round" opacity=".85"/><circle cx="166" cy="26" r="17" fill="#fff" opacity=".85"/><path d="M239 0v100" stroke="#0006" stroke-width="2"/></svg>')}")`,
  ratio: 2.4,
};

/** 软件面板往下让开多少像素，0 是完全升上来了。 */
const sunk = (t) =>
  (1 - spring(t - PANEL, { freq: 3, damping: 0.68 })) * 1000 +
  seg(t, DARK, DARK + 0.2, ease.inCubic) * 1000;
/** 面板上面还露着多高的画面；没有面板就是整张。 */
export const seen = (t) =>
  t > PANEL && t < DARK + 0.2 ? Math.min(1920, Math.max(0, SPLIT + 10 + sunk(t))) : 1920;

export async function createDesk(lyrics) {
  const [title, head, list, status] = await Promise.all(
      ["title-bar", "chat-head", "chat-list", "ai-status-three"].map(piece),
    ),
    el = div(undefined, "inset:0;overflow:hidden;pointer-events:none"),
    bar = div(el, "left:0;top:0;width:1080px;height:110px;background:#171717;overflow:hidden"),
    panel = div(
      el,
      `left:-200px;top:${SPLIT}px;width:1480px;height:1200px;background:#252525;border-top:10px solid #171717;box-shadow:0 -30px 80px #0008`,
    ),
    inside = div(el, "left:0;top:0;width:1080px;height:1920px"),
    chat = div(inside, "left:0;top:0;width:1080px;height:1920px"),
    board = div(inside, `left:0;top:${SPLIT + 10}px;width:1080px;height:900px;overflow:hidden`);
  bar.append(title.el);
  title.el.style.transform = "scale(2.9)";
  head.el.style.transform = `translate(0,${SPLIT + 12}px) scale(3)`;
  list.el.style.transform = `translate(${LIST[0]}px,${LIST[1]}px) scale(${LIST[2]})`;
  status.el.style.transform = `translate(36px,${SPLIT + 505}px) scale(3)`;
  chat.append(head.el, list.el);
  // “新对话”那个按钮拎出来放大，手机上也看得清在点什么
  const plus = div(
    chat,
    `left:${PLUS[0] - 84}px;top:${PLUS[1] - 84}px;width:168px;height:168px;border-radius:40px;background:#454545;border:4px solid #6a6a6a;box-shadow:0 18px 50px #000b;color:#f7f7f7`,
  );
  plus.append(head.find("[data-testid=chat-new] svg").cloneNode(true));
  head.find("[data-testid=chat-new]").style.visibility = "hidden";
  plus.firstChild.style.cssText = "position:absolute;left:34px;top:34px;width:92px;height:92px";
  const label = div(
    chat,
    `right:${1080 - PLUS[0] + 112}px;top:${PLUS[1] - 42}px;padding:0 28px;border-radius:20px;background:#f7f7f7;color:#141414;font:900 52px/84px var(--sans);white-space:nowrap`,
  );
  label.textContent = "新对话";
  const jobs = words("jobs"),
    rows = list.all("[data-testid=chat-switcher-row]"),
    name = head.find("[data-testid=chat-title] span");
  rows.forEach((row, i) => (row.querySelector("[class*=optionTitle]").textContent = jobs[i] ?? ""));
  const spins = [...rows.map((r) => r.querySelector("svg")), status.find("svg")];
  for (const s of spins) s.style.animation = "none";

  /* 大时间轴 */
  const big = tracks(3, lyrics);
  board.append(big.tl.el);
  const lanes = [big.tl.lane(), big.tl.lane(), big.tl.lane()];
  inside.append(status.el);
  /* 开唱以后那一条细的 */
  const strip = div(
      el,
      `left:${STRIP.x}px;top:${STRIP.y}px;width:${STRIP.w}px;height:${STRIP.h}px;border-radius:28px;background:#161618d9;border:3px solid #4a4a4a;overflow:hidden`,
    ),
    thin = tracks(4, lyrics);
  strip.append(thin.tl.el);
  thin.song.bar.style.display = "none";
  thin.song.bed.style.top = 0;
  for (const { clip } of thin.texts) clip.bar.style.fontSize = "56px";
  thin.tl.ruler.el.style.display = "none";

  /* 上一场一直开着的那条时间轴：接过来，面板升起来的时候让开 */
  const last = div(
      el,
      "left:0;top:1494px;width:1080px;height:118px;background:#171717;border-top:3px solid #383838;border-bottom:3px solid #383838",
    ),
    lastLine = createTimeline({ zoom: 1.7 }),
    lastClip = lastLine.clip({ kind: "scene", name: "龙", film: WAVES }),
    needle = div(
      last,
      "left:-5px;top:30px;width:10px;height:90px;border-radius:3px;background:#ff6a45;box-shadow:0 0 0 3px #000a,0 0 26px 4px #ff6a4566",
    ),
    grip = div(
      last,
      "left:-84px;top:-14px;width:168px;height:50px;border-radius:12px;background:#ff6a45;color:#1a0b06;text-align:center;font:700 32px/50px var(--num);box-shadow:0 0 0 3px #000a",
    );
  last.prepend(lastLine.el);
  lastLine.ruler.el.style.display = lastLine.playhead.el.style.display = "none";
  lastClip.bed.style.backgroundColor = "#1d6a72";

  const say = createSay(),
    texts = movable("words", "大字"),
    wishes = movable("wish", "一句话框"),
    track = movable("track", "音轨"),
    blanks = div(undefined, "left:0;top:0;width:1080px;height:1920px;transform-origin:0 0"), // 跟着歌词一起挪
    bubble = createBubble(),
    you = createCursor(),
    ais = jobs.slice(0, 3).map((job) => createAi(job)),
    rings = [createRing(), createRing()],
    pads = rings.map(() =>
      div(
        undefined,
        "width:300px;height:300px;margin:-150px 0 0 -150px;border-radius:50%;background:radial-gradient(#0c0618e6 45%,#0c061800 70%)",
      ),
    );
  texts.el.append(say.el);
  wishes.el.append(bubble.el);
  track.el.append(strip);
  const fills = [...String(aq.param("fill"))].slice(0, 2).map((c) => {
    const one = div(
      undefined,
      "left:-150px;top:-159px;width:300px;height:300px;font:900 181px/300px var(--sans);text-align:center;color:#ece8ec;paint-order:stroke fill;-webkit-text-stroke:11px #4a2440",
    );
    one.textContent = c;
    return one;
  });
  blanks.append(...pads, ...rings.map((r) => r.el), ...fills);
  el.append(track.el, texts.el, blanks, wishes.el, ...ais.map((a) => a.el), you.el);
  document.body.append(el);
  const [bx, by] = PLUS,
    says = String(aq.param("words")).split(/(?<=[。？！?!])\s+/);

  /** 把一套片段摆到时间轴上。y 是三条轨的上边，h 是各自的高；built 是有没有码完（t 到了几时）。 */
  const lay = (set, t, { y, h, live, cap = 14 * set.tl.zoom }) => {
    set.texts.forEach(({ clip, from, to }, i) => {
      const at = BUILD + i * HALF + 0.1,
        u = t - at,
        k = spring(u, { freq: 5, damping: 0.5 }),
        now = t >= from && t < to;
      clip.set({
        from,
        to,
        y: y[0] - (1 - k) * 90,
        h: h[0],
        alpha: clamp(u / 0.03),
        rot: (1 - k) * (i % 2 ? 14 : -14),
        ai: live ? 0 : Math.exp(-Math.max(u, 0) * 5),
        bright: live && now ? 0.55 : 0,
        dim: live && !now ? 0.75 : 0,
        picked: live && now ? 0.6 : 0,
      });
      if (live) clip.bar.style.color = now ? "#fff" : "#b9b9b9";
    });
    const grown =
      Math.floor(clamp((t - BUILD) / HALF, 0, 7) + 1e-6) +
      spring(((t - BUILD) % HALF) + 0.001, { freq: 7, damping: 0.6 }) * (t < DARK ? 1 : 0);
    set.stage.set({
      from: LIGHT,
      to: LIGHT + (Math.min(grown, 8) / 8) * 6.4,
      y: y[1],
      h: h[1],
      ai: live ? 0 : 0.6,
      alpha: t >= BUILD ? 1 : 0,
    });
    const latest = set.notes.findLast((_, i) => t >= noteAt(i));
    set.song.set({
      from: LIGHT,
      to: t < DARK ? LIGHT + (latest ? latest.at + latest.long : 0.01) : LENGTH,
      y: y[2],
      h: h[2],
      ai: live ? 0 : 0.6,
      dim: live ? 0.25 : 0,
      alpha: t >= BUILD ? 1 : 0,
    });
    const z = set.tl.zoom,
      tall = h[2] - cap,
      px = set.tl.x(1) - set.tl.x(0);
    set.notes.forEach((one, i) => {
      const u = t - noteAt(i),
        k = spring(u, { freq: 6, damping: 0.45 }),
        sung = live && t >= LIGHT + one.at ? Math.exp(-(t - LIGHT - one.at) * 6) : 0;
      const css = `position:absolute;left:${(one.at * px).toFixed(1)}px;width:${(one.long * px - z * 0.9).toFixed(1)}px;height:${(tall / 9).toFixed(1)}px;top:${(tall * (0.84 - one.high * 0.108) - (1 - k) * 40 - sung * 7).toFixed(1)}px;border-radius:${z}px;opacity:${clamp(u / 0.02)};background:${sung > 0.05 || (!live && u < 0.12) ? "#fff" : "#f3a6c4"};box-shadow:0 0 ${(sung * 22).toFixed(1)}px #ffd0e2`;
      if (one.css !== css) one.el.style.cssText = one.css = css;
    });
  };

  return {
    el,
    /** spot(line, n) 是歌词的字在哪；land 是正在砸下来的那样东西在画面的哪；lamp 是搭台的绿点该去弄哪盏灯。 */
    draw(t, { spot, land, lamp, carry }) {
      last.style.display = t < 0.8 ? "" : "none";
      if (t < 0.8) {
        const at = 634 + 22.5 * (16 + t);
        last.style.transform = `translateY(${(ease.inQuad(seg(t, 0.56, 0.78)) * 460).toFixed(1)}px)`;
        needle.style.transform = grip.style.transform = `translateX(${at.toFixed(2)}px)`;
        grip.textContent = timecode(56 + t);
        lastLine.view({ from: -16, px: 22.5, left: 634 });
        lastClip.set({ from: -56, to: 20, y: 34, h: 74 });
      }
      const up = spring(t - PANEL, { freq: 3, damping: 0.68 }),
        gone = seg(t, DARK, DARK + 0.2, ease.inCubic),
        low = sunk(t);
      const on = t > PANEL - 0.001 && gone < 1;
      for (const one of [bar, panel, inside]) one.style.display = on ? "" : "none";
      if (on) {
        bar.style.transform = `translateY(${(-120 * (1 - clamp(up, 0, 1)) - 130 * gone).toFixed(1)}px)`;
        panel.style.transform = inside.style.transform = `translateY(${low.toFixed(1)}px)`;
        /* 对话列表 */
        const swap = seg(t, BUILD - 0.14, BUILD + 0.06, ease.inOutCubic),
          made = BORN.filter((at, i) => !i || t >= at).length;
        chat.style.display = swap < 1 ? "" : "none";
        chat.style.transform = `translateX(${(-1100 * swap).toFixed(1)}px)`;
        board.style.transform = `translateX(${(1100 * (1 - swap)).toFixed(1)}px)`;
        status.el.style.opacity = swap;
        name.textContent = jobs[made - 1] ?? "";
        const pressed = Math.max(
          ...CLICKS.map((at) => seg(t, at - 0.05, at) * (1 - seg(t, at + 0.05, at + 0.16))),
        ); // 按下去、松开，就一下
        const lift = spring(t - PANEL - 0.1, { freq: 4, damping: 0.55 });
        plus.style.transform = `scale(${(lift * (1 - 0.12 * pressed)).toFixed(3)})`;
        plus.style.background = pressed > 0.35 ? "#c8e98c" : "#454545";
        plus.style.color = pressed > 0.35 ? "#141414" : "#f7f7f7";
        label.style.transform = `scale(${lift.toFixed(3)})`;
        rows.forEach((row, i) => {
          // 新的插在最上面，把老的往下顶
          const u = i ? t - BORN[i] : 9,
            slot = BORN.slice(i + 1).reduce(
              (s, at) => s + spring(t - at, { freq: 5, damping: 0.6 }),
              0,
            ),
            k = spring(u, { freq: 5, damping: 0.55 });
          row.style.visibility = u >= 0 ? "" : "hidden";
          row.style.transform = `translateY(${((slot - i) * ROW).toFixed(2)}px) scale(${lerp(0.7, 1, k).toFixed(3)})`;
          row.toggleAttribute("data-active", i === made - 1);
        });
        for (const s of spins) s.style.transform = `rotate(${((t * 620) % 360).toFixed(1)}deg)`;
        /* 时间轴 */
        big.tl.view({ from: 1.35, px: 121, left: 24 });
        const tops = [96, 176, 330];
        lanes.forEach((lane, i) => lane.set({ y: tops[i] - 6, h: [80, 154, 158][i] }));
        big.tl.ruler.set({ y: 0 });
        lay(big, t, { y: tops, h: [66, 140, 144], live: false });
        big.tl.playhead.set({ at: t, top: 18, bottom: 488 });
      }
      /* 细时间轴 */
      const come = spring(t - LIGHT - 0.02, { freq: 3, damping: 0.66 });
      const leave = seg(t, CLEAR - 0.24, CLEAR - 0.02, ease.inCubic),
        working = t >= LIGHT && t < CLEAR;
      strip.style.display = working ? "" : "none";
      track.at(
        working && leave < 0.5
          ? [STRIP.x, STRIP.y, STRIP.x + STRIP.w, STRIP.y + STRIP.h]
          : undefined,
      );
      if (working) {
        strip.style.transform = `translateY(${((1 - come + leave) * 500).toFixed(1)}px)`;
        thin.tl.view({ from: t, px: 240, left: STRIP.now });
        lay(thin, t, {
          y: [STRIP.text[0], 0, STRIP.song[0]],
          h: [STRIP.text[1], 1, STRIP.song[1]],
          live: true,
          cap: 0,
        });
        thin.stage.el.style.display = "none";
        thin.tl.playhead.set({ at: t, top: 0, bottom: STRIP.h });
      }

      /* 大字、话框 */
      say.draw(t, [
        { at: 0, until: 0.78, text: says[0] },
        { at: 0.8, until: 1.62, text: says[1] },
        { at: 2.3, until: 3.02, text: says[2] },
      ]);
      texts.at(t < 1.62 || (t >= 2.3 && t < 3.02) ? [56, 226, 850, 390] : undefined);
      bubble.draw(t, [
        {
          at: WISH[0],
          until: 4.5,
          text: String(aq.param("wish")),
          type: 0.34,
          send: WISH[1],
          done: [[String(aq.param("wish")), WISH[2]]],
          y: 1306,
          scale: 0.92,
        },
      ]);
      wishes.at(t >= WISH[0] && t < 4.5 ? [290, 1180, 790, 1306] : undefined);

      /* 你的箭头：点两下，走人 */
      const away = seg(t, 1.5, 1.72, ease.inQuad);
      you.go(
        t,
        [
          [0.7, 1010, 1980],
          [0.96, bx + 14, by + 20],
          [CLICKS[1] - 0.02, bx + 10, by + 16],
        ],
        [],
        { show: t > 0.72 && t < 1.74 ? 1 : 0, quick: 0.3, scale: 1.35 },
      );
      if (away > 0)
        you.draw({
          x: bx + 10 + 200 * away,
          y: by + 16 + 900 * away,
          scale: 1.35,
          show: t < 1.74 ? 1 : 0,
        });

      /* 三个绿点 */
      const from = LIST[1] + (60 + ROW / 2) * LIST[2];
      ais.forEach((ai, i) => {
        const born = BORN[i] + 0.03,
          u = t - born;
        if (u < 0) return ai.draw(t, { x: 0, y: 0, show: 0 });
        // 从列表里那一行蹦出来，落在预览的下沿上，一个比一个蹦得高
        const rest = [
            [170, 930],
            [430, 900],
            [690, 930],
          ][i],
          k = clamp(u / 0.26);
        let x = lerp(90, rest[0], ease.outQuad(k)),
          y = lerp(from, rest[1], k) - (150 + 150 * i) * 4 * k * (1 - k),
          scale = lerp(0.4, 1.15, clamp(u / 0.1)),
          named = i === 1 || t < 2.45, // 时间轴上那两个越走越靠右，名牌进了右边会被盖住的地方就收掉
          since = u; // 只在蹦出来、灯变亮这些要紧的时候放一圈波纹
        const go = seg(t, BUILD - 0.16 + i * 0.02, BUILD + 0.06, ease.inOutCubic);
        const place = i === 0 ? noteSpot(t) : i === 1 ? land : textSpot(t);
        x = lerp(x, place[0], go);
        y = lerp(y, place[1], go) - Math.sin(go * Math.PI) * 120;
        if (go >= 1) {
          since = 9;
          scale = 1 + 0.18 * Math.exp(-((t - BUILD) % HALF) * 14);
        }
        const c = seg(t, DARK, LIGHT + 0.05, ease.inOutCubic);
        if (c > 0) {
          const to = i === 0 ? thinSpot(t) : i === 1 ? lamp : ballSpot(t, spot);
          x = lerp(x, to[0], c);
          y = lerp(y, to[1], c);
          scale = lerp(scale, [1, 0.95, 1.1][i], c);
          named = i === 1;
          since = i === 1 ? to[2] : 9;
        }
        // 忙完了：先蹲一点，再嗖地飞出画面。都走边上，不从龙脸和歌词前面过
        const off = seg(t, CLEAR - 0.3 + i * 0.04, CLEAR - 0.06 + i * 0.02);
        x += [-620, 520, 0][i] * off ** 3;
        y += 40 * Math.sin(Math.min(off * 3, 1) * Math.PI) - [260, 0, 500][i] * off ** 3;
        if (t >= CLEAR) return ai.draw(t, { x: 0, y: 0, show: 0 });
        ai.draw(t, { x, y, scale, label: named, busy: 1, since });
      });

      /* 最后两个字先是两个虚线空圈，跟着两下鼓“啪、啪”填上。样子和最后一场的“就够了”一样 */
      blanks.style.display = t >= LINES[3] ? "" : "none";
      if (t < LINES[3]) return;
      blanks.style.transform = carry;
      const dim = clamp((t - LINES[3]) / 0.1);
      rings.forEach((ring, i) => {
        const [x, y, size] = spot(3, 4 + i),
          u = t - sungAt(3, 4 + i);
        pads[i].style.left = `${x}px`; // 圈后面垫一块暗的，龙的鬃再花也看得见
        pads[i].style.top = `${y}px`;
        pads[i].style.opacity = dim * 0.6 * (1 - clamp(u / 0.05));
        ring.draw(t, {
          x,
          y,
          r: size * 0.36,
          show: dim * (u < 0 ? 0.5 : 1),
          pop: u >= 0 ? u : undefined,
        });
        const one = fills[i];
        if (!one) return;
        one.style.opacity = u < 0 ? 0 : 1;
        if (u < 0) return;
        const hot = Math.exp(-u * 7),
          k = 1 + 0.6 * (1 - spring(u, { freq: 4.2, damping: 0.5 }));
        one.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${k.toFixed(4)}) rotate(${(6 * hot * Math.sin(u * 24) * (i % 2 ? 1 : -1)).toFixed(2)}deg)`;
        one.style.textShadow = `0 0 ${(25 + 38 * hot).toFixed(0)}px rgb(255 190 80 / ${(0.35 + 0.65 * hot).toFixed(3)}), 0 9px 26px #000a`;
      });
    },
  };
  /** 正在码的那个音符在屏幕的哪。 */
  function noteSpot(t) {
    const i = Math.max(
        0,
        TUNE.findLastIndex((_, n) => t >= noteAt(n)),
      ),
      [at, long, high] = TUNE[i];
    return [
      24 + (LIGHT + (at + long) * HALF - 1.35) * 121 + 20,
      SPLIT + 10 + 330 + 42 + 102 * (0.84 - high * 0.108),
    ];
  }
  function textSpot(t) {
    const f = (t - BUILD - 0.1) / HALF,
      i = clamp(Math.floor(f), 0, 7),
      at = big.texts[Math.min(7, i + (f - i > 0.5 && f > 0 ? 1 : 0))];
    const u = clamp(((f % 1) + 1) % 1);
    return [24 + (at.from + 0.3 - 1.35) * 121, SPLIT + 10 + 78 - 46 * Math.sin(u * Math.PI)];
  }
  /** 配乐的绿点在细时间轴上，踩着音高上下。 */
  function thinSpot(t) {
    const i = TUNE.findLastIndex(([at]) => t >= LIGHT + at * HALF),
      now = TUNE[Math.max(i, 0)],
      u = t - LIGHT - now[0] * HALF;
    return [
      STRIP.x + STRIP.now,
      STRIP.y +
        STRIP.song[0] +
        STRIP.song[1] * (0.84 - now[2] * 0.108) -
        30 * Math.exp(-Math.max(u, 0) * 12),
      u,
    ];
  }
  /** 上字幕的绿点：跟唱小球，这个字唱出来的那一刻正好落在它头上，再弹去下一个。 */
  function ballSpot(t, spot) {
    const stops = SUNG[0],
      n = stops.findLastIndex((at) => t >= at),
      over = (k) => {
        const [x, y, size] = spot(0, clamp(k, 0, 5));
        return [x, y - size * 0.68];
      };
    if (n < 0) return over(0);
    const next = stops[n + 1] ?? CLEAR,
      k = clamp((t - stops[n]) / (next - stops[n])),
      a = over(n),
      b = n < 5 ? over(n + 1) : [a[0] + 60, a[1] - 40];
    return [
      lerp(a[0], b[0], ease.inOutQuad(k)),
      lerp(a[1], b[1], k) - 92 * 4 * k * (1 - k) * Math.min(1, (next - stops[n]) / 0.3),
    ];
  }
}
