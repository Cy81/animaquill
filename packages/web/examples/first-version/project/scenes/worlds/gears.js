// 齿轮：一组真的咬合的齿轮，有真的厚度。圆是正中的黄铜齿轮；挪它，咬着它的三个一起走。
// 镜头绕着看，每个齿的侧壁跟着翻出来，朝灯的亮、背灯的暗。形状在转，光不转，所以看着是金属。
import { clamp, ease, lerp } from "../../code/motion.js";
import { TAU, disc, layer, linear, polar, radial, random, sheet } from "./kit.js";

/** 一个齿轮的外形（圆心在原点）：n 个齿，节圆半径 r，转到 a，边上带窗口。一圈外沿加几圈窗口，都是点。 */
function loops(n, r, a, windows) {
  const m = (2 * r) / n,
    root = r - 1.15 * m,
    tip = r + 0.95 * m,
    step = TAU / n,
    rim = [],
    list = [rim];
  for (let k = 0; k < n; k++) {
    const c = a + k * step;
    for (const [q, d] of [
      [root, -0.31],
      [r, -0.245],
      [tip, -0.13],
      [tip, 0.13],
      [r, 0.245],
      [root, 0.31],
    ])
      rim.push(polar(0, 0, q, c + d * step));
  }
  for (let k = 0; k < windows; k++) {
    const c = a + (k / windows) * TAU,
      half = (TAU / windows) * 0.34,
      i = r * 0.4,
      o = r * 0.72,
      hole = [];
    for (let j = 0; j <= 9; j++) hole.push(polar(0, 0, o, c + half * (1 - (2 * j) / 9)));
    for (let j = 0; j <= 7; j++) hole.push(polar(0, 0, i, c - half * 0.72 * (1 - (2 * j) / 7)));
    list.push(hole);
  }
  return list;
}
/** 一圈圈的点连成一条路径。 */
function trace(list) {
  const path = new Path2D();
  for (const loop of list) {
    loop.forEach(([x, y], k) => (k ? path.lineTo(x, y) : path.moveTo(x, y)));
    path.closePath();
  }
  return path;
}
/** 一个齿轮的外形，能直接填。 */
const outline = (n, r, a, windows) => trace(loops(n, r, a, windows));
/** 主灯在左上，右下有一片暖光反上来。都是方向。 */
const LAMP = [-0.55, -0.835];
const FILL = [0.78, 0.62];
/** 厚度：正面往后推到 behind 那里，连出每一面侧壁。背对镜头的不画，近的盖住远的，朝灯的亮。 */
function walls(ctx, list, behind, [vx, vy], tone) {
  const made = [];
  for (const loop of list)
    for (let k = 0; k < loop.length; k++) {
      const a = loop[k],
        b = loop[(k + 1) % loop.length],
        c = behind(b),
        d = behind(a),
        ex = b[0] - a[0],
        ey = b[1] - a[1];
      if (ex * (d[1] - a[1]) - ey * (d[0] - a[0]) >= 0) continue;
      const long = Math.hypot(ex, ey) || 1,
        nx = ey / long,
        ny = -ex / long,
        lit = clamp(
          0.1 +
            0.8 * Math.max(0, nx * LAMP[0] + ny * LAMP[1]) +
            0.55 * Math.max(0, nx * FILL[0] + ny * FILL[1]) ** 1.5,
        );
      made.push([a, b, c, d, (a[0] + b[0]) * vx + (a[1] + b[1]) * vy, lit]);
    }
  made.sort((p, q) => p[4] - q[4]);
  ctx.lineWidth = 1;
  ctx.lineJoin = "round";
  for (const [a, b, c, d, , lit] of made) {
    // 靠后的一半落在暗里
    const half = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2],
      bc = half(b, c),
      ad = half(a, d);
    for (const [one, two, three, four, k] of [
      [ad, bc, c, d, 0.42],
      [a, b, bc, ad, 1],
    ]) {
      ctx.beginPath();
      ctx.moveTo(...one);
      ctx.lineTo(...two);
      ctx.lineTo(...three);
      ctx.lineTo(...four);
      ctx.closePath();
      ctx.fillStyle =
        ctx.strokeStyle = `rgb(${tone.dark.map((v, i) => Math.round(lerp(v, tone.lit[i], lit * k)))})`;
      ctx.fill();
      ctx.stroke();
    }
  }
}
/** 钢，另外两种金属的写法一样。hi 到 lo 从亮到暗，wall 是侧壁，web 是凹进去的腹板，dark、lit 是侧壁背光和朝光的颜色。 */
const STEEL = {
  hi: "#f2f6fa",
  a: "#aab4bf",
  b: "#5b6671",
  lo: "#2b323a",
  wall: ["#0d1013", "#3b444d"],
  web: ["#8f9aa6", "#39424b"],
  dark: [26, 31, 37],
  lit: [172, 184, 196],
};
/** 暗处的钢。 */
const DARK = {
  hi: "#98a4b0",
  a: "#59636d",
  b: "#2d343b",
  lo: "#15191d",
  wall: ["#060809", "#1d2328"],
  web: ["#4a545e", "#1b2025"],
};
/** 黄铜。 */
const BRASS = {
  hi: "#fff3cf",
  a: "#f0bf62",
  b: "#b9782a",
  lo: "#5f3510",
  wall: ["#2a1404", "#8a531a"],
  web: ["#d99a3e", "#6d3d12"],
  dark: [62, 28, 8],
  lit: [255, 184, 84],
};

