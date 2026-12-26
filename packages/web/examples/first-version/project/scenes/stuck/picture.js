// 代码变成的画面：夜里一层一层发光的山，山后面天要亮了。
import { seg, ease, lerp, noise } from "../../code/motion.js";
import { make } from "./svg.js";

/** 每一层山的颜色：山脊、山脚，从远到近。 */
const HILLS = [
  ["#5d8f49", "#a5cf74"],
  ["#3b6b3d", "#7fae60"],
  ["#234b2f", "#4f8048"],
  ["#143322", "#2c5636"],
  ["#0a1c13", "#0f2a1b"],
];

/** 把这幅画画进 parent。 */
export function createPicture(parent, defs) {
  const sky = make("linearGradient", { id: "sky", x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
  for (const [offset, color] of [
    [0, "#0b100c"],
    [0.42, "#101a13"],
    [0.55, "#1c3221"],
    [0.645, "#4b7a3c"],
    [0.7, "#c8e98c"],
  ])
    make("stop", { offset, "stop-color": color }, sky);
  const backdrop = make(
    "rect",
    { x: -900, y: -700, width: 2900, height: 3000, fill: "url(#sky)" },
    parent,
  );
  // 山后面的光
  const glow = make("radialGradient", { id: "dawn" }, defs);
  for (const [offset, opacity] of [
    [0, 0.95],
    [0.3, 0.42],
    [1, 0],
  ])
    make("stop", { offset, "stop-color": "#e9ffb8", "stop-opacity": opacity }, glow);
  const dawn = make("ellipse", { cx: 700, cy: 1330, rx: 820, ry: 470, fill: "url(#dawn)" }, parent);
  const hills = HILLS.map(([top, bottom], i) => {
    const fill = make("linearGradient", { id: `hill${i}`, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    make("stop", { offset: 0, "stop-color": top }, fill);
    make("stop", { offset: 0.24, "stop-color": bottom }, fill);
    const base = 1330 + i * 122;
    let ridge = "M-900 2600";
    for (let x = -900; x <= 2000; x += 8) {
      const big = 130 * noise(x / (420 - i * 30) + i * 7.3, 11 + i);
      const small = 36 * noise(x / 90 + i * 3, 31 + i);
      ridge += `L${x} ${(base - big - small).toFixed(1)}`;
    }
    return make(
      "path",
      {
        d: `${ridge}L2000 2600Z`,
        fill: `url(#hill${i})`,
        stroke: "#c8e98c",
        "stroke-opacity": 0.5 - i * 0.08,
        "stroke-width": 3,
      },
      parent,
    );
  });

  return {
    /** 天亮起来，山一层一层升到位，近的比远的挪得多。 */
    move(t, shake) {
      backdrop.setAttribute("transform", `translate(0 ${-30 * (t - 2.25)})`);
      dawn.setAttribute(
        "transform",
        `translate(0 ${120 * (1 - seg(t, 2.36, 2.9, ease.outCubic))})`,
      );
      hills.forEach((hill, i) => {
        const rise = 1 - seg(t, 2.38 + i * 0.03, 2.85, ease.outExpo);
        hill.setAttribute(
          "transform",
          `translate(${lerp(-1, 1, (t - 2.25) / 0.6) * (10 + i * 16) + shake.dx} ${rise * (90 + 50 * i) + shake.dy - 24 * (t - 2.25) * i})`,
        );
      });
    },
  };
}
