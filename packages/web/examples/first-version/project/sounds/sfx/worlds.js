// 圆形蒙太奇的十五个世界，各有各的材质；第十六个“硬币”是别的镜头用的。先按名字写，WORLDS 里是出场的顺序（seed 1 起）。
// 前四个各一拍，底下垫着“大字砸下来”，一下比一下满；第五个起变轻变短，底下是一串越滚越高的鼓点；最后一个 60 毫秒内过完，留出静。
// 都照真东西发声的道理写：撞击 = 极短的宽带噪声（接触）+ 几个不成整数倍、各自衰减的共鸣（材质）+ 第二次接触。
import { clamp, glide, perc, smooth, bump } from "./dsp.js";
import { boom, press } from "./boom.js";
import { glass, metal, note, wood } from "./tune.js";
const { exp, sin, abs, PI, floor, pow } = Math;

/** 两件硬东西碰一下：list 是 [赫兹, 响度, 衰减秒]，每一下的音高、响度都差一点；snap 是接触那一瞬间的噪声有多响。 */
const hit = (
  k,
  list,
  { contact = 0.12, grit = 0.4, snap = 0.6, bright = 5200, dull = 0.0011, off = 0.03 } = {},
) => {
  const own = list.map(([f, g, d]) => [f * k.range(1 - off, 1 + off), g * k.range(0.75, 1.2), d]),
    sec = Math.min(0.3, Math.max(...list.map((m) => m[2])) * 7);
  return k.sum(
    k.strike(sec, 1, own, { contact, grit }),
    k.scale(k.tick(bright * k.range(0.92, 1.08), 0.7, dull), snap),
  );
};
/** 一串极短的宽带碎响：list 是 [第几秒, 响度, 衰减秒]，硬东西一连串地碰、裂都是这样。 */
const cracks = (k, sec, list) => {
  const x = new Float32Array(k.len(sec));
  for (const [at, g, d] of list) {
    const from = k.len(at),
      m = d * k.rate;
    for (let j = 0; j < m * 6 && from + j < x.length; j++)
      x[from + j] += g * exp(-j / m) * (k.rnd() * 2 - 1);
  }
  return x;
};
/** 一口气：左右各一团粉噪声，亮度从 a 滑到 b。 */
const breath = (k, S, { sec, a, b, over, q = 0.8, shape, gain }) =>
  S.duo(
    () =>
      k.env(
        k.bp(k.pink(sec), (t) => glide(a, b, t / over), q),
        shape,
      ),
    0,
    gain,
  );

/** 一间小屋子：左右各六次早期反射，越晚越闷越轻。比整套混响快几十倍，这么短的声音听不出差别。 */
const room = (k, S, g) => {
  const wet = (x, times) => {
    const out = new Float32Array(x.length),
      a = 0.45;
    times.forEach((ms, j) => {
      const d = k.len(ms / 1000),
        v = pow(0.72, j) * (j % 2 ? -1 : 1);
      for (let i = d; i < out.length; i++) out[i] += x[i - d] * v;
    });
    let low = 0,
      deep = 0;
    for (let i = 0; i < out.length; i++) {
      low += a * (out[i] - low);
      deep += 0.04 * (low - deep);
      out[i] = (low - deep) * g * 2;
    }
    return out;
  };
  const l = wet(S.r, [7.1, 12.7, 19.3, 28.9, 41.3, 57.1]),
    r = wet(S.l, [8.3, 14.9, 22.1, 31.7, 45.7, 61.9]);
  for (let i = 0; i < l.length; i++) {
    S.l[i] += l[i];
    S.r[i] += r[i];
  }
};

