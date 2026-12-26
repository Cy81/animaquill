// 宣传片的配乐：F 小调，160 拍一分钟，22 小节，33 秒，首尾相接。
// 动机五个音：C F G A♭ | E♭，节奏 3+3+2+4+4 个十六分音符。score.js 是谱子，mix.js 是混音，dsp / synths / drums / space 是工具。
import { rng, setRate } from "./dsp.js";
import { write } from "./score.js";
import { mixdown } from "./mix.js";
import { finish } from "./ends.js";

aq.sound(({ frames, sampleRate, seed }) => {
  setRate(sampleRate);
  const rand = rng(((seed ?? 1) | 0) * 7919 + 17);
  const buses = write(rand);
  const out = finish(mixdown(buses), rand);
  return out.map((side) => side.slice(0, frames));
});
