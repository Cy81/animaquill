// 读数：左下的直径、右下的“想飞走要多快”，还有体重、放大几倍、离地多远、阳光还要走多久。
// 数都是 shots.js 里画面真在用的那个，不另写。名字（“直径”两个字）在“读数”轨片段的参数里。
import { ease, seg, spring } from "./motion.js";
import * as shots from "./shots.js";
import { looks, W } from "./squeeze.js";
import { thing } from "./things.js";

const RED = "#ff5a2c";
const LIGHT = 299792458;
const HALF = LIGHT / 2;
/** 左下、右下的老位置。 */
const LOW = { x: 96, y: 892, big: 112 };
const RIGHT = { x: 1180, y: 916, big: 84 };

/** 毫米 → [数, 单位]。digits 是毫米时留几位小数。 */
export function size(mm, digits = 1) {
  if (mm >= 1e11) return [(mm / 1e10).toFixed(1), "万公里"];
  if (mm >= 1e8) return [(mm / 1e6).toFixed(0), "公里"];
  if (mm >= 1e6) return [(mm / 1e6).toFixed(1), "公里"];
  if (mm >= 1e4) return [(mm / 1e3).toFixed(0), "米"];
  if (mm >= 1e3) return [(mm / 1e3).toFixed(1), "米"];
  return [mm.toFixed(mm >= 100 ? 0 : digits), "毫米"];
}
/** 米每秒 → 每秒几公里。 */
const fast = (v) => [String(Math.round(v / 1e3)), "公里"];
/** 跟着这一镜震几成，外加自己往哪边走。 */
const shaken = (shot, amount, [dx, dy] = [0, 0]) => {
  return (t) => {
    const [x, y] = shot.shake(t);
    return [
      x * amount + (typeof dx === "function" ? dx(t) : dx),
      y * amount + (typeof dy === "function" ? dy(t) : dy),
    ];
  };
};
const ALWAYS = () => 1;
const flyOut = (from, to) => (t) => -1500 * seg(t, from, to, ease.inQuad);

/**
 * 每一镜有哪几个。value(t, held) 给 [数, 单位]，没有就是这一刻不显示：held 是这一帧开头的时刻。
 * move(t)：晃多少；alpha(t)：几成亮；tint(t)：数是什么颜色。
 */
