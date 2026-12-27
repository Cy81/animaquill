// 另外三间房：洗澡（马赛克）、绿幕和海滩（抠绿幕）、老电影（颗粒）。都在 fast.js 里用，写法和 rooms.js 一样。
import { clamp, ease, lerp, random, seg, spring } from "../../code/motion.js";
import { mix, proud, shape, STAND, walk, REN_TALL } from "../../code/ren.js";
import { onRen, pieces, spot } from "./actor.js";
import { blend, circle, ground, set, sheet, show, wall } from "./draw.js";
import { KEY_ON, MOSAIC_ON } from "./room-times.js";

/* ================= 挡一点：洗澡 ================= */
const TILE = 90,
  MOSAIC = { x: 500, y: 690, size: 46, cols: 7, rows: 5 };
const tone = (() => {
  const r = random(61);
  return Array.from({ length: 400 }, () => r());
})();
const inside = (points, x, y) => {
  let on = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[i],
      [bx, by] = points[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) on = !on;
  }
  return on;
};
export const bath = {
  bg: "#ffa3c4",
  back: () => {
    let some = "",
      lines = "";
    for (let j = -1; j < 13; j++)
      for (let i = -2; i < 14; i++)
        if (tone[(i + 2) * 14 + j + 1] > 0.8)
          some += `M${i * TILE} ${j * TILE}h${TILE}v${TILE}h${-TILE}z`;
    for (let i = -12; i < 25; i++) lines += `M${i * TILE} -200V1140`;
    for (let j = -2; j < 13; j++) lines += `M-1100 ${j * TILE}H2200`;
    return sheet(`${wall("#ffa3c4")}<path d="${some}" fill="#ff86b1"/><path d="${lines}" stroke="#ffd3e2" stroke-width="7"/>
      <path d="M1100 210H800q-60 0 -60 56v24" fill="none" stroke="#fff" stroke-width="26"/><path d="M660 330q0 -46 80 -46t80 46z" fill="#fff"/>
      <path data-k="water" stroke="#fff" stroke-width="7" stroke-linecap="round" fill="none"/>
      ${ground(1020, "#d9447d")}<ellipse cx="700" cy="1066" rx="330" ry="24" fill="#ffd3e2" opacity=".55"/>
      <g data-k="duck"><path d="M-74 0c-34 -66 10 -86 44 -72c-22 -70 74 -96 88 -26l32 10l-30 16c26 30 14 72 -24 72z" fill="#ffd21f"/><path d="M60 -98l36 12l-34 14z" fill="#ff7a1a"/><circle data-k="duckeye" cx="34" cy="-94" r="9" fill="#141414"/></g>`);
  },
  front: () => {
    let boxes = "";
    for (let j = 0; j < MOSAIC.rows; j++)
      for (let i = 0; i < MOSAIC.cols; i++)
        boxes += `<rect x="${MOSAIC.x + i * MOSAIC.size}" y="${MOSAIC.y + j * MOSAIC.size}" width="${MOSAIC.size + 0.6}" height="${MOSAIC.size + 0.6}"/>`;
    return sheet(
      `<g data-k="blush" fill="#ff3f7f"><ellipse data-k="b0" rx="24" ry="15"/><ellipse data-k="b1" rx="24" ry="15"/></g><g data-k="mosaic">${boxes}</g><path data-k="huff" fill="none" stroke="#ff3f7f" stroke-width="9" stroke-linecap="round"/>`,
    );
  },
  act(t) {
    const shy = spring(t - 10.7, { freq: 4, damping: 0.5 }),
      glance = seg(t, 10.58, 10.64),
      // 夹着腿，横着挪开一小步
      step = seg(t, 10.8, 10.88, ease.inOutQuad),
      hop = t > 10.8 ? Math.abs(Math.sin(((t - 10.8) / 0.08) * Math.PI)) : 0;
    const clamped = {
      ...STAND,
      hip: [10, 610],
      top: [-30, 880],
      fl: [-60, 0],
      fr: [70, 0],
      bl: 0.75,
      br: -0.75,
    };
    return {
      x: 660 + step * 62,
      y: 1040 - hop * 16,
      h: 480,
      pose: mix(STAND, clamped, clamp(shy, 0, 1.15)),
      rot: hop * 3,
      look: glance < 0.5 ? [0.2, 0.7] : t < 10.74 ? [0, -1] : t < 10.82 ? [0, 0] : [-0.9, -0.2],
      mood: glance < 0.5 ? "happy" : t < 10.74 ? "plain" : "wide",
      shadow: 0.35,
    };
  },
  suit: (t) => ({ fill: blend("#f7f7f7", "#ffc4d6", seg(t, 10.7, 10.8)) }),
  draw(t, state, b, f) {
    let water = "";
    for (let i = 0; i < 9; i++)
      for (let j = 0; j < 7; j++) {
        const far = (t * 1500 + j * 110 + tone[i * 9 + j] * 90) % 720,
          x = 676 + i * 16 + (i - 4) * far * 0.07;
        water += `M${x.toFixed(1)} ${(340 + far).toFixed(1)}l${((i - 4) * 2.6).toFixed(1)} 38`;
      }
    set(b.water, { d: water, opacity: 0.8 });
    set(b.duck, {
      transform: `translate(215 ${(1062 - 10 * Math.abs(Math.sin(t * 7.85))).toFixed(1)}) scale(${t > 10.7 ? 1.55 : 1.45})`,
    });
    set(b.duckeye, { r: t > 10.74 ? 14 : 9 });
    // 马赛克：每一格取它下面那一点的颜色。它走开了，马赛克还在原地
    const on = t >= MOSAIC_ON;
    show(f.mosaic, on);
    if (on) {
      const s = shape(state.pose),
        k = state.h / REN_TALL;
      [...f.mosaic.children].forEach((box, n) => {
        const i = n % MOSAIC.cols,
          j = Math.floor(n / MOSAIC.cols);
        let hit = 0;
        for (const [dx, dy] of [
          [0.25, 0.25],
          [0.75, 0.25],
          [0.5, 0.5],
          [0.25, 0.75],
          [0.75, 0.75],
        ]) {
          const x = (MOSAIC.x + (i + dx) * MOSAIC.size - state.x) / k,
            y = (state.y - MOSAIC.y - (j + dy) * MOSAIC.size) / k;
          if (inside(s.pie, x, y) || inside(s.na, x, y)) hit += 0.2;
        }
        const wall1 = blend("#ff7fae", "#ffc9dc", tone[n * 3]),
          skin = blend("#f4ccd9", "#ffffff", tone[n * 5 + 1]);
        set(box, { fill: blend(wall1, skin, hit) });
      });
      const pop = spring(t - MOSAIC_ON, { freq: 5.5, damping: 0.45 }),
        [cx, cy] = [MOSAIC.x + 3.5 * MOSAIC.size, MOSAIC.y + 2.5 * MOSAIC.size];
      set(f.mosaic, {
        transform: `translate(${cx} ${cy}) scale(${lerp(1.5, 1, clamp(pop, 0, 1.3)).toFixed(4)}) translate(${-cx} ${-cy})`,
      });
    }
    const red = seg(t, 10.7, 10.8);
    show(f.blush, red > 0);
    [-1, 1].forEach((side, i) => {
      const [x, y] = spot(state, [
        state.pose.top[0] + side * 56 + state.look[0] * 14,
        state.pose.top[1] - 165,
      ]);
      set(f[`b${i}`], { cx: x, cy: y, opacity: red });
    });
    const [hx, hy] = spot(state, [state.pose.top[0], state.pose.top[1]]),
      g = seg(t, 10.74, 10.84, ease.outCubic);
    show(f.huff, t > 10.74);
    set(f.huff, {
      d: [-0.7, 0, 0.7]
        .map(
          (a) =>
            `M${hx + Math.sin(a) * (40 + 20 * g)} ${hy - Math.cos(a) * (24 + 20 * g)}l${Math.sin(a) * 44 * g} ${-Math.cos(a) * 44 * g}`,
        )
        .join(""),
    });
  },
};

