// 第三段落版：龙的尾巴一笔画出图标；名字；网址，中间缺一个点，人踩着那个点掉下来，点上去，龙就从“com”后面钻出来，绕着字，看着你。
// 然后是示例卡片；最后龙把字从后往前吃掉，人被顶上天，又头朝下扎回龙背上，龙翻个白眼，载着它飞走。
// 字在属性面板里改；排版（位置、字号）在 end.css 的“落版”那几行。
import * as THREE from "three";
import { clamp, ease, keys, lerp, seg, smooth, spring } from "../../code/motion.js";
import { createRen, mix, STAND } from "../../code/ren.js";
import { createRing } from "../../code/dots.js";
import { movable } from "../../code/stage.js";
import { boxOf } from "../../code/things.js";
import { T } from "./times.js";

/** 图标，24 × 24 的格子，和软件顶栏上的一模一样；LINE 是它中间的那条笔路。 */
const LOGO =
  "M2.9 21C2.5 15.6 2.5 9.6 2.9 5.4C3.2 2.5 5.4 1.5 7.7 2.7C12.2 5.1 17 7.9 21 10.6C23 12 22.8 14.1 20.7 15.2C17.2 17 13.6 18.6 10.2 21.4L9.4 20.3C11.6 17.4 14.5 15.2 17.6 12.9C14.2 10.7 10.9 8.7 7.5 6.8C7.2 11 7.2 15.8 7.5 20.7Z";
const LINE =
  "M5.2 21.6C4.9 15.6 4.9 9.8 5.3 5.4C5.5 4.1 6.3 4 7.4 4.6C11.6 6.9 16 9.500 19.7 12C21.300 13.100 21 13.300 19.600 14C16 15.900 12.500 18 9.300 21.500";
/** 图标先画得很大，再收到名字左边：[左上角 x, y, 一格多少像素]。 */
const BIG = [226, 470, 26],
  SMALL = [48, 240, 4.1];

/** 停下来以后眼睛看哪：[秒, [往右, 往上]]。跟着落下来的字走，看完一样，瞄你一眼。 */
const GAZE = [
  [8.17, [0, 0]],
  [8.27, [-0.8, 0.75]],
  [8.52, [-0.8, 0.7]], // “免费”
  [8.6, [-0.3, 0.8]],
  [8.84, [-0.3, 0.75]], // “开源”
  [8.93, [0, 0]],
  [9.08, [0, 0]], // 看你
  [9.18, [-0.9, -0.3]],
  [9.34, [-0.8, 0.1]], // 卡片滑上来
  [9.46, [-0.45, 0.55]],
  [10.2, [0.45, 0.45]], // 跟着念那一行
  [10.34, [0, 0]], // 又看着你
];

/** 头顶埋进龙背里多少像素，两只眼睛要露在外面。 */
const SINK = 18;
/** 一个单位的龙占多少像素、身子多长：画图标的时候远一点，后来近得多。 */
const FAR = { u: 124, long: 6.8 },
  CLOSE = { u: 290, long: 9 };
const toWorld = (x, y, z, u) => [(x - 540) / u, (960 - y) / u, z];

/** 过几个点的一条顺滑的路，按长度取点。 */
function road(points, step = 6) {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, y]) => new THREE.Vector3(x, y, 0)),
    false,
    "centripetal",
  );
  curve.arcLengthDivisions = 1600;
  const long = curve.getLength(),
    list = curve.getSpacedPoints(Math.round(long / step)).map((p) => [p.x, p.y]);
  return {
    long,
    at(s) {
      const k = clamp(s / long) * (list.length - 1),
        i = Math.min(list.length - 2, Math.floor(k)),
        [a, b] = [list[i], list[i + 1]],
        f = k - i,
        over = s < 0 ? s : Math.max(0, s - long), // 两头接着直走
        d = [(b[0] - a[0]) / step, (b[1] - a[1]) / step];
      return [lerp(a[0], b[0], f) + d[0] * over, lerp(a[1], b[1], f) + d[1] * over];
    },
    /** 离 [x, y] 最近的是第几像素，从 from 往后找。 */
    nearest(x, y, from = 0, to = long) {
      let best = 1e9,
        found = from;
      for (let s = from; s < to; s += step) {
        const [px, py] = this.at(s),
          d = Math.hypot(px - x, py - y);
        if (d < best) {
          best = d;
          found = s;
        }
      }
      return found;
    },
  };
}