const V = {
  落日: { air: 2.4, warm: 0.35, top: 2500, rise: 0.065, fall: 0.13 },
  齿轮: {
    gap: 0.017,
    slow: 1.06,
    f: 2800,
    ring: 0.0025,
    body: 0.5,
    back: 0.45,
    backAt: 0.008,
    snap: 2,
    bright: 4200,
    dull: 0.002,
  },
  唱片: {
    first: 0.13,
    second: 0.091,
    speed: 2.557,
    pitch: 149.947,
    noise: 0.217,
    F1: 826.604,
    F2: 1200,
    bend: 1.111,
  },
  土星: { air: 2.6, ring: 0.035, a: 800, b: 3000, turn: 0.062 },
  饼图: { crisp: 0.69, board: 375, wet: 0.24, at: 0.0015, ring: 0.62, snap: 2.5 },
  眼睛: { air: 2.6, spark: 0.03, at: 0.025, width: 0.02 },
  像素: { width: 0.25, first: 0.055, decay: 0.08, top: 12000 },
  水墨: {
    f: 950,
    rise: 0.5,
    decay: 0.032,
    at: 0.003,
    run: 0.2,
    splash: 0.7,
    second: 0.35,
    secondAt: 0.075,
    room: 0.35,
  },
  开关: {
    gap: 0.0275,
    f: 2444.0927,
    ring: 0.0019,
    body: 0.55,
    bodyF: 500.0132,
    second: 0.5,
    snap: 1.9172,
    dull: 0.0012,
  },
  篮球: {
    f: 100,
    decay: 0.022,
    deep: 0.7,
    stay: 0.0045,
    skin: 1,
    skinF: 640,
    q: 9,
    slap: 1.2,
    room: 0.9,
  },
  月亮: { air: 1, bell: 0.12 },
  披萨: {
    crust: 1.4,
    pull: 1.0,
    n: 130,
    long: 0.14,
    thin: 1.15,
    bite: 0.065,
    rare: 6,
    d: 0.0018,
    tq: 1.3,
    from: 0.12,
    to: 0.3,
    lo: 1200,
    hi: 5200,
    q: 2.5,
    hiss: 0.35,
    f0: 750,
    f1: 1450,
  },
  车轮: { at: 0.026, width: 0.016, a: 2600, b: 750 },
  时钟: { f: 3100, ring: 0.004, caseF: 1150, caseD: 0.006, gap: 0.0045, late: 0.011, snap: 1.5 },
  镜头: {
    close: 0.03,
    back: 0.056,
    d: 0.0015,
    blade: 0.6,
    home: 0.4,
    gap: 0.0115,
    rare: 3,
    f: 1500,
    shell: 0.3,
  },
};

