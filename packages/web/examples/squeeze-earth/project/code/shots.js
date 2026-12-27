// 每一镜里会变的数：地球捏到多大、什么时候震一下。画面、大字、读数三条轨都从这里取，所以改一处，三样一起动。
// 时刻都从这一镜的开头算，单位秒；直径是毫米。一拍 0.4 秒。
import { ease, keys, lerp, noise, quake, seg, spring } from "./motion.js";
import { HOLE, snap, squeeze, W } from "./squeeze.js";
import { WORLD } from "./world.js";

/** “大字”“读数”片段的参数里写的是哪一镜。 */
export const SHOT_OF = {
  捏成弹珠: "pinch",
  月亮会掉吗: "moon",
  它原本多大: "origin",
  想飞走: "away",
  四分之一: "quarter",
  世界在变大: "round",
  凭什么能捏: "atom",
  一座塔那么高: "tower",
  松手: "release",
  再来一轮: "smaller",
  看着大一圈: "golf",
  丢一粒米: "rice",
  背面绕过来: "back",
  时间慢一半: "clock",
  那条线: "line",
  黑洞: "hole",
  月亮的答案: "answer",
  把太阳也捏了: "sun",
  天不亮了: "dark",
};

/** 地球原本多大。 */
export const EARTH = 12742e6;
/** 黑洞有多大和质量成正比，捏到毫米级的那几镜跟着变。 */
const k = (mm) => mm * WORLD.mass;

/** 震：hits 是 [[第几秒, 多重, 停得多快], …]。给回 (t) => [左右, 上下, 转几度]。 */
const shaker =
  (hits, { freq = 24, decay = 11, seed = 0 } = {}) =>
  (t) => {
    const q = [0, 0, 0];
    for (const [at, amount, stop = decay] of hits)
      // 从整帧起震：落在两帧中间，运动模糊会把震前震后叠成两个影子
      quake(t, Math.ceil(at * 60 - 1e-3) / 60, {
        amount,
        freq,
        decay: stop,
        seed: seed + at * 10,
      }).forEach((v, i) => (q[i] += v));
    return q;
  };
/** 使劲时的抖：越来越重，不停。 */
const tremble = (q, t, amount, rate, [a, b]) => {
  q[0] += amount * noise(t * rate, a);
  q[1] += amount * noise(t * rate, b);
  return q;
};

// ── 捏成弹珠 ──
const pinchHits = shaker([
  [0.2, 9, 14],
  [0.8, 8],
  [1.2, 9],
  [1.6, 26],
  [2.4, 7],
  [2.8, 9],
]);
export const pinch = {
  shake: (t) => tremble(pinchHits(t), t, t > 2.4 ? (t - 2.4) * 2.4 : 0, 31, [5, 9]),
  /** t 可以是负的：片尾用它接回第 0 秒。 */
  mm: (t) =>
    t <= 0
      ? k(60)
      : squeeze(t, k(60), [
          // 一上来先轻轻咬一口：头半秒就看得出它在被捏
          [0.2, k(55)],
          [0.8, k(48.8)],
          [1.2, k(41.6)],
          [1.6, k(25.6)],
          [2.4, k(23.2)],
          [2.8, k(21.4)],
        ]) -
        // 两次之间钳口也在慢慢使劲
        k(
          keys(t, [
            [0, 0],
            [0.2, 0],
            [0.78, 0.78, ease.linear],
            [0.86, 0.1, ease.outQuad],
            [1.18, 0.5, ease.linear],
            [1.26, 0.1, ease.outQuad],
            [1.58, 0.5, ease.linear],
            [1.66, 0.1, ease.outQuad],
            [3.2, 0.35, ease.linear],
          ]),
        ),
};

// ── 月亮会掉吗 ──
export const moon = {
  shake: (t) => quake(t, 0.12, { amount: 16, freq: 20, decay: 9 }),
  hum: (t) => quake(t, 0.8, { amount: 5, freq: 30, decay: 9 }),
  mm: () => k(21),
};

// ── 它原本多大：倒着滚回去 ──
export const origin = {
  shake: (t) => quake(t, 0.4, { amount: 14, freq: 24, decay: 10 }),
  grow: (t) => seg(t, 0, 0.4, (p) => 1 - (1 - p) ** 2.2),
  mm: (t) => Math.exp(lerp(Math.log(k(21)), Math.log(EARTH), origin.grow(t))),
};

// ── 想飞走 ──
export const away = {
  shake: shaker(
    [
      [0, 9],
      [0.4, 9],
      [1.6, 26],
    ],
    { freq: 21, decay: 9, seed: 3 },
  ),
};

