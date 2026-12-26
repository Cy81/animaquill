// 编曲加出来的几件乐器：跑动的弦乐、一口气唱完的对位线、竖琴一样的上行。随机数自成一路，不影响别处。
import {
  TAU,
  clamp,
  smooth,
  norm,
  add,
  filt,
  bell,
  shape,
  adsr,
  drive,
  tail,
  noise,
  SAW,
  SOFT,
} from "./dsp.js";
import { stack } from "./synths.js";
const { exp, sin, min } = Math;

/** 短弓：一小组弦乐一起“嗒”一下。上弓比下弓暗一点，来回换着用就不像机关枪。 */
export const bow = ({ note, rand, len = 0.2, up = false, dec = 0.075 }) => {
  const b = (t) => 0.22 * exp(-t / 0.012),
    p = stack({ len, notes: [note], rand, uni: 6, det: 0.17, width: 0.8, bend: b });
  add(p, stack({ len, notes: [note + 12], rand, uni: 3, det: 0.12, width: 0.9 }), up ? 0.22 : 0.34);
  filt(p, "lp", (t) => 1500 + (up ? 3000 : 4600) * exp(-t / 0.05), 0.8, 2);
  norm(p);
  const rosin = noise(0.05, rand, 0.5);
  filt(rosin, "bp", up ? 3100 : 2500, 0.9);
  shape(rosin, (t) => min(1, t / 0.002) * exp(-t / 0.012), 4);
  add(p, norm(rosin), 0.2);
  bell(bell(bell(p, 300, 3, 1.5), 620, 2.5, 2), 2700, 2, 1.2);
  filt(p, "hp", 150);
  return tail(
    shape(norm(p), (t) => min(1, t / 0.004) * (0.12 * exp(-t / 0.2) + 0.88 * exp(-t / dec)), 8),
    12,
  );
};

/**
 * 对位的长线：一声部一口气拉完，音和音之间滑过去，每个新音轻轻重新吐一下。
 * notes 是 [秒, 音高]，bright 是亮度；horn 圆一点像圆号，不然像大提琴。
 */
export const line = ({
  len,
  notes,
  rand,
  bright = 2200,
  horn = false,
  rel = 0.12,
  a = 0.03,
  slide = 0.028,
  swell = 0,
}) => {
  const at = (t) => {
    let k = 0;
    while (k < notes.length - 1 && notes[k + 1][0] <= t) k += 1;
    return k;
  };
  const base = notes[0][1];
  const b = (t) => {
    const k = at(t),
      since = t - notes[k][0];
    return (
      notes[k][1] -
      base +
      (k ? (notes[k - 1][1] - notes[k][1]) * exp(-since / slide) : 0) +
      0.16 * clamp((since - 0.14) / 0.2) * sin(TAU * 5.3 * t)
    );
  };
  const p = stack({ len, notes: [base], rand, uni: 7, det: 0.15, width: 0.8, bend: b });
  add(p, stack({ len, notes: [base], rand, uni: 1, wave: SOFT, bend: b }), 0.7);
  if (horn)
    add(p, stack({ len, notes: [base - 12], rand, uni: 3, det: 0.1, width: 0.6, bend: b }), 0.4);
  const say = (t) => {
    const s = t - notes[at(t)][0];
    return smooth(s / 0.045) * (0.55 + 0.45 * exp(-s / 0.3));
  };
  filt(p, "lp", (t) => bright * (0.45 + 0.75 * say(t)) * (1 + (swell * t) / len), 0.9, 2);
  norm(p);
  drive(p, 1.5, 0.1);
  bell(bell(p, horn ? 520 : 330, 3, 1.4), horn ? 1250 : 2300, 2.5, 1.2);
  filt(p, "hp", 150);
  norm(p);
  shape(p, (t) => (0.72 + 0.28 * say(t)) * (1 - swell * 0.6 * (1 - t / len)), 16);
  return tail(shape(p, adsr(a, 9, 1, len - rel, rel)), 10);
};

/** 玻璃竖琴的一粒。 */
export const drop = ({ note, rand, len = 0.45 }) => {
  const p = stack({ len, notes: [note], rand, uni: 3, det: 0.08, wave: SOFT }),
    q = stack({ len, notes: [note + 12], rand, uni: 2, det: 0.1, width: 1, wave: SAW });
  filt(q, "lp", (t) => 900 + 5200 * exp(-t / 0.05), 0.8, 2);
  add(norm(p), norm(q), 0.45);
  return tail(
    shape(p, (t) => min(1, t / 0.0015) * exp(-t / (len * 0.27)), 8),
    12,
  );
};