/** 车削出来的金属：几道亮面从圆心放射出去，位置跟着灯，不跟着齿轮。 */
function turned(ctx, tone, twist) {
  const g = ctx.createConicGradient(-2.5 + twist, 0, 0);
  for (const [at, c] of [
    [0, tone.hi],
    [0.07, tone.a],
    [0.17, tone.b],
    [0.27, tone.a],
    [0.34, tone.b],
    [0.45, tone.lo],
    [0.53, tone.a],
    [0.6, tone.b],
    [0.72, tone.lo],
    [0.84, tone.b],
    [0.93, tone.a],
    [1, tone.hi],
  ])
    g.addColorStop(at, c);
  return g;
}
/** 正面的贴图按多大的齿轮画。 */
const FACE = 300;
/** 齿轮正面不转的那一半：金属的亮面、凹进去的腹板、车刀纹、轮毂。灯在动的时候整张转一点点。 */
const faces = new Map(
  [STEEL, DARK, BRASS].map((tone) => [
    tone,
    sheet(FACE * 2.24, FACE * 2.24, (g, w) => {
      const r = FACE,
        k = r / 250;
      g.translate(w / 2, w / 2);
      disc(g, 0, 0, w / 2, turned(g, tone, 0));
      const web = g.createConicGradient(0.6, 0, 0);
      for (const [at, c] of [
        [0, tone.web[1]],
        [0.25, tone.web[0]],
        [0.5, tone.web[1]],
        [0.75, tone.web[0]],
        [1, tone.web[1]],
      ])
        web.addColorStop(at, c);
      disc(g, 0, 0, r * 0.8, web);
      g.lineWidth = 5 * k;
      g.strokeStyle = linear(
        g,
        -r,
        -r,
        r,
        r,
        [0, "rgba(0,0,0,.65)"],
        [0.5, "rgba(0,0,0,.2)"],
        [1, "rgba(255,255,255,.75)"],
      );
      disc(g, 0, 0, r * 0.8);
      g.stroke();
      g.lineWidth = 1.1;
      for (let q = 0.83; q < 0.95; q += 0.016) {
        g.strokeStyle = "rgba(0,0,0,.16)";
        disc(g, 0, 0, r * q);
        g.stroke();
        g.strokeStyle = "rgba(255,255,255,.18)";
        disc(g, 0, 0, r * q + 1.6);
        g.stroke();
      }
      g.fillStyle = radial(
        g,
        5 * k,
        10 * k,
        r * 0.28,
        r * 0.38,
        [0, "rgba(0,0,0,.6)"],
        [1, "rgba(0,0,0,0)"],
      );
      disc(g, 5 * k, 10 * k, r * 0.38);
      g.fill();
      disc(g, 0, 0, r * 0.32, turned(g, tone, 0.5));
      g.lineWidth = 2.5 * k;
      g.strokeStyle = linear(
        g,
        -r * 0.2,
        -r * 0.2,
        r * 0.2,
        r * 0.2,
        [0, "rgba(255,255,255,.95)"],
        [1, "rgba(0,0,0,.6)"],
      );
      g.stroke();
      disc(g, 0, 0, r * 0.15, linear(g, 0, -r * 0.15, 0, r * 0.15, [0, "#050607"], [1, "#3a4148"]));
    }),
  ]),
);
/** 齿轮投在后面的影子。 */
const SHADE = sheet(320, 320, (g) => {
  g.fillStyle = radial(g, 160, 160, 96, 160, [0, "rgba(0,0,0,.68)"], [1, "rgba(0,0,0,0)"]);
  g.fillRect(0, 0, 320, 320);
});
/** 画一个齿轮：圆心 x、y，半径 r，n 个齿，转到 a。eye 是镜头看过去的方向，deep 多厚，shrink 背面缩多少，twist 灯转了多少。 */
function gear(ctx, { x, y, r, n, a, tone, windows, eye, deep, shrink, twist }) {
  const list = loops(n, r, a, windows),
    path = trace(list),
    k = r / 250,
    w = r * 2.24,
    sh = r * 1.3;
  const vx = eye[0] * deep + (x - 540) * (shrink - 1),
    vy = eye[1] * deep + (y - 860) * (shrink - 1),
    behind = ([px, py]) => [px * shrink + vx, py * shrink + vy];
  ctx.save();
  ctx.translate(x, y);
  ctx.drawImage(SHADE(), vx * 1.5 + 10 - sh, vy * 1.5 + 14 - sh, sh * 2, sh * 2);
  ctx.save();
  ctx.translate(vx, vy);
  ctx.scale(shrink, shrink);
  ctx.fillStyle = tone.wall[0];
  ctx.fill(path, "evenodd");
  ctx.restore();
  walls(ctx, list, behind, eye, tone);
  // 贴图当颜色填进外形里，比先裁再贴快得多
  const face = ctx.createPattern(faces.get(tone)(), "repeat");
  face.setTransform(
    new DOMMatrix()
      .rotate((twist * 180) / Math.PI)
      .scale(w / (FACE * 2.24))
      .translate(-FACE * 1.12, -FACE * 1.12),
  );
  ctx.fillStyle = face;
  ctx.fill(path, "evenodd");
  // 倒角：左上亮、右下暗
  ctx.lineJoin = "round";
  ctx.lineWidth = 3.2 * Math.sqrt(k);
  ctx.strokeStyle = linear(
    ctx,
    -r * 0.7,
    -r * 0.7,
    r * 0.7,
    r * 0.7,
    [0, "rgba(255,255,255,.95)"],
    [0.45, "rgba(255,255,255,.35)"],
    [0.62, "rgba(0,0,0,.25)"],
    [1, "rgba(0,0,0,.6)"],
  );
  ctx.stroke(path);
  // 螺栓和轴，轴上的键槽跟着转
  for (let b = 0; b < 6; b++) {
    const [bx, by] = polar(0, 0, r * 0.235, a + (b / 6) * TAU),
      q = r * 0.036;
    disc(ctx, bx + 1.5, by + 3, q * 1.25, "rgba(0,0,0,.5)");
    disc(
      ctx,
      bx,
      by,
      q,
      linear(ctx, bx - q, by - q, bx + q, by + q, [0, "#fff"], [0.5, tone.a], [1, tone.lo]),
    );
  }
  disc(
    ctx,
    0,
    0,
    r * 0.12,
    linear(ctx, -20 * k, -20 * k, 20 * k, 20 * k, [0, "#e8edf2"], [1, "#59636d"]),
  );
  ctx.rotate(a);
  ctx.fillStyle = "#0c0e10";
  ctx.fillRect(r * 0.075, -r * 0.025, r * 0.075, r * 0.05);
  ctx.restore();
}
/** 齿轮怎么连：[齿数, 接在谁上, 在它的哪个方向, 颜色, 窗口]。 */
const TRAIN = [
  [36, null, 0, BRASS, 6],
  [24, 0, -0.873, STEEL, 5],
  [28, 0, 3.62, STEEL, 5],
  [18, 0, 0.5, STEEL, 0],
];
/** 每个齿轮的位置和转角，都从咬合算出来。 */
function train(s) {
  const m = (2 * s.r) / 36,
    made = [];
  for (const [n, on, way, tone, windows] of TRAIN) {
    const r = (n * m) / 2;
    if (on === null) {
      made.push({ x: s.cx, y: s.cy, r, n, a: s.spin, tone, windows });
      continue;
    }
    const from = made[on],
      [x, y] = polar(from.x, from.y, from.r + r, way);
    made.push({
      x,
      y,
      r,
      n,
      a: way + Math.PI + Math.PI / n - ((from.a - way) * from.n) / n,
      tone,
      windows,
    });
  }
  return made;
}
/** 一个虚掉的齿轮，先糊好。 */
const soft = (n, r, blur, tone, windows = 6) =>
  sheet(r * 2.6, r * 2.6, (g, w) => {
    g.filter = `blur(${blur}px)`;
    g.translate(w / 2, w / 2);
    const path = outline(n, r, 0, windows);
    g.save();
    g.translate(8, 24);
    g.fillStyle = tone.wall[0];
    g.fill(path, "evenodd");
    g.restore();
    g.fillStyle = turned(g, tone, 0);
    g.fill(path, "evenodd");
    disc(g, 0, 0, r * 0.26, tone.b);
    disc(g, 0, 0, r * 0.13, "#050607");
  });
