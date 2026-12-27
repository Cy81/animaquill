// 凭什么能捏
import { opened } from "../../code/lines.js";
import { clamp, ease, lerp, random, seg, smooth, speedOf, spring } from "../../code/motion.js";
import { cluster, landing, paint, props } from "../../code/props-big.js";
import { FALLS, atom as shot } from "../../code/shots.js";
import { W } from "../../code/squeeze.js";
import { stage } from "../../code/stage.js";
import { frame, thing } from "../../code/things.js";

const $ = (selector) => document.querySelector(selector);
const S = await stage($("canvas"));
const A = await props(S, ["cloud", "dive", "balance", "balls"]);
const land = landing(W.dense);
const ball = thing("earth", "地球", { round: true });
const scale = thing("balance", "天平");
const core = thing("nucleus", "原子核", { round: true });
$(".over").innerHTML =
  `<circle class="aim" fill="none" stroke="#0b1119" stroke-width="4"/><path class="lead" fill="none" stroke="#0b1119" stroke-width="4"/>`;
$(".layer").insertAdjacentHTML(
  "beforeend",
  `<div class="tag core" style="color:#0b1119;font-weight:900;font-size:64px"></div>`,
);
const { TO } = shot;
const MID = [1090, 520];

// ── 一颗核：一团红的灰的小球，慢慢转 ──
const NUC = cluster(46);
function nucleus(list, x, y, r, t) {
  const [c, s] = [Math.cos, Math.sin].map((f) => f(t * 0.9 * aq.param("spin")));
  NUC.at
    .map(([px, py, pz, p]) => [px * c + pz * s, py, -px * s + pz * c, p])
    .toSorted((m, n) => m[2] - n[2])
    .forEach(([px, py, pz, p]) =>
      list.push(
        x + px * r,
        y - (py * 0.98 + pz * 0.17) * r,
        0,
        NUC.r * r * 1.03,
        p,
        lerp(0.42, 1, smooth((pz + 0.75) / 1.1)),
        0,
        1,
      ),
    );
}

// ── 塌：雾被压扁、一团一团吸进核里，没有雾撑着，核就挤到一起 ──
// 长度的单位是“两颗核本来隔多远”，乘上镜头凑多近（像素）就是画面上的位置。
/** 一颗核十二颗小球，六红六灰。一颗小球、一颗核多大。 */
const TWELVE = cluster(12, 3);
const BALL = 0.062;
const CORE = BALL / TWELVE.r;
/** 一个原子占多大地方：有雾撑着的时候，和只剩核的时候。 */
const WIDE = Math.sqrt(3) / 2;
const TIGHT = 2.5 * CORE * CORE;
/** 六下各塌进来多少颗：[塌完一共几颗, 从第几秒开始, 一颗接一颗花多久, 一团雾吸进核里要多久]。头两下慢，看得清是怎么塌的。 */
const WAVES = [
  [1, FALLS[0], 0, 0.34],
  [7, FALLS[0] + 0.12, 0.08, 0.24],
  [37, FALLS[1], 0.16, 0.18],
  [121, FALLS[2], 0.05, 0.13],
  [199, FALLS[3], 0.05, 0.1],
  [301, FALLS[4], 0.05, 0.1],
  [421, FALLS[5], 0.03, 0.1],
  [720, FALLS[5] + 0.03, 0.12, 0.1],
];
/** 塌完的球在画面上多大：钳口正好夹住它。 */
const HELD = 300;
const MIDDLE = [960, 622];
const LIGHT = [-0.62, 0.48, 0.62].map((v) => v / Math.hypot(0.62, 0.48, 0.62));