/** 头朝下扎着，两条腿朝天叉开（画的时候整个转半圈），和 sky、fix 里那次一个样子。a、b 是左腿、右腿蹬到多少，0 到 1。 */
const legsUp = (a, b) => ({
  ...STAND,
  fl: [-330 - 40 * a, 250 * a],
  fr: [330 + 40 * b, 250 * b],
  bl: 0.5 - 0.5 * a,
  br: -0.5 + 0.5 * b,
  flatl: 1 - a,
  flatr: 1 - b,
});

/** rens 是“人”、loong 是“龙”那两样能拖的东西（main.js 登记的，前一段也用）。 */
export async function createTitle(cover, rens, loong) {
  await Promise.all(
    ["900", "800", "500"].map((w) =>
      document.fonts.load(
        `${w} 100px "Noto Sans SC"`,
        "animaquill.com AQ 打开浏览器就能用免费开源",
      ),
    ),
  );
  const el = Object.assign(document.createElement("div"), { className: "full" });
  const layer = (id, name) => {
    const one = movable(id, name);
    el.append(one.el);
    return one;
  };
  const layers = {
    mark: layer("mark", "图标和名字"),
    site: layer("site", "网址"),
    lines: layer("lines", "怎么用"),
    card: layer("card", "示例卡片"),
  };
  const NS = "http://www.w3.org/2000/svg";
  const logo = document.createElementNS(NS, "svg");
  logo.setAttribute("class", "logo");
  logo.innerHTML = `<defs><mask id="pen" maskUnits="userSpaceOnUse" x="-4" y="-4" width="32" height="32"><path d="${LINE}" fill="none" stroke="#fff" stroke-width="6.6" stroke-linecap="round" stroke-linejoin="round"/></mask></defs><g><path d="${LOGO}" fill="#f7f7f7" mask="url(#pen)"/></g>`;
  layers.mark.el.append(logo);
  const pen = logo.querySelector("mask path"),
    mark = logo.querySelector("g"),
    inkOf = mark.firstChild,
    penLong = pen.getTotalLength();
  pen.setAttribute("stroke-dasharray", `${penLong} 99`);

  const rowOf = (cls, words, parent) => {
    const row = Object.assign(document.createElement("div"), { className: `row ${cls}` });
    row.append(
      ...[...words].map((c) =>
        c === "\n"
          ? document.createElement("br")
          : Object.assign(document.createElement("span"), { textContent: c }),
      ),
    );
    parent.el.append(row);
    return [...row.querySelectorAll("span")];
  };
  const rows = {
    kind: rowOf("note kind", aq.param("kind"), layers.mark),
    brand: rowOf("brand", aq.param("brand"), layers.mark),
    site: rowOf("site", aq.param("site"), layers.site),
    open: rowOf("open", aq.param("open"), layers.lines),
    openNote: rowOf("note open-note", aq.param("openNote"), layers.lines),
    free: rowOf("free", aq.param("free"), layers.lines),
    freeNote: rowOf("note free-note", aq.param("freeNote"), layers.lines),
    inside: rowOf("inside", aq.param("inside"), layers.card),
  };
  const tile = Object.assign(document.createElement("div"), { className: "tile" });
  tile.innerHTML = `<div class="pic"></div><div class="words">就差两点<b>2:16</b></div><u></u>`;
  tile.firstChild.append(Object.assign(document.createElement("img"), { src: cover.src }));
  layers.card.el.append(tile);
  const ring = tile.lastChild,
    CARD = { x: 60, y: 886, k: 2.1 };
  const ren = createRen(),
    ringOfDot = createRing(),
    ball = Object.assign(document.createElement("div"), { className: "ball" });
  const renBox = Object.assign(document.createElement("div"), { className: "full" });
  renBox.style.cssText = "overflow:visible;transform-origin:0 0";
  renBox.append(ren.el);
  layers.site.el.append(ringOfDot.el, ball);
  layers.site.el.after(renBox);

  /* 每个字的正中，只在开头量一次 */
  document.body.append(el);
  const at = {};
  for (const [name, letters] of Object.entries(rows))
    at[name] = letters.map((s) => {
      const r = s.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2, r.right, r.bottom];
    });
  const dotIndex = rows.site.findLastIndex((s) => s.textContent === "."),
    dot = at.site[dotIndex] ?? at.site.at(-3) ?? [700, 560, 710, 600],
    BALL = [dot[0], dot[3] - 20], // 点该在的地方（字的底线上）
    seat = [at.site.at(-2)?.[0] ?? 800, BALL[1] - 90]; // “com”的顶上

  /* ---------- 龙走的路（屏幕像素）：画图标 → 从“com”后面绕下来，看着你 → 给卡片让位 → 把字吃掉 → 飞走 ---------- */
  const probe = document.createElementNS(NS, "path");
  probe.setAttribute("d", LINE);
  const inLogo = Array.from({ length: 13 }, (_, i) => {
    const p = probe.getPointAtLength((penLong * i) / 12);
    return [BIG[0] + p.x * BIG[2], BIG[1] + p.y * BIG[2]];
  });
  const flight = road([
      [-320, 1900],
      [120, 1500],
      ...inLogo,
      [330, 1240],
      [520, 1520],
      [900, 1560],
      [1500, 1300],
    ]),
    startLogo = flight.nearest(...inLogo[0]),
    endLogo = flight.nearest(...inLogo.at(-1), startLogo + 300);
  // 近的那条：从左上角外面来，绕过名字，在“com”后面拐下来，头停在字的下面，正对着你；
  // 卡片来了，头让到右下角，脖子贴着右边（side）；最后从下往上把字吃掉，兜回来停一下，再冲出去（feast）
  const around = road([
      [-3000, 700],
      [-1000, 420],
      [-200, 130],
      [330, 50],
      [840, 70],
      [1150, 330],
      [1130, 680],
      [890, 970],
      [545, 1215],
    ]),
    side = road([
      [-3000, 700],
      [-1000, 420],
      [-200, 130],
      [330, 40],
      [840, 60],
      [1140, 330],
      [1135, 700],
      [1110, 1050],
      [980, 1330],
      [700, 1405],
    ]),
    feast = road([
      [700, 1405],
      [480, 1420],
      [250, 1300],
      [300, 1080],
      [600, 950],
      [800, 800],
      [600, 690],
      [240, 710],
      [150, 560],
      [520, 450],
      [900, 440],
      [850, 280],
      [420, 260],
      [120, 290],
      [-10, 470],
      [150, 700],
      [400, 760],
      [650, 720],
      [930, 560],
      [1300, 200],
      [2200, -700],
      [4000, -2200],
    ]),
    lastBite = feast.nearest(120, 290), // 吃到图标，字就吃完了
    stop = feast.nearest(650, 720, lastBite); // 停在这里回头看
  /** 停着的时候，离头 back 像素的地方：m 是从 around 让到 side 走了多少。 */
  const lounge = (back, m) => {
    const p = around.at(around.long - back),
      q = side.at(side.long - back);
    return [lerp(p[0], q[0], m), lerp(p[1], q[1], m)];
  };

  /** 头走到了第几像素（几段路接起来算）。 */
  const headOf = (t) => {
    if (t < T.come[0])
      return {
        road: flight,
        size: FAR,
        s: keys(t, [
          [T.draw - 0.06, 0],
          [T.drawn, endLogo + FAR.long * FAR.u, (p) => 0.75 * p + 0.25 * ease.outQuad(p)],
          [T.come[0] - 0.12, flight.long + 900, ease.outQuad],
        ]),
      };
    if (t < T.eatWords[0] - 0.12)
      return {
        lounge: ease.inOutCubic(seg(t, T.card - 0.25, T.card + 0.3)),
        size: CLOSE,
        s: -(around.long - 1700) * (1 - ease.outCubic(seg(t, ...T.come))),
      };
    return {
      road: feast,
      lounge: 1,
      size: CLOSE,
      s: keys(t, [
        [T.eatWords[0] - 0.12, 0],
        [T.eatWords[1], lastBite, (p) => 0.6 * p * p + 0.4 * p],
        [T.plant, stop, ease.outCubic],
        [T.fly, stop + 50, ease.linear],
        [T.fly + 0.26, feast.long, ease.inQuad],
      ]),
    };
  };
  const place = (h, s) =>
    h.road && (s >= 0 || h.lounge === undefined) ? h.road.at(s) : lounge(-s, h.lounge);
  /* 每个字什么时候被吃：龙头离它最近的那一刻 */
  const meals = [];
  for (const [name, list] of Object.entries(at))
    list.forEach(([x, y], i) =>
      meals.push({ el: rows[name][i], name, i, s: feast.nearest(x, y, 60, lastBite) }),
    );
  meals.push(
    { el: tile, name: "tile", i: 0, s: feast.nearest(220, 1130, 60, lastBite) },
    { el: mark, name: "logo", i: 0, s: lastBite },
  );
  for (const m of meals) {
    let [a, b] = [T.eatWords[0] - 0.12, T.eatWords[1] + 0.02];
    for (let n = 0; n < 24; n++) {
      const mid = (a + b) / 2;
      if (headOf(mid).s < m.s) a = mid;
      else b = mid;
    }
    m.at = a;
  }
  const eatenAt = new Map(meals.map((m) => [m.el, m.at]));

  /** 字落下来，龙头跟着一沉。 */
  const nod = (u) => (u > 0 ? Math.exp(-u * 9) * Math.sin(u * 22) : 0);
  /** 那圈光走到多大、还剩多亮。 */
  const ripple = (t) => [
    1500 * seg(t, T.dot + 0.01, T.dot + 0.62, ease.outCubic),
    t < T.dot ? 0 : (1 - seg(t, T.dot + 0.12, T.dot + 0.62)) ** 1.5,
  ];
  /** 停半拍：hold 那一小会儿时间不走。 */
  const still = (t) => t - clamp(t - T.hold[0], 0, T.hold[1] - T.hold[0]);
  const camera = new THREE.PerspectiveCamera(18, 1080 / 1920, 1, 400);

  /** 一个字的样子：from 那一刻弹出来，被吃的时候往龙嘴里缩。 */
  const letter = (
    t,
    span,
    from,
    [x, y],
    mouth,
    { rise = 60, freq = 3.6, damping = 0.6, dx = 0, dy = 0, sx = 1, sy = 1 } = {},
  ) => {
    const k = spring(t - from, { freq, damping }),
      gone = seg(
        t,
        (eatenAt.get(span) ?? 99) - 0.07,
        (eatenAt.get(span) ?? 99) + 0.03,
        ease.inCubic,
      );
    span.style.opacity = t < from || gone >= 1 ? 0 : clamp((t - from) / 0.05);
    span.style.transform = `translate(${(dx + (mouth[0] - x) * gone).toFixed(2)}px,${(dy + (1 - k) * rise + (mouth[1] - y) * gone).toFixed(2)}px) scale(${(lerp(0.7, 1, k) * (1 - gone) * sx).toFixed(4)},${(lerp(0.7, 1, k) * (1 - gone) * sy).toFixed(4)})`;
  };

  return {
    el,
    camera,
    still,
    /** 点上去荡开的那圈光：[圆心 x, y, 半径, 多亮]，夜空的着色器用。 */
    ring: (t) => [BALL[0], BALL[1] - 16, ...ripple(t)],
    /** 画第 t 秒，龙也在这里摆好。 */
    draw(t, dragon) {
      const on = t > T.draw - 0.1 && t < T.fly + 0.3;
      el.style.display = on ? "" : "none";
      if (!on) return;

      /* ---------- 龙 ---------- */
      const h = headOf(t),
        { u: U, long } = h.size,
        mouth = place(h, h.s),
        eating = t > T.eatWords[0] - 0.12 && t < T.eatWords[1] + 0.04,
        // 回头看背上那个，翻个白眼：先瞅它，再往上一翻
        back =
          seg(t, T.plant - 0.03, T.plant + 0.05, ease.outQuad) * (1 - seg(t, T.fly, T.fly + 0.06)),
        roll = seg(t, T.roll, T.roll + 0.1, ease.inOutQuad),
        // 停下来看着你有几分
        rest =
          seg(t, T.come[1] - 0.4, T.come[1]) * (1 - seg(t, T.eatWords[0] - 0.14, T.eatWords[0]));
      camera.position.set(0, 0, 960 / U / Math.tan((9 * Math.PI) / 180));
      camera.updateMatrixWorld();
      const float = [
        7 * Math.sin(t * 1.7) * rest,
        (13 * Math.sin(t * 2.2) + 16 * nod(t - T.free - 0.1) + 16 * nod(t - T.free - 0.44)) * rest,
      ];
      const spine = (u) => {
        const s = h.s - u * long * U,
          [x, y] = place(h, s),
          [x2, y2] = place(h, s + 6),
          d = Math.hypot(x2 - x, y2 - y) || 1,
          wave =
            (h.size === FAR ? 9 * (1 - smooth((u - 0.6) / 0.4)) : 20) *
            Math.min(1, u * 5) *
            Math.sin(u * 12 - t * 4.6),
          k = 1 - smooth(u * 4);
        return toWorld(
          x - ((y2 - y) / d) * wave + float[0] * k,
          y + ((x2 - x) / d) * wave + float[1] * k,
          -0.35 - 1.1 * u,
          U,
        );
      };
      const [nx, ny] = place(h, h.s + 60),
        go = [nx - mouth[0], ny - mouth[1]],
        n = Math.hypot(...go) || 1,
        head = toWorld(mouth[0] + float[0], mouth[1] + float[1], 0.3, U);
      // 飞的时候脸朝着前面、偏向你一点；停下来就照 GAZE 看：眼睛先到，头慢一点跟上
      const eyesAt = keys(t, GAZE),
        faceAt = keys(t - 0.06, GAZE),
        settled = rest + back,
        facing = [
          lerp((go[0] / n) * 1.6, back ? lerp(-0.75, 0.1, roll) : 0.62 * faceAt[0], settled),
          lerp((-go[1] / n) * 1.6, back ? lerp(0.3, 0.05, roll) : 0.1 + 0.5 * faceAt[1], settled),
          1.5,
        ],
        tilt =
          0.2 *
            spring(t - 8.86, { freq: 2.2, damping: 0.5 }) *
            (1 - seg(t, T.card, T.card + 0.25)) -
          0.22 * spring(t - 10.4, { freq: 1.4, damping: 0.55 });
      const wink = (when, w = 0.05) => Math.exp(-(((t - when) / w) ** 2));
      dragon.set({
        spine,
        length: long,
        head: {
          at: head,
          look: head.map((x, i) => x + facing[i] * 6),
          roll: tilt * rest + 0.16 * roll * back,
        },
        jaw: eating
          ? 0.55 + 0.4 * Math.sin(t * 46)
          : t > T.eatWords[1]
            ? 0.06
            : t < T.drawn
              ? 0.35
              : 0.75 * (1 - seg(t, T.come[1] - 0.45, T.come[1] - 0.1)) +
                0.3 * wink(T.free + 0.12, 0.08) +
                0.3 * wink(T.free + 0.46, 0.08),
        eyes: back
          ? {
              blink: 0.34 * roll,
              mood: "plain",
              look: [lerp(-0.6, 0.12, roll), lerp(0.35, 1.05, roll)],
            }
          : {
              blink: clamp(wink(8.1) + wink(8.56, 0.035) + wink(10.27) + wink(10.8, 0.11)),
              mood: eating ? "happy" : t > 8.92 && t < 9.1 ? "happy" : "plain",
              look: eyesAt.map((x) => 0.6 * x * rest),
            },
        ears: [0.3 * wink(8.5, 0.1) + 0.3 * wink(10.5, 0.1), 0.3 * wink(8.55, 0.1)],
        mane: 1,
        legs: t * 1.2,
        t,
      });
      const screen = (p) => {
        const q = p.clone().project(camera);
        return [(q.x * 0.5 + 0.5) * 1080, (0.5 - q.y * 0.5) * 1920];
      };

      /* ---------- 图标：尾巴走到哪，笔就画到哪 ---------- */
      const drawn = clamp(
          (h.road === flight ? h.s - long * U * 0.93 - startLogo : 1e9) / (endLogo - startLogo),
        ),
        shrink =
          spring(t - T.drawn + 0.02, { freq: 2.6, damping: 0.72 }) * (t > T.drawn - 0.02 ? 1 : 0),
        cool = seg(t, T.drawn - 0.05, T.drawn + 0.35),
        eat = seg(t, eatenAt.get(mark) - 0.06, eatenAt.get(mark) + 0.03, ease.inCubic);
      pen.setAttribute("stroke-dashoffset", (penLong * (1 - drawn)).toFixed(3));
      const m = BIG.map((x, i) => lerp(x, SMALL[i], shrink)),
        z = m[2] * (1 - eat);
      mark.setAttribute(
        "transform",
        `translate(${lerp(m[0], mouth[0], eat).toFixed(2)} ${lerp(m[1], mouth[1], eat).toFixed(2)}) scale(${z.toFixed(4)})`,
      );
      mark.style.opacity = drawn > 0.001 && eat < 1 ? 1 : 0;
      inkOf.setAttribute(
        "fill",
        `rgb(${[lerp(200, 247, cool), lerp(233, 247, cool), lerp(140, 247, cool)].map(Math.round).join(" ")})`,
      );

      /* ---------- 字 ---------- */
      const M = [mouth[0], mouth[1]];
      rows.kind.forEach((s, i) =>
        letter(t, s, T.brand + i * 0.035, at.kind[i], M, { rise: 20, damping: 0.9 }),
      );
      rows.brand.forEach((s, i) =>
        letter(t, s, T.brand + i * 0.035, at.brand[i], M, {
          rise: 0,
          dx: -50 * Math.exp(-Math.max(0, t - T.brand - i * 0.035) * 9),
        }),
      );
      // 人坐下来，那几个字母往下一沉；点落下的时候，整行字从点那里往两边一颤
      const sat =
        t > T.hop + 0.2 ? Math.exp(-(t - T.hop - 0.2) * 7) * Math.sin((t - T.hop - 0.2) * 30) : 0;
      const wave = ripple(t);
      rows.site.forEach((s, i) => {
        const far = Math.abs(i - dotIndex),
          u = t - T.hold[1] - far * 0.018,
          jolt = u > 0 ? Math.exp(-u * 8) * Math.sin(u * 34) * 24 * Math.exp(-far * 0.13) : 0;
        letter(
          t,
          s,
          i === dotIndex ? T.dot : T.site + (i - (i > dotIndex ? 1 : 0)) * 0.016,
          at.site[i],
          M,
          i === dotIndex
            ? { rise: 0, freq: 6, damping: 0.4 }
            : { rise: 90, dy: (i > dotIndex ? sat * 12 : 0) - jolt },
        );
        // 点没上去以前，网址是暗的；光荡到哪个字，哪个字亮
        const lit =
          i === dotIndex
            ? 1
            : seg(
                wave[0],
                Math.abs(at.site[i][0] - BALL[0]) - 60,
                Math.abs(at.site[i][0] - BALL[0]) + 40,
              );
        s.style.color = `rgb(${[116, 112, 148].map((c) => Math.round(lerp(c, 247, lit))).join(" ")})`;
      });
      // 网址里缺的那个点：先是一个虚线空圈，人踩着点落下来，圈破了
      const waiting = t > T.site + 0.1 && t < T.dot + 0.5,
        falling = clamp((t - T.dot + 0.34) / 0.34),
        dropY = BALL[1] - 16 - (1 - falling * falling) * 760,
        r = lerp(40, 15, seg(t, T.dot - 0.03, T.dot + 0.06));
      ringOfDot.draw(t, {
        x: BALL[0],
        y: BALL[1] - 16,
        r: 36,
        show: waiting ? clamp((t - T.site - 0.1) / 0.08) : 0,
        call: 1,
        ...(t >= T.dot && { pop: still(t) - T.dot }),
      });
      ball.style.display = falling > 0 && t < T.dot + 0.05 ? "" : "none";
      ball.style.transform = `translate(${BALL[0].toFixed(2)}px,${dropY.toFixed(2)}px) scale(${(r / 50).toFixed(4)})`;
      rows.open.forEach((s, i) => letter(t, s, T.open + i * 0.045, at.open[i], M, { rise: 50 }));
      rows.free.forEach((s, i) =>
        letter(t, s, T.free + (i > 2 ? 0.34 : 0) + i * 0.03, at.free[i], M, { rise: -26 }),
      );
      // 每行小字跟着上面那行出来
      rows.openNote.forEach((s, i) =>
        letter(t, s, T.open + 0.4 + i * 0.02, at.openNote[i], M, { rise: 20, damping: 0.9 }),
      );
      rows.freeNote.forEach((s, i) =>
        letter(t, s, T.free + 0.1 + i * 0.02, at.freeNote[i], M, { rise: 20, damping: 0.9 }),
      );
      rows.inside.forEach((s, i) =>
        letter(t, s, T.card + 0.1 + i * 0.045, at.inside[i], M, { rise: 44 }),
      );

      /* ---------- 卡片 ---------- */
      const come = spring(t - T.card + 0.04, { freq: 2.6, damping: 0.64 }),
        bite = seg(t, eatenAt.get(tile) - 0.1, eatenAt.get(tile) + 0.04, ease.inCubic),
        hover = seg(t, T.point - 0.03, T.point) * (1 - seg(t, 11.05, 11.1)),
        k = CARD.k * lerp(0.8, 1, come) * (1 + 0.02 * hover) * (1 - bite);
      tile.style.display = t > T.card - 0.04 && bite < 1 ? "" : "none";
      tile.style.transform = `translate(${lerp(CARD.x, mouth[0], bite).toFixed(2)}px,${(lerp(CARD.y, mouth[1], bite) + (1 - come) * (come < 1 ? 620 : 120) + 4 * Math.sin(t * 2.1)).toFixed(2)}px) rotate(${((1 - come) * 9 - bite * 30).toFixed(3)}deg) scale(${k.toFixed(4)})`;
      ring.style.opacity = hover;

      /* ---------- 人：踩着点掉下来，点上，弹到半空停住 → 落到“com”上坐着晃腿 → 龙吃到脚下，被顶上天 → 头朝下扎在龙背上 ---------- */
      const jump = eatenAt.get(rows.site.at(-2)) - 0.06,
        landed = still(t) - T.dot,
        up = clamp((t - T.hop) / 0.24),
        air = clamp((t - jump) / (T.plant - jump)),
        saddle = screen(dragon.anchor("seat")); // 龙脖子上能坐的地方
      if (falling <= 0) ren.set({ show: false });
      else if (air < 1) {
        const kick = Math.max(0, t - T.hop - 0.5) * 5,
          swing = (p) => Math.sin(kick + p) * Math.min(1, kick),
          sitting = {
            ...STAND,
            hip: [0, 175],
            top: [16 * swing(1), 545],
            fl: [-350, 34 + 34 * swing(0)],
            fr: [350, 34 + 34 * swing(2.2)],
            bl: 0,
            br: 0,
          },
          stand = {
            ...STAND,
            fl: [-60, 0],
            fr: [60, 0],
            hip: [0, 690],
            top: [0, 965],
            bl: 0.12,
            br: -0.12,
          }, // 两只脚踩在一个点上
          bounce = seg(t, T.dot, T.dot + 0.07, ease.outCubic); // 弹起来，网址一个字母都不挡
        let pose = mix(
          stand,
          { ...STAND, fl: [-310, 60], fr: [310, 60], hip: [0, 400], top: [0, 760], bl: 0, br: 0 },
          bounce,
        );
        pose = mix(pose, sitting, smooth((up - 0.35) / 0.6));
        if (air > 0)
          pose = mix(
            pose,
            legsUp(0.5 + 0.5 * Math.sin(t * 40), 0.5 - 0.5 * Math.sin(t * 40)),
            clamp(air * 5),
          );
        const foot = [BALL[0], dropY - r - 120 * bounce],
          tall = lerp(lerp(230, 250, up), 330, air),
          onto = [saddle[0], saddle[1] + SINK],
          p = [
            lerp(lerp(foot[0], seat[0], up), onto[0], air),
            lerp(lerp(foot[1], seat[1], up), onto[1], air) -
              Math.sin(up * Math.PI) * 120 -
              4 * air * (1 - air) * 620,
          ],
          watch =
            t < T.hop + 0.3
              ? landed < 0
                ? [0, -0.9]
                : landed < 0.3
                  ? [0, -0.8]
                  : [0, 0]
              : t < 8.3
                ? [-0.4, -0.95]
                : t > T.card && t < 10.3
                  ? [-0.2, -0.95]
                  : t > 10.3 && t < 11
                    ? [0.1, 0]
                    : [-0.3, -0.7];
        ren.set({
          x: p[0],
          y: p[1],
          h: tall,
          pose,
          pivot: air > 0 ? 0.5 : 0,
          rot: 540 * air,
          look: watch,
          mood: air > 0 || landed < 0 ? "wide" : landed < 0.35 ? "happy" : "plain",
          blink: clamp(wink(8.9) + wink(10.8, 0.08)),
          show: true,
        });
      } else {
        // 啪地扎住：先压扁一下，弹两弹；腿乱蹬两下，停住，再蹬一下，眼睛倒着眨
        const u = t - T.plant,
          hit = Math.exp(-u * 11) * Math.cos(u * 42),
          a = Math.abs(Math.sin(u * 26)) * Math.exp(-u * 5);
        ren.set({
          x: saddle[0],
          y: saddle[1] + SINK,
          h: 330 * (1 - 0.3 * hit),
          pose: legsUp(a, 0.7 * Math.abs(Math.cos(u * 26)) * Math.exp(-u * 5)),
          pivot: 0.5,
          rot: 180 - 9 * Math.sin(u * 15) * Math.exp(-u * 3),
          look: [0, 0],
          mood: u < 0.12 ? "wide" : "plain",
          blink: wink(T.plant + 0.17, 0.035),
          show: true,
        });
      }

      /* 选中片段以后能单独拖的几样东西 */
      if (rens.moved()) renBox.style.transform = rens.css();
      else renBox.style.transform = "";
      if (falling > 0) rens.at(ren.box());
      const face = boxOf(
        ["nose", "hornL", "hornR", "neck"].map((name) => dragon.anchor(name)),
        camera,
      );
      if (face) loong.at([face[0] - 110, face[1] - 40, face[2] + 110, face[3] + 110]); // 鬃毛和下巴也算
      loong.carry(dragon.group, camera);
      layers.mark.at([48, 186, 576, 340]);
      layers.site.at(t > T.site ? [56, 364, at.site.at(-1)?.[2] ?? 940, 508] : undefined);
      layers.lines.at(t > T.open ? [60, 526, 696, 830] : undefined);
      layers.card.at(t > T.card ? [CARD.x, CARD.y, 916, CARD.y + 250 * CARD.k] : undefined);
    },
    light: {
      key: [-0.35, 0.8, 0.9],
      keyColor: "#ffffff",
      keyPower: 1,
      rim: "#c8e98c",
      rimPower: 1,
      sky: "#2c2f66",
      ground: "#2a1420",
      fogFrom: 300,
      fogTo: 400,
    },
    /** 箭头指着卡片的那一点。 */
    spot: [CARD.x + 190, CARD.y + 380],
  };
}
