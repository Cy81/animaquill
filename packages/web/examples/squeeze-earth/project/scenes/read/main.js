// 读数：一镜一个片段，名字在片段的参数里；数从哪来、放在哪在 code/gauges.js。
import { gauges } from "../../code/gauges.js";
import { SHOT_OF } from "../../code/shots.js";
import { frame } from "../../code/things.js";

const root = document.querySelector(".layer");
const show = gauges(root, SHOT_OF[aq.param("shot")]);

frame((t, held) => {
  root.style.color = aq.param("color");
  const names = [1, 2, 3].map((i) => aq.param(`name${i}`));
  show(t, held, names);
});