/* ================= 抠掉绿的 ================= */
const GREEN = "#00b140";
export const greenRoom = {
  bg: GREEN,
  back: () =>
    sheet(`<g>${wall("#35c6f4")}<circle cx="905" cy="640" r="96" fill="#fff3b0"/><circle cx="905" cy="640" r="150" fill="#fff3b0" opacity=".35"/>
      <path d="M-1100 720H2200V880H-1100Z" fill="#0f8fd8"/><path data-k="sea" fill="none" stroke="#8be0ff" stroke-width="9" stroke-linecap="round"/><path d="M620 720l70 -92v92zM700 720v-120l60 120zM600 728h180l-26 30H628z" fill="#fff"/>
      <path d="M-1100 846C-200 820 100 868 420 846S900 826 1180 852L2200 846V1300H-1100Z" fill="#fff"/><path d="M-1100 868C-200 842 100 890 420 868S900 848 1180 874L2200 868V1300H-1100Z" fill="#ffd98a"/>
      <path d="M90 1010h70M250 1090h110M820 1080h90M940 960h60M480 930h50" stroke="#e8b85a" stroke-width="9" stroke-linecap="round"/>
      <g transform="translate(150 960) rotate(-9)"><rect x="-8" y="-280" width="16" height="290" fill="#fff"/><path d="M-190 -230C-170 -350 170 -350 190 -230Z" fill="#ff4b33"/><path d="M-100 -230C-90 -318 -40 -318 0 -318C-30 -300 -40 -260 -40 -230ZM40 -230C40 -260 30 -300 0 -318C40 -318 90 -318 100 -230Z" fill="#fff"/></g>
      <path data-k="shadow" fill="#a86a1c" opacity=".55"/></g>
      <g data-k="stage">${wall(GREEN)}<path d="M150 -100C140 300 170 700 150 1010M330 -100C345 300 320 700 335 1010M560 -100C550 300 575 700 560 1010M800 -100C812 300 785 700 802 1010M960 -100C950 300 975 700 958 1010" stroke="#00a43b" stroke-width="16" fill="none"/>
      <path d="M-1100 1010C0 1000 0 1000 540 1004S1100 1010 2200 1006V1300H-1100Z" fill="#00a83c"/><ellipse cx="640" cy="1002" rx="260" ry="16" fill="#00852f"/></g>
      <path data-k="feet"/><path data-k="head"/>`),
  front: () =>
    sheet(`<g data-k="kit"><g fill="#111"><path d="M-40 -20H1120V60H-40z"/><path d="M936 60h20v80h-20zM850 140h190l24 120H826z"/></g><path d="M840 262h210v16H840z" fill="#fff6d0"/><path d="M826 278h238l190 900H640z" fill="#fff" opacity=".12"/></g>
      <g data-k="cloth" stroke-linejoin="round"><path data-k="cape" fill="${GREEN}" stroke="#007c2c" stroke-width="13"/><path data-k="folds" fill="none" stroke="#008a31" stroke-width="13" stroke-linecap="round"/></g>
      <g data-k="crab" fill="#ff4b33" transform="translate(900 1070) scale(1.25)"><path d="M-46 0C-70 -44 70 -44 46 0C30 20 -30 20 -46 0Z"/><path stroke="#ff4b33" stroke-width="9" stroke-linecap="round" fill="none" d="M-40 6l-30 20M-44 -8l-38 12M-40 -20q-40 -10 -36 -34M40 6l30 20M44 -8l38 12M40 -20q40 -10 36 -34"/><path d="M-16 -30v-34M16 -30v-34" stroke="#ff4b33" stroke-width="8"/><g fill="#fff"><circle cx="-16" cy="-70" r="15"/><circle cx="16" cy="-70" r="15"/></g><g fill="#141414"><circle cx="-21.133" cy="-70" r="7"/><circle cx="10.867" cy="-70" r="7"/></g></g>
      <path data-k="flash" fill="none" stroke="#7dff9f" stroke-width="16"/>`),
  /** 脚踩在哪里、什么姿势。抠掉以后只剩脚和脑袋，脚尖着急地点两下。 */
  feet(t) {
    const tap = t > 12.12 ? Math.max(0, Math.sin((t - 12.12) * 52)) : 0;
    return {
      x: 640,
      y: 1000,
      h: 440,
      pose: { ...STAND, fl: [-230, 0], fr: [230, tap * 90], flatr: tap ? 0 : 1 },
    };
  },
  act(t) {
    const f = this.feet(t);
    if (t < KEY_ON) {
      // 披着绿布显摆：左右转一转，抖一下布
      const strut = Math.sin((t - 11.2) * 7.85);
      return {
        ...f,
        pose: {
          ...proud(strut > 0 ? 1 : -1),
          hip: [-30 * strut, 676],
          top: [-10 * strut, 965],
          fl: [-250, 0],
          fr: [250, 0],
        },
        rot: strut * 2.5,
        look: [strut * 0.9, -0.6],
        mood: "happy",
        shadow: 0,
      };
    }
    // 发现身子没了，脑袋吓得蹦起来
    const jump = t > 12.3 ? Math.exp((12.3 - t) * 9) : 0;
    return {
      ...f,
      y: f.y - 46 * jump,
      look: t < 12.1 ? [0.4, 0.2] : t < 12.3 ? [0, -1] : [0, 0],
      blink: t > 12.04 && t < 12.1 ? 1 : 0,
      mood: t < 12.1 ? "happy" : "wide",
      shadow: 0,
    };
  },
  suit: (t) => ({ hide: t >= KEY_ON }),
  draw(t, state, b, f) {
    const on = t >= KEY_ON,
      left = 1 - seg(t, KEY_ON, KEY_ON + 0.1);
    show(b.stage, left > 0.01);
    set(b.stage, { opacity: left });
    for (const each of [f.kit, f.cloth]) show(each, !on);
    show(b.head, on);
    show(b.feet, on);
    show(f.crab, on);
    if (!on) {
      const p = pieces(state.pose),
        [l, r] = p.neck,
        [a, , , d] = p.ankles,
        sway = Math.sin((t - 11.2) * 7.85 - 0.8) * 34;
      let hem = "";
      const x0 = a[0] - 50,
        x1 = d[0] + 50,
        n = 5;
      for (let i = 0; i < n; i++)
        hem += `Q${(lerp(x0, x1, (i + 0.5) / n) + sway).toFixed(1)} ${(60 + (i % 2) * 34).toFixed(1)} ${(lerp(x0, x1, (i + 1) / n) + sway * 0.8).toFixed(1)} 128`;
      const cape = `M${l[0] - 34} ${l[1] + 16}Q${l[0] - 150} 480 ${x0 + sway * 0.8} 128${hem}Q${r[0] + 150} 480 ${r[0] + 34} ${r[1] + 16}Q${(l[0] + r[0]) / 2} ${l[1] - 34} ${l[0] - 34} ${l[1] + 16}Z`;
      set(f.cloth, { transform: onRen(state) });
      set(f.cape, { d: cape });
      set(f.folds, {
        d: [-0.62, -0.25, 0.14, 0.55]
          .map(
            (u) =>
              `M${(l[0] + r[0]) / 2 + u * 90} ${l[1] - 90}Q${u * 260 + sway * 0.4} 420 ${u * 420 + sway} 190`,
          )
          .join(""),
      });
      return;
    }
    const feet = this.feet(t),
      p = pieces(feet.pose),
      q = pieces(state.pose),
      k = feet.h / REN_TALL;
    set(b.feet, { d: p.feet, transform: onRen(feet), fill: "#f7f7f7" });
    set(b.head, { d: q.head, transform: onRen(state), fill: "#f7f7f7" });
    // 影子还是整个人
    set(b.shadow, {
      d: p.whole,
      transform: `matrix(${k} 0 ${-0.42 * k} ${0.24 * k} ${feet.x} ${feet.y + 2})`,
    });
    let sea = "";
    for (let i = 0; i < 9; i++)
      sea += `M${((i * 151 + t * 60) % 1200) - 60} ${748 + (i % 3) * 30}q24 -14 48 0t48 0`;
    set(b.sea, { d: sea });
    const g = seg(t, KEY_ON, KEY_ON + 0.2);
    show(f.flash, g < 1);
    set(f.flash, { d: circle(state.x, 780, 200 + g * 700), opacity: 1 - g });
  },
};

