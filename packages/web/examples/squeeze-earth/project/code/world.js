// 全片共用的数。要“如果地球重一倍会怎样”，改 WORLD 里的数，别的全是照公式算出来的，画面、大字、读数一起变。
export const WORLD = {
  /** 几个地球重。1 是真的；到 1.2 都好看，再重，毫米级的几镜就挤了。 */
  mass: 1,
  /** 丢下去的那粒米几克。 */
  grain: 0.02,
  /** 几个太阳重。 */
  sunMass: 1,
  /** 离太阳几个天文单位（1 是真的）。 */
  sunAway: 1,
};

const G = 6.6743e-11; // 万有引力常数
const C = 299792458; // 光速，米每秒
const ME = 5.9722e24; // 地球，千克
const MS = 1.9884e30; // 太阳，千克
const MM = 7.346e22; // 月亮，千克
const AU = 149597870700; // 天文单位，米
const MOON = 0.3844e9; // 月亮离地球，米

// 原子核挤在一起的密度，千克每立方米。常见的说法是 4×10^17 和“地球压成 305 米”，两个数一起对上要用 4.02。
const DENSE = 4.02e17;

const M = ME * WORLD.mass;
const S = MS * WORLD.sunMass;
const ds = (4 * G * M) / C ** 2;
const golf = 0.04267;
/** 表面的钟走多快，远处是 1。 */
const slow = (D) => Math.sqrt(Math.max(0, 1 - ds / D));

/** 算出来的数。长度是米，速度是米每秒，D 是直径。 */
export const W = {
  /** 地球、太阳捏到这个直径，就是黑洞。 */
  ds,
  dsun: (4 * G * S) / C ** 2,
  /** 想飞走，要多快。 */
  vesc: (D) => C * Math.min(1, Math.sqrt(ds / D)),
  slow,
  /** 从远处看上去的直径。 */
  looks: (D) => (D > 1.5 * ds ? D / slow(D) : 1.5 * Math.sqrt(3) * ds),
  /** 整个地球挤得和原子核一样密，有多大。 */
  dense: Math.cbrt((6 * M) / (Math.PI * DENSE)),
  /** 高尔夫球。 */
  golf,
  /** 地面的钟正好慢一半时的直径。 */
  half: ds / (1 - 1 / 4),
  /** 从 1 米高丢下那粒米，砸出几吨炸药。 */
  drop() {
    const from = golf / 2 + 1;
    const g = Math.sqrt((1 - ds / 2 / from) / (1 - ds / golf));
    return ((g - 1) * (WORLD.grain / 1e3) * C * C) / 4.184e9;
  },
  /** 太阳光走到地球要几秒。 */
  light: (AU * WORLD.sunAway) / C,
  /** 地球一圈、月亮一圈，几天。 */
  year: Math.sqrt(WORLD.sunAway ** 3 / WORLD.sunMass) * 365.256,
  moon: (2 * Math.PI * Math.sqrt(MOON ** 3 / (G * (M + MM)))) / 86400,
  /** 地球有多少千克。 */
  mass: M,
};
