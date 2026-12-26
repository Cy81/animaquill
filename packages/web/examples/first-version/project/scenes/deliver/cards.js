// 每张卡片这一刻在哪、朝哪、多大、多亮。全由时刻决定，不累加。
// 时间轴上的一格直直拔起 → 汇进从深处涌来的风暴 → 风暴刹住的那一拍，陪衬的炸出画面，剩下的收成一个三条旋臂的漩涡，越转越快
// → 一张张往里砸，咬合成标 → 亮相一眨眼，整块朝镜头冲过来，一直冲到定版。
import * as THREE from "three";
import { clamp, lerp, random, smooth, smoother, spring } from "../../code/motion.js";
import {
  BREAK_AT,
  EYE,
  LAND_AT,
  LIFT_AT,
  LOCK_AT,
  PIXEL,
  RUSH_AT,
  UNIT,
  onBoard,
  slam,
  toMark,
} from "./space.js";

/** 一整圈的弧度。 */
const CIRCLE = Math.PI * 2;
/** 一共多少张。 */
const COUNT = 2000;
/** 画面的宽是高的几倍。 */
const RATIO = 0.5625;
/** 被点亮的一格抬起来多高（编辑器的像素）。 */
const RISE = 26;
/** 风暴全速时，每秒迎面流过来多远、转几弧度。 */
const FLOW = 40;
const WHIRL = 2.5;
/** 漩涡：中间的黑洞和外缘的半径，几条旋臂。 */
const HOLE = 2.7;
const RIM = 7.1;
const ARMS = 3;
/**
 * 拼标的每一格沿着正看的视线前后叠几张，各在几倍远：正看时后面的被最前面那张挡得严严实实，歪一点看就全散开。
 */
const LAYERS = [
  [0.72, 0.8],
  [0.84, 0.9],
  [0.92, 1],
  [1.02, 1.1],
  [1.12, 1.2],
  [1.22, 1.34],
  [1.36, 1.5],
];
/** 不拼标的卡片不裁边，格子随便写一个。 */
const NO_CELL = { x: 12, y: 12, w: 1, h: 1 };
/** 三根轴。 */
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

/** 一上来最快，平稳地停下。 */
const glide = (p, n = 3) => {
  const x = clamp(p);
  return 1 - (1 - x) ** n * (1 + n * x);
};
/** 风暴流了多远：从 0 平稳起步，到 BREAK_AT 刹住。单位是“全速走了几秒”。 */
function travelled(t) {
  const from = 0.78,
    warm = 0.3, // 起步用多久
    x = clamp((t - from) / warm);
  if (t < BREAK_AT) return warm * (x ** 3 - x ** 4 / 2) + Math.max(t - from - warm, 0);
  const slip = 0.045; // 刹车滑出去多少
  return warm / 2 + BREAK_AT - from - warm + slip * (1 - Math.exp(-(t - BREAK_AT) / slip));
}
/** 到刹住时一共流过来多远。 */
const PAST = travelled(BREAK_AT) * FLOW;
/** 整个漩涡转到哪：越转越快，咬合的那一刻正好是 0。 */
const spun = (t) => {
  const long = LOCK_AT - BREAK_AT,
    angle = (p) => 2 * long * p + 4.8 * long * p ** 3.4;
  return angle(clamp((t - BREAK_AT) / long)) - angle(1);
};
/** 漩涡边转边往里收，越收越快。 */
const tight = (t) => 1 - 0.2 * clamp((t - 1.95) / (LOCK_AT - 1.95)) ** 2.4;

/**
 * tiles 是时间轴上的格子，grid 是标切成的格子，looks 是每格画面有多亮、多鲜艳。
 * 随机数一个接一个地取：加卡片的属性要加在最后，不然全变样。
 */
