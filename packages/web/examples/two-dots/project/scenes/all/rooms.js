// 四间房：亮一点（黑屋子里的一盏灯）、冷一点暖一点（同一座山）、糊一点（查视力）、方一点（老游戏）。调色那一问用山（eight2.js），另外三间在 fast.js 里。
// 每一层：back 是“人”身后的布景，front 是身前的；act(t) 是它怎么站，suit(t) 是它什么颜色，draw 每一帧改布景。t 是房里的秒，见 room-times.js。
import { clamp, ease, lerp, random, seg, smooth, spring } from "../../code/motion.js";
import { mix, path, proud, shape, STAND } from "../../code/ren.js";
import { onRen, spot } from "./actor.js";
import { blend, circle, ground, heat, rays, set, sheet, show, wall } from "./draw.js";
import { FROZEN } from "./room-times.js";

const letter = (() => {
  const s = shape({ ...STAND, glyph: 1 });
  return path(s.pie) + path(s.na);
})();

/* ================= 亮一点 ================= */
export const lamp = {
  bg: "#0b0b14",
  back: () =>
    sheet(`${wall("#0b0b14", 'data-k="wall"')}
      <circle data-k="r3" cx="690" cy="640" r="900"/><circle data-k="r2" cx="690" cy="640" r="620"/><circle data-k="r1" cx="690" cy="640" r="390"/>
      <g data-k="things"><g data-k="frame"><rect x="120" y="640" width="190" height="230" rx="6"/><rect x="142" y="662" width="146" height="186" fill="#0b0b14" opacity=".35"/><path d="${letter}" transform="translate(215 812) scale(.12 -.12)" fill="#0b0b14" opacity=".45"/></g>
      <path data-k="plant" d="M930 1030l14 -96h84l14 96zM986 934C960 860 900 846 872 790c60 6 100 40 114 96c4 -76 40 -120 92 -146c0 80 -36 130 -84 194z"/></g>
      ${ground(1004, "#08080f", 'data-k="floor"')}<ellipse data-k="pool" cx="690" cy="1046" rx="430" ry="46"/><path data-k="long" d="M944 1030h84l330 100h-190z" fill="#000" opacity="0"/>`),
  front: () =>
    sheet(
      `<g data-k="moth" fill="#3b2410"><path data-k="wings" fill="#7a4a1c" d="M0 -6C-14 -34 -40 -30 -38 -8C-37 8 -18 12 0 6C18 12 37 8 38 -8C40 -30 14 -34 0 -6Z"/><ellipse rx="7" ry="13"/></g>`,
    ),
  act(t) {
    // 先吓得跳在半空，落下来，再得意地一叉腰
    const scare = 1 - seg(t, 4.1, 4.2, ease.inCubic),
      pride = spring(t - 4.3, { freq: 3, damping: 0.5 }),
      pose = mix(
        mix(
          STAND,
          {
            ...STAND,
            hip: [0, 700],
            top: [0, 990],
            fl: [-210, 60],
            fr: [210, 60],
            flatl: 0,
            flatr: 0,
          },
          scare,
        ),
        { ...proud(1), top: [-90, 975] },
        clamp(pride, 0, 1.15),
      );
    return {
      x: 690,
      y: 1030 - scare * 90,
      h: 490,
      pose,
      look: t < 4.24 ? [Math.sin((t - 3.86) * 22) * 0.7, -1] : [-0.6, 0.8],
      mood: t < 4.24 ? "wide" : "happy",
      shadow: 0.6,
    };
  },
  suit(t, v) {
    const k = clamp(v.glow / 60);
    return {
      fill: blend("#1c1c2a", "#ffffff", k),
      eye: k > 0.4 ? "#3a1c00" : "#ffffff",
      layers: [
        { fill: "#ffb545", stroke: "#ffb545", width: 130 * k, blur: 70 * k, alpha: 0.75 * k },
        { fill: "#ffe39a", stroke: "#ffe39a", width: 60 * k, blur: 24 * k, alpha: 0.95 * k },
      ],
    };
  },
  draw(t, state, b, f, v) {
    // 光是三圈平涂的圆，一圈一圈撑开
    const k = v.glow / 100,
      wide = (delay) =>
        spring((v.glow > 0 ? t - 3.84 : 0) - delay, { freq: 2.6, damping: 0.55 }) * clamp(k * 1.6),
      beat = 1 + 0.02 * Math.sin(t * 15.7);
    set(b.r1, { r: 390 * wide(0) * beat, fill: "#ffc24d" });
    set(b.r2, { r: 620 * wide(0.05) * beat, fill: "#d9772b" });
    set(b.r3, { r: 900 * wide(0.1), fill: "#6b2f36" });
    set(b.wall, { fill: blend("#0b0b14", "#2c1530", k) });
    set(b.things, { fill: blend("#12121e", "#3f1a2b", k) });
    set(b.floor, { fill: blend("#08080f", "#4a1f26", k) });
    set(b.pool, { fill: "#ffc24d", opacity: k * 0.85, rx: 430 * wide(0) });
    set(b.long, { opacity: 0.35 * k });
    // 一只飞蛾扑过来
    const head = spot(state, [0, 860]),
      u = t - 4.28,
      come = ease.outCubic(clamp(u / 0.32)),
      a = t * 9,
      far = lerp(620, 120, come),
      x = head[0] + Math.cos(a) * far * 0.95 + 40,
      y = head[1] + Math.sin(a * 1.3) * far * 0.36 - 60 * come + (1 - come) * 100;
    show(f.moth, u > 0);
    set(f.moth, {
      transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(Math.sin(a) * 30).toFixed(1)}) scale(1.5)`,
    });
    set(f.wings, {
      transform: `scale(${(0.35 + 0.65 * Math.abs(Math.sin(t * 60))).toFixed(3)} 1)`,
    });
  },
};

/* ================= 冷一点，暖一点 ================= */
const PAINT = {
  sky: ["#27408f", "#a7c9d8", "#ff9d1c"],
  sky2: ["#3a5bb5", "#c6dde0", "#ffb83d"],
  sun: ["#b9ccf5", "#f4f1df", "#fff3b0"],
  far: ["#6f92dd", "#8bb59a", "#f2622a"],
  near: ["#9dbdf2", "#7aa57c", "#dd3f1d"],
  land: ["#e9f3ff", "#cfd9ac", "#ffcf5c"],
  tree: ["#1b2f6e", "#2f5d46", "#7d1f12"],
  ren: ["#d5e8ff", "#f7f7f7", "#fff0cf"],
};
const snow = (() => {
  const r = random(44);
  return [
    [70, 5, 420],
    [50, 9, 700],
    [26, 17, 1100],
  ].map(([n, size, fast]) => ({
    fast,
    list: Array.from({ length: n }, () => [r() * 1500, r() * 1250, size * (0.6 + r() * 0.7)]),
  }));
})();
const HUDDLE = {
  ...STAND,
  hip: [0, 560],
  top: [10, 830],
  fl: [-95, 0],
  fr: [95, 0],
  bl: -0.75,
  br: 0.75,
};
const DROOP = {
  ...STAND,
  hip: [-10, 420],
  top: [70, 670],
  fl: [-430, 0],
  fr: [400, 0],
  bl: 0.7,
  br: -0.7,
  fat: 1.14,
};
const pine = (x, y, s) =>
  `M${x - 90 * s} ${y}L${x} ${y - 190 * s}L${x + 90 * s} ${y}ZM${x - 72 * s} ${y - 90 * s}L${x} ${y - 260 * s}L${x + 72 * s} ${y - 90 * s}ZM${x - 12 * s} ${y}h${24 * s}v${40 * s}h${-24 * s}z`;
export const weather = {
  bg: "#a7c9d8",
  back: () =>
    sheet(`${wall("#a7c9d8", 'data-k="sky"')}<path data-k="beams" d="${rays(850, 330, 18, 1900)}"/><circle data-k="halo" cx="850" cy="330" r="200"/><circle data-k="sun" cx="850" cy="330" r="110"/>
      <path data-k="far" d="M-1100 1130V800L-60 830L170 640L330 770L520 600L760 800L960 660L1180 820L2200 800V1130Z"/>
      <path data-k="near" d="M-1100 1130V930C-200 860 0 850 200 890S560 960 760 900S1000 850 1200 880L2200 930V1130Z"/>
      <path data-k="tree" d="${pine(140, 985, 1.15)}${pine(290, 970, 0.8)}${pine(1010, 965, 1)}"/>
      <path data-k="caps" fill="#fff" d="M140 686l-44 70q22 -14 40 4q20 -18 50 -4zM290 762l-30 48q16 -8 28 4q14 -12 32 -4zM1010 705l-38 62q18 -12 34 4q18 -16 44 -4z"/>
      <path data-k="land" d="M-1100 990C-200 980 100 1000 400 994S900 980 1200 992H2200V1300H-1100Z"/><path data-k="drift" fill="#fff"/><path data-k="flakes0" fill="#c9dcff"/>`),
  front: () =>
    sheet(`<path data-k="puddle" fill="#8fd6ff"/><g data-k="ice"><path data-k="block" fill="#bfe4ff" opacity=".62"/><path data-k="edge" fill="none" stroke="#fff" stroke-width="9" stroke-linejoin="round"/><path data-k="glint" fill="#fff" opacity=".75"/></g>
      <g data-k="cap" fill="#fff"><path d="M-96 940C-104 1000 -60 1030 -10 1024C60 1040 104 1000 94 938C70 952 60 922 34 940C10 922 -20 950 -46 932C-66 948 -80 934 -96 940Z"/></g><path data-k="sweat" fill="#35b7ff"/>
      <path data-k="flakes1" fill="#fff"/><path data-k="flakes2" fill="#fff"/><path data-k="waves" fill="none" stroke="#fff3b0" stroke-width="9" stroke-linecap="round"/>`),
  frozen: (t) => t > FROZEN && t < 6.22,
  act(t, v) {
    const c = v.temperature / 50 - 1,
      cold = clamp(-c),
      stiff = this.frozen(t),
      shake = stiff ? 0 : cold * Math.sin(t * 95) * 9;
    const cosy = smooth(cold * 1.3),
      droop = seg(t, 6.42, 6.75, ease.inOutCubic),
      pop = spring(t - 6.22, { freq: 3.4, damping: 0.36 });
    let pose = mix(STAND, HUDDLE, cosy);
    if (t > 6.22) pose = mix(mix(HUDDLE, STAND, clamp(pop, 0, 1.2)), DROOP, droop);
    return {
      x: 660 + shake,
      y: 1036,
      h: 480,
      pose,
      rot: shake * 0.14,
      pivot: 0,
      look: stiff
        ? [Math.sin((t - FROZEN) * 21), 0]
        : t < 5.3
          ? [-0.2, 0.5]
          : t < 6.2
            ? [0, 0]
            : t < 6.5
              ? [0.7, 0.8]
              : [-0.1, -0.5],
      mood: stiff ? "wide" : t < 6.22 ? "sad" : t < 6.46 ? "happy" : "sad",
      blink: t > 6.5 ? 0.35 : 0,
      shadow: 0.3,
    };
  },
  suit(t, v) {
    const c = v.temperature / 50 - 1;
    return { fill: heat(PAINT.ren, c), eye: "#141414" };
  },
  draw(t, state, b, f, v) {
    const c = v.temperature / 50 - 1,
      cold = clamp(-c),
      hot = clamp(c);
    for (const [key, name] of [
      ["sky", "sky"],
      ["far", "far"],
      ["near", "near"],
      ["land", "land"],
      ["tree", "tree"],
      ["sun", "sun"],
    ])
      set(b[key], { fill: heat(PAINT[name], c) });
    set(b.beams, {
      fill: heat(PAINT.sky2, c),
      opacity: 0.25 + 0.75 * hot,
      transform: `rotate(${(t * 9).toFixed(2)} 850 330)`,
    });
    const swell = lerp(1, 1.75, hot) * (1 + 0.03 * Math.sin(t * 15.7) * hot);
    set(b.sun, { r: 112 * swell });
    set(b.halo, { r: 165 * swell, fill: heat(PAINT.sun, c), opacity: 0.35 });
    set(b.caps, { opacity: clamp(cold * 1.4) });
    set(b.drift, {
      d: `M-1100 1300V${1040 - 26 * cold}C-100 ${1030 - 90 * cold} 120 ${1050 - 60 * cold} 330 ${1046 - 22 * cold}S560 ${1060 - 10 * cold} 720 ${1056 - 14 * cold}S900 ${1040 - 100 * cold} 1200 ${1036 - 60 * cold}H2200V1300Z`,
      opacity: clamp(cold * 2),
    });
    snow.forEach(({ fast, list }, i) => {
      const node = i ? f[`flakes${i}`] : b.flakes0;
      show(node, cold > 0.02);
      if (cold <= 0.02) return;
      const far = (t - 4) * fast;
      set(node, {
        d: list
          .map(([x, y, r]) =>
            circle(
              ((((x - far * 0.85) % 1400) + 1400) % 1400) - 140,
              ((y + far * 0.8) % 1240) - 60,
              r * Math.min(1, cold * 1.6),
            ),
          )
          .join(""),
      });
    });
    // 头顶的积雪
    const pile = clamp((t - 5.15) / 0.35) * (1 - seg(t, 6.05, 6.25));
    show(f.cap, pile > 0.01);
    set(f.cap, {
      transform: `${onRen(state)} translate(${state.pose.top[0]} ${state.pose.top[1] - 940}) translate(0 930) scale(1 ${pile.toFixed(3)}) translate(0 -930)`,
    });
    // 冻成一块冰；往暖里一拖就从上往下化
    const on = spring(t - FROZEN, { freq: 6, damping: 0.45 }),
      gone = seg(t, 6.0, 6.32, ease.inQuad);
    show(f.ice, t > FROZEN && gone < 1);
    if (t > FROZEN && gone < 1) {
      const x = 660,
        w = 215 * lerp(1.25, 1, clamp(on, 0, 1.2)) * (1 + 0.25 * gone),
        h = 560 * (1 - gone) * lerp(1.1, 1, clamp(on, 0, 1.3)),
        y = 1052,
        top = y - h,
        m = 46 * (1 - gone * 0.6),
        dip = gone * 40 * Math.min(1, h / 200);
      set(f.block, {
        d: `M${x - w} ${y}V${top + m}L${x - w + m} ${top}Q${x} ${top + dip} ${x + w - m * 1.6} ${top}L${x + w} ${top + m * 1.5}V${y}Z`,
      });
      set(f.edge, {
        d: `M${x - w} ${y}V${top + m}L${x - w + m} ${top}Q${x} ${top + dip} ${x + w - m * 1.6} ${top}L${x + w} ${top + m * 1.5}V${y}M${x - w + m} ${top}l${m * 0.7} ${m}V${y}M${x + w - m * 1.6} ${top}l${-m * 0.2} ${m * 1.3}l${m * 1.8} ${m * 0.2}`,
      });
      set(f.glint, {
        d:
          h > 160
            ? `M${x - w + 90} ${top + 90}l46 -20v${h * 0.4}l-46 20zM${x - w + 152} ${top + 62}l18 -8v${h * 0.36}l-18 8z`
            : "M0 0",
      });
    }
    // 冰化成的一摊水
    const water = seg(t, 6.05, 6.35, ease.outCubic) * (1 - seg(t, 6.5, 6.75));
    show(f.puddle, water > 0.01);
    set(f.puddle, {
      d: `M${660 - 330 * water} 1056a${330 * water} ${24 * water} 0 1 0 ${660 * water} 0a${330 * water} ${24 * water} 0 1 0 ${-660 * water} 0Z`,
    });
    // 汗：一颗一颗从额头滚下来、甩出去
    let drops = "";
    if (t > 6.4) {
      const head = spot(state, [state.pose.top[0], state.pose.top[1] - 20]);
      for (let i = 0; i < 4; i++) {
        const u = t - 6.4 - i * 0.075;
        if (u < 0) continue;
        const side = i % 2 ? 1 : -1,
          x = head[0] + side * (48 + u * (210 + ((i * 53) % 130))),
          y = head[1] + 10 - 210 * u + 1150 * u * u,
          r = 15 * (1 - u * 0.9);
        drops += `M${x.toFixed(1)} ${(y - r * 1.9).toFixed(1)}q${r} ${r * 1.3} ${r} ${r * 2}a${r} ${r} 0 1 1 ${-2 * r} 0q0 ${-r * 0.7} ${r} ${-r * 2}Z`;
      }
    }
    set(f.sweat, { d: drops || "M0 0" });
    // 热浪
    show(f.waves, hot > 0.3);
    let waves = "";
    for (let i = 0; i < 4; i++) {
      const y = 930 - ((t * 260 + i * 120) % 480),
        x = [230, 420, 930, 560][i];
      waves += `M${x} ${y}q18 -22 0 -44t0 -44t0 -44`;
    }
    set(f.waves, { d: waves, opacity: 0.55 * smooth((hot - 0.3) / 0.5) });
  },
};

/* ================= 糊一点：查视力 ================= */
const chart = (() => {
  // 视力表上全是“人”，朝四个方向，越往下越小
  const rows = [
    [250, 118, [0]],
    [398, 84, [90, 270]],
    [512, 62, [180, 0, 90]],
    [604, 46, [270, 180, 0, 90]],
    [676, 33, [0, 90, 180, 270, 0]],
    [732, 23, [90, 0, 270, 180, 90, 0]],
  ];
  return rows
    .map(([y, size, turns]) =>
      turns
        .map((turn, i) => {
          const x = 868 + (i - (turns.length - 1) / 2) * size * 1.42;
          return `<path d="${letter}" transform="translate(${x.toFixed(1)} ${y}) rotate(${turn}) scale(${(size / 949).toFixed(4)} ${(-size / 949).toFixed(4)}) translate(0 -474)"/>`;
        })
        .join(""),
    )
    .join("");
})();
export const clinic = {
  bg: "#00a870",
  back: () =>
    sheet(`${wall("#00a870")}<path d="M-1100 700H2200V1200H-1100Z" fill="#009463"/><path d="M-1100 694H2200" stroke="#f3efe6" stroke-width="12"/>
      <g><rect x="700" y="170" width="350" height="640" rx="14" fill="#006f4a" transform="translate(16 20)"/><rect x="694" y="164" width="350" height="640" rx="14" fill="#f3efe6"/><g fill="#141414">${chart}</g><path d="M722 442H1016M722 556H1016M722 644H1016M722 706H1016" stroke="#ff4b33" stroke-width="4"/></g>
      ${ground(1004, "#007a52")}<path d="M150 1004h420l40 80H100z" fill="#ffc400"/><path d="M176 1022h370M160 1046h400" stroke="#d99f00" stroke-width="6"/>`),
  act(t) {
    // 看不清，凑近了使劲看
    const peer = seg(t, 7.42, 7.6, ease.inOutCubic);
    return {
      x: 345,
      y: 1040,
      h: 455,
      pose: mix(STAND, { ...STAND, hip: [10, 640], top: [150, 880] }, peer),
      look: [1, 0.35],
      mood: "small",
      shadow: 0.35,
    };
  },
  suit: () => ({}),
};

/* ================= 方一点：老游戏 ================= */
const CELL = 30; // 一格多大
const grid = (n) => Math.round(n / CELL) * CELL;
const cells = (x, y, rows) =>
  rows
    .map((row, j) =>
      [...row]
        .map((c, i) =>
          c === "#" ? `M${x + i * CELL} ${y + j * CELL}h${CELL}v${CELL}h${-CELL}z` : "",
        )
        .join(""),
    )
    .join("");
const ZERO = ["###", "#.#", "#.#", "#.#", "###"];
const cloud = (x, y) => cells(x, y, ["..###...", ".######.", "########"]);
export const game = {
  bg: "#4cc3ff",
  back: () => {
    let brick = "";
    for (let i = -6; i < 44; i++)
      for (let j = 0; j < 4; j++)
        if ((i + j * 2) % 4 === 0)
          brick += `M${i * CELL} ${1050 + j * CELL}h${CELL}v${CELL}h${-CELL}z`;
    return sheet(`${wall("#4cc3ff")}<g fill="#fff"><path data-k="c0" d="${cloud(30, 630)}"/><path data-k="c1" d="${cloud(480, 90)}"/></g>
      <path d="${cells(0, 870, ["......####..........", "....########........", "..############......", ".##############....."])}${cells(750, 930, [".....###...", "...#######.", ".##########"])}" fill="#12b76a"/>
      <rect x="-1100" y="990" width="3300" height="60" fill="#0c8f4f"/><rect x="-1100" y="1020" width="3300" height="240" fill="#c65a1e"/><path d="${brick}" fill="#8f3a10"/>
      <g data-k="box"><rect x="750" y="360" width="90" height="90" fill="#fff"/><path d="${cells(750, 360, ["...", ".#.", "..."])}" fill="#ffc400"/><path d="M750 420h90v30h-90z" fill="#ffc400"/></g>
      <rect x="750" y="210" width="60" height="60" fill="#fff"/><path d="${cells(870, 180, ZERO)}" fill="#fff"/>`);
  },
  front: () => sheet(`<path data-k="eyes" fill="#0c0c0c"/>`),
  act(t) {
    // 一秒 15 格，位置落在格子上：老游戏的那种一跳一跳
    const q = Math.floor(t * 15 + 1e-6) / 15,
      k = clamp((q - 9.22) / 0.24),
      up = 90 * (4 * k * (1 - k)) ** 0.8,
      step = up > 10;
    const pose = step
      ? {
          ...STAND,
          fat: 1.3,
          hip: [0, 640],
          top: [0, 940],
          fl: [-330, 130],
          fr: [330, 130],
          bl: -0.8,
          br: 0.8,
        }
      : { ...STAND, fat: 1.3, fl: [-300, 0], fr: [300, 0] };
    return {
      x: grid(lerp(300, 480, k)),
      y: grid(1020 - up),
      h: 480,
      pose,
      look: [0.6, 0.7],
      shadow: 0,
    };
  },
  // 眼睛在 draw 里另外画成两个方块
  suit: () => ({ eye: "none" }),
  draw(t, state, b, f) {
    const q = Math.floor(t * 15) / 15,
      beat = Math.floor(t / 0.2) % 2;
    set(b.c0, { transform: `translate(${-grid((q - 8.8) * 90)} 0)` });
    set(b.c1, { transform: `translate(${-grid((q - 8.8) * 60)} 0)` });
    set(b.box, { transform: `translate(0 ${beat ? -CELL : 0})` });
    // 眼睛占整格，才看得清
    const top = state.y - 480 + CELL,
      x = state.x - CELL;
    set(f.eyes, { d: `M${x} ${top}h${CELL}v60h${-CELL}zM${x + 60} ${top}h${CELL}v60h${-CELL}z` });
  },
};
