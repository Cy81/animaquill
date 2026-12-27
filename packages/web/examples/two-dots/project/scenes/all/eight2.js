// 八问八答里的后三样：调色、混音、字幕。写法和 eight.js 一样。
import { clamp, ease, lerp, noise, seg, smooth, spring } from "../../code/motion.js";
import { air, crouch, mix, STAND } from "../../code/ren.js";
import { piece } from "../../code/ui.js";
import { box, HIT, HOME, put, spotIn, stamp } from "./eight.js";
import { blend, circle, ground, rays, set, sheet, wall } from "./draw.js";
import { weather } from "./rooms.js";
import { LIME, STROKES } from "./you.js";

/* ================= 调色：一拖成冬天，再一拖成夏天 ================= */
export async function colour() {
  const [warm, bright, hue] = await Promise.all(
      ["fx-temperature", "fx-brightness", "fx-hue"].map(piece),
    ),
    slider = warm.find('[role=slider][aria-label="色温"]'),
    knob = slider.querySelector('[class*="sliderKnob"]'),
    number = warm.find('input[role=spinbutton][aria-label="色温"]');
  const room = weather.back(),
    near = weather.front(),
    S = 3.12,
    RIGHT = 160; // 屋里的东西整个往右挪，左边留给字
  near.el.style.transform = `translate(${RIGHT}px,0)`;
  let home;
  /** 色温滑块：平常 → 最冷 → 最热。 */
  const value = (u) =>
    u < 0.42
      ? lerp(50, 3, ease.inOutCubic(seg(u, 0.14, 0.34)))
      : lerp(3, 97, ease.inOutCubic(seg(u, 0.52, 0.66)));
  /** 屋里的第几秒：先冻上，再化开、冒汗。 */
  const inside = (u) =>
    u < 0.52 ? 5.2 + u * 0.95 : u < 0.6 ? 6.05 + (u - 0.52) * 3 : 6.42 + (u - 0.6) * 1.1;
  return {
    back: [room.el],
    front: [near.el],
    panel: [warm.el, bright.el, hue.el],
    draw(u) {
      put(warm, 16, 30, S);
      put(bright, 16, 30 + 102 * S, S, 0.5);
      put(hue, 16, 30 + 180 * S, S, 0.5);
      home ??= spotIn(warm, slider);
      const p = value(u),
        t = inside(u),
        v = { temperature: p },
        c = p / 50 - 1;
      knob.style.left = `${p.toFixed(2)}%`;
      number.value = `${Math.round((p - 50) * 2)}%`;
      const state = weather.act(t, v);
      weather.draw(t, state, room.k, near.k, v);
      const y = 30 + home[1] * S;
      const fill = c < 0 ? blend(LIME, "#dff3ff", -c * 1.3) : blend(LIME, "#ffe14d", c * 1.3),
        side = c < 0 ? blend("#121212", "#2a4fb8", -c) : blend("#121212", "#b3270e", c);
      return {
        bg: "#a7c9d8",
        floor: 0,
        big: {
          ...stamp(u),
          fill,
          side,
          x: HOME.x + (c < -0.5 ? noise(u * 40, 2) * 7 : 0),
          sy: (stamp(u).sy ?? 1) * (c > 0.4 ? 1 - 0.05 * c : 1),
        },
        ren: { ...state, x: state.x + RIGHT, h: 460 },
        suit: weather.suit(t, v),
        hand: {
          stops: [
            [0, 700, 1560],
            [0.12, 16 + home[0] * S, 1130 + y],
          ],
          follow:
            u > 0.12
              ? [16 + (home[0] + slider.offsetWidth * (p / 100 - 0.5)) * S, 1130 + y + 8]
              : undefined,
          hold: [[0.13, 0.7]],
          clicks: [],
        },
        tag: { x: 60, y: 176 },
      };
    },
  };
}

