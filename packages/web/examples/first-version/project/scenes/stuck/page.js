// 前一秒半的这一页：荧光绿的纸上砸着“3秒到了”（纸和字在 rubber.js），上面是时间码；
// 弹回来的那一下翻成深色，“划不走”三个大字砸满屏，下面盖上勾，然后镜头从字和勾中间的缝里钻过去。
import { CUTS, hit } from "../../code/beat.js";
import { clamp, lerp, ease, seg, smooth } from "../../code/motion.js";
import { AT, short, knock, stagger } from "./times.js";
import { make, set, show, about, boxAbout, carry } from "./svg.js";
import { setLines, drawRow, boxOfRow } from "./type.js";
import { createChips, createBurst } from "./chips.js";
import { pull, lift, squash } from "./rubber.js";

/** 勾和圈的荧光绿、纸上的墨、翻过来的深色底、大字的白。 */
const GREEN = "#c8e98c";
const INK = "#141414";
const BED = "#171717";
const WHITE = "#f7f7f7";
/** “划不走”和勾中间的缝：砸、钻都对着这里。 */
const GAP = [540, 872];
/** 勾盖在哪：字的正下方。 */
const TICK = [540, 1112];
/** 勾占的框：[左, 上, 右, 下]。 */
const TICK_BOX = [TICK[0] - 234, TICK[1] - 178, TICK[0] + 238, TICK[1] + 226];
/** 那两行大字排在哪（x、y、宽、高），和它的正中。 */
const TYPE = { x: 120, y: 318, w: 840, h: 1100 };
const TYPE_CENTER = [540, 868];

/** 荧光绿那一页的两行大字，排好，记下各在什么时候砸。空的那行不要。 */
export function layTop(top, bottom) {
  const lines = [
    { text: top.trim(), at: AT.top, lower: false },
    { text: bottom.trim(), at: AT.bottom, lower: true },
  ].filter((line) => line.text);
  const rows = setLines(
    lines.map((line) => line.text),
    TYPE,
    { gap: 42, stretch: [0.9, 1.2] },
  );
  return rows.map((row, i) => ({ ...row, ...lines[i] }));
}

