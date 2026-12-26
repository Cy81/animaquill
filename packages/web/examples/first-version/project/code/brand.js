// 品牌定版：标 → 名字 → 两屏大字 → 收成一张海报，一条一路往上走的卷轴。第 24 秒那个镜头的后半段演它，第 30 秒那个镜头从它的最后一帧开始。
//   const brand = createBrand();
//   brand.el             1080 × 1920 的 div，不透明。底上的轨道往四面多铺了一截，缩小、挪动也不露边；要裁由外面的容器裁
//   brand.behind         底和字中间的一层，镜头要加光就放进来
//   brand.draw(p, t)     p 是演到哪（0 什么都没有，1 已经收成海报），t 是从强拍起过了几秒
// t 的 0 是标砸实的那个强拍；标在它前面 BRAND_LEAD 秒就开始长，照原速演就是 draw((t + BRAND_LEAD) / BRAND_IN, t)。
// 最后一帧是 draw(1, BRAND_HOLD)，下一个镜头从这一张接着停住。
import { clamp, lerp, seg, smooth, smoother, spring } from "./motion.js";
import { createBed } from "./brand/bed.js";
import { CARET, createCaret } from "./brand/caret.js";
import {
  around,
  boxThrough,
  carry,
  div,
  inside,
  set,
  sheet,
  show,
  svg,
  union,
} from "./brand/dom.js";
import { HERO, MARK_INK, createMark, grown } from "./brand/mark.js";
import { createRow, findWord, setLine } from "./brand/text.js";
import * as at from "./brand/times.js";
import { NAME, SITE } from "./story.js";

/**
 * 定版里写的字，要改就改这里。字号会自己缩到放得下；写成空的，那一行就没有。
 * 单独的“AI”两个字母是荧光绿。名字和网址别处也写着，在 story.js 里改。
 */
const SAYS = {
  name: NAME, // 标下面的名字，后来收成左上角的抬头，最后在海报上
  ask1: "让 AI 做视频", // 第一屏大字，上面一行
  ask2: "你随时能改", // 第一屏大字，下面一行
  framed: "能改", // 下面一行里，被选框框住的几个字；那一行里没有这几个字，就没有选框
  free1: "开源免费", // 第二屏大字，上面一行
  free2: "电脑浏览器打开就用", // 第二屏大字，下面一行
  url: SITE, // 网址：第二屏最下面，换到海报时留在原地，后面跟着光标
  tag: "开源免费的 AI 视频编辑器", // 海报上，名字下面的一句
  small: "软件免费，AI 用量自付", // 海报上，最下面的小字
};

export { BRAND_HOLD, BRAND_IN, BRAND_LEAD } from "./brand/times.js";
/** 标砸实时的中心和边长：前一段的卡片正好拼在这里。 */
export const BRAND_MARK = HERO;

/* ── 版面 ── */
/** 前两屏的字左右到哪里。 */
const LEFT = 84;
const RIGHT = 996;
/** 名字砸到位时的基线。 */
const NAME_Y = 954;
/** 收到顶上的抬头：标多大、中心多高，名字多大，两个离多远。 */
const TOP = { size: 112, y: 280, font: 80, gap: 24 };
/** 两屏大字绕着哪一行推近。 */
const PAGE_Y = 740;
/** 第一屏两行字的基线；另一行没有字，剩下的一行就放到中间。 */
const ASK_Y = [630, 880];
const ASK_ALONE = 805;
/** 第二屏两行字的基线。左边和海报对齐，网址两屏是同一行，换屏时不动。 */
const FREE_Y = [690, 862];
/** 海报：左右边，标的边长和中心，四行字的基线。y 1160 以下留给下一个镜头的输入框。 */
const POSTER = {
  left: 100,
  right: 930,
  size: 420,
  y: 446,
  name: 772,
  tag: 890,
  url: 1028,
  small: 1130,
};
/** 海报上少了哪一行，它上面的就往下挪多少，不留空当。 */
const CLOSE_UP = { name: 150, tag: 118, url: 120 };
/** 海报上，这几行里没有字的一共让出多少。 */
const closeUp = (...keys) =>
  keys.reduce((sum, key) => sum + (LINES[key].chars.length ? 0 : CLOSE_UP[key]), 0);
/** 标的墨迹左边对齐 left 时，标的中心在哪。 */
const centerOf = (size, left) => left + (12 - MARK_INK[0]) * (size / 24);

