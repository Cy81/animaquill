// 甲方的话：盖在所有镜头上面的对话条。每一句都在强拍上发送，字飞到上面变成气泡。说的是什么在 code/story.js。
import { createSay } from "../../code/say.js";
import { LINES } from "../../code/story.js";
import { frame, thing } from "../../code/things.js";

/** 这个场景在全片里从第几秒开始。 */
const START = 5.0625;

const say = createSay(LINES, {
  start: START,
  bar: thing("bar", "对话条"),
  bubble: thing("bubble", "气泡"),
});
document.body.append(say.el);
frame((t) => say.draw(START + t));
