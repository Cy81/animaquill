// 片子里画的编辑器，时间轴上摆的就是这条片子自己：最后拉出来看到的是它。时间都是全片的秒。
import { LAST, LINES } from "./story.js";

/** 全片多长。 */
export const LENGTH = 33;
/** 时间尺上人打的标记：开工、到点、反转、交片。 */
export const MARKERS = [1.5, 3, 15, 24];
/**
 * 轨道，从上到下；clips 是上面的片段，从几秒到几秒。
 * short 是片段太窄、写不下全名时写的两三个字；没有 short 又写不下的，只留小记号。
 */
export const TRACKS = [
  {
    name: "甲方",
    kind: "text",
    clips: [
      { name: LINES.line1, short: "快点", from: 5.25, to: 9 },
      { name: LINES.line2, short: "震撼", from: 9, to: 12 },
      { name: LINES.line3, short: "要黑", from: 12, to: 15 },
      { name: LINES.line4, short: "再大", from: 15, to: 18 },
      { name: LINES.line5, short: "能改吗", from: 18, to: 22.5 },
      { name: LINES.line6, short: "发", from: 23.25, to: 25.5 },
      { name: LAST, from: 30, to: 31.5 },
    ],
  },
  {
    name: "画面",
    kind: "scene",
    clips: [
      { name: "一句话", short: "一句", from: 0, to: 1.5 },
      { name: "它开工了", from: 1.5, to: 3 },
      { name: "三秒到了", short: "三秒", from: 3, to: 6 },
      { name: "一个圆，十六个世界", short: "飞快", from: 6, to: 9 },
      { name: "时间轴之城", short: "造城", from: 9, to: 12 },
      { name: "五彩斑斓的黑", short: "五彩", from: 12, to: 15 },
      { name: "LOGO 再大一点", short: "加大", from: 15, to: 18 },
      { name: "都能改", from: 18, to: 24 },
      { name: "交片", short: "交片", from: 24, to: 30 },
      { name: "第一版", short: "初版", from: 30, to: 33 },
    ],
  },
  {
    name: "音乐",
    kind: "music",
    clips: [{ name: "配乐 160 BPM", from: 0, to: 33 }],
  },
  {
    name: "音效",
    kind: "sfx",
    clips: [
      { name: "打字", from: 0, to: 1.5 },
      { name: "拉开", from: 1.5, to: 3 },
      { name: "砸", from: 3, to: 3.75 },
      { name: "划", from: 3.75, to: 4.5 },
      { name: "扫描", from: 4.5, to: 6 },
      { name: "楼群", from: 9, to: 12 },
      { name: "液体", from: 12, to: 15 },
      { name: "撞", from: 15.4, to: 18 },
      { name: "拉远", from: 24, to: 27 },
      { name: "倒带", from: 31.5, to: 33 },
    ],
  },
];