/** 所有的核，从正中往外排。ring 里的几颗离正中一样远。 */
const RINGS = [];
{
  const rnd = random(11);
  const all = [];
  for (let j = -18; j <= 18; j++)
    for (let i = -18; i <= 18; i++) {
      const [x, y] = [i + (j & 1 ? 0.5 : 0), j * WIDE];
      all.push({ x, y, far: Math.hypot(x, y) });
    }
  const inOrder = all.toSorted((a, b) => a.far - b.far || a.y - b.y || a.x - b.x);
  inOrder.slice(0, WAVES.at(-1)[0]).forEach((each, n) => {
    const w = WAVES.findIndex(([to]) => n < to);
    const from = w ? WAVES[w - 1][0] : 0;
    const [to, at, long, gulp] = WAVES[w];
    // 三个角度随便转一转，免得一颗颗一模一样
    const [a, b] = [rnd() * 6.283, Math.acos(2 * rnd() - 1)];
    const [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
    Object.assign(each, {
      n,
      at: at + (long * (n - from + rnd() * 0.8)) / (to - from),
      gulp,
      // 外面的站得乱一点：一起往里涌的时候，不会排成一条条线
      angle:
        Math.atan2(each.y, each.x) +
        (1.4 * (rnd() - 0.5) * smooth((each.far - 2.7) / 2)) / Math.max(each.far, 1),
      push: 1 + (1.2 * (rnd() - 0.5) * smooth((each.far - 2.7) / 2)) / Math.max(each.far, 1),
      jog: rnd() - 0.5,
      balls: TWELVE.at
        .map(([x, y, z, red]) => {
          const [p, q] = [x * ca - y * sa, x * sa + y * ca];
          const deep = q * sb + z * cb;
          return {
            x: p,
            y: q * cb - z * sb,
            z: deep,
            light: lerp(0.5, 1, smooth((deep + 0.8) / 1.2)),
            red,
            late: rnd(),
            way: rnd() * 6.28,
          };
        })
        .toSorted((one, two) => one.z - two.z),
    });
    const ring = RINGS.at(-1);
    if (ring && Math.abs(ring.far - each.far) < 1e-6) ring.list.push(each);
    else RINGS.push({ far: each.far, list: [each] });
  });
}

/** 从正面看地球（东经 96 度、北纬 18 度），每一处的颜色，给一颗颗小球上色。先算成一张小图，画的时候只查。 */
const VIEW = 256;
const EARTH = await (async () => {
  const picture = new Image();
  picture.crossOrigin = "anonymous";
  picture.src = aq.asset("land");
  await picture.decode();
  const small = new OffscreenCanvas(512, 256).getContext("2d", { willReadFrequently: true });
  small.drawImage(picture, 0, 0, 512, 256);
  const map = small.getImageData(0, 0, 512, 256).data;
  const [cos, sin] = [Math.cos(Math.PI / 10), Math.sin(Math.PI / 10)];
  return Float64Array.from({ length: VIEW * VIEW }, (_, i) => {
    let x = ((i % VIEW) + 0.5) / (VIEW / 2) - 1;
    let y = (Math.floor(i / VIEW) + 0.5) / (VIEW / 2) - 1;
    const out = Math.max(1, Math.hypot(x, y) * 1.001);
    x /= out;
    y /= out;
    const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
    const north = Math.asin(clamp(y * cos + z * sin, -1, 1)) / Math.PI;
    const east = 96 / 360 + Math.atan2(x, z * cos - y * sin) / (2 * Math.PI) + 0.5;
    const at = 4 * (Math.floor((0.5 - north) * 255) * 512 + (Math.floor((east + 1) * 512) % 512));
    return paint(...[0, 1, 2].map((c) => (map[at + c] / 255) * 1.4));
  });
})();
/** 球面上朝 (x, y) 的那一处，地球是什么颜色。 */
const ground = (x, y) =>
  EARTH[
    Math.floor(((y + 1) / 2) * (VIEW - 0.01)) * VIEW + Math.floor(((x + 1) / 2) * (VIEW - 0.01))
  ];

/** 压到几成高。 */
const pressed = (t) =>
  1 - 0.26 * seg(t, 2.8, 3.14, ease.inOutQuad) - 0.05 * seg(t, 3.7, 4.3, ease.inQuad);

/** t 时每一颗核在哪、雾收了几成、挤紧了几成；和挤紧的一共多大一团，连上刚空出来的地方有多大。 */
function gather(t) {
  const flat = pressed(t);
  let total = 0;
  let empty = 0;
  for (const { list } of RINGS)
    for (const each of list) {
      each.fog = seg(t, each.at - each.gulp, each.at, ease.inQuad);
      // 雾快没了，核才开始往里掉
      each.fall = seg(t, each.at - each.gulp * 0.25, each.at + each.gulp * 0.7, ease.inOutQuad);
      total += each.fall;
      empty += each.fog - each.fall;
    }
  const big = Math.sqrt((total * TIGHT) / (2 * Math.PI));
  let inside = 0;
  let before = 0;
  for (const { far, list } of RINGS) {
    let here = 0;
    for (const each of list) here += each.fall;
    const middle = before + list.length / 2;
    const u = total > 0 ? clamp((inside + (far ? here / 2 : 0)) / total) : 0;
    const fog = Math.max(0, middle - inside - here / 2) * WIDE;
    const [skin, out] = [big * big * (2 * u - u * u), fog / Math.PI];
    const start = (middle * WIDE) / Math.PI;
    for (const each of list) {
      const loose = out * lerp((far * far) / start, 1, each.fall) * each.push;
      const r = Math.sqrt(skin + loose);
      const a = each.angle + (each.fall * each.jog * 0.35 * CORE) / Math.max(r, CORE);
      each.px = Math.cos(a) * r;
      each.py = Math.sin(a) * Math.sqrt(skin + loose * lerp(flat, 1, each.fall) ** 2);
      each.pz = big * (1 - u) * each.fall;
    }
    inside += here;
    before += list.length;
  }
  return [big, Math.sqrt(big * big + (Math.max(0, empty) * WIDE) / Math.PI)];
}

/** 镜头凑多近：两颗核本来隔多远，是几个像素。 */
function near(t, big) {
  const come = spring(t - 2.4 + 0.03, { freq: 2.4, damping: 0.8 });
  const free =
    Math.log(400) +
    0.42 * (1 - come) -
    0.05 * seg(t, 2.8, 3.5) -
    0.3 * seg(t, 3.56, 3.88, ease.inOutQuad) -
    0.72 * seg(t, 3.94, 4.4, ease.inOutQuad);
  const held = Math.log(HELD / Math.max(big, 0.2));
  return Math.exp(lerp(free, held, smooth((t - 4.2) / 0.1)));
}

/** 夹住一块往里塌，塌成一颗球；钳口松开，这颗球就是整个地球。 */
function collapse(t, q, post) {
  hide(".aim", ".lead", ".core");
  const [big, bare] = gather(t);
  const Z = near(t, big);
  const done = FALLS[5] + 0.06;
  const away = seg(t, done, 4.8, ease.inOutQuad);
  const rise = seg(t, done, 4.64, ease.outQuad);
  const drop = seg(t, 4.62, 4.8, ease.inQuad);
  const [x, y, R] = ball.circle(
    lerp(MIDDLE[0], land.x, away) + q[0],
    lerp(lerp(MIDDLE[1], 392, rise), land.y, drop) + q[1],
    lerp(big * Z, land.r, away),
  );
  const k = big > 0 ? R / big : Z;
  // 最后一口：满屏的雾全吸进球里，露出后面的星空
  const last = seg(t, FALLS[5] + 0.02, FALLS[5] + 0.2, ease.inOutQuad);
  const fog = lerp(1350, R * 0.9, last);
  if (fog < 1130) {
    S.earth({
      d: W.dense * 1e3,
      x,
      y,
      r: R,
      lon: 97 + 9 * (t - 4.8),
      lat: 18,
      clouds: 0,
      lights: 0,
      glow: 0.3,
      exposure: 0.8,
      sun: [-0.62, 0.48, 0.62],
      milky: 0.5,
      stars: 1.5,
      galaxy: { turn: 60, tilt: 14, roll: 30 },
    });
  }
  // 钳口张多开；被钳口挡住的地方，雾不用画
  const gap = opening(t, seg(t, done - 0.02, done + 0.2, ease.inQuad));
  const middle = MIDDLE[1] + q[1];
  const rows = [middle - gap * 1.12 - 12, middle + gap * 1.12 + 12];
  if (last < 1)
    A.dive({
      rows,
      x,
      y,
      t,
      show: 1,
      paper: false,
      // 雾收走了的地方是空的，发白。后面几下挨得太近，深色的核在白底上来回会闪：从第二下起底色暗一档，不再忽明忽暗
      halo: smooth(bare / 0.4) * lerp(0.92, 0.35, thin(t)) * (1 - seg(last, 0.1, 0.8)),
      wide: Math.max(bare * k * 0.95, 1100 * thin(t), 1),
      within: last > 0 ? [x, y, fog, lerp(260, 40, last)] : undefined,
    });
  atoms(t, x, y, k, R, last < 1 ? fog : 0, rows);
  jaws(q, gap);
  post.bloom = 0.5 * last;
  post.vignette = lerp(0.1, 0.5, last);
  post.zoom = [x, y, 0.025 * Math.sin(Math.PI * seg(t, FALLS[5], 4.62))];
}

/** 球面上朝 (x, y, z) 的那一处，太阳照得多亮。 */
const sunny = (x, y, z) => clamp((x * LIGHT[0] + y * LIGHT[1] + z * LIGHT[2]) * 1.2 + 0.1);
/** 灰的小球从正中往外一颗颗变回地球的颜色：离正中 far（边上是 1）的这一颗，变了多久。刚变的那一下亮。 */
const woke = (t, far, late) => t - 4.44 - 0.13 * far - 0.03 * late;
const glowing = (wave) => (wave > 0 ? Math.exp(-wave * 16) : 0);

const ELECTRON = paint(0.1, 0.36, 1);
/** 这一帧的小球，一颗八个数，见 A.balls。 */
const drawn = new Float32Array(8 * 16000);
let used = 0;
function put(x, y, dull, r, color, light, glow, alpha) {
  if (used === drawn.length) return;
  drawn[used] = x;
  drawn[used + 1] = y;
  drawn[used + 2] = dull;
  drawn[used + 3] = r;
  drawn[used + 4] = color;
  drawn[used + 5] = light;
  drawn[used + 6] = glow;
  drawn[used + 7] = alpha;
  used += 8;
}

/** 越压越狠，雾越来越薄：第二下起雾小一圈、淡一点，不再变回深蓝。 */
const thin = (t) => seg(t, FALLS[1] - 0.12, FALLS[1] + 0.12, ease.inOutQuad);

/** 所有的雾和小球。(X, Y) 是正中，k 是一个长度单位几个像素，R 是挤成的那团多大，fogged 是雾还剩多大一圈。 */
function atoms(t, X, Y, k, R, fogged, rows) {
  const alpha = 1 - seg(t, 4.62, 4.76, ease.inOutQuad);
  if (alpha <= 0) return;
  used = 0;
  const clouds = [];
  const flat = pressed(t);
  const squash = (1 - flat) / 0.26;
  const small = BALL * k;
  const shell = R / k;
  // 挤成一整颗以后，表面抹平，按太阳的方向分出明暗，再一颗颗变回地球的颜色
  const even = seg(t, 4.16, 4.4, ease.inOutQuad);
  const day = lerp(0.6, 1, seg(t, 4.3, 4.5));
  const packed = seg(shell, CORE, 2 * CORE);
  // 缝里看见的是更后面的球：垫一块暗的，再垫一层球
  const under = lerp(shell - 1.2 * CORE, shell, even);
  if (under > 0) {
    put(X, Y, 1, under * k, 0, 0.12, 0, alpha);
    const all = (2 * Math.PI * under * under) / (3.2 * BALL * BALL);
    for (let i = Math.floor(all); i >= 0; i--) {
      const nz = 1 - i / all;
      const out = Math.sqrt(1 - nz * nz);
      const nx = Math.cos(i * 2.39996) * out;
      const ny = Math.sin(i * 2.39996) * out;
      const wave = woke(t, out, (i * 0.618) % 1);
      const away = (under - BALL) * k;
      const color = wave > 0 ? ground(nx, ny) : 0;
      const light = 0.76 * lerp(1, sunny(nx, ny, nz), day);
      put(X + nx * away, Y - ny * away, 0, small, color, light, 0.7 * glowing(wave), alpha);
    }
  }
  // 从外往里画：越靠正中，离镜头越近
  for (let g = RINGS.length - 1; g >= 0; g--)
    for (const each of RINGS[g].list) {
      const x = X + each.px * k;
      const y = Y + each.py * k;
      if (Math.abs(x - 960) > 960 + k * 0.9 || Math.abs(y - 540) > 540 + k * 0.7) continue;
      const seen = fogged ? smooth((fogged - Math.hypot(x - X, y - Y)) / (k * 0.8)) : 0;
      if (each.fog < 1 && seen > 0) {
        const size = 0.6 * k * (1 - 0.8 * each.fog) * seen * lerp(1, 0.62, thin(t));
        clouds.push(x, y, size * (1 + 0.1 * squash), size * lerp(1, flat * 0.86, squash));
        clouds.push(each.n, each.fog, 1, 0.25 * thin(t));
      }
      if (each.fall < 1) {
        if (fogged) nearby(t, each, x, y, k, flat, shell, even, packed * day);
        continue;
      }
      for (const one of each.balls) {
        if (!settle(each, one, shell, even)) continue;
        const [wx, wy, nx, ny, nz] = spot;
        const wave = woke(t, Math.hypot(nx, ny), one.late);
        const own = lerp(lerp(0.75, 1, one.light), 1, even) * lerp(1, sunny(nx, ny, nz), day);
        put(
          X + wx * k,
          Y + wy * k,
          0,
          small * 1.02,
          wave > 0 ? ground(nx, ny) : 0,
          lerp(one.light, own, packed),
          hotness(t, each, one) + 0.7 * glowing(wave),
          alpha,
        );
      }
    }
  A.clouds(clouds, { t: t * 2.4, rows });
  A.balls(drawn.subarray(0, used), seg(t, 4.3, 4.5));
}
/** 一颗红球第几秒吃进一颗电子；吃进去的那一下亮。 */
const hitAt = ({ at, gulp }, one) => at + gulp * (0.4 * one.late - 0.3);
const hotness = (t, each, one) =>
  one.red && t >= hitAt(each, one) ? 0.95 * Math.exp((hitAt(each, one) - t) * 15) : 0;

/** 挤进去以后，一颗小球待在哪：[左右, 上下, 朝哪边（三个数，y 向上）]。 */
const spot = [0, 0, 0, 0, 0];
/** 算好放进 spot；埋在里面、看不见的给回 false。先往里沉半颗核，再抹到同一个球面上。 */
function settle({ px, py, pz }, one, shell, even) {
  const sink = 1 - (0.55 * CORE) / (Math.hypot(px, py, pz) || 1);
  const x = px * sink + one.x * CORE;
  const y = py * sink + one.y * CORE;
  const z = pz * sink + one.z * CORE;
  const l = Math.hypot(x, y, z) || 1e-6;
  if (even > 0 && (z < 0 || l < shell - lerp(2, 1, even) * CORE)) return false;
  const to = lerp(l, shell - BALL * 0.9, even) / l;
  spot[0] = x * to;
  spot[1] = y * to;
  spot[2] = x / l;
  spot[3] = -y / l;
  spot[4] = z / l;
  return true;
}

/** 还没挤进去的一颗核：一颗电子钻进一颗红球，红的当场变灰。 */
function nearby(t, each, x, y, k, flat, shell, even, day) {
  const { fall, at, gulp } = each;
  const turn = (Math.min(t, at) - at) * 1.5;
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const rows = each.balls
    .map((one) => [one.x * c + one.z * s, one.y, one.z * c - one.x * s, one])
    .toSorted((a, b) => a[2] - b[2]);
  const small = BALL * k;
  for (const row of rows) {
    const one = row[3];
    const red = one.red && t < hitAt(each, one) ? 1 : 0;
    let light = lerp(0.5, 1, smooth((row[2] + 0.8) / 1.2));
    row[0] = x + row[0] * CORE * k;
    row[1] = y + row[1] * CORE * k;
    if (fall > 0 && settle(each, one, shell, even)) {
      row[0] = lerp(row[0], x + (spot[0] - each.px) * k, fall);
      row[1] = lerp(row[1], y + (spot[1] - each.py) * k, fall);
      const own =
        lerp(lerp(0.75, 1, light), 1, even) * lerp(1, sunny(spot[2], spot[3], spot[4]), day);
      light = lerp(light, own, fall);
    }
    put(row[0], row[1], 0, small * 1.02, red, light, hotness(t, each, one), 1);
  }
  for (const row of rows) {
    const one = row[3];
    const go = seg(t, hitAt(each, one) - gulp * 0.8, hitAt(each, one));
    if (!one.red || go <= 0 || go >= 1) continue;
    // 雾里凝出来的一滴，绕着弯越掉越快
    const away = 0.4 * (1 - go ** 2.2) * k;
    const a = one.way + 1.1 * (1 - go);
    const r = small * 0.46 * seg(go, 0, 0.25);
    put(row[0] + Math.cos(a) * away, row[1] + Math.sin(a) * away * flat, 0, r, ELECTRON, 1, 0.2, 1);
  }
}

/** 上下两只钳口：越压越紧，每塌一下合一格；塌完了弹开。 */
function opening(t, open) {
  const enter = 1 - spring(t - 2.56, { freq: 2.4, damping: 0.85 });
  const bite = FALLS.reduce(
    (sum, at, i) =>
      sum + [7, 5, 3, 3, 2, 2][i] * spring(t - at + 0.005, { freq: 6.5, damping: 0.4 }),
    0,
  );
  const press = lerp(HELD + 96, HELD + 22, seg(t, 2.8, 3.16, ease.inOutQuad));
  return press - bite + 700 * enter + 760 * open;
}
function jaws(q, gap) {
  if (gap > 900) return;
  S.earth({
    d: 12742e6,
    x: -600,
    y: MIDDLE[1] + q[1],
    r: 1,
    dim: 0,
    glow: 0,
    alpha: true,
    over: true,
    exposure: 1,
    sun: [-0.62, 0.48, 0.62],
    jaws: {
      size: 1560,
      dx: 1550 + q[0],
      dy: 0,
      open: gap,
      angle: -90,
      yaw: 0.02,
      mm: 71.5,
      slide: 0,
      key: 1.05,
      fill: 1,
      blue: 0.7,
      opacity: 1,
    },
  });
}

const hide = (...names) => names.forEach((name) => ($(name).style.opacity = 0));

/** 一格一格的雾；扎进去十万倍，才看见核。 */
function dive(t, q, post) {
  const e = shot.far(t);
  const zoom = 10 ** e;
  const open = t < 0.16 ? opened(t) : 0;
  const grow =
    (1 + 0.5 * Math.exp(-t * 13)) *
    (1 + 0.1 * t + 0.07 * spring(t - 0.4, { freq: 1.9, damping: 0.6 }));
  const [gx, gy] = [MID[0] + q[0], MID[1] + q[1]];
  if (open)
    S.earth({
      d: 1200e3,
      x: 960,
      y: 540,
      r: 4300,
      lon: 41,
      lat: 18,
      clouds: 0,
      glow: 0,
      exposure: 0.7,
    });
  A.dive({ x: gx, y: gy, open });
  const inside = smooth((e - 0.25) / 0.55);
  if (inside < 1) {
    const list = [];
    const [w, h] = [600 * grow * zoom, 520 * grow * zoom];
    for (let j = -2; j <= 2; j++)
      for (let i = -3; i <= 3; i++) {
        const [x, y] = [gx + (i + (j & 1 ? 0.5 : 0)) * w, gy + j * h];
        const r = 345 * grow * zoom;
        if (Math.abs(x - 960) > 960 + r * 1.9 || Math.abs(y - 540) > 540 + r * 1.9) continue;
        list.push(x, y, r, r, i + j * 7 + 40, 0, 0.42, 0);
      }
    A.clouds(list, { t: t * 2, open });
  }
  if (inside > 0)
    A.dive({
      x: gx,
      y: gy,
      zoom,
      t,
      show: inside,
      paper: false,
      halo: smooth((e - 3.1) / 1.6) * 0.8,
      rush: clamp(speedOf(shot.far, t) / 9),
    });
  const balls = [];
  const r = Math.max(5 * smooth((e - 0.9) / 0.6), (205 * zoom) / 1e5);
  if (r > 14) nucleus(balls, gx, gy, r, t);
  else if (r > 0.05) balls.push(gx, gy, 0, r, 1, 1.1, 0.1, 1);
  A.balls(balls);
  // 还是一粒针尖的时候，圈出来
  const ring = spring(t - 1.0, { freq: 3.2, damping: 0.6 });
  const rr = Math.max(lerp(330, 44, ring), (205 * zoom) / 1e5 + 40);
  const shown = t >= 1 ? Math.min(ring, 1) * (1 - seg(t, 1.5, 1.6)) : 0;
  const tag = $(".core");
  tag.textContent = aq.param("name");
  for (const each of [$(".aim"), $(".lead"), tag]) each.style.opacity = shown;
  $(".aim").setAttribute("cx", gx);
  $(".aim").setAttribute("cy", gy);
  $(".aim").setAttribute("r", rr);
  $(".lead").setAttribute("d", `M${gx + rr * 0.71} ${gy - rr * 0.71}l62 -62h34`);
  tag.style.left = `${gx + rr * 0.71 + 112}px`;
  tag.style.top = `${gy - rr * 0.71 - 104}px`;
  post.zoom = [gx, gy, 0.05 * smooth(e / 0.8) * smooth((5 - e) / 1.2)];
}

/** 天平：一整团雾，抵不过一颗核。 */
function weigh(t, q) {
  hide(".aim", ".lead", ".core");
  const s = t - TO;
  const clear = seg(t, 1.6, 1.86, ease.inOutQuad);
  A.dive({ x: MID[0], y: MID[1], zoom: 1e5, t, show: 1 - clear, halo: 0.8 });
  const up = spring(s - 0.02, { freq: 2.6, damping: 0.72 });
  const k = spring(t - 1.975, { freq: 2.5, damping: 0.36 });
  const bx = 1306 + q[0];
  const by = lerp(1500, 330, up) + q[1];
  const side = t > 2 ? 0.1 * Math.sin((t - 2) * 11) * Math.exp(-(t - 2) * 2.6) : 0;
  const off = 900 * seg(t, 2.3, 2.4, ease.inQuad);
  scale.at([bx - 410, by + off - 90, bx + 410, by + off + 700], [bx, by + off]);
  const [sx, sy, sk] = scale.put(bx, by + off);
  const at = A.balance({
    x: sx,
    y: sy,
    scale: sk,
    yaw: 0.26 + 0.12 * s,
    pitch: 0.21,
    angle: 0.215 * k - 0.035 * seg(t, 1.8, 1.95, ease.inOutQuad) * (1 - k),
    sway: [side, -side * 1.3],
    room: 0,
    blob: [60, 74],
  });
  const fly = seg(t, 1.6, 1.9, ease.inOutCubic);
  const drop = seg(t, 1.9, 2.0, ease.inQuad);
  const rest = at[0][1] - 72;
  const ny = t < 2 ? lerp(lerp(MID[1], rest - 192, fly), rest, drop) : rest;
  // 核一落，雾被掀起来
  const p = (t - 2.02) * 3.3;
  const hop = t > 2 ? 210 * Math.max(0, p - p * p) : 0;
  const g = seg(t, 1.6, 1.88, ease.inOutCubic);
  const r = lerp(900, 122, g) * lerp(0.6, 1, seg(t, 1.7, 1.84));
  const wide = 1 + 0.1 * Math.exp(-((t - 2) ** 2) * 200);
  const tall = 1 - 0.13 * Math.exp(-((t - 2.3) ** 2) * 160);
  if (t > 1.68)
    A.clouds(
      [
        lerp(MID[0], at[1][0], g),
        lerp(MID[1], at[1][1] - 96, g) - hop,
        r * wide,
        r * tall,
        3,
        0,
        0.75,
        0.5 * (1 - seg(t, 1.68, 1.86)),
      ],
      { t: t * 2.4 },
    );
  const balls = [];
  nucleus(balls, ...core.circle(lerp(MID[0], at[0][0], fly), ny, lerp(210, 74, fly)), t);
  A.balls(balls);
}

frame((t) => {
  const q = shot.shake(t);
  const post = { bloom: 0, vignette: 0.1 };
  S.begin();
  if (t < TO) dive(t, q, post);
  else if (t < 2.4) weigh(t, q);
  else collapse(t, q, post);
  S.end(post);
});
