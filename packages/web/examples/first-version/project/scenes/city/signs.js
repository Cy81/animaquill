// 贴在楼上和路上的字，先画成两张图：片段的名字、时间尺上的时间码。
/** 片段的名字：两列十六行，白字黑底，贴在名字条上。 */
const NAMES = [
  "片头",
  "配乐 160BPM",
  "旁白",
  "字幕",
  "主镜头",
  "转场",
  "粒子",
  "关键帧",
  "播放头",
  "鼓点",
  "scene.json",
  "LOGO",
  "开场 3 秒",
  "要震撼",
  "时间轴",
  "运动曲线",
  "index.html",
  "标题",
  "音效",
  "遮罩",
  "beat.js",
  "调色",
  "片尾",
  "三维场景",
  "timeline",
  "光",
  "背景",
  "main.js",
  "倒计时",
  "镜头 04",
  "特写",
  "合成",
];
/** 名字用的字体，和要用到的全部的字。 */
export const NAME_FONT = '700 46px "Noto Sans SC"',
  NAME_TEXT = NAMES.join("");
/** 把名字画成一张图。wide 是每个名字多宽，按行高算。 */
export function drawNames() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const g = canvas.getContext("2d");
  g.fillStyle = "#000";
  g.fillRect(0, 0, 1024, 1024);
  g.fillStyle = "#fff";
  g.font = NAME_FONT;
  g.textBaseline = "middle";
  NAMES.forEach((name, i) => g.fillText(name, (i % 2) * 512 + 4, Math.floor(i / 2) * 64 + 34));
  return { canvas, wide: NAMES.map((name) => g.measureText(name).width / 64) };
}
/** 时间码用的字体。 */
export const CODE_FONT = '700 100px "AQ B612"';
/** 路面上的时间码画成一张图：三十二行，每行一个。 */
export function drawCodes() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 4096;
  const g = canvas.getContext("2d");
  g.fillStyle = "#000";
  g.fillRect(0, 0, 512, 4096);
  g.fillStyle = "#fff";
  g.font = CODE_FONT;
  g.textBaseline = "middle";
  g.textAlign = "center";
  for (let i = 0; i < 32; i++)
    g.fillText(
      `00:${String(9 + Math.floor(i / 12)).padStart(2, "0")}:${String((i % 12) * 5).padStart(2, "0")}`,
      256,
      i * 128 + 68,
      496,
    );
  return canvas;
}