/* ================= 混音：“有”是一块音量表，推子一推就冲到红 ================= */
export async function sound() {
  const mixer = await piece("mixer"),
    S = 2.9;
  const TRACKS = ["配音", "音乐", "音效"].map((name, i) => ({
    cover: mixer.find(`[aria-label="${name} 电平"] [class*=meterCover]`),
    cap: mixer.find(`[aria-label="${name} 音量"] [class*=faderCap]`),
    slot: mixer.find(`[aria-label="${name} 音量"]`),
    value: mixer.find(`input[aria-label="${name} 音量数值"]`),
    light: mixer.find(`[aria-label="${name} 削波灯"]`),
    from: [0.42, 0.34, 0.38][i],
    to: [0.86, 0.9, 0.82][i],
    at: [0.08, 0.2, 0.32][i], // 推上去的时刻
  }));
  const masters = mixer.all('[aria-label^="主输出"][aria-label$="电平"] [class*=meterCover]');
  const room = sheet(
    `${wall("#ff8a00")}<path data-k="fan" fill="#ff9c26"/><path data-k="rings" fill="none" stroke="#fff"/>${ground(940, "#d96f00")}`,
  );
  // 灯格：16 列 18 行，只露出“有”字里面的
  const COLS = 16,
    ROWS = 18,
    W = 952 / COLS,
    H = 970 / ROWS;
  const lamps = document.createElementNS("http://www.w3.org/2000/svg", "g");
  lamps.innerHTML = `<clipPath id="all-word">${STROKES.map((d) => `<path d="${d}"/>`).join("")}</clipPath><g clip-path="url(#all-word)"><path data-k="off" fill="#3b2a12"/><path data-k="low" fill="${LIME}"/><path data-k="mid" fill="#ffd23f"/><path data-k="top" fill="#ff4a4a"/></g>`;
  const lamp = Object.fromEntries(
    [...lamps.querySelectorAll("[data-k]")].map((el) => [el.dataset.k, el]),
  );
  const cell = (i, j) =>
    `M${(4 + i * W + 5).toFixed(1)} ${(-104 + j * H + 5).toFixed(1)}h${(W - 10).toFixed(1)}v${(H - 10).toFixed(1)}h${(-W + 10).toFixed(1)}z`;
  let off = "";
  for (let i = 0; i < COLS; i++) for (let j = 0; j < ROWS; j++) off += cell(i, j);
  lamp.off.setAttribute("d", off);
  const push = (one, u) => spring(u - one.at + 0.03, { freq: 5.5, damping: 0.6 });
  /** 第 i 列的音量，0 到 1：推子每推上去一个就高一截，0.4 秒一下冲到顶，再跟着拍子跳。 */
  const level = (i, u) => {
    const busy =
      0.24 +
      0.16 * noise(u * 15 + i * 3.1, 5) +
      TRACKS.reduce((sum, one) => sum + 0.1 * push(one, u), 0);
    if (u < HIT) return clamp(busy, 0.05, 1);
    const v = u - HIT;
    return clamp(
      lerp(
        0.62 + 0.34 * noise(u * 13 + i * 2.3, 8),
        1.02,
        Math.exp(-v * 5) * (0.75 + 0.25 * Math.cos(v * 34 + i * 0.5)),
      ),
      0.1,
      1,
    );
  };
  const home = { x: 500, y: 688, h: 620 };
  return {
    back: [room.el],
    front: [],
    panel: [mixer.el],
    lamps, // main.js 把它贴在大字的面上
    draw(u) {
      put(mixer, (1080 - 337 * S) / 2, 0, S);
      let loudest = 0;
      TRACKS.forEach((one, i) => {
        const k = push(one, u),
          h = lerp(one.from, one.to, k),
          now = clamp(level(i * 5 + 1, u) * (0.45 + 0.55 * k)),
          db = h >= 2 / 3 ? (h - 2 / 3) * 72 : Math.log(h * 1.5) / 0.0312;
        loudest = Math.max(loudest, now);
        one.cover.style.height = `${((1 - now) * 100).toFixed(2)}%`;
        one.cap.style.bottom = `${(h * 100).toFixed(2)}%`;
        one.value.value = `${db < -0.04 ? "−" : db > 0.04 ? "+" : ""}${Math.abs(db).toFixed(1)}`;
        one.slot.toggleAttribute("data-hover", u > one.at - 0.08 && u < one.at + 0.1);
        one.light.toggleAttribute("data-on", now > 0.93);
      });
      masters.forEach(
        (cover, i) =>
          (cover.style.height = `${((1 - clamp(loudest * 0.97 - 0.04 * i)) * 100).toFixed(2)}%`),
      );
      const paint = { low: "", mid: "", top: "" };
      for (let i = 0; i < COLS; i++) {
        const n = Math.round(level(i, u) * ROWS);
        for (let j = 0; j < n; j++) paint[j < 10 ? "low" : j < 14 ? "mid" : "top"] += cell(i, j);
      }
      for (const key of ["low", "mid", "top"]) lamp[key].setAttribute("d", paint[key] || "M0 0");
      const v = u - HIT,
        boom = v > 0 ? Math.exp(-v * 9) : 0;
      set(room.k.fan, {
        d: rays(500, 680, 18, 2000),
        transform: `rotate(${(u * 40).toFixed(1)} 500 680)`,
      });
      set(room.k.rings, {
        d: v > 0 ? circle(500, 688, 300 + v * 1500) + circle(500, 688, 220 + v * 1100) : "M0 0",
        "stroke-width": Math.max(0, 40 * (1 - v / 0.4)),
        opacity: 0.7,
      });
      // 每推一下，它在上面被颠一下；最后一下弹得老高
      const kick = TRACKS.reduce(
          (sum, one) =>
            sum +
            (u > one.at
              ? 44 * Math.exp(-(u - one.at) * 9) * Math.abs(Math.sin((u - one.at) * 22))
              : 0),
          0,
        ),
        fly = v > 0 ? 4 * 90 * clamp(v / 0.36) * (1 - clamp(v / 0.36)) : 0,
        up = v > 0 ? fly : kick;
      const last = TRACKS.filter((one) => u >= one.at - 0.06).at(-1) ?? TRACKS[0];
      return {
        bg: "#ff8a00",
        floor: 0,
        split: 1010,
        big: {
          ...home,
          h: home.h * (1 + 0.1 * boom),
          sy: 1 + 0.05 * boom,
          fill: "#17110a",
          side: "#17110a",
          line: 50,
          depth: 30,
          point: false,
        },
        seat: { on: [742, 742], k: 1, up },
        ren: {
          h: 230,
          pose:
            up > 25
              ? mix(STAND, air(1, 1), clamp((up - 25) / 40))
              : mix(STAND, crouch(0.6), clamp(1 - up / 25) * (u > 0.1 ? 1 : 0)),
          look: [v > 0 ? 0 : -0.5, v > 0 ? 0.8 : 0.5],
          mood: v > 0 ? "wide" : u > 0.3 ? "happy" : "plain",
          shadow: 0,
        },
        hand: {
          byPiece: {
            p: mixer,
            x: (1080 - 337 * S) / 2,
            y: 1010,
            scale: S,
            el: last.slot,
            h: lerp(last.from, last.to, push(last, u)),
          },
          clicks: TRACKS.map((one) => one.at),
        },
        tag: { x: 60, y: 160 },
        quakes: TRACKS.map((one) => [one.at, 9]),
      };
    },
  };
}

