// 等字体准备好。巨字和倒数的字模一打开就要画，所以画字模的文件先 import 这个。
import { WISH } from "../../code/story.js";

await Promise.all([
  ...[900, 700, 500].map((weight) =>
    document.fonts.load(`${weight} 40px "Noto Sans SC"`, `${WISH.join("")}321`),
  ),
  ...[400, 700].map((weight) => document.fonts.load(`${weight} 20px "AQ B612"`, "0123")),
]);