const kinds = {
  落日(k, S, v) {
    // 太阳沉下去：一口暖气，里面含着配乐的和弦；开头软软地碰一下，好踩在拍上
    S.add(k.env(k.bp(k.noise(0.05), 700, 0.7), perc(0.001, 0.009)), DROP, 0.9);
    breath(k, S, {
      sec: 0.5,
      a: v.top,
      b: 420,
      over: 0.3,
      shape: perc(v.rise, v.fall),
      gain: v.air,
    });
    S.duo(
      (s) =>
        k.env(
          k.lp(
            k.sum(
              ...(s < 0
                ? [
                    [0.04, 0.8],
                    [15, 0.8],
                  ]
                : [
                    [0, 0.8],
                    [7, 0.9],
                  ]
              ).map(([n, g]) => k.scale(k.saw(0.5, note(n)), g)),
            ),
            (t) => glide(2600, 420, t / 0.3),
            0.6,
          ),
          perc(v.rise * 0.8, v.fall),
        ),
      0,
      v.warm,
      0.7,
    );
  },
  齿轮(k, S, v) {
    // 棘爪一颗一颗落进齿里，越转越慢；七颗齿，颗颗不一样
    const teeth = Array.from({ length: 7 }, () =>
      hit(
        k,
        [
          [v.f, 0.8, v.ring],
          [v.f * 1.47, 0.7, v.ring * 0.8],
          [v.f * 2.09, 0.6, v.ring * 0.6],
          [v.f * 2.83, 0.4, v.ring * 0.4],
          [v.f * 0.31, v.body, 0.006],
        ],
        { snap: v.snap, bright: v.bright, dull: v.dull },
      ),
    );
    let at = 0,
      gap = v.gap;
    for (let i = 0; at < 0.36; i++, at += gap * k.range(0.96, 1.04), gap *= v.slow) {
      S.add(teeth[i % 7], at, 0.9 * pow(0.84, i), 0.35 - i * 0.05);
      S.add(
        teeth[(i * 3 + 2) % 7],
        at + v.backAt * k.range(0.85, 1.15),
        v.back * pow(0.84, i),
        0.35 - i * 0.05,
      );
    }
  },
  唱片(k, S, v) {
    // 搓碟：手推着唱片往前、拉回来，针下面是一句“啊”，推得多快声音就多高
    const rate = k.rate,
      L = 0.34,
      table = k.len(0.5),
      src = new Float32Array(table),
      hiss = k.noise(0.5);
    const voice = k.sum(
      k.saw(0.5, v.pitch, 0),
      k.saw(0.5, v.pitch * 1.5, 0.3),
      k.saw(0.5, v.pitch * 2.01, 0.6),
    );
    const a = k.bp(voice, v.F1, 3),
      b = k.bp(voice, v.F2, 4),
      c = k.bp(hiss, 3200, 0.8);
    for (let i = 0; i < table; i++) src[i] = a[i] + b[i] * 0.8 + c[i] * v.noise + voice[i] * 0.12;
    const T = v.first,
      U = v.second,
      push = (t, len) => (t <= 0 || t >= len ? 0 : pow(sin((PI * t) / len), v.bend));
    const speed = (t) =>
      v.speed * (push(t, T) - 1.05 * push(t - T, U) + 0.95 * push(t - T - U, T * 1.1));
    let at = 0.12 * rate;
    const y = k.render(L, (t) => {
      const s = speed(t + 0.01) * Math.min(1, t / 0.003);
      at += s;
      const p = clamp(at, 0, table - 2),
        j = floor(p);
      return (src[j] + (src[j + 1] - src[j]) * (p - j)) * Math.min(1, abs(s) * 1.1);
    });
    S.add(k.hp(y, 160), 0, 1.4, (t) => 0.25 * sin(t * 18));
    for (let i = 0; i < 5; i++)
      S.add(
        k.tick(k.range(2500, 6000), 1.5, 0.0006),
        k.range(0.03, 0.32),
        k.range(0.06, 0.18),
        k.range(-0.7, 0.7),
      );
  },
  土星(k, S, v) {
    // 光环绕过来：一口气从左扫到右，环上有几粒冰
    for (const s of [1, 1.5])
      S.add(
        k.env(
          k.bp(k.pink(0.5), (t) => glide(v.a * s, v.b * s, smooth(t / v.turn) * (1.35 - t)), 2.2),
          (t) =>
            smooth(t / (v.turn * 0.45)) *
            exp(-(((t - v.turn * 0.45) / (v.turn * 0.75)) ** 2) * (t > v.turn * 0.45)),
        ),
        0,
        v.air,
        (t) => 0.85 * sin(PI * (t / v.turn - 0.5)),
      );
    [24, 31, 36, 39].forEach((n, i) =>
      S.add(
        k.strike(0.4, note(n), glass(0.3), { contact: 0.4 }),
        0.008 + i * 0.034,
        v.ring * (1 - i * 0.15),
        i * 0.5 - 0.75,
      ),
    );
  },
  饼图(k, S, v) {
    // 一刀切下去：先是脆的，再落到砧板上
    for (let i = 0; i < 6; i++)
      S.add(
        k.tick(k.range(2200, 5200), 1.6, 0.0016),
        i * 0.0024 + k.range(0, 0.0012),
        v.crisp * k.range(0.5, 1),
        k.range(-0.3, 0.3),
      );
    S.add(
      hit(
        k,
        [
          [v.board, 1, 0.026 * v.ring],
          [v.board * 2.31, 0.8, 0.018 * v.ring],
          [v.board * 3.87, 0.6, 0.011 * v.ring],
          [v.board * 6.1, 0.4, 0.006 * v.ring],
          [5400, 0.12, 0.02],
        ],
        { contact: 0.25, snap: v.snap, bright: 3400, dull: 0.002 },
      ),
      v.at,
      1,
    );
    breath(k, S, {
      sec: 0.12,
      a: 5200,
      b: 2400,
      over: 0.05,
      q: 1.2,
      shape: bump(v.at + 0.045, 0.02),
      gain: 0.35 * v.wet,
    });
  },
  眼睛(k, S, v) {
    // 眨一下：睫毛带起一点风，睁开时一粒光
    breath(k, S, {
      sec: 0.22,
      a: 1100,
      b: 4000,
      over: 0.09,
      q: 1.1,
      shape: (t) => smooth(t / 0.012) * bump(v.at, v.width)(t),
      gain: v.air,
    });
    [36, 43, 48].forEach((n, i) =>
      S.add(
        k.strike(0.22, note(n), glass(0.16), { contact: 0.2 }),
        v.at + i * 0.022,
        v.spark * (1 - i * 0.2),
        i * 0.5 - 0.5,
      ),
    );
  },
  像素(k, S, v) {
    // 八位机吃到金币：两个方波音，隔一个四度
    S.add(
      k.env(
        k.lp(k.pulse(v.first, note(31), v.width), v.top),
        (t) => clamp(t / 0.0006) * clamp((v.first - t) / 0.001),
      ),
      0,
      0.5,
    );
    S.add(
      k.env(
        k.lp(k.pulse(0.3 - v.first, note(36), v.width), v.top),
        (t) => (clamp(t / 0.0006) * floor(15 * exp(-t / v.decay) + 0.5)) / 15,
      ),
      v.first,
      0.5,
    );
  },
  水墨(k, S, v) {
    // 一滴墨落进水里：先碰到水面，水底下闷进去一个气泡，它越缩越小，音就往上跑
    const bubble = (f, d, rise) =>
      k.env(
        k.sine(
          d * 7,
          (t) => f * (1 + rise * (1 - exp(-t / d)) + v.run * rise * Math.min(t / d, 3)),
        ),
        perc(0.0012, d),
      );
    S.add(k.tick(3800, 0.7, 0.0012), 0, v.splash);
    S.duo(() => k.env(k.bp(k.noise(0.05), 4800, 0.8), perc(0.002, 0.007)), 0, v.splash * 0.4);
    S.add(bubble(v.f, v.decay, v.rise), v.at, 1);
    S.add(bubble(v.f * 1.62, v.decay * 0.5, v.rise), v.secondAt, v.second, 0.35);
    S.add(bubble(v.f * 2.3, v.decay * 0.35, v.rise), v.secondAt + 0.034, v.second * 0.5, -0.4);
    S.verb(v.room, { time: 0.5, damp: 6000, size: 0.7, low: 300 });
  },
  时钟(k, S, v) {
    // 擒纵机构走一格：钢爪卡住、推一把、再松开，三下挤在十几毫秒里。一拍走两格：滴、答
    const half = 0.1875;
    [
      [0, 1, 1],
      [v.gap, 0.4, 1.25],
      [v.late, 0.55, 1.1],
      [half, 0.4, 0.84],
      [half + v.gap, 0.18, 1.05],
      [half + v.late, 0.24, 0.92],
    ].forEach(([at, g, r]) =>
      S.add(
        hit(
          k,
          [
            [v.f * r, 0.7, v.ring],
            [v.f * 1.71 * r, 0.6, v.ring * 0.7],
            [v.f * 2.56 * r, 0.4, v.ring * 0.45],
            [v.caseF, 0.7, v.caseD],
            [v.caseF * 1.9, 0.4, v.caseD * 0.7],
          ],
          { contact: 0.08, snap: v.snap, bright: 6500, dull: 0.0005 },
        ),
        at,
        g,
      ),
    );
  },
  篮球(k, S, v) {
    // 拍在木地板上：皮贴住地的那几毫秒里全是闷闷的噪声，它把球壳和球里那团气敲响，再一点球馆
    const push = k.env(k.lp(k.noise(0.2), 2800), (t) => (t < v.stay ? sin((PI * t) / v.stay) : 0));
    for (const [f, g, q] of [
      [v.f, v.deep, 4],
      [v.skinF, 1, v.q],
      [v.skinF * 1.47, 0.8, v.q],
      [v.skinF * 2.05, 0.6, v.q * 0.9],
      [v.skinF * 2.9, 0.4, v.q * 0.8],
    ])
      S.add(k.bp(push, f, q), 0, g * v.skin * Math.sqrt(q));
    S.add(push, 0, v.slap);
    S.add(k.thump(0.2, v.f * 1.15, v.f, 0.01, v.decay, 0.002), 0, v.deep * 0.5);
  },
  镜头(k, S, v) {
    // 单反：反光板弹上去、帘幕扫过、反光板落回来，中间全是小零件的碎响
    const list = [
      [v.close, v.blade, v.d],
      [v.back, v.home, v.d * 1.2],
    ];
    for (let at = 0; at < 0.13; at += v.gap * (0.25 + 1.5 * k.rnd()))
      list.push([
        at,
        (at ? 0.1 + pow(k.rnd(), v.rare) : 1) * (1 - 0.6 * (at / 0.13)),
        v.d * k.range(0.5, 1.6),
      ]);
    const x = k.lp(cracks(k, 0.19, list), 13000);
    // 反光板拍上去的那一下闷响：手机上听得见的是它
    for (const [at, g] of [
      [0, 1],
      [v.back, 0.7],
    ])
      S.add(
        k.strike(
          0.08,
          640,
          [
            [1, 1, 0.008],
            [1.43, 0.8, 0.007],
            [1.87, 0.6, 0.006],
          ],
          { contact: 0.4, grit: 0.8 },
        ),
        at,
        g * 0.2,
      );
    S.duo(
      (s) =>
        k.sum(k.scale(k.hp(x, 700), 0.8), k.scale(k.bp(x, v.f * (1 + s * 0.06), 1.3), v.shell)),
      0,
      1,
      0.4,
    );
  },
  披萨(k, S, v) {
    // 掰开酥皮：碎壳一簇一簇地裂；再提起一片，芝士一黏一滑地拉长、越拉越高，断了弹回来
    // 咔、嚓、嚓：没有哪一粒特别响，是一大把小裂口挤在一起，一阵紧一阵松
    for (let i = 0; i < v.n; i++) {
      const at = v.long * pow((i + k.rnd()) / v.n, v.thin),
        bite = 0.35 + 0.65 * abs(sin(PI * (at / v.bite + 0.35))),
        big =
          (0.2 + pow(k.rnd(), v.rare)) *
          bite *
          smooth(at / 0.004 + 0.3) *
          (1 - (0.6 * at) / v.long),
        f = glide(v.lo, v.hi, k.rnd()),
        pan = k.range(-0.6, 0.6);
      S.add(k.tick(f, v.tq, k.range(0.0006, v.d)), at, big * v.crust, pan);
      if (i % 3 === 0)
        S.add(
          k.strike(
            0.02,
            f * 0.5,
            [
              [1, 1, 0.003],
              [1.43, 0.7, 0.002],
            ],
            { contact: 0.25, grit: 1 },
          ),
          at,
          big * 0.8 * v.crust,
          pan,
        );
    }
    const L = v.to - v.from,
      slip = new Float32Array(k.len(L + 0.05)),
      rise = (t) => pow(clamp(t / L), 1.6);
    for (let t = 0.002; t < L; t += (1 / glide(75, 190, t / L)) * k.range(0.8, 1.2)) {
      const j = k.len(t),
        g = k.range(0.5, 1);
      for (let n = 0; n < 60 && j + n < slip.length; n++)
        slip[j + n] += g * exp(-n / 14) * (0.6 + 0.8 * (k.rnd() - 0.5));
    }
    const hiss = k.scale(k.noise(L + 0.05), v.hiss),
      src = k.sum(slip, hiss),
      wob = (t) => 1 + 0.05 * sin(2 * PI * 23 * t);
    const string = k.sum(
      k.bp(src, (t) => glide(v.f0, v.f1, rise(t)) * wob(t), v.q),
      k.scale(
        k.bp(src, (t) => glide(v.f0 * 2.3, v.f1 * 2, rise(t)) * wob(t), v.q),
        0.7,
      ),
    );
    S.add(
      k.env(string, (t) => smooth(t / 0.02) * (0.45 + 0.55 * rise(t)) * clamp((L - t) / 0.006)),
      v.from,
      3.2 * v.pull,
      (t) => (0.4 * t) / L - 0.1,
    );
    S.add(
      k.env(
        k.bp(k.noise(0.06), (t) => 600 + 900 * exp(-t / 0.012), 3),
        perc(0.001, 0.01),
      ),
      v.to,
      1.6 * v.pull,
      0.3,
    );
  },
  车轮(k, S, v) {
    // 一道掠过：只有风，从左到右，近了又远，音往下掉。60 毫秒内过完，不进小屋子
    S.add(
      k.env(
        k.sum(
          k.bp(k.pink(0.07), (t) => glide(v.a, v.b, smooth(t / 0.045)), 1.1),
          k.scale(
            k.bp(k.noise(0.07), (t) => glide(700, 330, t / 0.045), 1.5),
            0.5,
          ),
        ),
        (t) => bump(v.at, t < v.at ? v.width : v.width * 1.15)(t) * clamp(t / 0.003),
      ),
      0,
      2,
      (t) => 0.8 * sin(PI * clamp(t / (2 * v.at)) - PI / 2),
    );
  },
  硬币(k, S) {
    S.add(k.strike(0.4, 2350, metal(0.4), { contact: 0.12, grit: 0.3 }), 0, 0.8, -0.2);
    S.add(k.strike(0.3, 2420, metal(0.3), { contact: 0.12, grit: 0.3 }), 0.043, 0.45, 0.25);
    S.add(k.strike(0.1, 420, wood(0.4), { contact: 0.3 }), 0, 0.6);
  },
  开关(k, S, v) {
    // 拨动开关：弹簧过了那个点，“嗒”地拍到底
    const clack = (r) =>
      hit(
        k,
        [
          [v.f * r, 0.8, v.ring],
          [v.f * 1.58 * r, 0.6, v.ring * 0.8],
          [v.f * 2.44 * r, 0.45, v.ring * 0.55],
          [v.bodyF * r, v.body, 0.008],
          [v.bodyF * 1.9, v.body * 0.6, 0.006],
        ],
        { contact: 0.12, snap: v.snap, bright: 4800, dull: v.dull },
      );
    S.add(clack(1.25), 0, 1, -0.1);
    S.add(clack(1), v.gap, v.second, 0.1);
    S.add(clack(1.1), v.gap + 0.006, 0.25, 0.1);
  },
  月亮(k, S, v) {
    // 云让开：很轻的一口凉气，后面一点冷光
    breath(k, S, {
      sec: 0.2,
      a: 2600,
      b: 6500,
      over: 0.09,
      q: 0.9,
      shape: perc(0.005, 0.04),
      gain: v.air,
    });
    [36, 43].forEach((n, i) =>
      S.duo(
        (s) => k.strike(0.2, note(n) * (1 + s * 0.002), glass(0.25), { contact: 0.5 }),
        i * 0.02,
        v.bell * (1 - i * 0.35),
      ),
    );
  },
};
/** 硬币底下垫着的一层“咔”。 */
const shared = (k, S) => {
  S.add(k.tick(3400, 0.7, 0.0026), 0, 1.15);
  S.add(k.thump(0.1, 210, 105, 0.01, 0.018), 0, 0.75);
  S.duo(
    () =>
      k.env(
        k.bp(k.noise(0.12), (t) => glide(1400, 5200, t / 0.05), 1),
        perc(0.003, 0.018),
      ),
    0,
    0.5,
  );
};

