// 盖城：每一条轨道是一列楼，片段有长有短。字的笔画把轨道切成“在字里”和“在字外”的片段，边正好落在笔画边上，所以字是锐的。
// 大街两边的墙上再贴三条真的时间轴轨道：长长的片段首尾相接。
import { random } from "../../code/motion.js";
import { BEATS, ROOF, WORD_Z, travel } from "./camera.js";
import { PER_X, PER_Z, WORD, drawWord } from "./letters.js";

/** 大街半宽。 */
const AVENUE = 3;
/** 细格子的城半宽。 */
const HALF = 62;
/** 俯看时的发光大道：竖的（x）和横的（离字中心多远）。x = 0 那条就是冲刺的大街。 */
export const LANES = { x: [-53, 0, 53], z: [-84, 74] };
/** 大道半宽。 */
const LANE = 1.5;
/** 不属于字的矮楼俯看时多高，seed 是这栋楼的随机数。着色器里字的楼趴着时也是这么高。 */
const lowRoof = (seed) => 1.2 + 3 * seed ** 2;

/**
 * 按 word 盖一座城。楼群给着色器的数：a = x、z、宽、长；b = 街上的高、俯看时的高、属于谁（0 城，1 字，2 字缝正中的黑楼）、随机数；
 * c = 哪一刻升起、种类、颜色、从天上看有多亮。
 */
