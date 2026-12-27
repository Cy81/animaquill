// 这一场的时刻表（场景的秒），别的文件都从这里拿。一拍 0.4 秒。
export const LENGTH = 16;
/** 左右劈开、右边把左边挤走、挤完。 */
export const SPLIT = 0.8,
  PUSH = 5.6,
  FULL = 5.86;
/** 左边那位等到的结果。 */
export const FAIL = 4.8;

/** 右半边：一拍改一样，一共十二样。后面的数字是第几拍开始有、第几拍没有。 */
export const TOYS = [
  "金色的。",
  "加彩虹。",
  "戴墨镜。",
  "放烟花。",
  "头大点。",
  "傍晚。",
  "来气球。",
  "变红。",
  "极光。",
  "下雨。",
  "打伞。",
  "撒花。",
];
export const toyAt = (n) => SPLIT + n * 0.4;

/**
 * 满屏以后，一句话换一个世界。at 是落在哪一拍；look 是 worlds.js 里的哪个世界。
 * 名字在 scene.json 的参数 worlds 里能改，画法跟着位置走。
 */
export const WORLDS = [
  { at: -9, look: "sky", mood: "night" },
  { at: 6.4, look: "sky", mood: "day" },
  { at: 7.2, look: "snow" },
  { at: 8.0, look: "sakura" },
  { at: 8.8, look: "ink" },
  { at: 9.6, look: "pixel" },
  { at: 10.4, look: "neon" },
  { at: 11.2, look: "candy" },
  { at: 12.0, look: "sky", mood: "many" },
];
/** 新世界扫过全屏用多久。 */
export const WIPE = 0.15;
/** 手动的两下：拖色温（从、到），拨发光。 */
export const HEAT = [6.76, 7.12],
  GLOW = 10.8;
export const NINE = 12.0,
  SWARM = 12.8,
  STOP = 14.4,
  LATE = 15.3;