/** 第一个字跟着回车从上面掉下来，比拍子晚一点点才落地；后面三个是顶进来的，正在拍上。 */
const DROP = 0.03;
/** 不成调的一下：几毫秒的噪声激起两三团很宽的共鸣。共鸣一细就成了牛铃和木鱼。 */
const chunk = (k, f, d, q) => {
  const x = k.env(k.noise(d * 7), (t) => smooth(t / 0.0005) * exp(-t / d));
  return press(
    k.sum(k.bp(x, f, q), k.scale(k.bp(x, f * 1.83, q), 0.8), k.scale(k.bp(x, f * 3.7, q), 0.55)),
    2.4,
  );
};
/** 大字砸下来：和全片的“砸字”是同一种实心的重东西。n 是第几个字（0 起），越往后越沉、越宽、留得越久。 */
const drop = (k, S, at, n) => {
  const deep = [1.75, 1.6, 1.45, 1.25][n];
  boom(k, S, at, { long: [0.11, 0.13, 0.15, 0.2][n], deep, bright: 1.5 });
  S.add(chunk(k, 250 * deep, 0.016 + n * 0.003, 1.2), at, 1.1);
  if (n > 1) S.duo(() => chunk(k, 420 * deep, 0.014, 1.2), at + 0.03, 0.3 * (n - 1), 0.8);
};
/** 第五个起每个世界底下的一下：一下比一下高、短，连起来像一串往上滚的鼓点。i 是 0 到 9。 */
const roll = (k, S, i, at = 0) =>
  S.add(chunk(k, glide(330, 1050, i / 9), glide(0.012, 0.005, i / 9), 2.2), at, 1);
