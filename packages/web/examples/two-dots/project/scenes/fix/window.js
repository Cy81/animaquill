// 软件的窗口：顶栏、下面的面板（时间轴一直在走，底下换着真的属性、改动卡）、选中框、拉的框、就地输入框、小章。
//   const app = await createWindow(); 页面.append(app.el);  app.draw(t, { … })
import { clamp, ease, lerp, seg, spring } from "../../code/motion.js";
import { piece } from "../../code/ui.js";
import { T } from "./times.js";
import { createTracks } from "./tracks.js";

const TOP = 110,
  SPLIT = 1130;
const CSS = `
.fx-panel { position:absolute; left:0; top:${SPLIT}px; width:1080px; height:900px; background:#202020; border-top:10px solid #171717; overflow:hidden; box-shadow:0 -10px 60px #0006; }
.fx-slot { position:absolute; left:0; top:172px; width:1080px; height:720px; overflow:hidden; background:#252525; }
.fx-pick { position:absolute; left:0; top:0; box-sizing:border-box; border:4px solid #fff; box-shadow:0 0 0 2px #0008, inset 0 0 0 2px #0008; }
.fx-pick i { position:absolute; width:24px; height:24px; margin:-12px; background:#fff; border:3px solid #15151a; border-radius:4px; }
.fx-turn { position:absolute; left:0; top:0; width:0; height:0; }
.fx-turn svg { position:absolute; left:0; top:0; overflow:visible; }
.fx-lasso { position:absolute; left:0; top:0; box-sizing:border-box; border:4px dashed #fff; background:#ffffff14; box-shadow:0 0 40px #0006; }
.fx-stamp { position:absolute; left:0; top:0; padding:6px 22px 10px; border:7px solid #fff; border-radius:16px; color:#fff; font:900 76px/1.1 var(--sans); white-space:nowrap; text-shadow:0 4px 18px #000a; }
.fx-count { position:absolute; left:0; top:0; color:#fff; font:900 68px/80px var(--sans); font-variant-numeric:tabular-nums; white-space:nowrap; text-shadow:0 0 10px #0b0f2a, 0 0 26px #0b0f2acc, 0 4px 14px #000c; }
.fx-ask { position:absolute; left:0; top:0; }
`;
const div = (cls, parent) => {
  const el = document.createElement("div");
  el.className = cls;
  parent?.append(el);
  return el;
};

/** 选中框：四角四边八个手柄。 */
const createPick = () => {
  const el = div("fx-pick");
  el.innerHTML = [
    [0, 0],
    [50, 0],
    [100, 0],
    [0, 50],
    [100, 50],
    [0, 100],
    [50, 100],
    [100, 100],
  ]
    .map(([x, y]) => `<i style="left:${x}%;top:${y}%"></i>`)
    .join("");
  return {
    el,
    /** box 是 [左, 上, 右, 下]；since 是套上多久了，刚套上时从外面收进来。 */
    set(box, { show = 1, since = 9 } = {}) {
      el.style.display = show > 0.01 && box ? "" : "none";
      if (!box) return;
      const out = 60 * (1 - spring(since, { freq: 5, damping: 0.55 })),
        [a, b, c, d] = [box[0] - out, box[1] - out, box[2] + out, box[3] + out];
      el.style.cssText = `opacity:${show};transform:translate(${a.toFixed(2)}px,${b.toFixed(2)}px);width:${(c - a).toFixed(2)}px;height:${(d - b).toFixed(2)}px`;
    },
  };
};