/* ================= 字幕：刚才这轮问答已经写在字幕面板里，“有”一笔一笔亮 ================= */
export async function captions(asks) {
  const list = await piece("captions-panel"),
    S = 2.9,
    rows = Array.from({ length: 8 }, (_, i) => list.find(`[data-row="cap_${i}"]`));
  rows.forEach((row, i) => (row.querySelector("[class*=behind]").textContent = `${asks[i]}有。`));
  for (const el of [list.el, list.inner]) el.style.width = "373px"; // 面板拖窄一点，字就能放大
  const bed = box("width:1080px;height:1100px;background:#252525;overflow:hidden", list.el);
  const room = sheet(
      `${wall("#1a2170")}<path data-k="fan" fill="#232c8c"/><path data-k="stars" fill="#ffe9a8"/>${ground(1070, "#121858")}`,
    ),
    line = document.createElement("div");
  line.className = "line";
  line.innerHTML = [...`${asks[7]}有。`].map((c) => `<b>${c}</b>`).join("");
  const letters = [...line.children],
    ASKED = [...asks[7]].length;
  const home = { x: 480, y: 640, h: 590 };
  /** 每一笔亮起来的时刻；“人”落在哪一笔上。 */
  const LIT = [0, 0.05, 0.11, 0.17, 0.23, 0.28].map((d) => HIT + d);
  const HOPS = [
    [HIT - 0.12, [900, 742]],
    [HIT, [160, 742]],
    [LIT[1] + 0.05, [430, 852]],
    [LIT[4], [780, 742]],
    [0.9, [780, 742]],
  ];
  return {
    back: [room.el],
    front: [line],
    panel: [bed],
    draw(u) {
      // 八条字幕从头滚到最后一条
      const now = Math.min(7, Math.floor(ease.inOutQuad(seg(u, 0, 0.3)) * 7.99));
      put(
        list,
        0,
        10 -
          (rows[7].offsetTop + rows[7].offsetHeight - 250) * S * ease.inOutQuad(seg(u, 0.02, 0.32)),
        S,
      );
      rows.forEach((row, i) => {
        if (i === now) row.dataset.current = "true";
        else delete row.dataset.current;
      });
      set(room.k.fan, {
        d: rays(480, 640, 16, 2000),
        transform: `rotate(${(u * 26).toFixed(1)} 480 640)`,
      });
      set(room.k.stars, {
        d: Array.from({ length: 26 }, (_, i) =>
          circle(
            ((i * 397) % 1120) - 20,
            ((i * 173) % 880) + 20,
            4 + ((i * 7) % 5) * (0.6 + 0.4 * Math.sin(u * 12 + i)),
          ),
        ).join(""),
      });
      letters.forEach((b, i) => {
        const at = i < ASKED ? (i * 0.22) / ASKED : HIT,
          k = spring(u - at, { freq: 5, damping: 0.45 });
        b.style.color = u < at ? "#ffffff80" : i < ASKED ? "#fff" : "#ffd23f";
        b.style.opacity = i < ASKED || u >= at ? 1 : 0;
        b.style.transform = `translateY(${(u < at ? 0 : (1 - k) * -34).toFixed(1)}px) scale(${(u < at ? 1 : lerp(1.4, 1, k)).toFixed(3)})`;
      });
      let i = 0;
      while (i < HOPS.length - 2 && u >= HOPS[i + 1][0]) i++;
      const [a, from] = HOPS[i],
        [b, to] = HOPS[i + 1],
        k = seg(u, a, b),
        jump = i === 3 ? 0 : Math.sin(k * Math.PI);
      return {
        bg: "#1a2170",
        floor: 0,
        big: {
          ...home,
          h: home.h * (1 + (u > HIT ? 0.05 * Math.exp(-(u - HIT) * 9) : 0)),
          fill: "#38429c",
          side: "#0c1040",
          depth: 26,
        },
        strokes: (n) => ({
          fill: u >= LIT[n] ? blend("#ffffff", LIME, clamp((u - LIT[n]) / 0.12)) : "#38429c",
          dy: u >= LIT[n] ? -16 * Math.exp(-(u - LIT[n]) * 12) : 0,
        }),
        seat: {
          on: [lerp(from[0], to[0], smooth(k)), lerp(from[1], to[1], k)],
          k: 1,
          up: jump * 56,
        },
        ren: {
          h: 230,
          pose:
            jump > 0.05
              ? mix(STAND, air(1, i === 0 ? -1 : 1), clamp(jump * 1.4))
              : mix(
                  STAND,
                  crouch(0.7),
                  i === 3 ? 1 - spring(u - HOPS[3][0], { freq: 4, damping: 0.4 }) : 0.2,
                ),
          look: i === 0 ? [-0.6, 0.4] : i === 3 ? [0, 0] : [0.5, -0.8],
          mood: i === 3 ? "happy" : "plain",
          shadow: 0,
        },
        hand: { show: 0 },
        tag: undefined,
      };
    },
  };
}
