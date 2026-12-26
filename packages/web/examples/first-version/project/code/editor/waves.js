// 声音片段的波形：配乐照这条片子真的配乐画，音效各有各的样子。
import { BEAT, S16 } from "../beat.js";
import { random } from "../motion.js";

/** 配乐每秒量了几格。 */
const HEARD_RATE = 40;
/** 配乐每一格有多响，分 62 级，一级一个字符。换了配乐，这一串要重新量。 */
const HEARD =
  "UUIGJECBAACGKGHHFDBAA8IMFB8887dZPJHBB877BC956545344434444444IFCC9A776434444979AB789CABEBCAHGEDJGGOJPKEKPTRQSPPZR21111001ztuenjrqqqnfYN5sqjbdaebecgbWI5utoigfSIEJGEDH3trpgnikeTYffdM4khffZaVaYVMckbbndXRfbaYdgZRGG4jolehfcaYYVWXWNngVXYYRRQUQYVP5gqgROQSSNLCEJI5nYaQQMMLSRHAF92lgjZaYbVSOPDDP3mfONPUSQYbGLJB2mkfYQOCPmcfcYR3npdQRPFIfacaZF1eUSMkWDVaVBaYO2jdQPfQ9YZNF2000znzQZbaXcmdbdaYhkigfabRDD8A214znySigYWUdcUbVXWkibfbjaXJB9C6897887B8BAB9B9C1zvybcdfaRgffhUPgfhhjcdjjXXcceQfjZeggZkeRbebJ1txzUWbTVWaVUTTMLTSMPPMJFIKRQSNmdbWSPOLJLJSROINLJFNOSKVSKJRM3tnoWkYaINaVRVUJONXQVXYNQUTXWNMmXbRMPJVROLIJFIHNRSWPXSQTQYND1PIE98558CA9CA72NUOLLB6FICB6432USUOJF6C9864321311000000000000aaaaUK6BB864322jYYPPVPQQLOOJA2dnoMPMPWVURNPG2momXZNSSXbNUaY2ihhLZGIJGGJPVPOJDA9999JOMJECCANLJIEDCEHIIEDC9KMOLOMJGFEDCA86PTSQLGBDCB9VYROKGJIHBAUWTQMJGBTTRUPGDLOQMORNJbQIFLKGDKIJJD53TgaIMNKIEFCOLWScZPPKICNPNRQJD9VOOTPFBCEGDJLKHbdTJKKLLPTRRG74QTYFIOHJNLCMNLPMLLFJQIILMOTTMJSMSLNPMKPYOPTQKWPXXWbK22111111qqqZlllpnncZjmimbfbkfUYlhnjihBdmrZfahcibbXTQRqehYcjhcZSbekc7iotafcgeSVadkgjpcgbjheglgikidDeprahagijaVUbibqijdjgYccijpf33jszagbeagmpkgVbYWTWZccdkYdaYTSnkVeWXbXYXRScbSccXRQQVMNSSQKFBOPKMMOMJIHMQOVMELNLKIJKLFCE983tombeccTQWWZbaUkhcdjcYigsliebX00000000000000000000000000000000000000000000000000000000008998789EI99A9ADGI43553AE21237C6677GK88ARL9CQN8LOLcK0S900123456";
/** 从低到高的 62 级。 */
const LEVELS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/** 配乐从 from 秒到 to 秒有多响：最响的一格和平均各占一半，鼓点站得起来，也不糊成一片。 */
function heard(from, to) {
  const start = Math.floor(from * HEARD_RATE + 1e-6),
    end = Math.min(Math.max(Math.ceil(to * HEARD_RATE - 1e-6), start + 1), HEARD.length),
    all = Array.from(HEARD.slice(start, end), (level) => LEVELS.indexOf(level) / 61);
  if (all.length === 0) return 0.02;
  const mean = all.reduce((sum, v) => sum + v, 0) / all.length;
  return Math.max(0.5 * Math.max(...all) + 0.5 * mean, 0.02);
}
/** 从一个名字来的随机数种子。 */
const seedOf = (text) =>
  [...text].reduce((sum, char) => (Math.imul(sum, 31) + char.codePointAt(0)) | 0, 7);
/** 一种音效的响度：at 是响了几秒，p 是走到几成，grain 是细碎的起伏。 */
function shapeOf(name, at, p, grain) {
  if (/打字/.test(name)) return 0.12 + 0.8 * Math.exp(-((at / S16) % 1) * 2) * grain;
  if (/砸|撞/.test(name)) {
    const again = 0.35 * Math.exp(-(((p - 0.55) / 0.1) ** 2)) * grain;
    return Math.exp(-p * 4.5) * (0.65 + 0.35 * grain) + again;
  }
  if (/倒带|拉|划|扫/.test(name))
    return Math.sin(Math.PI * Math.min(p * 0.62 + 0.02, 1)) ** 2 * (p < 0.93 ? 1 : 0.3) * grain;
  const beats = 0.34 + 0.4 * Math.exp(-((at / BEAT) % 1) * 3);
  return beats * Math.min(1, p * 9, (1 - p) * 5) * grain + 0.06;
}
/** 一段音效的每一小条有多响，0 到 1。index 是它在轨道上第几个：同名的也不会长得一样。 */
function soundLevels({ name, from, to }, index, bars) {
  const rand = random(seedOf(`x${index}${name}`));
  const waves = Array.from({ length: 5 }, () => ({
    freq: 2 + rand() * 21,
    phase: rand() * 6.28,
    much: 0.35 + rand() * 0.65,
  }));
  return Array.from({ length: bars }, (_, i) => {
    const at = ((i + 0.5) * (to - from)) / bars,
      p = at / (to - from),
      level = shapeOf(name, at, p, 0.62 + 0.38 * rand());
    const slow = waves.reduce(
      (sum, { freq, phase, much }) => sum + much * Math.sin(p * freq + phase),
      0,
    );
    return Math.min(Math.max(level * (1 + (0.35 * slow) / 5), 0.02), 1);
  });
}
/** 一段配乐的每一小条有多响，0 到 1。 */
const musicLevels = ({ from, to }, bars) =>
  Array.from({ length: bars }, (_, i) => {
    const step = (to - from) / bars;
    return heard(from + i * step, from + (i + 1) * step);
  });

/** 一个声音片段的波形，宽 width、高 height：上面一排台阶过去，下面一排台阶回来，一条路径。每条宽 2。 */
export function wavePath(clip, kind, index, width, height) {
  const bars = Math.floor(width / 2),
    levels = kind === "music" ? musicLevels(clip, bars) : soundLevels(clip, index, bars);
  const middle = height / 2,
    half = levels.map((level) => Math.max(1, level * (middle - 2)));
  const over = half.map((h) => `V${(middle - h).toFixed(1)}h2`),
    back = half.toReversed().map((h) => `V${(middle + h).toFixed(1)}h-2`);
  return `M0 ${middle}${over.join("")}V${middle}${back.join("")}Z`;
}
