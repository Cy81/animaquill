// 左半边：一个没有名字的老窗口，和等着它的那个人。灰的，画在一张 540 × 1920 的画布上，当成贴图交给 engine.js。
// 它等的时候：抖腿，窗外春夏秋冬，胡子越来越长，角上结网，小鸟来头上搭窝、下蛋、孵出一只；99% 停很久；人从脚往上变成石头，失败那一下正好变完：长青苔、裂一道小缝，小鸟孵出来；被推走时眼珠转了一圈。
import { clamp, ease, lerp, noise, random, seg, spring } from "../../code/motion.js";
import { paintRen, STAND } from "../../code/ren.js";
import { FAIL } from "./times.js";

const W = 540,
  H = 1920,
  SEAT = 1452, // 板凳面
  FOOT = 1600, // 地面
  X = 214, // 人坐在哪
  TALL = 520,
  HATCH = 5.24; // 小鸟出壳
const STEPS = [
  [0, 3],
  [1.6, 12],
  [2.4, 47],
  [3.0, 71],
  [3.6, 99],
];
const FONT = '"Noto Sans SC", sans-serif';

/** 坐在板凳上：jiggle 是抖腿，lean 是往前凑。原点在两脚中间的地上。 */
const seated = (jiggle, lean) => ({
  ...STAND,
  hip: [-110, 330],
  top: [-120 + lean * 150, 640 - lean * 26],
  fl: [170, Math.max(0, jiggle) * 46],
  fr: [250, Math.max(0, -jiggle) * 46],
  bl: 0.75,
  br: 0.75,
  flatl: 1,
  flatr: 1,
});