// 用到的字先载好，不等到出现的那一帧；量字的宽窄也要等它
await Promise.all(
  [900, 500].map((weight) =>
    document.fonts.load(`${weight} 40px "Noto Sans SC"`, Object.values(SAYS).join("")),
  ),
);
/** 每一行排好的样子：width 是撑满多宽，most 是字少的时候最大多大。 */
const LINES = {
  name: setLine(SAYS.name, { width: RIGHT - LEFT, most: 185, track: -0.034 }),
  ask1: setLine(SAYS.ask1, {
    width: RIGHT - LEFT,
    most: 210,
    track: 0.012,
    bigger: 1.12,
    tight: true,
    green: true,
  }),
  ask2: setLine(SAYS.ask2, { width: RIGHT - LEFT, most: 210, track: 0.012, green: true }),
  free1: setLine(SAYS.free1, { width: 890, most: 250, track: -0.012, green: true }),
  free2: setLine(SAYS.free2, { width: 890, most: 125, green: true }),
  tag: setLine(SAYS.tag, { width: POSTER.right - POSTER.left, most: 80, green: true }),
  url: setLine(SAYS.url, {
    weight: 500,
    width: POSTER.right - POSTER.left - CARET.width - CARET.gap,
    most: 120,
    track: -0.014,
  }),
  small: setLine(SAYS.small, {
    weight: 500,
    width: POSTER.right - POSTER.left,
    most: 56,
    track: 0.01,
  }),
};
/** 被选框框住的几个字，在第一屏下面一行里从哪到哪。 */
const FRAMED = findWord(LINES.ask2, SAYS.framed);

/** 定版自己的样式。 */
const CSS = `
.brand { position: absolute; left: 0; top: 0; width: 1080px; height: 1920px; background: #171717; font-family: "Noto Sans SC", sans-serif; }
.brand > * { position: absolute; left: 0; top: 0; }
.brand svg { display: block; overflow: visible; position: absolute; left: 0; top: 0; }
.brand .behind, .brand .near { width: 1080px; height: 1920px; }
.brand .near { transform-origin: 540px 1080px; }
.brand .row { position: absolute; left: 0; top: 0; width: 0; height: 0; transform-origin: 0 0; color: #fff; }
.brand .row i { position: absolute; font-style: normal; white-space: pre; line-height: 1.448; font-kerning: none; }
`;

/** 收起来的东西挪到画面下面这么远。 */
const HIDDEN = 9999;
/** 没说能挪的东西，就停在自己的位置上。 */
const FIXED = { at() {}, moved: () => false };
/** 一页上放了几份定版：渐变的编号不能重。 */
let made = 0;

/**
 * 镜头想让哪几样能单独挪，就传它们的 thing 进来，一样都不传也行：
 * mark 标，name 名字，ask、free 两屏大字，url 网址和光标，notes 海报上的两行小字。
 */
