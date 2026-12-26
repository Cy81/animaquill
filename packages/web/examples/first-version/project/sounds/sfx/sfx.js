// 全片的音效。一个声音，参数“声音”选是哪一种；种子换一个变化；有些会跟着片段的时长伸缩。
import { finish, kit } from "./dsp.js";
import { acts } from "./acts.js";
import { clicks } from "./clicks.js";
import { cards } from "./cards.js";
import { edits } from "./edits.js";
import { feed } from "./feed.js";
import { force } from "./force.js";
import { hands } from "./hands.js";
import { heavy } from "./heavy.js";
import { hits } from "./hits.js";
import { huge } from "./huge.js";
import { keys } from "./keys.js";
import { marks } from "./marks.js";
import { moves } from "./moves.js";
import { actionOf } from "./timing.js";
import { setKey } from "./tune.js";
import { worlds } from "./worlds.js";

const all = {
  ...keys,
  ...hits,
  ...moves,
  ...marks,
  ...worlds,
  ...feed,
  ...huge,
  ...cards,
  ...acts,
  ...edits,
  ...clicks,
  ...hands,
  ...heavy,
  ...force,
};

// 敲、砸类的尖峰在这里圆滑地收掉，身体的响度不动：整条才推得到 -10 LUFS，不用总线的限幅去压。没列的峰值上限是 0.89。
const PEAK = {
  键: 0.62,
  回车: 0.62,
  剪: 0.66,
  吸附: 0.66,
  抓住: 0.7,
  落块: 0.7,
  盖章: 0.66,
  重砸: 0.68,
  砸字: 0.64,
  倒数: 0.7,
  切换: 0.64,
  巨物: 0.66,
  标变大: 0.7,
  楼群升起: 0.7,
  冲天: 0.66,
  日食: 0.66,
  拼成: 0.66,
  倒带: 0.66,
  炸开: 0.7,
  鸟群: 0.7,
  标落定: 0.7,
  拽回: 0.7,
};

aq.sound(({ duration, frames, sampleRate, seed, params }) => {
  const kind = all[params.kind] ? params.kind : "键";
  setKey(params.key);
  const [S, options] = all[kind](kit(sampleRate, seed), {
    D: actionOf(kind, duration),
    seed,
    note: params.note ?? 0,
  });
  // 先按片段的长度剪，再对齐响度，尾巴才收得干净。
  const n = Math.min(frames, S.l.length);
  S.l = S.l.subarray(0, n);
  S.r = S.r.subarray(0, n);
  return finish(S, sampleRate, {
    ...options,
    ...(PEAK[kind]
      ? { room: options.peak ?? 0.89, peak: Math.min(PEAK[kind], options.peak ?? 0.89) }
      : {}),
    tail: Math.min(options.tail ?? 0.02, (n / sampleRate) * 0.4),
    gain: (options.gain ?? 1) * 10 ** ((params.level ?? 0) / 20),
  });
});
