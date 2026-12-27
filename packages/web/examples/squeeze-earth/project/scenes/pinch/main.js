// 捏成弹珠
import { hero } from "../../code/hero.js";
import { stage } from "../../code/stage.js";
import { frame, thing } from "../../code/things.js";

const $ = (selector) => document.querySelector(selector);
const S = await stage($("canvas"), { draws: ["streaks"] });
const ball = thing("earth", "地球", { round: true }),
  tool = thing("caliper", "卡尺"),
  draw = hero(S, ball, tool);
frame((t) => draw(t, { sparks: aq.param("sparks") }));
