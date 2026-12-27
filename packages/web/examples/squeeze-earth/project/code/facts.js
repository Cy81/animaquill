// 大字里花括号的意思。大字写“你重 {几倍} 倍”，画面上就是“你重 16 倍”：数是算出来的，改了 world.js 自己会变。
import { EARTH } from "./shots.js";
import { HOLE, W } from "./squeeze.js";

const year = Math.round(W.year);

const FACTS = {
  /** 开头和片尾是同一句，所以写在这里，两头一起变。 */
  片名: "一克不减\n把地球\n捏成弹珠",
  想飞走: (W.vesc(EARTH / 1e3) / 1e3).toFixed(1),
  几倍: String(Math.round((W.vesc(EARTH / 4e3) / W.vesc(EARTH / 1e3)) ** 2 * 4)),
  压实后: String(Math.round(W.dense)),
  炸药: String(Number(W.drop().toPrecision(2))),
  黑洞: HOLE.toFixed(1),
  月亮一圈: W.moon.toFixed(1),
  一年: year === 365 ? "还是一年" : `${year} 天`,
};
/** 把花括号换成数。不认识的照原样写出来，好看出是打错了。 */
export const fill = (text) =>
  String(text ?? "").replace(/\{(.+?)\}/g, (all, name) => FACTS[name] ?? all);