/** 把一层声音最响的 10 毫秒调到一样响，几层才好按比例叠。 */
const even = (k, S, to = 0.3) => {
  const w = k.len(0.01);
  let best = 1e-9;
  for (let i = 0; i < S.l.length; i += w) {
    let e = 0;
    for (let j = i; j < Math.min(S.l.length, i + w); j++) e += (S.l[j] ** 2 + S.r[j] ** 2) / 2;
    best = Math.max(best, e / w);
  }
  S.each((c) => k.scale(c, to / Math.sqrt(best)));
};

export const WORLDS = [
  "落日",
  "披萨",
  "时钟",
  "唱片",
  "饼图",
  "眼睛",
  "像素",
  "水墨",
  "开关",
  "篮球",
  "月亮",
  "镜头",
  "齿轮",
  "土星",
  "车轮",
  "硬币",
];
/** 有几样的低音就是它自己（球里那团气、暖气），多留一点；其余让给底鼓。 */
const HARD = { 齿轮: 2, 开关: 1.6, 时钟: 1.6, 镜头: 2, 篮球: 1.5 },
  LOW = { 篮球: 0.85, 落日: 0.7, 披萨: 0.7, 时钟: 0.75, 唱片: 0.8 },
  AIR = {
    落日: 0.6,
    披萨: 1.2,
    时钟: 0.7,
    唱片: 0.5,
    饼图: 1.4,
    眼睛: 0,
    像素: 1.8,
    水墨: 1.8,
    开关: 1.5,
    篮球: 1.2,
    月亮: 1.2,
    镜头: 0,
    齿轮: 0,
    土星: 0.5,
    车轮: 0.6,
  };
