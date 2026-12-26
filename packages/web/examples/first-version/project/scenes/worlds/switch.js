// 开关的世界：黄底上一个大开关正拨到“开”，蓝色从旋钮底下漫开。那个圆是白色的旋钮，上面的蓝点跟着圆转。
import { clamp, lerp, ease } from "../../code/motion.js";
import {
  RADIUS,
  scenery,
  piece,
  part,
  lay,
  put,
  push,
  world,
  linear,
  disc,
  fillAll,
  blob,
  discShadow,
  grain,
} from "./brushes.js";

/** 打开以后的蓝。 */
const ON_BLUE = "#2f6bff";
/** 槽两头的半径。 */
const TRACK_RADIUS = 292;
/** 旋钮从开到关要走多远。 */
const TRAVEL = 620;
/** 槽的外形，往外放 grow。 */
const pill = (c, grow = 0) => {
  c.beginPath();
  c.roundRect(
    -TRACK_RADIUS - grow,
    -TRACK_RADIUS - grow,
    (TRACK_RADIUS + grow) * 2,
    TRAVEL + (TRACK_RADIUS + grow) * 2,
    TRACK_RADIUS + grow,
  );
};
/** 一整面黄。 */
const switchBack = () =>
  scenery("switch", (c) => {
    fillAll(
      c,
      linear(c, -540, -860, 540, 1060, [
        [0, "#ffe34d"],
        [0.5, "#ffd62e"],
        [1, "#ffcb35"],
      ]),
    );
    blob(c, -300, -620, 900, 700, "255,246,170", 0.55);
    grain(c, 0.045);
  });
/** 槽：旋钮钉在画面正中，拨的时候是槽在动。 */
const switchTrack = () =>
  piece(
    "switch-track",
    -TRACK_RADIUS - 60,
    -TRACK_RADIUS - 60,
    TRACK_RADIUS + 60,
    TRAVEL + TRACK_RADIUS + 70,
    (c) => {
      // 槽口：上沿的暗、下沿的亮，是凹下去的。
      c.save();
      c.filter = "blur(7px)";
      c.translate(-5, -8);
      pill(c, 6);
      c.fillStyle = "rgba(176,104,0,.55)";
      c.fill();
      c.translate(8, 17);
      pill(c, 2);
      c.fillStyle = "rgba(255,250,200,.95)";
      c.fill();
      c.restore();
      pill(c);
      c.fillStyle = linear(c, 0, -TRACK_RADIUS, 0, TRAVEL + TRACK_RADIUS, [
        [0, "#6c7488"],
        [0.5, "#7a8296"],
        [1, "#8790a3"],
      ]);
      c.fill(); // 关着的灰和开了的蓝一样亮，漫过去时不闪
      c.save();
      pill(c);
      c.clip();
      c.filter = "blur(26px)";
      c.lineWidth = 60;
      c.strokeStyle = "rgba(30,34,56,.7)";
      c.translate(0, 18);
      pill(c, 20);
      c.stroke();
      c.restore();
      disc(c, 0, TRAVEL, 62);
      c.lineWidth = 20;
      c.strokeStyle = "#c3c8d3";
      c.stroke(); // 另一头的记号：一个圈，是关
    },
  );
/** 亮起来的槽：盖在灰的上面，凹下去的暗边还在。 */
const switchLit = () =>
  piece(
    "switch-lit",
    -TRACK_RADIUS - 2,
    -TRACK_RADIUS - 2,
    TRACK_RADIUS + 2,
    TRAVEL + TRACK_RADIUS + 2,
    (c) => {
      pill(c);
      c.fillStyle = linear(c, 0, -TRACK_RADIUS, 0, TRAVEL + TRACK_RADIUS, [
        [0, "#1f55ea"],
        [0.45, ON_BLUE],
        [1, "#4a82ff"],
      ]);
      c.fill();
      c.save();
      pill(c);
      c.clip();
      c.filter = "blur(24px)";
      c.lineWidth = 60;
      c.strokeStyle = "rgba(4,20,110,.75)";
      c.translate(0, 20);
      pill(c, 22);
      c.stroke();
      c.restore();
      disc(c, 0, TRAVEL, 62);
      c.lineWidth = 20;
      c.strokeStyle = "rgba(255,255,255,.5)";
      c.stroke();
    },
  );