const GAUGES = {
  pinch: [
    {
      ...LOW,
      value: (t, held) => size(shots.pinch.mm(held)),
      move: shaken(shots.pinch, 0.4, [flyOut(3.05, 3.2), 0]),
    },
  ],
  origin: [
    {
      ...LOW,
      y: 790,
      big: 232,
      value: (t, held) => size(shots.origin.mm(held)),
      move: shaken(shots.origin, 0.5, [(t) => -1700 * seg(t, 1.6 - 5 / 60, 1.6, ease.inQuad), 0]),
    },
  ],
  away: [
    {
      ...LOW,
      value: () => size(shots.EARTH),
      alpha: (t) => seg(t, 0.5, 0.75),
      move: (t) => [shots.away.shake(t)[0] * 0.4, 700 * seg(t, 3.1, 3.2, ease.inQuad)],
    },
  ],
  quarter: [
    {
      ...LOW,
      value: (t, held) => (t < shots.quarter.CUT ? size(shots.quarter.mm(held)) : null),
      move: shaken(shots.quarter, 0.4, [flyOut(1.5, 1.6), 0]),
    },
  ],
  round: [
    {
      ...LOW,
      value: (t, held) => (t < 1.2 ? size(shots.round.mm(held)) : null),
      move: shaken(shots.round, 0.4),
    },
  ],
  atom: [
    {
      ...LOW,
      x: 1230,
      ink: "#0b1119",
      value: (t, held) =>
        t >= shots.atom.DIVE && t < 1.74
          ? [String(Math.max(1, Math.round(10 ** shots.atom.far(held)))), "倍"]
          : null,
      move: (t) => [shots.atom.shake(t)[0] * 0.4 + 900 * seg(t, 1.6, 1.74, ease.inQuad), 0],
    },
  ],
  release: [
    {
      ...LOW,
      value: (t) => (t < shots.release.BOOM ? size(shots.release.mm()) : null),
      move: shaken(shots.release, 0.4),
    },
  ],
  smaller: [
    {
      ...LOW,
      value: (t, held) => size(shots.smaller.mm(held)),
      move: shaken(shots.smaller, 0.4),
    },
    {
      ...RIGHT,
      value: (t, held) => fast(W.vesc(shots.smaller.mm(held) / 1e3)),
      move: shaken(shots.smaller, 0.4),
      tint: (t) => (W.vesc(shots.smaller.mm(t) / 1e3) > HALF ? RED : ""),
    },
  ],
  golf: [
    {
      x: 1120,
      y: 916,
      big: 92,
      value: (t) => (t >= 2.4 ? size(looks(shots.golf.BALL)) : null),
      alpha: (t) => 1 - shots.golf.away(t) * 1.6,
      move: shaken(shots.golf, 0.4, [
        0,
        (t) => 120 * (1 - spring(t - 2.4 + 0.012, { freq: 8, damping: 0.65 })),
      ]),
    },
  ],
  rice: [
    {
      ...LOW,
      value: (t, held) =>
        held >= 0.4 && held < shots.rice.HIT ? height(1000 * (1 - shots.rice.drop(held))) : null,
      move: shaken(shots.rice, 0.4),
    },
    {
      ...LOW,
      value: (t, held) => (held >= 2.4 ? size(shots.rice.mm()) : null),
      move: shaken(shots.rice, 0.4),
    },
  ],
  line: [
    {
      ...LOW,
      value: (t, held) => size(shots.line.mm(held), 2),
      alpha: lineLeaves,
      move: shaken(shots.line, 0.4),
      // 捏过红线的那一帧，数也红了
      tint: (t) => (shots.line.mm(t) < shots.LIMIT ? RED : ""),
    },
    lineSpeed((held) => held < shots.line.DONE),
    lineSpeed((held) => held >= shots.line.DONE),
  ],
  sun: [
    {
      ...LOW,
      value: (t, held) => (t < shots.sun.TOP - 1e-6 ? size(shots.sun.mm(held)) : null),
      alpha: (t) => 1 - seg(t, 3.06, 3.18),
      move: shaken(shots.sun, 0.4),
    },
  ],
  dark: [
    {
      ...LOW,
      value: (t, held) => (t >= shots.dark.BACK - 1e-6 ? size(shots.dark.mm(held)) : null),
    },
  ],
};
/** 离地多远：一米以内两位小数，快到了换成毫米。 */
function height(mm) {
  return mm >= 100 ? [(mm / 1e3).toFixed(2), "米"] : [mm.toFixed(0), "毫米"];
}
/** 那条线旁边的速度，塌成黑洞前后名字不一样，所以分成两个。 */
function lineSpeed(when) {
  return {
    x: 96,
    y: 776,
    big: 84,
    value(t, held) {
      if (!when(held)) return null;
      const v = W.vesc(shots.line.mm(held) / 1e3);
      return held >= shots.line.DONE ? ["299792", "公里"] : fast(Math.min(v, LIGHT - 1e3));
    },
    alpha: lineLeaves,
    move: shaken(shots.line, 0.4),
    tint: () => RED,
    // 顶到头就是光速
    bar: (t) => W.vesc(shots.line.mm(t) / 1e3) / LIGHT,
    barAt: { left: "96px", width: "760px" },
  };
}
/** 一头扎进黑里以前，读数先收走。 */
function lineLeaves(t) {
  return 1 - seg(t, 2.78, 2.86);
}

/** 一个读数。 */
function gauge(root, spec, i) {
  const move = document.createElement("div");
  move.className = "layer";
  const box = document.createElement("div");
  box.className = "gauge";
  Object.assign(box.style, {
    left: `${spec.x}px`,
    top: `${spec.y}px`,
    fontSize: `${spec.big}px`,
    color: spec.ink ?? "",
  });
  const [name, number, unit] = ["span", "b", "span"].map((tag) => document.createElement(tag));
  name.className = "name";
  unit.className = "unit";
  box.append(name, number, unit);
  move.append(box);
  const bar = spec.bar && document.createElement("div");
  if (bar) {
    bar.className = "speed";
    bar.innerHTML = "<i></i><b></b><span>光速</span>";
    Object.assign(bar.style, spec.barAt);
    move.append(bar);
  }
  root.append(move);
  const mine = thing(...(spec.who ?? [`gauge${i + 1}`, `第${"一二三"[i]}个读数`]));
  const put = (element, text) => {
    if (element.textContent !== text) element.textContent = text;
  };
  return (t, held, title) => {
    const v = spec.value(t, held);
    const alpha = (spec.alpha ?? ALWAYS)(t);
    move.style.visibility = v && alpha > 0 ? "visible" : "hidden";
    if (!v || alpha <= 0) return;
    put(name, title);
    put(number, v[0]);
    put(unit, v[1]);
    number.style.color = spec.tint?.(t) ?? "";
    const [dx, dy] = spec.move?.(t) ?? [0, 0];
    box.style.opacity = alpha;
    box.style.transform = `translate(${dx}px, ${dy}px)`;
    const [left, top] = [spec.x + dx, spec.y + dy];
    mine.at([left, top, left + box.offsetWidth, top + box.offsetHeight]);
    move.style.transform = mine.css();
    if (!bar) return;
    bar.style.opacity = alpha;
    bar.firstChild.style.width = `${Math.max(1, 100 * spec.bar(t))}%`;
  };
}

