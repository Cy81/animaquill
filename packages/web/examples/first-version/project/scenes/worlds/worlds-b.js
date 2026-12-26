// 圆形世界的后一半，每个世界一个文件：手表、篮球、镜头、披萨、月亮、开关、车轮。
import { basketball } from "./basketball.js";
import { lens } from "./lens.js";
import { moon } from "./moon.js";
import { pizza } from "./pizza.js";
import { toggle } from "./switch.js";
import { watch } from "./watch.js";
import { wheel } from "./wheel.js";

/** 这一组世界，出场的先后在 main.js 里排。 */
export const WORLDS_B = [watch, basketball, lens, pizza, moon, toggle, wheel];
/** 开场时叫一次：把底图都备好，播到这里就不会顿。 */
export const warmB = () => {
  for (const each of WORLDS_B) for (const make of each.warm) make();
};