// ── 四分之一 ──
const QUARTER = (EARTH / 4) * 1.00002;
const quarterHits = shaker(
  [
    [0, 24, 10],
    [0.4, 20, 11],
    [0.86, 7, 12],
    [1.6, 9, 12],
    [2.12, 34, 9],
    [2.4, 15, 11],
  ],
  { freq: 23, seed: 6 },
);
export const quarter = {
  /** 换到体重秤、站上去、甩出去。 */
  CUT: 1.6,
  HIT: 2,
  GO: 2.86,
  // 指针顶着挡针的那一段，整只秤越抖越厉害
  shake: (t) =>
    tremble(
      quarterHits(t),
      t,
      7 * seg(t, 2.4, quarter.GO, ease.inQuad) * (t < quarter.GO),
      27,
      [4, 7],
    ),
  mm: (t) =>
    squeeze(t, EARTH, [
      [0, EARTH / 2],
      [0.4, QUARTER],
    ]),
  /** 站上去是自己的几倍：重力和门槛速度的平方成正比，和直径成反比。 */
  times: (W.vesc(QUARTER / 1e3) ** 2 * EARTH) / (W.vesc(EARTH / 1e3) ** 2 * QUARTER),
  // 下面的 own 是站上去的人多重（公斤），在“四分之一”那一镜的参数里
  /** 秤上几公斤：站稳是自己的体重，地球一捏小，一口气跳到十六倍。 */
  kilo: (t, own) =>
    t < quarter.HIT
      ? quarter.sway(t, own)
      : own * lerp(1, quarter.times, seg(t, quarter.HIT, quarter.HIT + 0.22, ease.outCubic)),
  /** 指针还没到底时指着几公斤：在体重旁边晃着停下。 */
  sway(t, own) {
    const rest = seg(t, 1.75, 1.9) * (1 - seg(t, 1.96, 2));
    return (
      own * spring(t - quarter.CUT + 0.1, { freq: 4.2, damping: 0.34 }) +
      1.6 * noise(t * 9, 3) * rest
    );
  },
  /** 指针转到哪（弧度）：turn 把公斤换成角度，stop 是挡针。撞上去弹回来，再死死顶着，越顶越抖。 */
  needle(t, own, turn, stop) {
    const s = t - quarter.HIT;
    if (s < 0) return Math.min(stop, turn(quarter.sway(t, own)));
    const back =
      s > 0.125 ? 0.5 * Math.exp(-(s - 0.125) * 10) * Math.abs(Math.sin((s - 0.125) * 18)) : 0;
    const strain = s > 0.4 ? seg(s, 0.4, 0.8) * (0.034 * noise(t * 30, 5) - 0.03) : 0;
    return (
      lerp(
        turn(own),
        stop,
        seg(s, 0, 0.125, (p) => p ** 1.7),
      ) -
      back +
      strain
    );
  },
  /** 玻璃裂了几成：撞上那一下裂开一片，0.4 秒以后撑不住，一直裂到头。 */
  crack: (t) =>
    0.42 * seg(t, quarter.HIT + 0.12, quarter.HIT + 0.24, ease.outCubic) +
    0.05 * seg(t, quarter.HIT + 0.24, 2.4) +
    0.25 * seg(t, 2.4, 2.48, ease.outCubic) +
    0.28 * seg(t, 2.56, quarter.GO),
};

// ── 世界在变大 ──
const ROUND = [
  [0, 952e6],
  [0.4, 22e6],
  [0.8, 8848.86e3],
  [1.2, 1200e3],
];
export const round = {
  steps: ROUND.length,
  shake: shaker(
    [
      [0, 13],
      [0.4, 13],
      [0.8, 13],
      [1.2, 13],
    ],
    { decay: 13, seed: 3 },
  ),
  /** 直径的对数：一截一截地小，画面里看着才匀。 */
  log(t) {
    let last = Math.log(EARTH / 4);
    let v = last;
    for (const [at, d] of ROUND) {
      v += (Math.log(d) - last) * spring(t - at + 0.012, { freq: 5.6, damping: 0.9 });
      last = Math.log(d);
    }
    return v;
  },
  mm: (t) => Math.exp(round.log(t)),
};

// ── 凭什么能捏 ──
/** 往里塌的那六下，各在第几秒。 */
export const FALLS = [3.2, 3.6, 4, 4.1, 4.2, 4.3];
export const atom = {
  DIVE: 0.8,
  TO: 1.6,
  shake: shaker([[0, 16], [2.02, 22], [2.8, 16], ...FALLS.map((at, i) => [at, i < 2 ? 20 : 13])], {
    decay: 12,
    seed: 4,
  }),
  /** 放大到 10 的几次方。 */
  far: (t) =>
    5 *
    seg(t, 0.8, 1.58, (p) =>
      p < 0.35
        ? 1.55 * p * p
        : p < 0.8
          ? 0.189875 + 1.085 * (p - 0.35)
          : 1 - 0.3219 * ((1 - p) / 0.2) ** 3.37,
    ),
};

