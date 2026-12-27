// 全片的节拍和每一场的位置。150 拍一分钟：一拍 0.4 秒，正好 24 帧。
export const BEAT = 0.4;

/** 每一场从全片的第几秒开始、多长。场景里的时间是自己的，0 是这一场的第一帧。 */
export const SCENES = {
  eyes: [0, 8],
  sea: [8, 7.2],
  sky: [15.2, 7.2],
  fix: [22.4, 17.6],
  live: [40, 16],
  three: [56, 9.6],
  all: [65.6, 12.8],
  pair: [78.4, 6.4],
  talk: [84.8, 16],
  fire: [100.8, 20.8],
  end: [121.6, 14.4],
};

/** 离上一拍过了多少，0 到 1。 */
export const beatPhase = (t) => (((t / BEAT) % 1) + 1) % 1;
/** 在 at 砸一下：之前是 0，之后从 1 往下收。 */
export const hit = (t, at, sharp = 7) => (t < at ? 0 : Math.exp(-(t - at) * sharp));