export function createBrand({
  mark = FIXED,
  name = FIXED,
  ask = FIXED,
  free = FIXED,
  url = FIXED,
  notes = FIXED,
} = {}) {
  const id = `brand${++made}`;
  const el = div("brand"),
    style = document.createElement("style");
  style.textContent = CSS;
  const bed = createBed(id),
    logo = createMark(id),
    caret = createCaret(id);
  el.append(style, bed.el);
  const behind = div("behind", el),
    near = div("near", el); // 镜头推近时一起变大的一层：标和字
  near.append(sheet(svg("defs", {}, caret.paint), caret.el, logo.tails), logo.el);
  const rows = Object.fromEntries(
    ["ask1", "ask2", "free1", "free2", "name", "url", "small", "tag"].map((key) => [
      key,
      createRow(LINES[key], near),
    ]),
  );
  rows.small.el.style.color = "#d6d6d6";
  /* 白的是人：选框框住几个字 */
  const frame = svg("rect", { fill: "none", stroke: "#fff", "stroke-width": 5 }),
    grips = Array.from({ length: 4 }, () =>
      svg("rect", { fill: "#fff", stroke: "#171717", "stroke-width": 4, rx: 3 }),
    ),
    picked = svg("g", {}, frame, ...grips);
  near.append(sheet(logo.heads, picked));

  /** 镜头：一直慢慢推近，每一记往回松一口，再接着推；砸下来的那一刻顶一下。 */
  const zoomAt = (t) =>
    1 +
    0.02 * Math.max(t, 0) -
    0.02 * (at.shove(t, at.ASK_AT) + at.shove(t, at.FREE_AT) + at.shove(t, at.POSTER_AT)) +
    0.012 * at.bump(t - at.POSTER_AT) +
    0.008 * (at.bump(t - at.NAME_AT) + at.bump(t - at.ASK_AT) + at.bump(t - at.FREE_AT)) +
    0.005 * at.bump(t - at.CARET_AT, 0.04);

  /** 标这一刻的中心和边长：名字砸到时被顶一下 → 收成抬头 → 跟着卷轴走掉 → 跟着海报从右边回来。 */
  function markAt(t, poster) {
    if (poster) {
      const { size, left } = POSTER,
        kick = 9 * at.bump(t - at.SPARK_AT, 0.04); // 光射出去时往后坐一下
      const y = POSTER.y + closeUp("name", "tag", "url") + at.drift(t);
      return { size, x: centerOf(size, left) + at.slideIn(t) - kick, y };
    }
    const q = at.shove(t, at.ASK_AT);
    return {
      size: HERO.size * grown(t) * (TOP.size / HERO.size) ** q,
      x: lerp(HERO.x, centerOf(TOP.size, LEFT), q),
      y:
        lerp(HERO.y - 20 * at.bump(t - at.NAME_AT + 0.02, 0.045), TOP.y, q) +
        at.dip(t, at.ASK_AT) +
        at.creep(t, at.ASK_AT + 0.4) * clamp(q) -
        at.gone(t, at.FREE_AT),
    };
  }

  /** 名字：同一行字，三个地方。收成抬头时和标是一组：先在标的下面缩小、让到右边，让开了再提上来并排。 */
  function placeName(t, poster, { x, y, size }, move) {
    const row = rows.name;
    if (poster) {
      const base = POSTER.name + closeUp("tag", "url") + at.drift(t);
      const scale = (POSTER.right - POSTER.left) / (RIGHT - LEFT);
      return row.place(POSTER.left + at.slideIn(t - 0.003), base, scale, move);
    }
    const q = at.shove(t, at.ASK_AT),
      scale = (TOP.font / row.size) ** q,
      half = 0.3725 * row.size; // 基线到字的中线
    const beside = x + (MARK_INK[2] - 12) * (size / 24) + TOP.gap * (size / TOP.size),
      under = NAME_Y - half - HERO.y; // 砸到位时名字的中线在标下面多远
    return row.place(
      lerp(540 - row.width / 2, beside, smooth(q / 0.7)),
      y +
        under * (1 - smooth((q - 0.3) / 0.7)) +
        half * scale +
        1180 * (1 - at.shove(t, at.NAME_AT)),
      scale,
      move,
    );
  }

  /** 第一屏大字：两行是一块，一起砸到、一起推近、一起走。选框从外面收紧，框住几个字，松开就没了。 */
  function placeAsk(t, move) {
    const { ask1, ask2 } = rows,
      scale = at.push(t, at.ASK_AT, at.ASK_NUDGE),
      middle = PAGE_Y + at.strip(t, at.ASK_AT, at.FREE_AT) + at.creep(t, at.ASK_AT + 0.4),
      alone = ask1.empty || ask2.empty;
    const [first, second] = ASK_Y.map((y) => middle + ((alone ? ASK_ALONE : y) - PAGE_Y) * scale);
    const left = 540 + (LEFT - 540) * scale;

    const on = FRAMED
      ? smoother((t - at.FRAME_ON + 0.02) / 0.04) * (1 - smoother((t - at.FRAME_OFF + 0.03) / 0.05))
      : 0;
    for (const each of [frame, ...grips]) {
      show(each, on > 0.002);
      each.setAttribute("opacity", on.toFixed(4));
    }
    carry(picked, move);
    if (on > 0.002) {
      const pad = 14 + 60 * (1 - spring(t - at.FRAME_ON + 0.02, { freq: 7, damping: 0.7 })),
        tall = ask2.size * scale,
        [from, to] = FRAMED;
      const x = 540 + (LEFT + from - 540) * scale - pad + 14,
        y = second - 0.88 * tall - pad,
        width = (to - from) * scale + pad * 2 - 14,
        height = 0.97 * tall + pad * 2;
      set(frame, { x, y, width, height }, 2);
      grips.forEach((grip, i) =>
        set(
          grip,
          {
            x: x + (i % 2) * width - 14,
            y: y + (i >> 1) * height - 14,
            width: 28,
            height: 28,
          },
          2,
        ),
      );
    }
    return union([ask1.place(left, first, scale, move), ask2.place(left, second, scale, move)]);
  }

  /** 第二屏大字：绕着网址的左头推近，网址自己不动。site 是网址的基线。 */
  function placeFree(t, site, move) {
    const { free1, free2 } = rows,
      scale = at.push(t, at.FREE_AT, at.FREE_NUDGE),
      x = POSTER.left + at.slideOut(t);
    const [first, second] = FREE_Y.map((y) => site + (y - POSTER.url) * scale);
    free1.sweep(seg(t, at.FREE_NUDGE - 0.09, at.FREE_NUDGE + 0.24, smooth));
    return union([
      free1.place(x, free2.empty ? second : first, scale, move),
      free2.place(x, second, scale, move),
    ]);
  }

  /** 光标从标的尖上飞到网址后面，走的弧线：绕过名字右边落下来。两头各跟着自己的东西挪。 */
  function caretPath(t, { mark: markMove, url: urlMove }) {
    if (rows.url.empty) return undefined;
    const tip = centerOf(POSTER.size, POSTER.left) + 9.6 * (POSTER.size / 24),
      tipY = POSTER.y + closeUp("name", "tag"),
      end = POSTER.left + rows.url.width + CARET.gap + CARET.width / 2;
    const path = [
      [tip, tipY + 20],
      [tip + 490, tipY + 4],
      [1080, 780],
      [end, POSTER.url - 44],
    ].map(([x, y]) => [x + at.slideIn(t), y + at.drift(t)]);
    if (!markMove && !urlMove) return path;
    // 整条弧线画在网址那一组里，标那一头要换算过来
    const swap = (urlMove?.inverse() ?? new DOMMatrix()).multiply(markMove ?? new DOMMatrix());
    return path.map(([x, y], i) => {
      if (i > 1) return [x, y];
      const point = swap.transformPoint({ x, y });
      return [point.x, point.y];
    });
  }

  /** p 是演到哪，seconds 是从强拍起几秒。shake 是外面给 el 的变换（DOMMatrix，绕着左上角），能挪的东西要知道自己真正在画面的哪里。 */
  function draw(p, seconds = 0, shake = new DOMMatrix()) {
    const played = clamp(p) * at.BRAND_IN - at.BRAND_LEAD,
      t = p < 1 ? played : Math.max(seconds, played); // 演完以前听 p 的，演完以后听 seconds 的
    const zoom = zoomAt(t).toFixed(6);
    near.style.transform = `scale(${zoom})`;
    const view = shake.multiply(around(540, 1080, new DOMMatrix().scale(+zoom)));
    /**
     * 说好一样东西没挪动时在哪里（box 是它在推近的这一层里的框），给回人挪它的那一下。
     * 还没进来、已经走掉的不算在画面里：挪过的也跟着收起来，不会从边上提前露头。
     */
    const settle = (thing, box) => {
      const [left, top, right, bottom] = box ? boxThrough(view, box) : [0, HIDDEN, 0, HIDDEN];
      if (right < 0 || left > 1080 || bottom < 0 || top > 1920)
        return thing.moved() ? new DOMMatrix().translate(0, HIDDEN) : undefined;
      thing.at([left, top, right, bottom]);
      return inside(thing, view);
    };

    // 抬头走掉、海报回来，在画面外面换，不会被看见
    const poster = t > (at.FREE_AT + at.POSTER_AT) / 2 + 0.1,
      place = markAt(t, poster),
      { x, y, size } = place,
      site = POSTER.url + at.strip(t, at.FREE_AT) + at.drift(t);
    const [left, top, right, bottom] = MARK_INK.map((v) => (v - 12) * (size / 24)),
      markMove = settle(mark, p > 0 ? [x + left, y + top, x + right, y + bottom] : undefined);
    logo.draw(t, p > 0, place, markMove);
    const lit = markMove?.transformPoint({ x, y }) ?? place;
    bed.draw(t, lit.y < HIDDEN / 2 ? [lit.x - x, lit.y - y] : [0, 0]);
    /* 先照没挪动的摆一遍，知道它在哪里；挪过的再摆到挪去的地方 */
    const put = (thing, placeIt) => {
      const move = settle(thing, placeIt());
      if (move) placeIt(move);
      return move;
    };
    put(name, (move) => placeName(t, poster, place, move));
    put(ask, (move) => placeAsk(t, move));
    put(free, (move) => placeFree(t, site, move));
    const drifting = at.drift(t);
    put(notes, (move) =>
      union([
        rows.tag.place(
          POSTER.left + at.slideIn(t - 0.004),
          POSTER.tag + closeUp("url") + drifting,
          1,
          move,
        ),
        rows.small.place(POSTER.left + at.slideIn(t - 0.008), POSTER.small + drifting, 1, move),
      ]),
    );
    const urlMove = put(url, (move) => rows.url.place(POSTER.left, site, 1, move));
    caret.draw(t, caretPath(t, { mark: markMove, url: urlMove }), urlMove);
  }
  draw(0);
  return { el, behind, draw };
}
