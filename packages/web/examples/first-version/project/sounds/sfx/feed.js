// 刷视频：隔壁那条视频（手机里外放的小调）。
import { perc, smooth } from "./dsp.js";
import { meow } from "./meow.js";
import { note } from "./tune.js";
const { exp, sin, PI } = Math;

const S16 = 0.09375;
/** 手机里的小喇叭：没有低音，中间一坨，有点破。 */
const phone = (k, x, drive = 1.5) => {
  const y = k.hp(k.hp(x, 430), 430);
  return k.lp(
    k.sat(k.sum(y, k.scale(k.bp(y, 1350, 1.4), 0.6), k.scale(k.bp(y, 3100, 2), 0.5)), drive),
    7200,
  );
};
/** “划”“不”“走”每砸一下，隔壁就断一下，再回来时轻一截，第三下没了。start 是第一下在声音开头以后多久，dip 是断多久，low 是砸下来以前压到几成。 */
const choke =
  (start, left = [1, 0.5, 0.24, 0], dip = 0.036, low = 0.12) =>
  (t) => {
    const n = t < start ? 0 : Math.min(3, 1 + Math.floor((t - start) / S16 + 1e-6)),
      u = n ? t - start - (n - 1) * S16 : 9;
    const before = left[n - 1] ?? 0;
    // 下一记落下前 24 毫秒先压到 low，让出一口气，手机上才听得出一记一记
    const wait = start + n * S16 - t,
      hush = n < 3 && wait < 0.03 ? 1 - (1 - low) * smooth((0.03 - wait) / 0.008) : 1;
    return u < 0.004
      ? before * low * (1 - u / 0.004)
      : left[n] * hush * (n ? smooth((u - dip) / 0.008) : 1);
  };

export const feed = {
  隔壁(k) {
    const S = k.stereo(0.62);
    // 尤克里里、口哨、拍手，降 B 大调（这条片子是 F 小调），带一点摇摆：一听就是别人的视频。0.375 秒里说完一整句
    const x = new Float32Array(k.len(0.62)),
      put = (y, at, g) => {
        const from = Math.round(at * k.rate);
        for (let i = 0; i < y.length && i + from < x.length; i++) x[i + from] += y[i] * g;
      };
    const pluck = (n, sec = 0.3) =>
      k.env(k.comb(k.env(k.noise(sec), perc(0.0004, 0.0025)), note(n + 2), 0.995, 0.28), (t) =>
        exp(-t / 0.13),
      );
    const whistle = (n, sec) =>
      k.env(
        k.sum(
          k.sine(
            sec,
            (t) => note(n + 2) * (1 - 0.05 * exp(-t / 0.012)) * (1 + 0.007 * sin(2 * PI * 7 * t)),
          ),
          k.scale(k.bp(k.noise(sec), note(n + 2), 9), 0.35),
        ),
        (t) => smooth(t / 0.012) * smooth((sec - t) / 0.03),
      );
    [0, 0.1, 0.188, 0.288, 0.42].forEach((at, i) =>
      (i % 2 ? [22, 27, 31] : [15, 19, 22]).forEach((n, j) => put(pluck(n), at + j * 0.007, 0.75)),
    );
    [
      [31, 0, 0.095],
      [34, 0.1, 0.09],
      [39, 0.188, 0.112],
      [36, 0.3, 0.1],
      [34, 0.42, 0.12],
    ].forEach(([n, at, sec]) => put(whistle(n, sec), at, 0.65));
    [0.1, 0.288].forEach((at) => {
      for (const late of [0, 0.007, 0.015])
        put(
          k.env(k.bp(k.noise(0.06), 1700, 1.1), perc(0.0004, late ? 0.012 : 0.005)),
          at + late,
          1.1,
        );
    });
    const y = phone(k, x, 1.8),
      gate = choke(2 * S16, [1, 0.7, 0.4, 0]); // 页面拽回来几成，隔壁就剩几成
    // 猫开口的时候，小调自己让一让
    S.add(
      k.env(
        y,
        (t) =>
          gate(t) *
          smooth(t / 0.006) *
          (1 - 0.3 * smooth((t - 0.11) / 0.03) * smooth((0.4 - t) / 0.04)),
      ),
      0,
      0.8,
    );
    return [S, { air: 0.5, loud: 0.17, tail: 0.01 }];
  },
  喵(k) {
    // 0.99 秒开口，0.135 秒以后“划”砸下来；拽一下断一下，第三下没了
    const S = k.stereo(0.44),
      gate = choke(0.135, [1, 0.8, 0.55, 0], 0.018, 0.35); // 断得短一点，才听得出还是同一声猫叫
    S.add(k.env(phone(k, meow(k), 1.8), gate), 0, 1);
    S.verb(0.06, { time: 0.2, damp: 5000, pre: 0.004, size: 0.4, low: 400 });
    return [S, { air: 0, loud: 0.27, tail: 0.02 }];
  },
};