/** 更暗的钢和更暖的铜，给最里面和最前面的用。 */
const NIGHT = { ...DARK, hi: "#4b5762", a: "#333c45", b: "#20262c", lo: "#11151a" },
  AMBER = { ...BRASS, hi: "#ffca72", a: "#c98534", b: "#7c4a18", lo: "#2a1605" };
/** 墙上的齿轮，和贴着镜头的齿轮。 */
const BACK = soft(40, 380, 11, NIGHT),
  FRONT = soft(22, 330, 22, AMBER);
/** 后排：[贴图, x, y, 起始的角, 转多快]。镜头的焦点在主齿轮上，它们都是虚的。 */
const REAR = [
  [
    soft(60, 400, 5, { ...DARK, hi: "#a3b0bd", a: "#5f6b77", b: "#333c45" }, 8),
    225,
    1240,
    0.2,
    -0.6,
  ],
  [soft(44, 300, 5, DARK, 7), 610, 200, 0, 0.72],
  [soft(30, 215, 5, DARK, 5), 985, 1175, 0.3, 1.15],
  [
    soft(52, 370, 5, { ...DARK, hi: "#a3b0bd", a: "#5f6b77", b: "#333c45" }, 8),
    890,
    1660,
    0,
    -0.62,
  ],
];
/** 把一张贴图转一个角，正中放在 (x, y)。 */
const stamp = (ctx, image, x, y, a) => {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.drawImage(image, -image.width / 2, -image.height / 2);
  ctx.restore();
};
/** 飘着的灰：[x, y, 多大, 多近, 晃的相位]。 */
const DUST = (() => {
  const rnd = random(5);
  return Array.from({ length: 30 }, () => [
    rnd() * 1080,
    rnd() * 1920,
    2 + rnd() ** 2 * 13,
    rnd(),
    rnd() * 6,
  ]);
})();