/* ================= 旧一点：老电影 ================= */
const street = (() => {
  // 一条街，1200 宽，铺两遍
  const colors = ["#e8503a", "#2f7bd6", "#f0b32e", "#3aa676", "#8b5bd0"];
  let out = "";
  for (let n = 0; n < 5; n++) {
    const x = n * 240,
      h = [330, 420, 300, 460, 370][n],
      y = 940 - h;
    out += `<rect x="${x}" y="${y}" width="232" height="${h}" fill="${colors[n]}"/><path d="M${x - 8} ${y}h248l-22 -44H${x + 14}z" fill="#33303a"/>`;
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < Math.floor(h / 120) - 1; j++)
        out += `<rect x="${x + 26 + i * 66}" y="${y + 34 + j * 104}" width="44" height="64" fill="#fbf3d8"/>`;
    out += `<rect x="${x + 88}" y="836" width="60" height="104" fill="#33303a"/>`;
  }
  return (
    out +
    [200, 800]
      .map(
        (x) =>
          `<path d="M${x} 1000V600h10V1000zM${x - 26} 600l10 -60h42l10 60z" fill="#1d1a22"/><circle cx="${x + 5}" cy="572" r="16" fill="#fff3b0"/>`,
      )
      .join("")
  );
})();
const FILM = 12; // 一秒几格
const still = (t) => Math.floor(t * FILM + 1e-6) / FILM;
const PACE = 1.72; // 一秒走几圈（一圈两步）
export const film = {
  bg: "#8fd0ea",
  back: () =>
    sheet(
      `${wall("#8fd0ea")}<g data-k="street"><g>${street}</g><g transform="translate(1200 0)">${street}</g><g transform="translate(-1200 0)">${street}</g></g>${ground(940, "#b9b2a6")}<path d="M-1100 940H2200" stroke="#8d867a" stroke-width="10"/><path data-k="slabs" stroke="#9c9588" stroke-width="7" fill="none"/>`,
    ),
  front: () =>
    sheet(`<g data-k="peel"><path d="M0 -14C-20 -20 -58 -8 -66 14C-40 6 -20 4 -8 6C-14 20 -8 34 4 44C6 26 12 12 18 6C34 8 52 16 62 30C60 6 36 -16 14 -16L10 -40L0 -40Z" fill="#ffd21f" stroke="#7a5a10" stroke-width="6" stroke-linejoin="round"/></g>
      <g data-k="hat"><path d="M-78 0C-84 -96 84 -96 78 0Z" fill="#1d1a22"/><path d="M-78 -8h156v-20H-78z" fill="#7a2b22"/><path d="M-136 2C-110 22 110 22 136 2C120 -14 -120 -14 -136 2Z" fill="#1d1a22"/></g>
      <path data-k="scratch" stroke="#fff6df" fill="none"/><path data-k="specks" fill="#120d08"/>`),
  /** 街往后退了多远。 */
  scroll: (q) => PACE * ((430 * (480 / REN_TALL)) / 0.56) * (q - 13.6),
  act(t) {
    const q = still(t),
      phase = (q - 13.6) * PACE;
    return {
      x: 640,
      y: 1036,
      h: 480,
      pose: walk(phase, 1, { lift: 110, lean: -14 }),
      rot: Math.sin(phase * 6.283) * 5,
      pivot: 0,
      look: [0.8, q > 14.2 ? 0.3 : 0.5],
      mood: "happy",
      shadow: 0.5,
    };
  },
  suit: () => ({}),
  draw(t, state, b, f) {
    const q = still(t),
      far = this.scroll(q);
    set(b.street, { transform: `translate(${(-(far * 0.55) % 1200).toFixed(1)} 0)` });
    let slabs = "";
    for (let i = -1; i < 9; i++) slabs += `M${(i * 170 - (far % 170) + 60).toFixed(1)} 940l-90 200`;
    set(b.slabs, { d: slabs });
    // 前面路上有块香蕉皮，越来越近
    const peel = 830 + this.scroll(14.4) - far;
    set(f.peel, { transform: `translate(${peel.toFixed(1)} 1016) scale(1.2)` });
    // 帽子跟着脑袋歪
    const p = shape(state.pose),
      [hx, hy] = spot(state, p.head.top),
      tilt = state.rot + (Math.atan2(p.head.up[0], p.head.up[1]) * 180) / Math.PI;
    set(f.hat, {
      transform: `translate(${hx.toFixed(1)} ${(hy + 10).toFixed(1)}) rotate(${tilt.toFixed(1)}) scale(.86)`,
    });
    // 划痕和灰：每一格换一批
    const r = random(Math.floor(q * FILM) * 7 + 3),
      lines = 2 + Math.floor(r() * 3);
    let scratch = "",
      specks = "";
    for (let i = 0; i < lines; i++) {
      const x = r() * 1080;
      scratch += `M${x.toFixed(0)} -50q${((r() - 0.5) * 14).toFixed(1)} 600 0 1300`;
    }
    for (let i = 0; i < 7; i++) specks += circle(r() * 1080, r() * 1130, 2 + r() * 7);
    const hx0 = r() * 1000,
      hy0 = r() * 900;
    set(f.scratch, {
      d: scratch + `M${hx0.toFixed(0)} ${hy0.toFixed(0)}q40 -50 70 -10t60 40`,
      "stroke-width": 3.5,
      opacity: 0.6,
    });
    set(f.specks, { d: specks, opacity: 0.75 });
  },
};