/** 旋钮：一块干净的白，微微鼓。 */
const knob = () =>
  part("knob", RADIUS + 4, (c) => {
    disc(c, 0, 0, RADIUS);
    c.fillStyle = linear(c, -177, -177, 177, 177, [
      [0, "#ffffff"],
      [0.45, "#f8f8fa"],
      [1, "#e6e6ec"],
    ]);
    c.fill();
    c.lineWidth = 3;
    disc(c, 0, 0, RADIUS - 1.5);
    c.strokeStyle = linear(c, -177, -177, 177, 177, [
      [0, "#ffffff"],
      [0.6, "rgba(255,255,255,.2)"],
      [1, "rgba(130,130,150,.55)"],
    ]);
    c.stroke();
  });
/** 鼠标指针的外形，尖在原点。 */
const cursor = (c) => {
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(0, 146);
  c.lineTo(34, 113);
  c.lineTo(57, 166);
  c.lineTo(87, 153);
  c.lineTo(64, 102);
  c.lineTo(111, 102);
  c.closePath();
};
/** 背景：一整面黄。 */
function back(c, s) {
  lay(c, switchBack(), push(s.p, 0.05));
}
/** 整个开关：槽、旋钮和它的影子，还有按着它的指针。旋钮的影子只落在槽里，所以槽和旋钮是一样东西。 */
function ball(c, s, k) {
  c.save();
  c.scale(k, k);
  // 正拨到“开”：旋钮在画面正中不动，槽从它底下滑过去。
  const near = 1 + 0.05 * ease.outExpo(s.p),
    slide = -330 * Math.exp(-3.4 * s.p);
  lay(c, switchTrack(), near, 0, slide);
  // 拨开了：蓝从旋钮底下漫开，填满灰的槽。
  c.save();
  disc(c, 0, 0, lerp(RADIUS, 1010, ease.outQuad(clamp((s.p - 0.06) / 0.46))));
  c.clip();
  lay(c, switchLit(), near, 0, slide);
  c.restore();
  c.save();
  c.beginPath();
  c.roundRect(
    -TRACK_RADIUS * near,
    (-TRACK_RADIUS + slide) * near,
    TRACK_RADIUS * 2 * near,
    (TRAVEL + TRACK_RADIUS * 2) * near,
    TRACK_RADIUS * near,
  );
  c.clip(); // 旋钮的影子只落在槽里
  discShadow(c, 0, 70, 236, 120, "0,0,0", 0.75);
  discShadow(c, 0, 16, 250, 22, "0,0,0", 0.6);
  c.restore();
  put(c, knob());
  // 旋钮上只有一个点，跟着圆转。
  disc(c, Math.cos(s.spin) * 165, Math.sin(s.spin) * 165, 26);
  c.fillStyle = ON_BLUE;
  c.fill();
  // 按下去的一圈波，很快散掉；指针压着它。
  const wave = clamp(s.p / 0.4),
    press = 1 - 0.12 * Math.exp(-6 * s.p);
  c.translate(66, 58);
  if (wave < 1) {
    disc(c, 0, 0, 26 + ease.outQuad(wave) * 70);
    c.lineWidth = 14 * (1 - wave) + 0.01;
    c.strokeStyle = `rgba(26,26,30,${0.3 * (1 - wave)})`;
    c.stroke();
  }
  c.scale(1.3 * press, 1.3 * press);
  c.lineJoin = "round";
  c.save();
  c.translate(9, 16);
  cursor(c);
  c.fillStyle = "rgba(0,0,0,.22)";
  c.fill();
  c.lineWidth = 14;
  c.strokeStyle = "rgba(0,0,0,.12)";
  c.stroke();
  c.restore();
  cursor(c);
  c.lineWidth = 15;
  c.strokeStyle = "#ffffff";
  c.stroke();
  c.fillStyle = "#141417";
  c.fill();
  c.restore();
}

export const toggle = world([switchBack, switchTrack, switchLit, knob], { back, ball });
