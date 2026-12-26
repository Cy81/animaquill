// 开头每个字落下时演一下自己的意思：很小的一声，藏在键盘后面。seed 是第几个字，1 是“做”，15 是“走”。
import { glide, perc, smooth } from "./dsp.js";
import { metal, note, wood } from "./tune.js";
const { exp, sin, PI } = Math;

const S16 = 0.09375;
const brick = (k, S, at, f, g = 1, pan = 0) => {
  S.add(k.strike(0.08, f, wood(0.35), { contact: 0.16, grit: 0.4 }), at, 0.9 * g, pan);
  S.add(
    k.strike(0.06, f * 3.7, metal(0.03), { contact: 0.1, grit: 0.3 }),
    at + 0.004,
    0.35 * g,
    pan,
  );
  S.add(k.tick(4200, 1.2, 0.0012), at, 0.7 * g, pan);
};

const ACTS = {
  做(k, S) {
    [
      [0.047, 920],
      [0.141, 1160],
      [0.44, 1040],
      [0.628, 1310],
    ].forEach(([at, f], i) => brick(k, S, at, f, i < 2 ? 1 : 0.45, i % 2 ? 0.5 : -0.5));
  }, // 积木一块块扣上，之后还在搭
  一(k, S) {
    // 激光收回来
    const f = (t) => glide(3400, 330, (t / 0.3) ** 0.7);
    S.add(
      k.env(
        k.fm(0.36, f, 1.01, (t) => 1.6 * exp(-t / 0.12)),
        (t) => smooth(t / 0.004) * exp(-t / 0.09),
      ),
      0.01,
      0.7,
      (t) => 0.7 - 3 * t,
    );
  },
  条(k, S) {
    // 胶片哗啦啦收进去，越来越慢
    for (let t = 0, gap = 0.011; t < 0.32; t += gap, gap *= 1.07) {
      S.add(k.tick(k.range(2200, 3600), 1.6, 0.0016), t, 0.9 * (1 - t / 0.42), 0.6 - 2 * t);
      S.add(
        k.strike(0.03, 640, wood(0.25), { contact: 0.2 }),
        t,
        0.5 * (1 - t / 0.42),
        0.6 - 2 * t,
      );
    }
  },
  宣(k, S) {
    for (const [at, g] of [
      [0.022, 1],
      [0.1875, 0.5],
    ]) {
      S.add(k.sat(k.thump(0.14, 260, 105, 0.014, 0.04, 0.003), 3), at, g);
      S.duo(() => k.env(k.bp(k.noise(0.08), 620, 1.4), perc(0.004, 0.018)), at, 0.7 * g);
    }
  }, // 喇叭的纸盆
  传(k, S) {
    [0, 0.045, 0.09].forEach((at, i) =>
      S.add(
        k.env(k.sine(0.07, note(31 + i * 2) * 1), (t) => smooth(t / 0.003) * exp(-t / 0.016)),
        0.01 + at,
        0.8 - i * 0.24,
        (i - 1) * 0.8,
      ),
    );
  }, // 信号一圈一圈
  片(k, S) {
    [
      [0.049, 1],
      [0.236, 0.8],
      [0.424, 0.6],
    ].forEach(([at, g], i) => {
      S.add(
        k.env(
          k.sine(0.09, (t) => glide(340, 760, t / 0.06)),
          perc(0.002, 0.024),
        ),
        at,
        g,
        -0.4 + i * 0.4,
      );
      S.add(k.tick(2100, 1, 0.0018), at, 0.4 * g, -0.4 + i * 0.4);
    });
  }, // 片子里的小球一路弹过去
  逗号(k, S) {
    [
      [0.165, 1],
      [0.33, 0.5],
    ].forEach(([at, g]) => S.add(k.drop(0.07, 720, 0.35, 0.013), at, g, 0.4));
  },
  前(k, S) {
    S.duo(
      (s) =>
        k.env(
          k.bp(k.noise(0.2), (t) => glide(700, 4600, t / 0.09) * (1 + 0.05 * s), 1.4),
          (t) => smooth(t / 0.05) * exp(-Math.max(0, t - 0.055) / 0.025),
        ),
      0,
      1.4,
      1,
    );
  }, // 冲着脸来
  三(k, S) {
    S.add(
      k.env(k.sine(0.1, 1000), (t) => smooth(t / 0.003) * smooth((0.075 - t) / 0.006)),
      0.012,
      0.45,
    );
  }, // 老片头倒数的那声“嘀”
  秒(k, S) {
    [0, S16].forEach((at, i) => {
      S.add(
        k.strike(0.06, i ? 1750 : 2150, metal(0.05), { contact: 0.1, grit: 0.4 }),
        at,
        0.9,
        0.3,
      );
      S.add(k.strike(0.05, 610, wood(0.4), { contact: 0.2 }), at, 0.8, 0.3);
    });
  },
  让(k, S) {
    S.duo(
      () =>
        k.env(
          k.bp(k.noise(0.12), (t) => glide(1300, 3200, t / 0.06), 1.8),
          (t) => smooth(t / 0.03) * exp(-Math.max(0, t - 0.035) / 0.016),
        ),
      0,
      1.2,
      0.5,
    );
  }, // 侧身，衣服蹭一下
  人(k, S) {
    S.add(k.strike(0.08, 340, wood(0.8), { contact: 0.6, grit: 0.6 }), 0, 1);
    S.add(k.tick(1500, 0.8, 0.004), 0.006, 0.7);
  }, // 迈出一步，页就被划走了
  划(k, S) {
    S.add(
      k.env(
        k.bp(k.noise(0.12), (t) => glide(6800, 1500, t / 0.07), 1.6),
        (t) => smooth(t / 0.003) * exp(-t / 0.026),
      ),
      0,
      1.5,
      (t) => 0.8 - 14 * t,
    );
  },
  不(k, S) {
    for (let i = 0; i < 24; i++) {
      const x = (i / 24) ** 1.6;
      S.add(
        k.strike(0.05, k.range(700, 3200) * (1 + x), wood(0.35), { contact: 0.1, grit: 0.9 }),
        0.004 + 0.13 * x,
        (1 - 0.8 * x) * k.range(0.5, 1),
        k.range(-1, 1) * x,
      );
    }
  }, // 底板裂开
  走(k, S) {
    // 小跑两步，刹不住，鞋底一声吱
    [0, 0.045].forEach((at, i) => {
      S.add(k.strike(0.05, 420, wood(0.6), { contact: 0.4, grit: 0.6 }), at, 0.8, 0.7 - i * 0.4);
      S.add(k.tick(1800, 1, 0.002), at, 0.6, 0.7 - i * 0.4);
    });
    S.add(
      k.env(
        k.bp(
          k.sum(
            k.saw(0.12, (t) => glide(1350, 1850, t / 0.05) * (1 + 0.03 * sin(2 * PI * 47 * t))),
            k.scale(k.noise(0.12), 0.4),
          ),
          2300,
          3,
        ),
        (t) => smooth(t / 0.008) * smooth((0.085 - t) / 0.035),
      ),
      0.092,
      0.8,
      0.1,
    );
  },
};
const LIST = Object.values(ACTS);

export const acts = {
  演字(k, { D, seed }) {
    const S = k.stereo(D);
    LIST[(((seed - 1) % LIST.length) + LIST.length) % LIST.length](k, S);
    S.each((c) => k.hp(c, 150));
    S.verb(0.12, { time: 0.18, damp: 6000, size: 0.35, low: 300 });
    return [S, { air: 0.6, loud: 0.11, tail: 0.02 }];
  },
};
