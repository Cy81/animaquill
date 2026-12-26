// 一天的光。每个时刻一套颜色，中间的时刻从两头接过来。
import { clamp, lerp, smooth } from "../../code/motion.js";

/** 每样颜色写进着色器的哪个参数。 */
const COLORS = {
  zenith: "uZen", // 天顶
  middle: "uMid", // 天的中间
  horizon: "uHor", // 地平线
  glow: "uGlow", // 太阳的晕
  disc: "uDisc", // 太阳
  lit: "uLit", // 地上亮处
  shade: "uShade", // 地上的影子
  face: "uFace", // 石碑正面
  rim: "uRim", // 石碑棱上的光
  cloudLit: "uCloudLit", // 云的亮面
  cloudDim: "uCloudDim", // 云的暗面
};
/** 每样量写进哪个参数。 */
const AMOUNTS = {
  wide: "uWide", // 晕多宽
  clouds: "uClouds", // 云多浓
  fog: "uFog", // 雾多浓
  wet: "uWet", // 地上的水多亮
  night: "uNight", // 夜多深
};
/** 从纸到深夜，at 是第几秒。 */
const DAY = [
  // 还是纸
  {
    at: 1.5,
    zenith: "#f4f4f2",
    middle: "#f4f4f2",
    horizon: "#f4f4f2",
    glow: "#000000",
    disc: "#ffffff",
    lit: "#f4f4f2",
    shade: "#dcdcda",
    face: "#171717",
    rim: "#000000",
    cloudLit: "#f4f4f2",
    cloudDim: "#f4f4f2",
    wide: 0.0,
    clouds: 0.0,
    fog: 0.01,
    wet: 0.0,
    night: 0,
  },
  // 清晨
  {
    at: 1.9,
    zenith: "#a9bedd",
    middle: "#f4d3c8",
    horizon: "#ffe3bd",
    glow: "#ff9a5c",
    disc: "#ffe2b0",
    lit: "#fff0e2",
    shade: "#a7a3bd",
    face: "#17131a",
    rim: "#ffb27a",
    cloudLit: "#fff1e2",
    cloudDim: "#cbb4c4",
    wide: 0.42,
    clouds: 0.75,
    fog: 0.05,
    wet: 0.18,
    night: 0,
  },
  // 正午
  {
    at: 2.25,
    zenith: "#4f94e0",
    middle: "#a9d0f3",
    horizon: "#eef6fb",
    glow: "#c4bda4",
    disc: "#fffdf4",
    lit: "#fafaf8",
    shade: "#9db4d4",
    face: "#0e1116",
    rim: "#ffffff",
    cloudLit: "#ffffff",
    cloudDim: "#d3e2f1",
    wide: 0.1,
    clouds: 0.9,
    fog: 0.035,
    wet: 0.22,
    night: 0,
  },
  // 正午往后，天开始发金
  {
    at: 2.62,
    zenith: "#7a8fc0",
    middle: "#f0b287",
    horizon: "#ffd589",
    glow: "#f0701c",
    disc: "#ffd98c",
    lit: "#ffd9a4",
    shade: "#94799a",
    face: "#140c10",
    rim: "#ffa650",
    cloudLit: "#ffe6bd",
    cloudDim: "#b98a92",
    wide: 0.55,
    clouds: 0.9,
    fog: 0.045,
    wet: 0.35,
    night: 0,
  },
  // 黄昏
  {
    at: 3.02,
    zenith: "#45407f",
    middle: "#d9606a",
    horizon: "#ffab55",
    glow: "#f04a14",
    disc: "#ffb85c",
    lit: "#ffa268",
    shade: "#54345c",
    face: "#160d16",
    rim: "#ff7c38",
    cloudLit: "#ffb27a",
    cloudDim: "#7d4470",
    wide: 0.62,
    clouds: 0.95,
    fog: 0.05,
    wet: 0.6,
    night: 0,
  },
  // 火烧云
  {
    at: 3.8,
    zenith: "#2a2460",
    middle: "#b03a5c",
    horizon: "#ff8a45",
    glow: "#ff4a1c",
    disc: "#ffa95c",
    lit: "#ef7650",
    shade: "#371f45",
    face: "#0f0911",
    rim: "#ff5f2c",
    cloudLit: "#ff9166",
    cloudDim: "#59305c",
    wide: 0.6,
    clouds: 0.95,
    fog: 0.05,
    wet: 0.75,
    night: 0,
  },
  // 太阳落下去之前
  {
    at: 4.5,
    zenith: "#161640",
    middle: "#7a2850",
    horizon: "#ff6a3a",
    glow: "#f23d1c",
    disc: "#ff8f4a",
    lit: "#b84c44",
    shade: "#231634",
    face: "#0a070d",
    rim: "#ff4a22",
    cloudLit: "#e8604e",
    cloudDim: "#38224a",
    wide: 0.55,
    clouds: 0.9,
    fog: 0.05,
    wet: 0.85,
    night: 0.1,
  },
  // 夜
  {
    at: 4.72,
    zenith: "#04060f",
    middle: "#0a1433",
    horizon: "#2c3566",
    glow: "#5a3050",
    disc: "#ff7040",
    lit: "#141b38",
    shade: "#070b1a",
    face: "#04060c",
    rim: "#30508c",
    cloudLit: "#2a3566",
    cloudDim: "#0b1230",
    wide: 0.22,
    clouds: 0.2,
    fog: 0.005,
    wet: 1.0,
    night: 1,
  },
  // 更深的夜
  {
    at: 6.0,
    zenith: "#03050d",
    middle: "#081230",
    horizon: "#263566",
    glow: "#40305c",
    disc: "#ff7040",
    lit: "#121a38",
    shade: "#060a18",
    face: "#04060c",
    rim: "#30508c",
    cloudLit: "#26345f",
    cloudDim: "#0a112c",
    wide: 0.2,
    clouds: 0.18,
    fog: 0.005,
    wet: 1.0,
    night: 1,
  },
];

/** 网页的颜色换成着色器里算光用的（线性的）三个数。 */
const linear = (hex) =>
  [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
const LINEAR = DAY.map((each) =>
  Object.fromEntries(Object.keys(COLORS).map((key) => [key, linear(each[key])])),
);

/** 着色器里和天色有关的参数，先都是 0。 */
export const skyUniforms = (THREE) =>
  Object.fromEntries([
    ...Object.values(COLORS).map((name) => [name, { value: new THREE.Vector3() }]),
    ...Object.values(AMOUNTS).map((name) => [name, { value: 0 }]),
  ]);

/** 把 t 这一刻的光写进着色器的参数。 */
export function paintSky(uniforms, t) {
  const next = DAY.findIndex((each) => t < each.at),
    to = next < 0 ? DAY.length - 1 : next,
    from = Math.max(to - 1, 0),
    p = to === 0 ? 0 : smooth(clamp((t - DAY[from].at) / (DAY[to].at - DAY[from].at)));
  for (const [key, name] of Object.entries(COLORS))
    uniforms[name].value.set(...LINEAR[from][key].map((v, i) => lerp(v, LINEAR[to][key][i], p)));
  for (const [key, name] of Object.entries(AMOUNTS))
    uniforms[name].value = lerp(DAY[from][key], DAY[to][key], p);
}
