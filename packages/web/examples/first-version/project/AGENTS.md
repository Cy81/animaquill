# Instructions for AI

This folder is an AnimaQuill project: a video made of timelines, clips, HTML scenes and code. The project format and the scene runtime are described in the AnimaQuill manual, which the aq_guide tool reads (topics "format/..." and "scene-runtime/...").

- Timelines, clips, keyframes, transitions and effects are changed with the aq_edit tool, not by writing their JSON files: aq_edit checks every change against the format and what others changed, and the user can undo it as one step.
- Code of scenes and sounds (files under scenes/, sounds/ and code/) and this file are text: aq_file_edit changes them, and so do your own file tools where you have them.
- After a change, aq_check_run lists what is wrong with the project.

## This project

《还是用第一版吧》，AnimaQuill 自己的宣传片，竖屏 33 秒，60 帧，首尾相接能循环。甲方在软件里打一句要求，片子就自己做出来了；然后节奏再快点、要震撼、要五彩斑斓的黑、LOGO 再大一点、还能改吗、就这版发，最后来一句“还是用第一版吧”，倒带回到开头。没有拍过一帧，画面、配乐、音效全是代码。

### 怎么拼起来的

- “画面”轨上，一个片段是一个镜头，一个镜头是一个场景（`scenes/`）。要紧的东西都能选中，在预览里拖开、缩放、转。
- “甲方”轨是盖在上面的对话条（`say`），从第 5 秒放到第 30 秒；第 31.5 秒起是倒带的外壳（`rewind`），底是透明的，下面的“倒带：…”片段把前面的镜头倒着又放了一遍。
- “音乐”一条；“键盘”“重音”“细节”三条是音效，全用同一个声音（`sounds/sfx`），每个片段在“声音”那一栏选是哪一种。
- 时间轴“封面”是两张静止的封面，各占一秒。

| 从第几秒 | 场景      | 演什么                                                       |
| -------- | --------- | ------------------------------------------------------------ |
| 0        | `open`    | 打字，整页像被划走，猫从下面顶上来，弹回来，发送，编辑器拉开 |
| 3        | `stuck`   | 3 秒到了，划不走；后面滚的是这个场景自己的源代码             |
| 6        | `worlds`  | 一个圆，十六个世界                                           |
| 9        | `city`    | 时间轴的片段长成一座城，楼顶拼出两个字                       |
| 12       | `black`   | 五彩斑斓的黑：一池磁流体里立起六个字                         |
| 15       | `logo`    | 标越变越大，一镜到底拉到地球外面                             |
| 18       | `edit`    | 还能改吗：换字、拖太阳、改鸟的数量、点灯                     |
| 24       | `deliver` | 时间轴拔起来变成风暴，拼成标；27 秒起是定版                  |
| 30       | `first`   | 还是用第一版吧                                               |

### 要改什么，去哪里

| 要改的                                       | 在哪                                             |
| -------------------------------------------- | ------------------------------------------------ |
| 甲方的每句话、最后一问一答、软件的名字和网址 | `code/story.js`，改一处，用到它的镜头一起变      |
| 某个镜头里的大字                             | 时间轴上那个片段的参数                           |
| 定版那三屏话                                 | `code/brand.js` 开头的表                         |
| 海报上的字                                   | `code/poster.js` 开头的表                        |
| 颜色和字体                                   | 各个镜头和 `code/` 里，见下面的约定              |
| 什么时候切、什么时候砸                       | `code/beat.js` 的节拍，和那个镜头自己的时刻表    |
| 配乐                                         | `sounds/music/score.js` 是谱子，`mix.js` 是混音  |
| 音效                                         | 时间轴上换一种声音、换种子；做法在 `sounds/sfx/` |

### 改了要跟着改的

- 倒带用的“倒带：…”片段是同一个场景再放一遍：在片段上改了参数、拖了东西，同名的倒带片段也要改，最后的“回到第一帧”是 `open` 又放了一次，也一样；改场景自己的默认值就不用。
- `rewind` 开头接着 `first` 演：`first` 里挪了气泡、“好的。”、改稿史、署名，`rewind` 里同名的也要挪到同样的地方，切过去才接得上。
- `first` 开头那张定版是照 `code/brand.js` 重画的：版面要挪，改它的表；在 `deliver` 上直接拖，切到第 30 秒会跳一下。
- 话的字数变了，画面里打字的节奏会自己重排，时间轴上的键盘音效不会，要跟着挪。
- `assets/thumbs.webp` 是整片每半秒一格的缩略图，画在片子里那条时间轴上，也是 24 秒那场风暴的卡片；`assets/edit-last.webp` 是第 24 秒前最后一帧，下一个镜头接着它往外拉。改了镜头不换它们也能跑，只是画面里还是旧的。要换就照原样重做：`thumbs` 是横着一排 66 格，一格 144 × 256。
- 挪了切点，音效片段跟着挪；`code/film.js` 是片子里画的那条时间轴，窄片段上的短名也在里面，照着改。

### 约定

- 160 拍一分钟，一拍 0.375 秒，一小节 1.5 秒，切点和砸点都在拍子上。
- 能拖的东西用 `code/things.js` 的 `thing`：每一帧说它在哪（`at`），画的时候过一遍它的挪法；网页元素用 `css()`，画布用 `draw()`，着色器用 `clip()`，three.js 用 `carry()`。没拖过时画面一个像素都不变。
- 画面只由时刻决定：随机数用 `code/motion.js` 的 `random(种子)`，不用计时器，不逐帧累加。
- 荧光绿 `#c8e98c` 是 AI，白 `#f7f7f7` 是人，朱红 `#ff6a45` 是播放头，别的地方不用它们抢。颜色写在用它的地方，整片换色要搜一遍，`rgb()` 的写法也算。
- 字是编辑器自带的思源黑体；网页的字体在 `code/look.css`，画布上的在画它的地方写着。
- 重要的字放在 y 220 到 1500、x 84 到 996 之间，外面会被短视频界面的按钮和文案盖住。
- 开头 2 秒大面积的明暗变化已经到了安全标准的上限（一秒 3 次），别再加闪的东西。

### 加一个镜头

在 `scenes/` 里建一个文件夹：`scene.json` 和 `index.html` 照抄 `black`，换掉名字和参数，脚本写在旁边的 `main.js`，`entry`、`runtime` 留着；再在“画面”轨上加一个用它的片段。最小的样子：

```js
import { spring } from "../../code/motion.js";
import { frame, thing } from "../../code/things.js";

const ctx = document.querySelector("canvas").getContext("2d");
const word = thing("word", "大字");
frame((t) => {
  ctx.clearRect(0, 0, 1080, 1920);
  word.at([140, 800, 940, 1100]);
  word.draw(ctx, () => {
    ctx.font = `900 ${300 * spring(t, { freq: 5, damping: 0.6 })}px "Noto Sans SC"`;
    ctx.fillStyle = "#f7f7f7";
    ctx.textAlign = "center";
    ctx.fillText(aq.param("word"), 540, 1060);
  });
});
```
