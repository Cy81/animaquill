// 大字：一镜一个片段，写什么在片段的参数里；哪一秒进、放哪、多大在 code/lines.js。
import { LINES, opened } from "../../code/lines.js";
import { SHOT_OF } from "../../code/shots.js";
import { frame } from "../../code/things.js";
import { words } from "../../code/words.js";

const { list, shake } = LINES[SHOT_OF[aq.param("shot")]];
const [before, main] = document.querySelectorAll(".layer");
const say = words(main, list);
// 底色从一个圆里炸开时，圆外面还是原来的颜色：同样的字垫一份骨白的，圆里圆外各露一半
const flip = list.some((each) => each.flip) ? main.cloneNode() : undefined;
if (flip) before.append(flip);

frame((t) => {
  const texts = [1, 2, 3, 4, 5].map((i) => aq.param(`text${i}`));
  for (const layer of [before, main]) layer.style.color = aq.param("color");
  say(t, texts, shake(t));
  if (!flip) return;
  const r = opened(t);
  main.style.clipPath = r < Infinity ? `circle(${r}px at 960px 540px)` : "none";
  before.style.display = r < Infinity ? "block" : "none";
  flip.innerHTML = r < Infinity ? main.innerHTML : "";
  for (const word of flip.querySelectorAll(".word")) word.style.color = "";
});