export function createCards({ grid, tiles, looks }) {
  const rand = random(11),
    signed = () => rand() * 2 - 1,
    bell = () => (signed() + signed() + signed()) / 1.7;
  /** 拼标用的画面：太暗的不要。 */
  const usable = looks.map((_, k) => k).filter((k) => looks[k].light > 0.1);
  /** 风暴里每格画面出现的机会：黑的、白的少，鲜艳的多。 */
  const chances = looks.map(({ light, vivid }) => {
    if (light < 0.02) return 0.1;
    return light > 0.45 ? 0.32 : 0.55 + 2.4 * vivid;
  });
  const total = chances.reduce((sum, v) => sum + v, 0);
  const pick = () => {
    let left = rand() * total;
    return Math.max(
      chances.findIndex((chance) => (left -= chance) <= 0),
      0,
    );
  };

  /* 先都当成风暴里的 */
  const list = Array.from({ length: COUNT }, (_, i) => {
    const tile = tiles[i];
    const deep = clamp(tile ? 0.1 + 0.5 * rand() : (i / COUNT) ** 0.9 * 0.75 + 0.25 * rand());
    const slot = tile ? tile.slot : pick();
    return {
      /** 从时间轴上拔起来的，才有 tile；拼标的，后面会有 cell。 */
      tile,
      cell: undefined,
      /** 第几格画面。 */
      slot,
      /** 绕着哪根轴翻。 */
      axis: new THREE.Vector3(signed(), signed(), 0.4 * signed()).normalize(),
      /** 什么时候动身，走得多急。 */
      go: tile ? LIFT_AT + tile.order * 0.24 : 0.9 + 0.1 * rand(),
      rush: 0.85 + 0.4 * rand(),
      /** 在风暴里多深、转到哪、离轴心多远、多宽。 */
      depth: lerp(3, 70, deep),
      angle: ((i % 3) / 3) * CIRCLE + 0.27 * signed() * (0.6 + rand()),
      radius: 5.1 + 5.6 * rand() ** 1.7,
      width: tile ? 1.1 + 0.9 * rand() : 0.62 + 1.7 * rand() ** 3.2,
      /** 往轴心歪多少、翻了多少、边走边翻多快。 */
      lean: 0.55 + 0.5 * signed(),
      tilt: 0.5 * signed(),
      tumble: 2.2 * signed(),
      /** 太亮的画面在风暴里压暗一点，太暗的提一点。 */
      gain: clamp(0.3 / Math.max(looks[slot].light, 0.05), 0.5, 1.7),
    };
  });

  /* 拼标的从刹住时在镜头前面、不太远的里头挑，换成标上的一格；不够用时宁可缺一格 */
  const ahead = list
    .filter((c) => !c.tile && c.depth - PAST > 4 && c.depth - PAST < 40)
    .toSorted((a, b) => a.tilt - b.tilt);
  const pieces = LAYERS.flatMap(([near, far], layer) =>
    grid.map((cell) => ({ cell, layer, far: lerp(near, far, rand()) })),
  );
  pieces.slice(0, ahead.length).forEach(({ cell, far, layer }, k) => {
    const slot = usable[(k * 7 + Math.floor(rand() * 5)) % usable.length],
      x = (cell.x - 12) * UNIT,
      y = (12 - cell.y) * UNIT,
      home = Math.atan2(y, x),
      tip = rand() * CIRCLE;
    // 漩涡里的位置：离自己家最近的那条旋臂，越往外越落后；少数几张散在旋臂外面
    const radius = HOLE + (RIM - HOLE) * rand() ** 0.85,
      stray = rand() < 0.1,
      arm = -1.75 * Math.log(radius / HOLE) + (stray ? signed() * 0.9 : bell() * 0.24);
    const part = CIRCLE / ARMS,
      off = home - arm - Math.round((home - arm) / part) * part; // 家和旋臂差多少角度
    const tier = rand(),
      tall = rand();
    Object.assign(ahead[k], {
      /** 标上的哪一格；第几层，沿视线在几倍远。 */
      cell,
      layer,
      far,
      slot,
      /** 这一格在标上的位置，和它的角度、离中心多远。 */
      x,
      y,
      home,
      homeRadius: Math.hypot(x, y),
      /** 在漩涡里离中心多远、比家差多少角度、前后多少、多宽、多亮。 */
      whirl: {
        radius,
        angle: -off,
        z: bell() * 0.75 * (1.25 - 0.8 * ((radius - HOLE) / (RIM - HOLE))) + (1 - far) * 1.6,
        width: (stray ? 0.24 : lerp(0.36, 0.8, tall ** 1.5)) * (tier < 0.16 ? 1.45 : 1),
        light: tier < 0.16 ? 1.45 : tier < 0.5 ? 0.88 : 0.42,
      },
      /** 拼成标以后每一格各自歪一点、高一点，裁边让出一点，有几张边上是荧光绿。 */
      tipX: 0.075 * Math.cos(tip),
      tipY: 0.075 * Math.sin(tip),
      raised: 0.08 + 0.2 * rand(),
      slack: 0.05 + 0.3 * rand(),
      green: rand() < 0.08 ? 1 : 0,
      markGain: clamp(0.42 / Math.max(looks[slot].light, 0.05), 0.8, 2),
      /** 什么时候进漩涡、咬上，冲过来时散开多少，弹的那一下晚多少。 */
      settle: BREAK_AT + 0.03 * rand(),
      bite: LOCK_AT - 0.035 * rand() ** 1.6,
      burst: rand(),
      wave: Math.hypot(x + 0.6, y) / 7,
    });
  });

  // 每帧反复用的几个，不新建
  const p = new THREE.Vector3(),
    q = new THREE.Quaternion(),
    goal = new THREE.Vector3(),
    goalTurn = new THREE.Quaternion(),
    turn = new THREE.Quaternion(),
    face = new THREE.Vector3();

  /** 风暴里的位置（镜头空间，中心在光轴上），写进 p、q；给回多宽。 */
  function inStorm(c, t) {
    const run = travelled(t),
      angle = c.angle + c.depth * 0.085 + WHIRL * run + 0.4;
    p.set(Math.cos(angle) * c.radius, Math.sin(angle) * c.radius, -(c.depth - run * FLOW));
    // 长边沿着转的方向，脸朝着镜头又往轴心歪一点，慢慢翻
    q.setFromAxisAngle(Z, angle)
      .multiply(turn.setFromAxisAngle(Y, -c.lean))
      .multiply(turn.setFromAxisAngle(c.axis, c.tilt + c.tumble * run));
    return c.width;
  }
  /** 漩涡里的位置（标的空间），写进 goal、goalTurn。home 是往家里砸到几成。 */
  function inWhirl(c, t, home) {
    const angle = c.home + (c.whirl.angle + spun(t)) * (1 - home),
      radius = lerp(c.whirl.radius * tight(t), c.homeRadius * c.far, home),
      roll = angle - c.home * home;
    goal.set(
      Math.cos(angle) * radius,
      Math.sin(angle) * radius,
      lerp(c.whirl.z, EYE * (1 - c.far), home),
    );
    // 长边沿着旋臂，脸大致朝正面，各自歪一点；砸到家时摆正
    face.set(c.tipX, c.tipY, 1).normalize();
    goalTurn
      .setFromAxisAngle(Z, roll * (1 - home))
      .multiply(turn.setFromAxisAngle(c.axis, 1.5 * c.tilt * (1 - home)))
      .multiply(turn.setFromUnitVectors(Z, face));
  }
  /** 时间轴上的一格离板子多高（像素）：被点亮时抬起来，往下一蹲，再拔出去。 */
  function heightOf(c, t) {
    const since = Math.max(t - c.go, 0);
    return (
      RISE * spring(t - c.tile.lit, { freq: 4.2, damping: 0.5 }) -
      17 * smooth((t - c.go + 0.075) / 0.06) * (1 - smooth((t - c.go) / 0.04)) +
      c.rush * (150 * (1 - Math.exp(-20 * since)) + 420 * since)
    );
  }
  /** 太靠近光轴的往外让到 clear 那么远，不糊镜头一脸。 */
  function giveWay(clear) {
    const far = Math.hypot(p.x, p.y);
    if (far >= clear) return;
    const k = clear / Math.max(far, 1e-3);
    p.x *= k;
    p.y *= k;
  }

  /**
   * 摆好一张卡片，写进 o。o.z 是离镜头多远，看不见的时候是 -1。view 是这一刻的镜头、光圈、雾（look.js）。
   * o.desk 是它还有几成归编辑器：编辑器被人挪开时，拔起来的格子从那里出发，慢慢归到风暴里。
   */
  function place(c, t, view, o) {
    o.z = -1;
    if (t < (c.tile ? c.tile.lit : c.go) || t >= LAND_AT) return;
    let width,
      height,
      slack = c.slack ?? 0,
      bright = c.gain,
      lit = 1, // 受光的程度：还在时间轴上时和网页里画的一样平
      crop = 1,
      cut = 0, // 裁成标的程度
      alpha = 1,
      desk = 0,
      blur = view.aperture;
    if (t < BREAK_AT || !c.cell) {
      width = inStorm(c, t);
      height = width / RATIO;
      if (c.tile) {
        // 先保持原来的朝向直直拔起来，露出底下的凹槽，再被卷进去；中间先往外让开，再去归队
        const since = t - c.go,
          join = smoother((since - 0.1) / 0.32);
        if (join < 1) {
          const { tile } = c,
            pop = 1 + 0.08 * spring(t - tile.lit, { freq: 5, damping: 0.45 });
          onBoard(view.board, tile.x, tile.y, heightOf(c, t), goal);
          p.lerpVectors(goal, p, join);
          giveWay(5.1 * smooth(join / 0.4));
          q.slerpQuaternions(view.board.turn, q, join);
          width = lerp(tile.w * PIXEL * pop, width, join);
          height = lerp(tile.h * PIXEL * pop, height, join);
          crop = lerp(tile.crop, 1, join);
          lit = smooth(since / 0.14);
          bright = lerp(1, bright, lit);
          desk = 1 - join;
        }
      } else if (t < 1.4) {
        // 从深处的黑里涌过来
        p.z -= 26 * (1 - glide((t - c.go) / 0.24, 2));
        alpha = smooth((t - c.go) / 0.05);
      }
      if (t > BREAK_AT) {
        // 陪衬的往四面炸开，加速冲出画面，不淡出
        const since = t - BREAK_AT,
          k = 1 + 620 * since * since;
        if (since > 0.2) return;
        p.x *= k;
        p.y *= k;
        p.z += 160 * since * since;
        if (Math.max(Math.abs(p.x), Math.abs(p.y) * 0.5) * view.lens.f > -p.z * 1100) return;
        bright *= 1 - smooth((-p.z - 18) / 10) * smooth(since / 0.06);
        if (bright < 0.01) return;
      }
    } else if (t < LOCK_AT) {
      // 换到标的空间：风暴停在那里，镜头绕着走
      const settled = glide((t - c.settle) / 0.32, 3),
        home = slam(t, c.bite);
      inWhirl(c, t, home);
      width = 0;
      if (settled < 1) {
        width = inStorm(c, t);
        p.sub(toMark.at).applyQuaternion(toMark.turn).lerp(goal, settled);
        q.premultiply(toMark.turn).slerp(goalTurn, settled);
      } else {
        p.copy(goal);
        q.copy(goalTurn);
      }
      width = lerp(width, lerp(c.whirl.width, c.cell.w * c.far * UNIT, home), settled);
      height = width / RATIO;
      cut = smooth((home - 0.72) / 0.28);
      blur = lerp(blur, view.aperture * 0.6, settled);
      // 离光芯越近越亮
      const inner = Math.max(lerp(c.whirl.radius, c.homeRadius, home), HOLE),
        shine = c.whirl.light * (0.62 + 1.5 * Math.exp(-(inner - HOLE) / 1.6));
      bright = lerp(bright, c.markGain * lerp(shine, 1, smooth(home * 1.4)), settled);
      o.tipX = face.x;
      o.tipY = face.y;
      o.far = c.far;
      p.applyQuaternion(view.mark.turn).add(view.mark.at);
      q.premultiply(view.mark.turn);
      // 归队的路上要擦着镜头过的，从画面外面绕
      const shy = smooth((t - BREAK_AT) / 0.05) * (1 - smooth((t - 1.8) / 0.15));
      if (shy > 0) giveWay(Math.max(-p.z, 0) * 1.15 * smooth((6.4 + p.z) / 2.4) * shy);
    } else {
      // 咬上了：后面几层被挡得严严实实，不用画了；前面这层压平，一圈一圈地弹。冲过来时各自散开，每张又是完整的
      if (c.layer > 0) return;
      const since = t - LOCK_AT - 0.06 * c.wave,
        ring = since > 0 ? Math.exp(-since * 15) * Math.sin(since * 38) : 0,
        loose = Math.max(t - RUSH_AT - 0.05, 0) ** 2 * 26,
        out = 1 + 0.32 * loose * c.burst;
      p.set(c.x * out, c.y * out, c.raised + 1.1 * ring + loose * 1.5 * (c.burst - 0.55))
        .applyQuaternion(view.mark.turn)
        .add(view.mark.at);
      q.setFromAxisAngle(X, c.tipY * (1 + 5 * ring))
        .multiply(turn.setFromAxisAngle(Y, c.tipX * (1 + 5 * ring)))
        .multiply(turn.setFromAxisAngle(c.axis, loose * 0.8 * c.tilt))
        .premultiply(view.mark.turn);
      width = c.cell.w * UNIT;
      height = c.cell.h * UNIT;
      cut = 1;
      blur = 0;
      bright = c.markGain;
      slack += loose * 14;
    }
    const z = -p.z;
    if (z < 0.6) return;
    // 近处的大卡片从两行字后面过时压暗，白卡片不会把白字吃掉
    const { f, x: axisX, y: axisY } = view.lens,
      near = smooth(((width * f) / z - 25) / 100) * view.quiet;
    if (near > 0) {
      let [x, y] = [axisX + (p.x * f) / z, axisY - (p.y * f) / z];
      if (view.toWords) [x, y] = view.toWords(x, y);
      const dx = Math.abs(x - 540) - 540,
        dy = Math.abs(y - 610) - (height * f) / z / 2;
      bright *= 1 - 0.85 * near * (1 - smooth((dy - 130) / 150)) * (1 - smooth(dx / 200));
    }
    // 远处沉进暗里；拼成标的前后一样亮。刹住那一下，一层光从镜头前扫到深处
    const fog = Math.exp(-Math.max(z - view.clear, 0) / view.fog),
      shell = view.shell.light * Math.exp(-(((z - view.shell.z) / 3.2) ** 2));
    o.z = z;
    o.slot = c.slot;
    o.green = c.green ?? 0;
    o.crop = crop;
    o.lit = lit;
    o.exact = t < LOCK_AT ? cut : 0;
    o.shade = 0;
    o.slack = slack;
    o.p.copy(p);
    o.q.copy(q);
    o.w = width;
    o.h = height;
    o.cut = cut;
    o.cell = c.cell ?? NO_CELL;
    o.desk = desk;
    o.blur = lit * Math.min((blur * Math.abs(z - view.focus)) / view.focus, width * 0.3);
    o.bright = bright * lerp(1, lerp(fog, 1, cut), lit) * (1 + shell);
    o.alpha = alpha * smooth((z - 1.2) / 0.9);
  }
  /** 抬起来的那一格在板子上投的影，写进 o。 */
  function shade(c, t, view, o) {
    o.z = -1;
    if (t < c.tile.lit) return;
    const high = heightOf(c, t),
      dark = Math.exp(-Math.max(high - RISE, 0) / 260) * smooth(high / 8);
    if (dark < 0.02 || t > 1.1) return;
    onBoard(view.board, c.tile.x + 0.35 * high, c.tile.y + 0.55 * high, 0, p);
    if (p.z > -0.6) return;
    o.z = 1e3; // 垫在所有卡片下面
    o.p.copy(p);
    o.q.copy(view.board.turn);
    o.w = c.tile.w * PIXEL;
    o.h = c.tile.h * PIXEL;
    o.blur = (3 + 0.22 * high) * PIXEL;
    o.alpha = 0.85 * dark;
  }
  /** 一张卡片画成什么样，每帧由 place 改写。 */
  const blank = () => ({
    z: -1,
    slot: 0,
    green: 0,
    crop: 1,
    lit: 0,
    exact: 0,
    shade: 1,
    slack: 0,
    p: new THREE.Vector3(),
    q: new THREE.Quaternion(),
    w: 1,
    h: 1,
    cut: 0,
    cell: NO_CELL,
    desk: 1,
    blur: 0,
    bright: 0,
    alpha: 0,
    tipX: 0,
    tipY: 0,
    far: 1,
  });
  const cards = list.map((c) => ({ c, o: blank() })),
    shadows = list.filter((c) => c.tile).map((c) => ({ c, o: blank() }));
  return {
    /** 最多同时画几张。 */
    most: cards.length + shadows.length,
    /** 这一刻要画的卡片和影子，从远到近。 */
    pose(t, view) {
      for (const { c, o } of shadows) shade(c, t, view, o);
      for (const { c, o } of cards) place(c, t, view, o);
      return [...shadows, ...cards]
        .map(({ o }) => o)
        .filter((o) => o.z > 0)
        .toSorted((a, b) => b.z - a.z);
    },
  };
}