// ── 一座塔那么高 ──
export const tower = {
  CUT: 1.6,
  FULL: 2.4,
  shake: shaker(
    [
      [0, 34, 9],
      [0.86, 12, 12],
      [1.6, 30, 9],
      [2.4, 9, 10],
    ],
    { freq: 23, seed: 5 },
  ),
};

// ── 松手 ──
const releaseHits = shaker(
  [
    [0, 14, 11],
    [0.4, 14, 10],
    [0.8, 64, 4.4],
  ],
  { freq: 25, seed: 4 },
);
export const release = {
  BOOM: 0.8,
  /** 裂纹爬了几成。 */
  grow: (t) => seg(t, 0.3, release.BOOM, ease.inQuad),
  /** 炸开以后过了多久：先冲出去，慢下来悬在半空，最后倒着往回吸，正好接上后一镜的开头。 */
  past: (t) =>
    0.012 +
    0.95 * (1 - Math.exp(-(t - release.BOOM) * 2.1)) -
    0.44 * seg(t, 1.9, 2.4, ease.inCubic),
  /** 那条线：第几秒画出来。 */
  LINE: 1.2,
  shake: (t) =>
    tremble(releaseHits(t), t, t < release.BOOM ? release.grow(t) ** 2 * 9 : 0, 38, [3, 8]),
  mm: () => W.dense * 1e3,
};

// ── 再来一轮 ──
/** 每拍捏到和一样东西一般大（毫米）。 */
export const THINGS = [
  ["whale", 30e3],
  ["person", 1700],
  ["basket", 240],
  ["tennis", 67],
];
export const smaller = {
  go: (t, at) => spring(t - at + 0.012, { freq: 7.4, damping: 0.76 }),
  shake: shaker(
    [
      [0, 18],
      [0.4, 13],
      [0.8, 13],
      [1.2, 13],
    ],
    { decay: 12, seed: 5 },
  ),
  mm(t) {
    let last = W.dense * 1e3;
    let l = Math.log(last);
    THINGS.forEach(([, big], i) => {
      l += Math.log(big / last) * smaller.go(t, i * 0.4);
      last = big;
    });
    return Math.exp(l);
  },
};

// ── 看着大一圈 ──
export const golf = {
  /** 高尔夫球多大，也是这一镜里地球多大。 */
  BALL: W.golf * 1e3,
  shake: shaker(
    [
      [0, 26],
      [0.4, 5],
      [0.8, 8],
      [1.2, 14],
      [1.6, 12],
      [2.4, 14],
    ],
    { seed: 3 },
  ),
  mm: (t) => lerp(67, golf.BALL, snap(t, 0)),
  /** 收场走了几成。 */
  away: (t) => seg(t, 2.86, 3.2, ease.inOutCubic),
};

// ── 丢一粒米 ──
const riceHits = shaker(
  [
    [0, 8, 11],
    [0.8, 9, 11],
    [1.6, 58, 5],
    [2.4, 9, 11],
  ],
  { seed: 7 },
);
export const rice = {
  HIT: 1.6,
  /** 从 1 米高掉到球面，走了几成。 */
  drop: (t) => seg(t, 0.8, rice.HIT, (p) => p ** 2.4),
  shake: (t) => tremble(riceHits(t), t, t < rice.HIT ? 7 * rice.drop(t) : 0, 33, [3, 8]),
  mm: () => golf.BALL,
};

// ── 背面绕过来 ──
export const back = {
  shake: shaker(
    [
      [0, 14],
      [0.4, 9],
      [0.8, 10],
      [1.2, 9],
      [1.6, 16],
      [2, 6],
    ],
    { decay: 12, seed: 2 },
  ),
  mm: (t) =>
    squeeze(t, golf.BALL, [
      [0, k(36)],
      [0.4, k(32)],
      [0.8, k(30)],
      [1.2, k(28.7)],
      // 27.3 毫米，正背面那块陆地绕成一整圈
      [1.6, k(27.3)],
    ]) -
    // 再往下捏，圈越来越宽：背面露出来的更多了
    k(27.3 - 23.84) * seg(t, 1.76, 2.9, ease.inOutQuad),
};

// ── 时间慢一半 ──
export const clock = {
  shake: shaker(
    [
      [0, 18],
      [0.4, 4],
      [0.8, 9],
      [1.2, 4],
      [1.6, 20],
      [2, 9],
      [2.4, 10],
      [2.8, 20],
    ],
    { decay: 12, seed: 8 },
  ),
  /** 正好慢一半的那个直径。 */
  mm: (t) => lerp(k(23.84), W.half * 1e3, snap(t, 0)),
};

