// 《捏地球》59.2 秒的声音，全部算出来。片段选 music 是配乐，选 effects 是音效，加起来就是成片的声音。
import { effects } from "./effects.js";
import { buses, on, start } from "./kit.js";
import { mix } from "./mix.js";
import { music } from "./music.js";

aq.sound(({ frames, sampleRate, output }) => {
  start(sampleRate);
  music();
  on(buses.sfx, effects);
  const made = mix()[output === "effects" ? "sfx" : "music"];
  return made.map((side) => side.slice(0, frames));
});
