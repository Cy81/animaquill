# Instructions for AI

This folder is an AnimaQuill project: a video made of timelines, clips, HTML scenes and code. The project format and the scene runtime are described in the AnimaQuill manual, which the aq_guide tool reads (topics "format/..." and "scene-runtime/...").

- Timelines, clips, keyframes, transitions and effects are changed with the aq_edit tool, not by writing their JSON files: aq_edit checks every change against the format and what others changed, and the user can undo it as one step.
- Code of scenes and sounds (files under scenes/, sounds/ and code/) and this file are text: aq_file_edit changes them, and so do your own file tools where you have them.
- After a change, aq_check_run lists what is wrong with the project.

## This project

《捏地球》，横屏 59.2 秒，60 帧，最后一帧接第一帧，能循环。一把卡尺把地球越捏越小，一克不减，看引力怎么一路变怪，最后成了黑洞；月亮照转，天黑了。画面、配乐、音效全是代码。

### 怎么拼起来的

- “画面”轨 19 个片段，一个片段是一镜，一镜是一个场景（`scenes/`）。
- “大字”和“读数”轨各用同一个场景 `words`、`read`，一镜一个片段，和那一镜同起同长。片段的参数“哪一镜”决定用哪一套位置和时刻。
- “配乐”“音效”各是一整条，对着拍子做的。挪了切点，它们不会跟着走。两条都是 `sounds/score` 算出来的，存成了文件，打开就能听。

| 从第几秒   | 场景              | 演什么                                                                       |
| ---------- | ----------------- | ---------------------------------------------------------------------------- |
| 0          | `pinch`           | 一上来就咬一口，一捏再捏，捏成弹珠                                           |
| 3.2、4.8   | `moon` `origin`   | 月亮会掉吗；倒回原本那么大                                                   |
| 6.4        | `away`            | 想飞走要多快                                                                 |
| 9.6        | `quarter`         | 捏到四分之一，站上去重 16 倍，秤爆表                                         |
| 12.8、14.4 | `round` `atom`    | 越捏越小；凭什么还能捏：质量几乎全在原子核里                                 |
| 19.2、22.4 | `tower` `release` | 挤成 305 米；松手就炸，捏过一道线才往里塌                                    |
| 24.8、26.4 | `smaller` `golf`  | 捏到高尔夫球，看着却大一圈：背面的光拐进了眼睛                               |
| 29.6       | `rice`            | 丢一粒米                                                                     |
| 32.8、36   | `back` `clock`    | 南美洲转到背面，又绕成一整圈金边；时间慢一半                                 |
| 39.2、42.4 | `line` `hole`     | 捏过红线再松手，这回自己往里塌；黑洞                                         |
| 46.4、49.6 | `answer` `sun`    | 拽着月亮的线松开，月亮照转，正中换回地球、再捏没都一样；太阳也捏了，地球照转 |
| 54.4       | `dark`            | 最后一束阳光倒数到 0，天黑了，灯一亮回到开头                                 |

### 要改什么，去哪里

- 每一镜最想改的一两样，是那个片段的参数：背景、银线、表、轨道的颜色，银河、太阳、城市的灯多亮，火星、碎光、光束多少，头两次扔多快，塔多高，站上秤的人多重，爆炸什么颜色，旁边的小字。
- 大字写什么、什么颜色：“大字”轨那个片段的参数，回车就是换行。花括号里是算出来的数，比如 `{几倍}`，有哪些看 `code/facts.js`。片名也在那里，开头和片尾一起变。
- 大字什么时候进、放哪、多大：`code/lines.js`，一句一行，单独挪一句的时刻改 `at` 和 `to`。读数的位置和颜色：`code/gauges.js`；秤上的公斤数跟着 `quarter` 的“你多重”走，名字也在那个片段上。
- **改一个数，全片跟着变**：`code/world.js` 的 `WORLD`，地球多重、米多重、太阳多重多远。黑洞多大、想飞走多快、站上去重几倍、炸药几吨、月亮几天一圈都从这里算，读数、大字、画面一起变。`mass` 到 1.2 都好看，再重，几毫米的那几镜会挤。
- 每一镜捏到多大、哪一下震：`code/shots.js`，画面、大字、读数都从这里取。
- 拿来比大小的东西：`THINGS` 和 `ROUND`，也在 `code/shots.js`；它们长什么样在 `code/props-big.js`（大的：秤、天平、铁塔、雪山）和 `code/props-small.js`（小的：球、鲸、镊子、表）。
- 爆炸的颜色：`release` 片段的“爆炸的颜色”；下一镜 `smaller` 开头吸回来的那一点碎光也有同样一项，两处一起改。
- 南美洲和那圈金边什么颜色：`back`、`clock`、`line` 三镜接着用同一个，在 `code/gold.js` 的 `GOLD`。
- 声音：`sounds/score`，乐器在 `kit.js`，哪一秒响什么在 `music.js`（配乐）和 `effects.js`（音效），总音量在 `mix.js`。改完把“配乐”片段的来源换成声音 `score` 的输出 `music`，“音效”换成 `effects`，就用现算的，以后再改会自己重算；头一次要算几十秒。
- 地球怎么画、引力怎么弯光、卡尺：`code/earth/`。月亮、太阳、火、裂纹、火星、最后的光晕：`code/stage.js`。

### 约定

- 150 拍一分钟，一拍 0.4 秒，正好 24 帧；切点和砸点都在拍子上。
- 能拖的东西用 `code/things.js` 的 `thing`：`circle(x, y, r)` 或 `at` 加 `put` 说它本来在哪，拿回挪过以后的再画。没拖过时画面一个像素都不变。
- 画面只由时刻决定：随机数用 `code/motion.js` 的 `random(种子)`，不用计时器，不逐帧累加。
- 相邻两镜是接着的：前一镜最后球在哪、多大，后一镜就从那里起。`pinch` 的开头和 `dark` 的结尾用的是同一份 `code/hero.js`。
- 骨白 `#f3f0e8` 是字，朱红 `#ff5a2c` 是警告和那条红线，金色只给南美洲。
- 一秒里大面积的明暗来回不超过 3 次，这是给怕闪的人留的底线。
- 数字都要算得出来。画面里夸张过的（大气画厚了、轨道没按比例、`line` 里球边离红线的宽窄）不写成数。

### 加一镜

在 `scenes/` 里建文件夹，`index.html` 照抄 `pinch`，脚本写在 `main.js`：

```js
import { stage } from "../../code/stage.js";
import { frame, thing } from "../../code/things.js";

const S = await stage(document.querySelector("canvas"));
const ball = thing("earth", "地球", { round: true });
frame((t) => {
  const [x, y, r] = ball.circle(960, 540, 300);
  S.begin();
  S.earth({ d: 25, x, y, r, lon: 105 + 10 * t }); // d 是直径，毫米：25 时光已经弯了
  S.end();
});
```
