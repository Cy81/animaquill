// 全片的节拍和切点。160 拍一分钟：一小节正好 1.5 秒，所以第 3 秒正好落在第三小节的第一拍上。
export const BPM = 160;
export const BEAT = 60 / BPM; // 0.375
export const BAR = BEAT * 4; // 1.5
export const S8 = BEAT / 2; // 0.1875
export const S16 = BEAT / 4; // 0.09375

/** 每一场在全片里从第几秒到第几秒。场景里的时间是自己的，0 是这一场的第一帧。 */
export const CUTS = {
  open: [0, 3],
  three: [3, 6],
  fast: [6, 9],
  epic: [9, 12],
  black: [12, 15],
  logo: [15, 18],
  edit: [18, 24],
  final: [24, 30],
  first: [30, 33],
};
export const END = 33;

/** 第 n 拍（从 0 数）在这一场里的时刻。 */
export const beat = (n) => n * BEAT;
/** 在 at 砸一下：之前是 0，之后从 1 衰减。 */
export const hit = (t, at, sharp = 7) => (t < at ? 0 : Math.exp(-(t - at) * sharp));