export function buildCity(word) {
  const rnd = random(7),
    list = [];
  const { canvas, data, box } = drawWord(word);
  const north = WORD_Z - WORD.h / 2,
    south = WORD_Z + WORD.h / 2;
  // 每一拍升起的是从镜头身边一直到二十几步开外的那一片：刚冲到空旷的地方，两边的楼就拔地而起，由近到远。早一点点起步，拍点上已经冲到大半。
  const cam = BEATS.map((b) => -travel(b));
  /** 这里的楼哪一刻升起。 */
  const birth = (z) => {
    let k = 0;
    while (k < 3 && z < cam[k] - (k ? 31 : 42)) k++;
    return BEATS[k] + (k ? Math.min(Math.abs(z - cam[k]) * 0.0009, 0.06) - 0.03 : 0);
  };
  const blocks = new Map();
  /** 这个街区的随机数：同一个街区的楼高矮差不多。 */
  const block = (x, z) => {
    const key = `${Math.floor(x / 5)},${Math.floor(z / 9)}`;
    if (!blocks.has(key)) blocks.set(key, rnd());
    return blocks.get(key);
  };

  // 从天上看，整座城就是一条时间轴：每四步宽是一条轨道，轨道上一段一段的片段，一段一个颜色，有的亮有的几乎黑
  const tracks = new Map();
  /** 这里是轨道上的哪一段片段：给回它的颜色和亮度。 */
  const clipAt = (x, z) => {
    const k = Math.floor(x / 4);
    if (!tracks.has(k)) tracks.set(k, { long: 16 + 26 * rnd(), from: rnd(), runs: new Map() });
    const { long, from, runs } = tracks.get(k),
      i = Math.floor(z / long + from);
    if (!runs.has(i)) {
      const p = rnd(),
        q = rnd();
      runs.set(i, [
        p < 0.46 ? 0 : p < 0.7 ? 1 : p < 0.87 ? 2 : 3,
        q < 0.46 ? 0.012 : q < 0.76 ? 0.1 : 0.46,
      ]);
    }
    return runs.get(i);
  };

  /** 盖一栋楼：中心、宽、长、在不在字里。落在大街和大道上的不盖。 */
  const put = (x, z, w, d, inside) => {
    const far = Math.abs(x),
      road = far < AVENUE,
      b = block(x, z);
    if (!inside && LANES.x.some((v) => far > 9 && Math.abs(x - v) < LANE + w / 2)) return;
    if (road && !inside && Math.abs(z - WORD_Z) > WORD.h / 2 + 0.1) return; // 大街留着空
    const street = road
      ? 0
      : (11 + 26 * b * b + 6 * rnd() + Math.min(far, 30) * 0.3) *
        (rnd() < 0.06 ? 1.5 : 1) *
        (birth(z) > 0 ? 1.3 : 1);
    const edge = Math.max(Math.abs(x) - WORD.w / 2, Math.abs(z - WORD_Z) - WORD.h / 2, 0);
    const top = inside
      ? ROOF - 0.9 + 1.8 * rnd()
      : 1.2 + 3 * rnd() ** 2 + (edge > 0 ? 9 * block(x + 900, z) ** 3 * Math.min(edge / 8, 1) : 0);
    const [own, lit] = clipAt(x, z),
      color = own + (inside && rnd() >= 0.9 ? 10 : 0); // 加 10 的：拼成字以后是白的
    const kind = rnd();
    list.push([
      x,
      z,
      w,
      d,
      street,
      top,
      inside ? 1 : 0,
      rnd(),
      birth(z),
      kind < 0.6 ? 0 : kind < 0.82 ? 1 : 2,
      color,
      lit,
    ]);
  };
  /** 把一段 z（从南到北）切成一条条片段。 */
  const fill = (x, w, from, to, inside, short, long) => {
    let z = from;
    while (z - to > 0.05) {
      let d = short + (long - short) * rnd() ** 1.5;
      if (z - d - to < short * 0.7) d = z - to;
      put(x, z - d / 2, w, d, inside);
      z -= d;
    }
  };

  // 细格子的城：字以外的地方两列常常并成一列（临街的不并，墙面才齐）；每隔一段有条横街。
  const SOUTH = 14,
    NORTH = WORD_Z - 118,
    streets = LANES.z.map((v) => [WORD_Z + v, LANE, 1]);
  for (let z = SOUTH - 9; z > NORTH; z -= 12 + 15 * rnd())
    if (!streets.some(([v]) => Math.abs(v - z) < 6)) streets.push([z, 0.8, 0.72]);
  streets.sort((p, q) => q[0] - p[0]);
  for (let x = -HALF; x < HALF; x += 2) {
    for (const [from, to] of [
      [SOUTH, south],
      [north, NORTH],
    ]) {
      let z = from;
      for (const [line, half] of [
        ...streets.filter(([v, , odds]) => v < from - 2 && v > to + 2 && rnd() < odds),
        [to, 0],
      ]) {
        const end = line + half;
        while (z > end + 0.05) {
          const last = z - end < 9 ? end : z - (5 + 6 * rnd());
          if (rnd() < 0.68 && Math.abs(x + 1) !== AVENUE) fill(x + 1, 2, z, last, false, 2.6, 8);
          else {
            fill(x + 0.5, 1, z, last, false, 2, 6);
            fill(x + 1.5, 1, z, last, false, 2, 6);
          }
          z = last;
        }
        z = line - half;
      }
    }
  }
  // 字所在的地方：一列一列，按笔画切。相邻两列都在字里的那一段常常并成一栋宽的，看着是楼，不是点阵。
  const width = canvas.width,
    height = canvas.height;
  /** 从 x 起的一列，从南到北切成一段一段：[南边, 北边, 在不在字里]。 */
  const cut = (x) => {
    const px = Math.floor((x + WORD.w / 2) * PER_X),
      runs = [];
    // 这一行的这一格，墨占了一半以上才算在字里
    const inked = (row) => {
      let s = 0;
      for (let k = 0; k < PER_X; k++) {
        const i = px + k;
        if (i >= 0 && i < width) s += data[(row * width + i) * 4 + 3];
      }
      return s > 127 * PER_X;
    };
    for (let row = 0, from = 0; row < height; row++) {
      if (row + 1 < height && inked(row + 1) === inked(from)) continue;
      const last = runs.at(-1);
      if (last && (last[2] === inked(from) || row + 1 - from < PER_Z * 0.5))
        last[1] = row + 1; // 太短的碎片并进前一段
      else runs.push([from, row + 1, inked(from)]);
      from = row + 1;
    }
    return runs.map(([p, q, ink]) => [north + q / PER_Z, north + p / PER_Z, ink]); // 从南边到北边
  };
  /** 一列里的一段盖成楼。 */
  const one = (x, low, high, ink) => {
    if (low - high < 0.1) return;
    // 字缝正中留给最后要扎进去的那栋黑楼
    if (x >= -2 && x < 2 && !ink && high < WORD_Z && low > WORD_Z) {
      fill(x + 0.5, 1, low, WORD_Z + 1.5, false, 1.5, 6);
      fill(x + 0.5, 1, WORD_Z - 1.5, high, false, 1.5, 6);
    } else fill(x + 0.5, 1, low, high, ink, 1.8, 7);
  };
  for (let x = -HALF; x < HALF; x += 2) {
    const [west, east] = [cut(x), cut(x + 1)],
      both = [];
    for (const [a, b, i] of west)
      for (const [c, d, j] of east)
        if (i === j) {
          let low = Math.min(a, c);
          const high = Math.max(b, d);
          while (low - high > 2.2) {
            const step = low - high < 9 ? low - high : 4 + 5 * rnd();
            if (rnd() < 0.62 && (i || Math.abs(x + 1) > 3)) both.push([low, low - step, i]);
            low -= step;
          }
        }
    for (const [low, high, i] of both) fill(x + 1, 2, low, high, i, 2.4, 8);
    [west, east].forEach((runs, k) => {
      for (const [low, high, i] of runs) {
        let from = low;
        for (const [p, q] of both.filter((v) => v[0] <= low + 1e-6 && v[1] >= high - 1e-6)) {
          one(x + k, from, p, i);
          from = q;
        }
        one(x + k, from, high, i);
      }
    });
  }
  // 字缝正中的黑楼
  list.push([0, WORD_Z, 4, 3, 0, ROOF - 0.4, 2, 0.5, 0, 3, 0, 0]);
  // 城外：大块的楼，一直铺到雾里。
  for (let x = -260; x < 260; x += 6)
    for (let z = 40; z > WORD_Z - 330; z -= 7) {
      if (LANES.z.some((v) => Math.abs(z - 3.5 - WORD_Z - v) < 3.4 + LANE)) continue;
      if (Math.abs(x + 3) < HALF + 2.9 && z < SOUTH + 7 && z > NORTH) continue;
      const at = x + 3 > HALF ? x + 1 : x + 3,
        w = Math.abs(at) < HALF + 4 ? 5.8 : 3 + 2.6 * rnd(),
        d = 3.5 + 3 * rnd(),
        high = 2 + 12 * rnd() ** 3;
      if (Math.abs(at) - w / 2 < AVENUE) continue;
      list.push([
        at,
        z - 3.5,
        w,
        d,
        high + 8,
        high,
        0,
        rnd(),
        birth(z),
        rnd() < 0.7 ? 0 : 1,
        ...clipAt(at, z),
      ]);
    }
  // 再远：更大的街区，冲天那一刻一直铺到天边。
  for (let x = -440; x < 440; x += 13)
    for (let z = WORD_Z + 60; z > WORD_Z - 700; z -= 15) {
      if (Math.abs(x + 6) < 266 && z - 7 > WORD_Z - 336) continue;
      const high = 2 + 16 * rnd() ** 4;
      if (Math.abs(x + 6.5) > 9)
        list.push([
          x + 6.5,
          z - 7.5,
          9 + 3 * rnd(),
          10 + 4 * rnd(),
          high + 6,
          high,
          0,
          rnd(),
          0,
          rnd() < 0.7 ? 0 : 1,
          ...clipAt(x + 6.5, z),
        ]);
    }
  // 从南往北排：冲刺时就是从近到远，被挡住的不用白画。倒影只要大街两边的。
  list.sort((p, q) => q[1] + q[3] / 2 - (p[1] + p[3] / 2));
  /** 一批楼装成显卡要的三组数。near、far 是最南、最北到哪。 */
  const pack = (rows) => ({
    count: rows.length,
    near: Math.max(...rows.map((r) => r[1] + r[3] / 2)),
    far: Math.min(...rows.map((r) => r[1] - r[3] / 2)),
    ...Object.fromEntries(
      ["a", "b", "c"].map((name, k) => {
        const v = new Float32Array(rows.length * 4);
        rows.forEach((r, i) => v.set(r.slice(k * 4, k * 4 + 4), i * 4));
        return [name, v];
      }),
    ),
  });
  /** 按远近切成一截一截，看不见的那几截整个不画。 */
  const bands = (rows, size) => {
    const out = new Map();
    for (const r of rows) {
      const k = Math.floor(-r[1] / size);
      if (!out.has(k)) out.set(k, []);
      out.get(k).push(r);
    }
    return [...out.values()].map(pack);
  };
  // 墙上的轨道：a = 左右、轨道中心多高、z、多长；b = 多高、颜色、随机数、哪一刻接上。
  const clips = [];
  for (const side of [-1, 1])
    [
      [2.35, 1.15],
      [3.95, 1.5],
      [6.0, 2.0],
    ].forEach(([y, tall], row) => {
      for (let z = 12 - 5 * rnd(); z > WORD_Z + 30;) {
        const long = 6 + 13 * rnd(),
          pick = rnd();
        clips.push([
          side,
          y,
          z - long / 2,
          long - 0.16,
          tall,
          pick < 0.45 ? 0 : pick < 0.76 ? 1 : pick < 0.9 ? 2 : 3,
          rnd(),
          birth(z - long / 2) + 0.02 * row,
          row,
          0,
          0,
          0,
        ]);
        z -= long;
      }
    });
  clips.sort((p, q) => q[2] - p[2]);
  return {
    bands: bands(list, 34),
    close: bands(
      list.filter((v) => Math.abs(v[0]) < 9 && Math.abs(v[0]) > AVENUE),
      34,
    ),
    clips: pack(clips),
    // 字挪开以后，补在原地的矮楼：和字的楼趴着时一样
    filling: pack(list.filter((v) => v[6]).map((v) => v.with(5, lowRoof(v[7])).with(6, 0))),
    canvas,
    box,
  };
}
