// 就这版，发！上一个镜头的最后一帧退进预览，镜头翻下去贴着时间轴，播放头扫到的一格亮起来、翘起来；从左到右一格一格拔起，汇进风暴；
// 陪衬的炸开，剩下的收成漩涡，越转越快，咔地咬合成标；亮相一眨眼就朝镜头冲过来，从标中间的洞里穿过去；第 3 秒的强拍上，品牌定版。
// 从下到上三层：定版（landing.js）、编辑器（desk.js）、画布上的卡片和大字（storm.js）。时刻表在 space.js。
import { MARK_INK } from "../../code/brand/mark.js";
import { frame, thing } from "../../code/things.js";
import { createDesk } from "./desk.js";
import { createLanding } from "./landing.js";
import { lookAt } from "./look.js";
import { LAND_AT, SLAM_AT, markBox } from "./space.js";
import { createStorm } from "./storm.js";
import { createWords } from "./words.js";

/* ── 能挪的东西。前 3 秒的，和定版里的；标两边都有，是同一样 ── */
const editor = thing("editor", "编辑器"),
  whirl = thing("storm", "风暴", { sparse: true }),
  mark = thing("mark", "标"),
  big = thing("words", "大字"),
  sign = thing("byline", "署名");
/** 定版里能挪的六样，交给 brand.js。 */
const ending = {
  mark,
  name: thing("name", "名字"),
  ask: thing("ask", "定版第一屏"),
  free: thing("free", "定版第二屏"),
  url: thing("url", "网址"),
  notes: thing("notes", "海报小字"),
};

/** 按 id 找元素。 */
const $ = (id) => document.getElementById(id);
const desk = createDesk($("desk"), $("editor"), editor),
  landing = createLanding($("brand"), ending);
/** 右边的参数面板里能改的字。 */
const says = {
  first: aq.param("word1"),
  second: aq.param("word2"),
  byline: aq.param("byline"),
  accent: aq.param("accent"),
};
const [storm, words] = await Promise.all([
  createStorm($("storm"), {
    src: aq.asset("thumbs"),
    tiles: desk.tiles,
    things: { desk: editor, whirl, mark },
  }),
  createWords(says, { big, sign }),
  desk.ready,
]);

/** 大字被挪过：画面上的一点换算回大字没挪时的地方。 */
function backToWords() {
  const [a, b, c, d, e, f] = big.matrix(),
    size = a * d - b * c;
  return [d, -b, -c, a, c * f - d * e, b * e - a * f].map((v) => v / size);
}

frame((t) => {
  desk.draw(t);
  landing.draw(t);
  if (t >= LAND_AT) {
    storm.clear();
    return;
  }
  const view = lookAt(t);
  if (t >= SLAM_AT) {
    const box = markBox(view.mark, MARK_INK, view.lens);
    if (box) mark.at(box);
  }
  const lines = words.pose(t);
  view.veil.back = backToWords();
  if (big.moved()) {
    const [a, b, c, d, e, f] = view.veil.back;
    view.toWords = (x, y) => [a * x + c * y + e, b * x + d * y + f];
  }
  storm.draw(t, view, lines);
});
