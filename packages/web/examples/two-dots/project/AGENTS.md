# Instructions for AI

This folder is an AnimaQuill project: a video made of timelines, clips, HTML scenes and code. The project format and the scene runtime are described in the AnimaQuill manual, which the aq_guide tool reads (topics "format/..." and "scene-runtime/...").

- Timelines, clips, keyframes, transitions and effects are changed with the aq_edit tool, not by writing their JSON files: aq_edit checks every change against the format and what others changed, and the user can undo it as one step.
- Code of scenes and sounds (files under scenes/, sounds/ and code/) and this file are text: aq_file_edit changes them, and so do your own file tools where you have them.
- After a change, aq_check_run lists what is wrong with the project.

## This project

《就差两点》，AnimaQuill 自己的第二条宣传片，竖屏 2 分 16 秒，60 帧，首尾相接能循环。说一句“画一条龙”，AI 画好了，就差两只眼睛；你点两下，它活了。后面都是同一件事：大的说一句，AI 做；小的自己动两下，改了马上看见；最后你给“人”点上两点，它成了“火”。没有拍过一帧，画面、歌、音效全是代码，人声是电脑合成的。

### 怎么拼起来的

- “画面”轨上 11 个片段，一个片段是一场，一场是一个场景（`scenes/`）。
- “对白”轨一句一个片段，全从同一个声音文件里取：文件和整片一样长，所以每个片段的 `offset` 等于它的 `start`。整条片子不动、只挪一句，就改这一句的 `start`，`offset` 不动。
- “歌”和“音效”各是一整条，和画面对着拍子做的。挪了切点，它们不会跟着走。
- 时间轴“封面”是一张静止的封面。

| 从第几秒 | 场景    | 演什么                                                   |
| -------- | ------- | -------------------------------------------------------- |
| 0        | `eyes`  | 说一句画条龙，点上两只眼睛，它撞碎窗口冲出来             |
| 8        | `sea`   | 来个人骑上去，从海底冲出水面                             |
| 15.2     | `sky`   | 钻过雷暴，飞进太空，落下来头朝下了                       |
| 22.4     | `fix`   | 把人转正，把月亮拖大；框住城说“开灯”，框住人说“大一点” |
| 40       | `live`  | 左边等进度条，右边改一处见一处；一个词换一个世界         |
| 56       | `three` | 开三个 AI，搭出一场演唱会                                |
| 65.6     | `all`   | 八问八答“有。”，几百块界面拼成一个大“有”字               |
| 78.4     | `pair`  | 对象？有。咖啡？没有，能画                               |
| 84.8     | `talk`  | 不会画画、剪辑、写代码的三个人，和四件小事               |
| 100.8    | `fire`  | 最后一句“让它火”，点上两点，全场都回来                   |
| 121.6    | `end`   | 导出，然后轮到你                                         |

### 要改什么，去哪里

- 画面上的大字、说给 AI 的话、名字和网址：时间轴上那个片段的参数。大字里的空格多半是换行，“开三个 AI。”“改了 23 处，”这种夹着英文、数字的照原样排。只有“别眨眼。”和“画一条龙。”在 `code/story.js`，开头和结尾都从那里取。
- 龙长什么样、什么颜色：`code/dragon/`，头 `head.js`，身子 `body.js`，上色和发光 `shade.js`，远处一大群 `flock.js`。
- 龙怎么飞、朝哪看、什么表情：那一场自己的脚本，每一帧交给 `dragon.set()` 一组数。
- “人”长什么样、有哪些姿势：`code/ren.js`；在三维里骑龙的那个，在各场的 `rider.js`（`sea` 里叫 `person.js`）。
- 箭头、AI 的绿点、键帽：`code/hands.js`；话框：`code/bubble.js`；大字怎么蹦出来：`code/say.js`。
- 软件的界面：`code/ui/` 是从软件里原样搬下来的网页，`code/ui.js` 把它们请进画面。
- 八问八答、滚过去的功能名单：`scenes/all`，名单在里面的 `names.js`。
- 片子里画的那条时间轴：`code/film.js` 是上面有什么，`code/bigline.js` 是怎么画；大月亮：`code/moon.js`。
- 什么时候发生什么：每一场自己的 `times.js`；没有这个文件的，写在 `main.js` 前头（`eyes` 的在 `code/screen/times.js`）。秒数从这一场的开头算。

### 改了要跟着改的

- 前一场的最后一帧就是后一场的第一帧：`eyes`→`sea`、`sky`→`fix`、`live`→`three`→`all`→`pair`、`fire`→`end`→`eyes`。改了一边的开头或结尾，另一边照着改，不然切过去会跳。
- 大字和对白说的是同一句话。改了参数，画面马上变，对白的声音要自己重新录或者换掉。
- 几张图是从别的镜头拍下来的：`film`、`film-back`（片子里那条时间轴上的小图和大图）、`film-cover`（片尾那张示例卡片，拍的是 `cover`）、`all-stop`（`all` 开头急停的那一帧）、`all-atlas`。改了那些镜头，图还是旧的，也能跑，只是对不上。
- 挪了一场的位置，`code/beat.js` 的 `SCENES`、`code/film.js` 里的表跟着改。

### 约定

- 150 拍一分钟，一拍 0.4 秒，正好 24 帧；切点和砸点都在拍子上。
- 能拖的东西用 `code/things.js` 的 `thing`：每一帧说它在哪（`at`），画的时候过一遍它的挪法；网页元素用 `css()`，画布用 `draw()`，着色器用 `clip()`，three.js 用 `carry()`。没拖过时画面一个像素都不变。
- 画面只由时刻决定：随机数用 `code/motion.js` 的 `random(种子)`，不用计时器，不逐帧累加。
- 白 `#f7f7f7` 是人，荧光绿 `#c8e98c` 是 AI，朱红 `#ff6a45` 是播放头，别的地方不用它们抢。
- “人”头顶是平的，成群的时候一个人一个颜色，不要一群白的。
- 要紧的字放在 y 170 到 1500、x 60 到 940 之间，外面会被短视频界面的按钮和文案盖住。
- 一秒里大面积的明暗来回不超过 3 次，这是给怕闪的人留的底线。震撼靠大小、速度和声音，不靠闪。

### 加一个镜头

在 `scenes/` 里建一个文件夹：`scene.json` 和 `index.html` 照抄 `cover`，换掉名字和参数，脚本写在旁边的 `main.js`，`entry`、`runtime` 留着；再在“画面”轨上加一个用它的片段。最小的样子：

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