/** 搭好这一页。top 是 layTop 排好的字，hold 是勾上面的字；things 里是能挪的几样东西。 */
export function createPage(parent, defs, { top, hold, rubber, things }) {
  const layer = make("g", {}, parent);

  // 纸在底下的画布里，这里是它上面的时间码、线，和砸出来的碎片
  const shards = make("g", {}, layer);
  const flying = make("g", {}, shards);
  const bursts = top.map((row) =>
    createBurst(flying, { seed: row.lower ? 9 : 5, at: row.at, y: row.y + row.h, fill: INK }),
  );
  const header = make("g", {}, layer);
  const heading = make("g", {}, header);
  const clock = make(
    "text",
    { x: 122, y: 250, fill: INK, "font-family": "AQ B612", "font-weight": 700, "font-size": 40 },
    heading,
  );
  const rule = make("rect", { x: 396, y: 233, height: 6, fill: INK }, heading);

  // 弹回来的那一下，翻成深色的
  const hole = make("clipPath", { id: "cutDark" }, defs);
  const drop = make("circle", { cx: GAP[0], cy: GAP[1] }, hole);
  const dark = make("g", { "clip-path": "url(#cutDark)" }, layer);
  const night = make("rect", { x: 0, y: -600, width: 1080, height: 2900, fill: BED }, dark);
  const rings = [0, 1].map(() =>
    make("circle", { cx: GAP[0], cy: GAP[1], fill: "none", stroke: GREEN }, dark),
  );
  const holdPlace = make("g", {}, dark);
  const holdGroup = make("g", {}, holdPlace);
  // 排成一行，铺满画宽：断成“划不／走”，第一眼会读成反的意思
  const [row] = setLines(
    hold.trim() ? [hold.trim()] : [],
    { x: 84, y: 424, w: 912, h: 420 },
    { gap: 0, stretch: [0.98, 1.34] },
  ).map((each) => drawRow(each, holdGroup, WHITE));
  const tickPlace = make("g", {}, dark);
  const tick = make("g", {}, tickPlace);
  const tickGlow = make("circle", { cx: TICK[0], cy: TICK[1], r: 470, fill: "url(#halo)" }, tick);
  const tickPath = make(
    "path",
    {
      d: "M-196 14L-58 152L196 -140",
      fill: "none",
      stroke: GREEN,
      "stroke-width": 104,
      "stroke-linejoin": "miter",
      "stroke-miterlimit": 8,
      pathLength: 100,
      "stroke-dasharray": "100 300",
    },
    tick,
  );
  const chips = createChips(tickPlace, {
    seed: 21,
    at: AT.tick - 0.01,
    from: [TICK[0] - 160, TICK[1] + 180],
    to: [TICK[0] + 160, TICK[1] + 180],
    fill: GREEN,
    count: 20,
    up: 1300,
    life: 0.36,
  });

  /** 跟着橡皮走：纸上高度 y 的地方，这一刻上下挪了多少。 */
  const ride = (t, y) => -lift(y, pull(t)) + (1920 - y) * squash(t);
  /** 时间码那一行往上走多少：跟着纸，第二行字砸下来时一跳。 */
  const headerRide = (t, y = 250) => ride(t, y) - 16 * knock(t, AT.bottom);

  /** 时间码、线、碎片：和大字是一组，贴在橡皮上。 */
  function drawHeader(t) {
    const frames = Math.floor((CUTS.three[0] + t) * 60 + 1e-6);
    const two = (n) => String(n).padStart(2, "0");
    clock.textContent = `00:${two(Math.floor(frames / 60))}:${two(frames % 60)}`;
    rule.setAttribute("width", 564 * lerp(0.2, 1, seg(t, 0, 1.1, ease.outCubic)));
    // 挪开以后，是新的地方跟着纸走
    const [, across, , down, , shift] = things.words.matrix();
    const movedTo = (y) => across * 540 + down * y + shift;
    header.setAttribute("transform", `translate(0 ${headerRide(t, movedTo(250))})`);
    shards.setAttribute("transform", `translate(0 ${ride(t, movedTo(930))})`);
    carry(heading, things.words);
    carry(flying, things.words);
    for (const burst of bursts) burst(t);
  }

  /** 划不走：三个大字排成一行，从镜头前面砸下来；下一拍勾盖在下面，把三个字往上一顶。 */
  function slamHold(t, shake, dive) {
    if (!row) return;
    const away = short(t, AT.back, { freq: 5, damping: 0.55, lead: 0.055 });
    const zoom = { sx: (1 + 0.55 * away) * (1 + 0.035 * (t - AT.back)) };
    const on = t > AT.back - 0.018;
    show(holdPlace, on);
    holdGroup.setAttribute("transform", `${about(540, 900, shake)} ${about(...GAP, zoom)}`);
    const shove = knock(t, AT.tick - 0.012, { freq: 5, decay: 9 });
    const step = stagger(0.014, row.glyphs.length);
    row.glyphs.forEach((glyph, k) => {
      const lag = short(t, AT.back + step * k, { freq: 5.5, damping: 0.4 });
      const [x, y] = [glyph.cx - TICK[0], glyph.cy - TICK[1]];
      const out = (26 * shove) / Math.hypot(x, y);
      const lean = clamp(k - (row.glyphs.length - 1) / 2, -2, 2) * 4 * lag; // 两边的字往外歪
      glyph.holder.setAttribute(
        "transform",
        `translate(${glyph.cx + x * out} ${glyph.cy + y * out - 40 * lag}) rotate(${lean}) scale(1 ${1 + 0.07 * lag})`,
      );
    });
    if (on && t < 1.482) {
      const box = boxAbout(boxAbout(boxOfRow(row), ...GAP, zoom), 540, 900, shake);
      const [x, y] = [row.cx, row.cy];
      things.hold.at(boxAbout(box, ...GAP, dive), boxAbout([x, y, x, y], ...GAP, dive).slice(0, 2));
    }
    carry(holdPlace, things.hold);
  }

  /** 勾：一笔划出来，砸实，压扁一下。 */
  function slamTick(t, dive) {
    const away = short(t, AT.tick, { freq: 5, damping: 0.45, lead: 0.05 });
    const flat = 0.14 * knock(t, AT.tick - 0.004, { freq: 7, decay: 12 });
    const on = t > AT.tick - 0.05;
    const move = {
      dy: 60 * flat,
      turn: -8 * away,
      sx: (1 + 0.5 * away) * (1 + flat * 0.6),
      sy: (1 + 0.5 * away) * (1 - flat),
    };
    show(tick, on);
    tickPath.setAttribute(
      "stroke-dashoffset",
      100 * (1 - seg(t, AT.tick - 0.05, AT.tick + 0.03, ease.outCubic)),
    );
    tickPath.setAttribute(
      "transform",
      `translate(${TICK[0]} ${TICK[1] + move.dy}) rotate(${move.turn}) scale(${move.sx} ${move.sy})`,
    );
    tickGlow.setAttribute(
      "opacity",
      0.16 * seg(t, AT.tick, AT.tick + 0.05) + 0.4 * hit(t, AT.tick, 9),
    );
    chips(t);
    if (on && t < 1.482)
      things.tick.at(
        boxAbout(boxAbout(TICK_BOX, ...TICK, move), ...GAP, dive),
        boxAbout([...TICK, ...TICK], ...GAP, dive).slice(0, 2),
      );
    carry(tickPlace, things.tick);
  }

  return {
    layer,
    /** 画第 t 秒。lime 是荧光绿的纸还在不在。 */
    draw(t, shake, lime) {
      if (lime) {
        const y = headerRide(t);
        rubber.draw(t, [122, 215 + y, 960, 252 + y], TYPE_CENTER);
        drawHeader(t);
      }
      show(header, lime);
      show(shards, lime);
      // 钻过去的时候底色化开，字和勾一放大就跟着化掉，不压在后面的字上
      const dive = { sx: 1 + 22 * seg(t, AT.dive, AT.through, (p) => p ** 2.8) };
      layer.setAttribute("transform", about(...GAP, dive));
      night.setAttribute("opacity", 1 - seg(t, 1.445, 1.496, smooth));
      for (const each of [holdGroup, tick])
        each.setAttribute("opacity", 1 - seg(t, 1.45, 1.482, ease.outQuad));
      // 一滴墨两帧铺满，跟着荡出去两圈
      show(dark, t > AT.back - 0.032);
      drop.setAttribute("r", 1420 * seg(t, AT.back - 0.032, AT.back + 0.004));
      rings.forEach((ring, i) => {
        const k = seg(t, AT.back + 0.05 * i, AT.back + 0.05 * i + 0.34);
        const far = ease.outCubic(k);
        set(ring, {
          r: 120 + 1000 * far,
          "stroke-width": (i ? 10 : 34) * (1 - far) + 0.5,
          opacity: k > 0 ? (1 - k) * (i ? 0.4 : 0.7) : 0,
        });
      });
      slamHold(t, shake, dive);
      slamTick(t, dive);
    },
  };
}