/** 最里面的墙。 */
const WALL = sheet(1080, 1920, (g, w, h) => {
  g.fillStyle = radial(g, 380, 520, 0, 1500, [0, "#46535f"], [0.4, "#222a31"], [1, "#07090b"]);
  g.fillRect(0, 0, w, h);
  stamp(g, BACK(), 860, 1580, 0.4);
  stamp(g, BACK(), 90, 420, 0.1);
});

/** 演到了哪里。只露六格，所以一进来就在动作的正中间。 */
const midway = (s) => 0.3 + 0.7 * s.p;
/** 这一刻镜头怎么看：绕着主齿轮，背面从左下甩到右下，越绕越侧，露出来的厚度越多。 */
function view(s) {
  const p = midway(s),
    slide = ease.outCubic(p),
    way = lerp(1.95, 0.95, ease.inOutQuad(clamp(0.12 + 0.88 * p)));
  return {
    eye: [Math.cos(way), Math.sin(way)],
    deep: lerp(38, 66, slide),
    shrink: 0.955,
    twist: lerp(-0.22, 0.26, slide),
  };
}
/** 墙、虚的后排，和咬着主齿轮的三个钢齿轮。 */
function back(ctx, s) {
  const { spin, r, cx, cy, W, H, hub } = s,
    p = midway(s),
    slide = ease.outCubic(p);
  layer(ctx, s, 1.04, () => ctx.drawImage(WALL(), 0, 0), 0, 14);
  // 后排：虚的，往上走得慢
  layer(ctx, s, 1 + 0.12 * p, () => {
    for (const [image, x, y, a, v] of REAR) {
      ctx.drawImage(SHADE(), x - 330 + 30, y - 330 + 60, 660, 660);
      stamp(ctx, image(), x - 6 + 12 * slide, y + 10 - 20 * slide, a + spin * v);
    }
  });
  ctx.fillStyle = "rgba(6,9,14,.16)";
  ctx.fillRect(0, 0, W, H);
  // 中排：真的和主齿轮咬在一起，主齿轮挪到哪儿跟到哪儿
  const all = train(s),
    look = view(s);
  s.round(() => {
    for (const i of [3, 2, 1]) gear(ctx, { ...all[i], ...look, deep: look.deep * 0.8 });
  });
  // 主齿轮后面压暗一层，越远越暗
  const near = r * hub.size;
  ctx.fillStyle = radial(
    ctx,
    cx + hub.dx,
    cy + hub.dy,
    near,
    near * 3.4,
    [0, "rgba(6,9,14,.3)"],
    [0.35, "rgba(6,9,14,.4)"],
    [1, "rgba(6,9,14,.5)"],
  );
  ctx.fillRect(0, 0, W, H);
}
/** 主齿轮：一盏暖灯只打在它身上，一道亮光扫过去。 */
function ball(ctx, s) {
  const { spin, r, cx, cy, W } = s,
    p = midway(s);
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.fillStyle = radial(
    ctx,
    cx,
    cy,
    r * 0.8,
    r * 2.3,
    [0, "rgba(255,168,74,.5)"],
    [0.4, "rgba(255,140,50,.16)"],
    [1, "rgba(255,130,40,0)"],
  );
  ctx.fillRect(-W, cy - r * 2.4, W * 3, r * 4.8);
  ctx.restore();
  gear(ctx, { ...train(s)[0], ...view(s) });
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalCompositeOperation = "screen";
  ctx.fillStyle = radial(
    ctx,
    -r * 0.45,
    -r * 0.55,
    0,
    r * 1.3,
    [0, "rgba(255,226,170,.42)"],
    [1, "rgba(255,180,90,0)"],
  );
  ctx.fill(outline(36, r, spin, 6), "evenodd");
  // 一道亮光斜着扫过去，扫完再走
  const at = lerp(-1.7, 1.9, ease.inOutQuad(clamp(p / 0.98))) * r;
  ctx.rotate(-0.62);
  ctx.fillStyle = linear(
    ctx,
    at - r * 0.42,
    0,
    at + r * 0.42,
    0,
    [0, "rgba(255,240,205,0)"],
    [0.4, "rgba(255,240,205,.35)"],
    [0.5, "rgba(255,255,248,.95)"],
    [0.58, "rgba(255,240,205,.4)"],
    [1, "rgba(255,240,205,0)"],
  );
  ctx.fill(outline(36, r, spin + 0.62, 6), "evenodd");
  ctx.restore();
}
/** 贴着镜头的两角，虚得只剩一团暖色；飘着的灰；四周压暗。 */
function front(ctx, s) {
  const { spin, cx, cy, W, H } = s,
    p = midway(s),
    slide = ease.outCubic(p);
  layer(ctx, s, 1 + p * 0.06, () => {
    stamp(ctx, FRONT(), 1120, 1900 - 80 * slide, -spin * 0.8);
    stamp(ctx, FRONT(), -70, 40 + 80 * slide, spin * 0.8 + 0.4);
  });
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (const [x, y, q, k, f] of DUST) {
    const X = x + Math.sin(s.t * 2 + f) * 30 + s.t * 40 * (k - 0.5),
      Y = y - (s.t - s.from) * (90 + 420 * k);
    disc(ctx, X, Y, q, `rgba(255,205,130,${0.08 + 0.22 * k})`);
  }
  ctx.restore();
  ctx.fillStyle = radial(ctx, cx, cy, 520, 1230, [0, "rgba(4,6,9,0)"], [1, "rgba(4,6,9,.78)"]);
  ctx.fillRect(0, 0, W, H);
}
export default { back, ball, front };