/** 阳光还要走多久：几分几秒，大字号。 */
function countdown(root) {
  const move = document.createElement("div");
  move.className = "layer";
  move.innerHTML = `<div class="gauge left"></div><div class="gauge clock"><b></b><span>分</span><b></b><span>秒</span></div>`;
  root.append(move);
  const [title, big] = move.children;
  const [minutes, seconds] = big.querySelectorAll("b");
  const mine = thing("countdown", "还要走多久");
  return (t, held, text) => {
    const { OFF } = shots.dark;
    const on = t < OFF + 0.34;
    move.style.visibility = on ? "visible" : "hidden";
    if (!on) return;
    mine.at([96, 270, 860, 610]);
    move.style.transform = mine.css();
    const n = shots.dark.left(held);
    title.textContent = text;
    minutes.textContent = Math.floor(n / 60);
    seconds.textContent = String(n % 60).padStart(2, "0");
    const [x, y] = shots.dark.shake(t);
    const pop = spring(t + 0.02, { freq: 9, damping: 0.62 });
    // 最后几秒，一秒跳一下
    const hit = [0.8, 1.2, 1.6, OFF].reduce(
      (v, at) => v + (held >= at - 1e-6 ? 0.07 * Math.exp(-(t - at) * 10) : 0),
      0,
    );
    big.style.transform = `translate(${x * 0.6}px, ${y * 0.6}px) scale(${(1 + 0.34 * (1 - pop) + hit) * (1 + 0.006 * t)})`;
    // 天黑了，数还停在 0，跟着暗下去
    title.style.opacity = t < OFF ? 1 : 0;
    big.style.opacity = t < OFF ? 1 : 0.6 * (1 - seg(t, OFF + 0.1, OFF + 0.34));
  };
}

/** 秤上几公斤。跟着体重变，所以由“四分之一”那一镜自己画：给回 (t, held, 名字, 那个人多重)。 */
export function scales(root) {
  const { CUT, HIT, kilo } = shots.quarter;
  let own;
  const show = gauge(
    root,
    {
      who: ["kilos", "体重的读数"],
      ...LOW,
      y: 740,
      big: 184,
      value: (t, held) =>
        t >= CUT ? [String(Math.round(Math.max(0, kilo(held, own)))), "公斤"] : null,
      move: shaken(shots.quarter, 0.6, [flyOut(2.94, 3.14), 0]),
      tint: (t) => (t >= HIT ? RED : ""),
    },
    0,
  );
  return (t, held, title, weight) => {
    own = weight;
    show(t, held, title);
  };
}

/** 一镜的读数：给回 (t, held, 每个的名字)。 */
export function gauges(root, shot) {
  const all = (GAUGES[shot] ?? GAUGES.pinch).map((spec, i) => gauge(root, spec, i));
  if (shot === "dark") all.push(countdown(root));
  return (t, held, names) => all.forEach((each, i) => each(t, held, names[i] ?? ""));
}

/** 贴在东西旁边的一个读数，画面里用：跟着那个东西走，不单独选。给回 (值, { at, name, alpha, move })。 */
export function label(root, { big = 76 } = {}) {
  const box = document.createElement("div");
  box.className = "gauge";
  box.style.fontSize = `${big}px`;
  box.innerHTML = `<span class="name"></span><b></b><span class="unit"></span>`;
  root.append(box);
  const [title, number, unit] = box.children;
  return (v, { at, name = "直径", alpha = 1, move = [0, 0] }) => {
    title.textContent = name;
    box.style.visibility = alpha > 0 ? "visible" : "hidden";
    [number.textContent, unit.textContent] = v;
    box.style.opacity = alpha;
    box.style.transform = `translate(${at[0] + move[0]}px, ${at[1] + move[1]}px)`;
  };
}