/** 选中画面里的一个东西时的手柄，样子照真软件：外框、正中一个点、一圈虚线，圈上的钮捏住就能转，框角的菱形管大小。 */
const createTurnPick = () => {
  const el = div("fx-turn");
  el.innerHTML = `<svg width="10" height="10" fill="none"><g data-lines></g><rect data-size x="-14" y="-14" width="28" height="28" rx="2" fill="#fff" stroke="#15151a" stroke-width="4"/><circle data-move r="13" fill="#fff" stroke="#15151a" stroke-width="4"/><g data-knob><circle r="21" fill="#fff" stroke="#15151a" stroke-width="4"/><circle data-held r="10" fill="#15151a"/></g></svg>`;
  const lines = el.querySelector("[data-lines]"),
    [size, knob, held] = ["size", "knob", "held"].map((name) => el.querySelector(`[data-${name}]`));
  return {
    el,
    /** at 是框的正中，w、h 是半宽半高，r 是圈的半径，turn 是转了多少度。 */
    set({ at: [x, y], w, h, r, turn, hold = 0, show = 1, since = 9 }) {
      el.style.display = show > 0.01 ? "" : "none";
      const out = 60 * (1 - spring(since, { freq: 5, damping: 0.55 })),
        [a, b] = [w + out, h + out],
        shapes = `<rect x="${-a}" y="${-b}" width="${2 * a}" height="${2 * b}"/>`,
        ring = `<circle r="${r}" stroke-dasharray="16 11"/>`;
      el.style.opacity = show;
      el.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px)`;
      lines.innerHTML = `<g stroke="#0009" stroke-width="10">${shapes}<circle r="${r}"/></g><g stroke="#fff" stroke-width="4">${shapes}${ring}</g>`;
      size.setAttribute("transform", `translate(${a} ${b}) rotate(45)`);
      const k = (turn * Math.PI) / 180;
      knob.setAttribute(
        "transform",
        `translate(${(Math.cos(k) * r).toFixed(2)} ${(Math.sin(k) * r).toFixed(2)}) scale(${1 + 0.25 * hold})`,
      );
      held.style.opacity = hold;
    },
  };
};

export async function createWindow() {
  document.head.append(Object.assign(document.createElement("style"), { textContent: CSS }));
  const [title, transform, card, ask] = await Promise.all(
    ["title-bar", "props-transform", "change-card", "inline-ask-empty"].map(piece),
  );
  const el = div(""),
    bar = div("", el),
    panel = div("fx-panel", el);
  bar.style.cssText = `position:absolute;left:0;top:0;width:1080px;height:${TOP}px;background:#171717;overflow:hidden`;
  title.el.style.transform = "scale(2.9)";
  bar.append(title.el);

  const tracks = await createTracks(panel);

  const slot = (one, { zoom = 3, x = 36, y = 10 } = {}) => {
    const box = div("fx-slot", panel);
    box.append(one.el);
    one.el.style.transform = `translate(${x}px,${y}px) scale(${zoom})`;
    return box;
  };
  const slots = [slot(transform, { y: -8 }), slot(card, { zoom: 2.62, x: 40, y: 22 })];

  /* 改动卡上的三处改动 */
  const rows = card.all("[data-testid=chat-change]");
  const say = [
    ["灯", "全城亮了"],
    ["人", "加了一横"],
    ["人", "加了一点"],
  ];
  rows.forEach((row, i) => {
    row.querySelector("[class*=_object_]").textContent = say[i][0];
    row.querySelector("[class*=_what_]").textContent = say[i][1];
    const values = row.querySelector("[data-testid=chat-change-value]");
    if (values) values.style.display = "none";
  });
  const cardTitle = card.find("[class*=_title_]"),
    said = card.find("[data-testid=chat-card-said]"),
    undo = rows[2].querySelector("[data-testid=chat-change-undo]"),
    line = rows[2].querySelector("[class*=_line_]"),
    names = rows[2].querySelector("[data-testid=chat-change-name]");
  said.textContent = "好的，大了一点。";

  /* 就地输入框 */
  const askBox = div("fx-ask", el);
  askBox.append(ask.el);
  const input = ask.find("[data-testid=ask-input]"),
    send = ask.find("[data-testid=ask-send]"),
    about = ask.find("[class*=_whatName_]");

  const pick = createPick(),
    turnPick = createTurnPick(),
    lasso = div("fx-lasso"),
    stamp = div("fx-stamp"),
    tell = div("fx-count");
  /** “变换”里的一行：拉杆上的钮、数、整行。 */
  const rowOf = (name) => ({
    knob: transform.find(`[role=slider][aria-label='${name}'] [class*=_sliderKnob_]`),
    number: transform.find(`input[aria-label='${name}']`),
    row: transform.find(`[role=group][aria-label='${name}']`),
  });
  const zoom = rowOf("缩放"),
    turning = rowOf("旋转");
  /** 一个东西的中心在屏幕的哪里。 */
  const center = (one) => {
    const b = one.getBoundingClientRect();
    return [b.left + b.width / 2, b.top + b.height / 2];
  };

  return {
    el,
    pick,
    turnPick,
    lasso,
    stamp,
    tell,
    askBox,
    panel,
    /** 撤销钮这一刻在屏幕的哪里，箭头照着去。 */
    undoAt: () => center(undo),
    /** 面板里“旋转”“缩放”这一刻写着的数，跟着箭头的大数字照它写。 */
    reads: () => ({ turn: turning.number.value, zoom: zoom.number.value }),
    /** full：预览涨到满屏多少；moon：月亮是原来的几倍；turn：人转了多少度；words：就地输入框里的字 { about, text, at: [x, y], from, until, send, type } */
    draw(t, { full, moon, turn, asks }) {
      bar.style.transform = `translateY(${(-(TOP + 20) * full).toFixed(1)}px)`;
      panel.style.transform = `translateY(${(840 * full).toFixed(1)}px)`;
      panel.style.display = bar.style.display = full > 0.999 ? "none" : "";

      tracks(t);

      /* 下面那一块换来换去：新的从下面顶上来 */
      const order = [
        [0.42, 0],
        [T.arm - 0.12, 1],
      ];
      slots.forEach((box, i) => {
        const [from] = order[i],
          next = order[i + 1]?.[0] ?? 99,
          k = seg(t, from, from + 0.24, ease.outCubic),
          out = seg(t, next, next + 0.24, ease.outCubic);
        box.style.display = k > 0 && out < 1 ? "" : "none";
        box.style.transform = `translateY(${((1 - k) * 640 - out * 300).toFixed(1)}px)`;
        box.style.zIndex = i;
      });
      // “变换”：先是人的旋转，再是月亮的缩放，和画面同一帧
      const onMoon = t >= T.pickMoon;
      turning.number.value = `${Math.round(onMoon ? 0 : turn)}°`;
      turning.knob.style.left = `${50 + (onMoon ? 0 : turn / 360) * 100}%`;
      turning.number.toggleAttribute("data-focus", t > T.grab && t < T.right + 0.2);
      turning.row.style.background = t > T.pickRen && !onMoon ? "#ffffff1c" : "";
      zoom.number.value = `${t < T.full - 0.1 ? Math.round(moon * 100) : 1200}%`; // 松手后弹那一下，数不跟着抖
      zoom.knob.style.left = `${clamp(0.5 + (Math.log(moon) / Math.log(12)) * 0.5) * 100}%`;
      zoom.number.toggleAttribute("data-focus", t > T.pull && t < T.full + 0.2);
      zoom.row.style.background = onMoon ? "#ffffff12" : "";
      // 改动卡：一处一处出来，撤销的划掉
      const count = t >= T.dot ? 3 : 2,
        gone = t >= T.undo;
      rows.forEach(
        (one, i) => (one.style.opacity = i < count ? clamp((t - (i === 2 ? T.dot : 0)) / 0.12) : 0),
      );
      cardTitle.textContent = `改了 ${gone ? 2 : count} 处`;
      line.toggleAttribute("data-hover", t > T.undo - 0.35 && t < T.undo + 0.4);
      undo.toggleAttribute("data-hover", t > T.undo - 0.16 && t < T.undo + 0.3);
      names.style.textDecoration = gone ? "line-through" : "";
      names.style.opacity = gone ? 0.45 : 1;

      /* 就地输入框 */
      const one = asks.find((a) => t >= a.from && t < a.until);
      askBox.style.display = one ? "" : "none";
      if (one) {
        const come = spring(t - one.from, { freq: 3.8, damping: 0.6 }),
          go = seg(t, one.until - 0.14, one.until, ease.inQuad),
          text = [...one.text].filter((_, i) => t >= one.type + i * 0.09).join("");
        if (about.textContent !== one.about) about.textContent = one.about;
        if (input.textContent !== text) input.textContent = text;
        input.toggleAttribute("data-empty", !text);
        if (text) send.removeAttribute("data-empty");
        else send.setAttribute("data-empty", "true");
        const sent = Math.exp(-Math.abs(t - one.send) * 18);
        askBox.style.opacity = clamp((t - one.from) / 0.08) * (1 - go);
        askBox.style.transform = `translate(${one.at[0]}px,${one.at[1]}px) scale(${(2.75 * lerp(0.82, 1, come) * (1 - 0.1 * go)).toFixed(4)})`;
        askBox.style.transformOrigin = "0 0";
        send.style.transform = `scale(${1 - 0.18 * sent})`;
        if (t >= one.send) input.style.color = "#c8e98c";
        else input.style.color = "";
      }
    },
  };
}