export function createWait() {
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H }),
    ctx = canvas.getContext("2d");
  const line = (points, width, color) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    Object.assign(ctx, {
      lineWidth: width,
      strokeStyle: color,
      lineCap: "round",
      lineJoin: "round",
    });
    ctx.stroke();
  };
  const disc = (x, y, r, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fill();
  };
  const words = (text, x, y, size, color, weight = 900) => {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  };
  const K = TALL / 949, // 字的千分之一换成像素
    headAt = (lean) => [X + (-120 + lean * 150) * K, FOOT - (640 - lean * 26) * K];

  /* 窗外：春夏秋冬，一季 0.8 秒，横着推过去 */
  const seasons = (t) => {
    const x = 74,
      y = 640,
      w = 392,
      h = 352;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    const p = clamp((t - 0.9) / 0.72, 0, 3.999),
      n = Math.floor(p),
      slide = ease.inOutCubic(clamp((p - n - 0.72) / 0.28));
    for (const [i, off] of [
      [n, -slide * w],
      [Math.min(n + 1, 3), (1 - slide) * w],
    ]) {
      if (off >= w) continue;
      ctx.save();
      ctx.translate(x + off, y);
      ctx.fillStyle = ["#a9aeb2", "#c3c6c4", "#a59f98", "#8d939c"][i];
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = ["#7d857b", "#6e7a68", "#86796a", "#d8dadd"][i];
      ctx.beginPath();
      ctx.ellipse(200, 372, 330, 96, 0, 0, 7);
      ctx.fill();
      if (i === 1) {
        disc(318, 74, 38, "#e4e2d8");
        for (let k = 0; k < 10; k++) {
          const a = k * 0.628 + t;
          line(
            [
              [318 + Math.cos(a) * 50, 74 + Math.sin(a) * 50],
              [318 + Math.cos(a) * 66, 74 + Math.sin(a) * 66],
            ],
            6,
            "#e4e2d8",
          );
        }
      }
      // 一棵树
      line(
        [
          [196, 300],
          [196, 190],
        ],
        22,
        "#5c5751",
      );
      line(
        [
          [196, 214],
          [140, 150],
        ],
        11,
        "#5c5751",
      );
      line(
        [
          [196, 206],
          [252, 138],
        ],
        11,
        "#5c5751",
      );
      line(
        [
          [196, 190],
          [200, 100],
        ],
        11,
        "#5c5751",
      );
      const r = random(5),
        crown = [
          ["#c9b5bb", "#d9c9ce"],
          ["#697765", "#7d8b77"],
          ["#a78e6e", "#bba381"],
          ["#e6e8ea", "#f2f3f4"],
        ][i];
      for (let k = 0; k < 26; k++) {
        const a = r() * 6.28,
          d = Math.sqrt(r()) * 86,
          size = i === 3 ? 9 + r() * 9 : 22 + r() * 16;
        if (i === 3 && k > 14) break;
        disc(196 + Math.cos(a) * d * 1.15, 126 + Math.sin(a) * d * 0.8, size, crown[k % 2]);
      }
      // 花瓣、落叶、雪
      if (i !== 1)
        for (let k = 0; k < 26; k++) {
          const sx = ((((r() * 480 - t * 60 * (i === 3 ? 0.4 : 1)) % 480) + 480) % 480) - 40,
            sy = (r() * 420 + t * 170) % 380;
          disc(sx, sy, i === 3 ? 5 : 6, i === 3 ? "#fff" : crown[1]);
        }
      ctx.restore();
    }
    ctx.restore();
    // 窗框、窗台
    ctx.lineWidth = 16;
    ctx.strokeStyle = "#4c4c4c";
    ctx.strokeRect(x, y, w, h);
    line(
      [
        [x + w / 2, y],
        [x + w / 2, y + h],
      ],
      9,
      "#4c4c4c",
    );
    line(
      [
        [x, y + h / 2],
        [x + w, y + h / 2],
      ],
      9,
      "#4c4c4c",
    );
    ctx.fillStyle = "#575757";
    ctx.fillRect(x - 24, y + h + 4, w + 48, 20);
  };

  /* 蜘蛛网：从墙角往外织；人的肩和板凳之间也有一张 */
  const web = (x, y, size, k, from, to, sway) => {
    if (k <= 0) return;
    const rays = 6,
      a = (i) => lerp(from, to, i / (rays - 1)),
      len = (i) => size * (0.8 + 0.25 * ((i * 7) % 3) * 0.5);
    for (let i = 0; i < rays; i++)
      line(
        [
          [x, y],
          [x + Math.cos(a(i)) * len(i) * k, y + Math.sin(a(i)) * len(i) * k + sway],
        ],
        2.4,
        "#c9c9c9a0",
      );
    for (let r = 1; r < 6; r++) {
      const grown = clamp(k * 6 - r);
      if (grown <= 0) break;
      line(
        Array.from({ length: rays }, (_, i) => [
          x + (Math.cos(a(i)) * len(i) * r) / 6,
          y + (Math.sin(a(i)) * len(i) * r) / 6 + (sway * r) / 6 + (i % 2 ? 4 : 0),
        ]),
        2,
        "#c9c9c980",
      );
    }
  };

  /* 鸟：圆的，灰蓝，黄嘴也灰了 */
  const bird = (x, y, { s = 1, flap = 0, tilt = 0, dir = 1, baby = false, blink = false } = {}) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s * dir, s);
    ctx.rotate(tilt);
    if (!baby) {
      ctx.fillStyle = "#5f6b76";
      ctx.beginPath();
      ctx.moveTo(-30, -26);
      ctx.lineTo(-74, -40);
      ctx.lineTo(-68, -18);
      ctx.fill();
    }
    disc(0, -28, 32, baby ? "#d9d3bf" : "#788794");
    disc(9, -20, 21, baby ? "#ece7d8" : "#b9c2c8");
    ctx.fillStyle = "#cfa968";
    ctx.beginPath();
    ctx.moveTo(28, -42);
    ctx.lineTo(52, -32);
    ctx.lineTo(28, -24);
    ctx.fill();
    if (blink)
      line(
        [
          [8, -40],
          [20, -40],
        ],
        5,
        "#1c1c1c",
      );
    else disc(14, -40, 5.5, "#1c1c1c");
    ctx.fillStyle = baby ? "#c6bfa8" : "#5f6b76";
    ctx.save();
    ctx.translate(-10, -34);
    ctx.rotate(-flap * 1.5);
    ctx.beginPath();
    ctx.ellipse(-12, 6, 26, 13, 0.5, 0, 7);
    ctx.fill();
    ctx.restore();
    ctx.restore();
  };
  const nest = (x, y, k) => {
    const r = random(9);
    for (let i = 0; i < 40 * k; i++) {
      const a = (r() - 0.5) * 2;
      const bx = x + a * 62,
        by = y - 8 - (1 - a * a) * -10 - r() * 22;
      line(
        [
          [bx - 22, by + (r() - 0.5) * 16],
          [bx + 22, by + (r() - 0.5) * 16],
        ],
        5,
        ["#8b7b64", "#a59478", "#6d604d"][i % 3],
      );
    }
  };

  const person = (t, eye = "#1a1a1a") => {
    const lean = 0.85 * ease.inOutCubic(seg(t, 3.95, 4.3)),
      jiggle = t < 3.9 ? Math.sin(t * 34) * (1 - seg(t, 1.9, 2.4) * 0.8) : 0,
      [hx, hy] = headAt(lean),
      beard = ease.inOutQuad(seg(t, 1.4, 3.8)),
      wide = t > 4.2;
    paintRen(ctx, {
      x: X,
      y: FOOT,
      h: TALL,
      pose: seated(jiggle, lean),
      fill: "#d2d2d2",
      eye,
      look: t < 1.8 ? [0.4, 0.7] : t < 3.9 ? [0.4 + noise(t, 3) * 0.3, 0.3] : [0.9, 0.9],
      blink: !wide && (t * 0.9) % 1 < 0.07 ? 1 : t > 2.4 && t < 3.9 ? 0.42 : 0,
      mood: wide ? "wide" : "plain",
    });
    if (beard > 0.01) {
      const long = 250 * beard;
      for (let i = 0; i < 13; i++) {
        const u = i / 12,
          bx = hx - 44 + u * 92,
          tip = long * (0.62 + 0.38 * Math.sin(u * 3.14));
        line(
          Array.from({ length: 5 }, (_, j) => [
            bx + (0.5 - u) * j * 8 * beard + Math.sin(t * 3 + i + j) * j * 1.6 * beard,
            hy + 100 + (tip * j) / 4,
          ]),
          13,
          eye ? (i % 2 ? "#a9a9a9" : "#bcbcbc") : i % 2 ? "#7d7d7d" : "#a4a4a4",
        ); // 石头的胡子刻得深一点
      }
      // 眉毛也长了
      for (const s of [-1, 1])
        line(
          [
            [hx + s * 13 + 8, hy + 26],
            [hx + s * 40 + 8, hy + 22 + 26 * beard],
          ],
          9,
          "#b0b0b0",
        );
    }
    return [hx, hy];
  };

  /* 石像：把失败那一刻的人画一遍，盖上石头的颜色和麻点。眼睛留着，另外画 */
  const stone = Object.assign(document.createElement("canvas"), { width: W, height: H }),
    moss = [];
  {
    ctx.clearRect(0, 0, W, H);
    person(FAIL, "");
    const s = stone.getContext("2d"),
      r = random(21);
    s.drawImage(canvas, 0, 0);
    // 颜色乘上去，不是盖上去：一缕缕的胡子、眉毛还看得出来，才认得出是刚才那个人
    s.globalCompositeOperation = "multiply";
    s.fillStyle = "#c3c6b8";
    s.fillRect(0, 0, W, H);
    s.globalCompositeOperation = "destination-in";
    s.drawImage(canvas, 0, 0);
    s.globalCompositeOperation = "source-atop";
    const shade = s.createLinearGradient(110, 1240, 400, 1600);
    shade.addColorStop(0, "#ffffff30");
    shade.addColorStop(0.5, "#ffffff00");
    shade.addColorStop(1, "#00000058");
    s.fillStyle = shade;
    s.fillRect(0, 0, W, H);
    for (let i = 0; i < 700; i++) {
      s.fillStyle = r() < 0.5 ? "#5c5e5670" : "#d6d8ce70";
      s.beginPath();
      s.arc(60 + r() * 380, 1230 + r() * 380, 1 + r() * r() * 3, 0, 7);
      s.fill();
    }
    // 青苔长在朝上的边上：一列一列往下找，碰到的第一点就是
    const data = ctx.getImageData(0, 1200, W, 400).data,
      [hx, hy] = headAt(0.85);
    for (let i = 0; i < 64; i++) {
      const x = Math.floor(90 + r() * 330);
      let y = 0;
      while (y < 380 && data[(y * W + x) * 4 + 3] < 120) y++;
      if (y >= 380 || (Math.abs(x - hx) < 62 && y + 1200 < hy + 130 && r() < 0.8)) continue;
      moss.push({
        x,
        y: y + 1204 + r() * 16,
        r: 5 + r() * 9,
        wait: r() * 0.5,
        color: ["#6f8050", "#879a62", "#586843"][i % 3],
      });
    }
    ctx.clearRect(0, 0, W, H);
  }
  const CRACK = [
    [352, 1424],
    [334, 1452],
    [350, 1478],
    [326, 1506],
    [338, 1532],
    [322, 1556],
  ];

  return {
    canvas,
    draw(t) {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#5d5d5d");
      g.addColorStop(1, "#454545");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#3b3b3b";
      ctx.fillRect(0, FOOT, W, H - FOOT);
      ctx.fillStyle = "#4a4a4a";
      ctx.fillRect(0, FOOT, W, 8);
      // 窗口的标题栏：什么也没写
      ctx.fillStyle = "#8a8a8a";
      ctx.fillRect(0, 0, W, 150);
      ctx.fillStyle = "#a3a3a3";
      ctx.fillRect(0, 146, W, 6);
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = "#b9b9b9";
        ctx.fillRect(W - 60 - i * 62, 96, 44, 36);
      }
      line(
        [
          [W - 50, 104],
          [W - 26, 124],
        ],
        5,
        "#555",
      );
      line(
        [
          [W - 26, 104],
          [W - 50, 124],
        ],
        5,
        "#555",
      );
      ctx.strokeStyle = "#555";
      ctx.lineWidth = 5;
      ctx.strokeRect(W - 112, 104, 24, 20);
      line(
        [
          [W - 174, 124],
          [W - 150, 124],
        ],
        5,
        "#555",
      );

      const failed = t >= FAIL,
        now = STEPS.filter(([at]) => t >= at).at(-1),
        pop = Math.exp(-(t - now[0]) * 10) * (now[0] > 0 ? 1 : 0),
        shake = failed ? Math.exp(-(t - FAIL) * 12) * Math.sin(t * 90) * 14 : 0;
      ctx.textAlign = "left";
      ctx.save();
      ctx.translate(shake, 0);
      if (!failed) {
        words("重新生成中", 52, 262, 62, "#e2e2e2");
        ctx.save();
        ctx.translate(52, 446);
        ctx.scale(1 + pop * 0.12, 1 + pop * 0.12);
        words(`${now[1]}%`, 0, 0, 176, "#f0f0f0");
        ctx.restore();
        // 转圈：一格一格地转，不顺
        const step = Math.floor(t * 9);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * 6.283,
            on = (((step - i) % 12) + 12) % 12;
          line(
            [
              [446 + Math.cos(a) * 22, 385 + Math.sin(a) * 22],
              [446 + Math.cos(a) * 42, 385 + Math.sin(a) * 42],
            ],
            9,
            `rgba(240,240,240,${(1 - on / 13).toFixed(2)})`,
          );
        }
        const p = now[1] / 100;
        ctx.fillStyle = "#383838";
        ctx.fillRect(52, 498, 436, 34);
        ctx.fillStyle = "#cfcfcf";
        ctx.fillRect(58, 504, 424 * p, 22);
      } else {
        ctx.save();
        const k = 1 + 0.25 * Math.exp(-(t - FAIL) * 14);
        ctx.translate(52, 420);
        ctx.scale(k, k);
        words("生成失败，", 0, -90, 92, "#f4f4f4");
        words("请重试。", 0, 24, 92, "#f4f4f4");
        ctx.restore();
        ctx.fillStyle = "#383838";
        ctx.fillRect(52, 498, 436, 34);
      }
      ctx.restore();

      seasons(t);
      web(0, 152, 250, ease.outCubic(seg(t, 2.2, 3.6)), 0.05, 1.5, 0);
      // 板凳
      ctx.fillStyle = "#777";
      ctx.fillRect(64, SEAT, 230, 26);
      line(
        [
          [92, SEAT + 20],
          [80, FOOT],
        ],
        18,
        "#6a6a6a",
      );
      line(
        [
          [266, SEAT + 20],
          [278, FOOT],
        ],
        18,
        "#6a6a6a",
      );

      // 石头从脚往上长，失败那一下正好到头顶
      const set = seg(t, FAIL - 0.5, FAIL - 0.02, ease.inQuad),
        [hx, hy] = set < 1 ? person(t) : headAt(0.85);
      if (set > 0) {
        const top = lerp(FOOT + 10, hy - 30, set);
        ctx.drawImage(stone, 0, top, W, FOOT + 10 - top, 0, top, W, FOOT + 10 - top);
      }
      if (set >= 1) {
        // 只剩眼睛是活的
        const roll = seg(t, 5.42, 5.74),
          a = roll * 6.283;
        paintRen(ctx, {
          x: X,
          y: FOOT,
          h: TALL,
          pose: seated(0, 0.85),
          fill: "#0000",
          eye: "#141414",
          look:
            roll > 0 && roll < 1 ? [Math.cos(a), Math.sin(a)] : [0.9, 0.9 * (1 - clamp(roll * 9))],
          mood: "wide",
        });
      }
      for (const m of moss) {
        const k = ease.outBack(seg(t, FAIL - 0.25 + m.wait, FAIL + 0.05 + m.wait));
        if (k > 0) disc(m.x, m.y, m.r * k, m.color);
      }
      const cut = seg(t, 5.0, 5.16);
      if (cut > 0) {
        const n = cut * (CRACK.length - 1),
          whole = Math.floor(n),
          path = CRACK.slice(0, whole + 1);
        if (whole < CRACK.length - 1)
          path.push(CRACK[whole].map((v, i) => lerp(v, CRACK[whole + 1][i], n - whole)));
        line(
          path.map(([x, y]) => [x + 3, y + 2]),
          7,
          "#c9cbc2",
        );
        line(path, 6, "#2e2f2b");
        // 掉几粒渣
        for (let i = 0; i < 7; i++) {
          const u = t - 5.04 - i * 0.02,
            y = 1470 + i * 11 + 1300 * u * u;
          if (u > 0 && y < FOOT) disc(346 + i * 4 + u * (60 + i * 26), y, 5 - (i % 3), "#8f9189");
        }
      }
      web(86, SEAT, 170, ease.outCubic(seg(t, 2.8, 4)), -2.2, -0.9, Math.sin(t * 2) * 3);
      web(300, SEAT + 6, 190, ease.outCubic(seg(t, 3.1, 4.1)), 0.35, 1.45, Math.sin(t * 2.3) * 3);
      // 鸟：2.5 飞来，落在头上；衔一次草，窝大一圈；3.5 下蛋，人成了石像它才出来一只
      const built = [2.8, 3.0, 3.2, 3.4].filter((at) => t >= at).length / 4,
        home = [hx, hy + 6];
      if (built) nest(home[0], home[1], built);
      const fly = seg(t, 2.2, 2.72, ease.outCubic),
        bx = lerp(620, home[0] + 4, fly),
        by = lerp(900, home[1] - 26 * Math.min(1, built * 2), fly) - Math.sin(fly * 3.14) * 60;
      const egg = seg(t, 3.5, 3.62, ease.outBack),
        hatch = t > HATCH;
      if (egg > 0 && !hatch) {
        const knock = t > HATCH - 0.5;
        ctx.save();
        ctx.translate(home[0] + 46, home[1] - 22 + Math.abs(Math.sin(t * 20)) * (knock ? -5 : 0));
        ctx.rotate(knock ? Math.sin(t * 40) * 0.12 : 0);
        ctx.fillStyle = "#ececec";
        ctx.beginPath();
        ctx.ellipse(0, -18 * egg, 18 * egg, 24 * egg, 0, 0, 7);
        ctx.fill();
        ctx.restore();
      }
      if (t > 2.2)
        bird(bx - (egg > 0 ? 26 * egg : 0), by - (egg > 0 ? 14 : 0), {
          flap: fly < 1 ? Math.sin(t * 60) : Math.max(0, Math.sin(t * 16)) * (t < 3.5 ? 0.3 : 0),
          dir: fly < 1 ? -1 : 1,
          tilt: t > 2.75 && t < 3.5 ? Math.abs(Math.sin((t - 2.8) * 15.7)) * 0.5 : 0,
          blink: t > 4 && t < 4.12,
        });
      if (hatch)
        bird(home[0] + 48, home[1] - 12 - 26 * spring(t - HATCH, { freq: 4, damping: 0.4 }) + 26, {
          s: 0.62,
          baby: true,
          dir: -1,
        });
      // 变完那一下，脚边扑起一圈土
      const u = t - FAIL;
      if (failed)
        for (let i = 0; i < 9; i++)
          disc(
            250 + (i - 4) * 58 * (1 + u * 0.7),
            FOOT - 24 - ((i * 37) % 60) * u,
            40 * clamp(u * 5) * (1 + u),
            `rgba(170,170,170,${(0.3 * clamp(1 - u / 0.7)).toFixed(3)})`,
          );
    },
  };
}