// ── 那条线 ──
/** 捏过这个直径，没有东西撑得住：黑洞的八分之九。 */
export const LIMIT = (HOLE * 9) / 8;
const lineHits = shaker(
  [
    [0, 12],
    [0.4, 10],
    [0.8, 12],
    [1.2, 26],
    [1.6, 24],
    [2.4, 18],
  ],
  { seed: 6 },
);
export const line = {
  /** 捏过红线；松手；塌成黑洞。 */
  CROSS: 1.2,
  FREE: 1.6,
  DONE: 2.4,
  /** 每拍咬一下，最后一下捏过去。 */
  bites: [0, 0.4, 0.8, 1.2],
  shake: (t) =>
    tremble(lineHits(t), t, t < 1.6 ? 4 * seg(t, 0.9, 1.6, ease.inQuad) : 0, 34, [2, 5]),
  /** 松手以后先愣一下，再越塌越快，0 到 1。 */
  fall: (t) => seg(t, line.FREE + 0.2, line.DONE, (p) => p ** 1.9),
  mm(t) {
    const held =
      squeeze(t, W.half * 1e3, [
        [0, k(22.9)],
        [0.4, k(21.5)],
        [0.8, k(20.35)],
      ]) -
      // 咬着往前蹭，蹭到红线跟前；最后这一下不是弹过去的，是压过去的，看得见它过线
      k(0.23) * seg(t, 0.9, 1.2) -
      k(0.22) * spring(t - line.CROSS + 0.012, { freq: 4.2, damping: 0.9 });
    return Math.max(HOLE * 1.0000001, held - (k(19.9) - HOLE) * line.fall(t));
  },
  /**
   * 球边画在红线外面多远，红线的半径算 1。真的只差百分之零点三，照画看不见，
   * 所以离线越近放得越大：在线外、压在线上、进到线里都是真的，只有宽窄是夸张的。
   */
  edge(t) {
    const off = line.mm(Math.min(t, line.FREE)) / LIMIT - 1;
    return lerp(1 + off + 0.14 * Math.tanh(off / 0.0035), 0.56, line.fall(t));
  },
};

// ── 黑洞 ──
export const hole = {
  shake: shaker(
    [
      [0, 30, 7],
      [1.2, 9],
      [2, 9],
      [2.8, 12],
      [3.4, 9],
    ],
    { freq: 22, seed: 3 },
  ),
};

// ── 月亮的答案 ──
export const answer = {
  /** 线松开；镜头升起来看轨道；放回原来的地球；再捏没。 */
  LET: 0.6,
  TOP: 1,
  SAME: 1.6,
  CRUSH: 2.6,
  shake: shaker(
    [
      [0, 10],
      [0.6, 7],
      [2.6, 9],
    ],
    { seed: 2 },
  ),
};

// ── 把太阳也捏了 ──
const SUN = 1.3914e12;
const SUN_HOLE = W.dsun * 1e3;
export const sun = {
  /** 成了黑洞、换成俯视。 */
  HOLE: 1.6,
  TOP: 3.2,
  shake: shaker(
    [
      [0, 10],
      [0.8, 24],
      [1.2, 26],
      [1.6, 40],
      [2.4, 9],
      [3.2, 10],
      [4, 7],
    ],
    { decay: 9, seed: 5 },
  ),
  mm(t) {
    if (t >= sun.HOLE) return SUN_HOLE;
    const p = 0.42 * snap(t, 0.8) + 0.36 * snap(t, 1.2) + 0.22 * seg(t, 1.42, 1.6, ease.inCubic);
    return Math.exp(lerp(Math.log(SUN), Math.log(SUN_HOLE), p));
  },
};

// ── 天不亮了 ──
export const dark = {
  /** 灯亮、这一镜多长。 */
  BACK: 4,
  END: 4.8,
  shake: (t) =>
    t >= dark.BACK
      ? quake(t, dark.BACK, { amount: 20, freq: 24, decay: 11 })
      : quake(t, 0, { amount: 8, freq: 20, decay: 10 }),
  /** 光断在这一刻；月亮上反回来的光还在路上，晚这么多秒才灭。 */
  OFF: 2,
  LAG: 1.2,
  /** 阳光的尾巴走到哪里（像素）：断光那一刻正好碰到地球的边。 */
  front: (t) =>
    t < dark.OFF
      ? lerp(-1100, 980, seg(t, 0.5, dark.OFF, ease.inQuad))
      : 980 + 9000 * (t - dark.OFF),
  /** 光从太阳到地球要几秒。 */
  light: Math.round(W.light),
  /** 还剩几秒：飞快地倒着数，最后三下一拍一秒，数到 0 天黑。 */
  left(t) {
    if (t >= 0.8 - 1e-6) return Math.max(0, 3 - Math.floor((t - 0.8) / 0.4 + 1e-3));
    return Math.round(lerp(dark.light, 4, seg(t, 0.17, 0.78, ease.inOutQuad)));
  },
  mm: (t) => pinch.mm(t - dark.END),
};