/** 底下那一下（砸、鼓点）和材质比有多重；成品多响。 */
const UNDER = [1.2, 0.85, 1.5, 1.5, 0.6, 0.9, 0.45, 0.4, 0.6, 0.5, 0.6, 0.6, 0.6, 0.55],
  LOUDS = [
    0.21, 0.26, 0.24, 0.27, 0.17, 0.165, 0.16, 0.147, 0.15, 0.15, 0.135, 0.145, 0.14, 0.14, 0.13,
  ];

const make = (k, name, v = V[name]) => {
  const i = WORLDS.indexOf(name),
    S = k.stereo(i < 4 ? 0.5 : i < 8 ? 0.3 : i === 14 ? 0.08 : 0.2);
  kinds[name](k, S, v);
  if (name === "硬币") {
    shared(k, S);
    room(k, S, 0.16);
    return [S, { loud: 0.2, tail: 0.06, low: 0.42, air: 1.1 }];
  }
  // 全是尖的小碰撞：把最高的尖压圆，才能和别的一样响。
  if (HARD[name]) {
    let top = 1e-9;
    for (const c of [S.l, S.r]) for (let j = 0; j < c.length; j++) top = Math.max(top, abs(c[j]));
    S.each((c) => {
      for (let j = 0; j < c.length; j++) c[j] = Math.tanh((c[j] / top) * HARD[name]);
      return c;
    });
  }
  if (TOP[name]) S.each((c) => k.lp(c, TOP[name]));
  if (i < 14) {
    const low = k.stereo(0.25);
    if (i < 4) {
      drop(k, low, i ? 0 : DROP, i);
      if (i === 3)
        S.each((c) =>
          k.env(c, (t) => 1 - 0.46 * smooth((t - 0.04) / 0.05) - 0.24 * smooth((t - 0.18) / 0.06)),
        );
    } else roll(k, low, i - 4, i === 5 || i === 13 ? 0.03 : 0);
    even(k, S, 0.3);
    even(k, low, 0.3 * UNDER[i]);
    S.join(low);
    if (i === 3) S.join(low, 0.1875, 0.4);
  }
  // 都在同一间小屋子里响，十五种材质才像一家的。
  if (name !== "水墨" && name !== "车轮") room(k, S, 0.16);
  return [S, { loud: LOUDS[i], tail: i < 8 ? 0.05 : 0.03, low: LOW[name] ?? 0.42, air: AIR[name] }];
};
/** 太亮的几样收一收，五千赫以上不超过两成。 */
const TOP = {
  披萨: 9000,
  时钟: 5000,
  唱片: 6000,
  饼图: 5000,
  眼睛: 5000,
  开关: 5000,
  月亮: 4500,
  镜头: 4500,
  齿轮: 4500,
  土星: 5000,
};
export const worlds = {
  切换: (k, { seed }) =>
    make(k, WORLDS[(((seed - 1) % WORLDS.length) + WORLDS.length) % WORLDS.length]),
};
