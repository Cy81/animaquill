// 前四拍的大字：每个世界一种字，砸在圆的下面。圆顺时针转，圆底是往左走的，所以下一个字从右边顶进来，把上一个往左顶出去。
// 字先画成一张图，每一帧只摆位置：词长了就缩小，再长就排成两三行。
import { clamp, ease, lerp, seg, speedOf } from "../../code/motion.js";
import { hit } from "../../code/beat.js";
import { WIDTH } from "../../code/things.js";
import { STARTS } from "./timing.js";

/** 字的正中在画面上的位置。 */
const MIDDLE_X = 540;
const MIDDLE_Y = 1348;
/** 一个词最宽这么宽；排成几行时，加起来最高这么高，再高就压到圆了。 */
const WIDEST = 790;
const HIGHEST = 380;
/** 一行占几个字高。 */
const LEADING = 1.08;
/** 字比这个还小，描边和影子就跟着变细。 */
const SMALL = 240;
/** 一张字图多高，和画面一样宽。 */
const TALL = 520;
/** 字图比实际画大一点，弹大的时候不糊。 */
const DENSE = 1.15;

/** 把一个词排好：几行、多大、每个字的左边和宽。行数取能让字最大的那种，一样大就少排几行；英文单词不拆开。 */
function layout(text, { font, gap, size: want }) {
  const chars = [...text];
  const ruler = document.createElement("canvas").getContext("2d");
  ruler.font = font(want);
  const widths = chars.map((ch) => ruler.measureText(ch).width);
  let best;
  for (const count of /^[ -~]+$/.test(text) ? [1] : [1, 2, 3]) {
    const each = Math.ceil(chars.length / count);
    const rows = Array.from({ length: Math.ceil(chars.length / each) }, (_, k) =>
      widths.slice(k * each, (k + 1) * each),
    ).map((list) => list.reduce((sum, w) => sum + w, 0) + gap * (list.length - 1));
    const tall = rows.length > 1 ? HIGHEST / (rows.length * LEADING * want) : 1;
    const fit = Math.min(1, WIDEST / Math.max(...rows), tall);
    if (!best || fit > best.fit + 1e-6) best = { fit, each, rows };
  }
  return { ...best, chars };
}

/** 一个词的几张图：main 是字，hot 是被光扫亮的字。paint(g, each, size, fine)：each 按这种字的脾气排好每一个字，fine 是影子要跟着缩多少。 */
function bake(text, style) {
  const { font, gap, size: want, tilt = () => 0, hop = () => 0 } = style;
  const { chars, each: perRow, rows, fit } = layout(text, style);
  const fine = Math.min(1, (want * fit) / SMALL);
  // 下面都按没缩之前的大小画，整张再缩 fine 倍：描边、倒角的粗细跟着字走
  const size = (want * fit) / fine;
  const k = size / want;
  const pitch = size * LEADING;
  const rowAt = (row) => (row - (rows.length - 1) / 2) * pitch;
  const lines = rows.length > 1 ? rows.length * LEADING : 1;
  const maps = { wide: Math.max(...rows) * fit + 40, tall: want * fit * lines + 30 };
  for (const [name, paint] of Object.entries(style.maps)) {
    const picture = document.createElement("canvas");
    picture.width = WIDTH * DENSE;
    picture.height = TALL * DENSE;
    const g = picture.getContext("2d", { willReadFrequently: true });
    g.scale(DENSE, DENSE);
    g.translate(WIDTH / 2, TALL / 2);
    g.scale(fine, fine);
    g.font = font(size);
    g.textAlign = "center";
    g.textBaseline = "alphabetic";
    g.lineJoin = "round";
    g.lineCap = "round";
    const each = (act, to = g) => {
      let x = 0;
      chars.forEach((ch, i) => {
        const row = Math.floor(i / perRow);
        if (i % perRow === 0) x = (-rows[row] * k) / 2;
        const wide = g.measureText(ch).width;
        to.save();
        to.translate(x + wide / 2, rowAt(row) + hop(i) * k);
        to.rotate(tilt(i));
        act(ch, 0, size * 0.37);
        to.restore();
        x += wide + gap * k;
      });
    };
    /** 一行一行地叫：rowBand((上, 高) => …)，原点在这一行正中。只有一行就是整张。 */
    each.row = (g2, act) =>
      rows.forEach((_, row) => {
        g2.save();
        g2.translate(0, rowAt(row));
        if (rows.length > 1) act(-pitch / 2, pitch);
        else act(-TALL / fine, (TALL * 2) / fine);
        g2.restore();
      });
    paint(g, each, size, fine);
    maps[name] = picture;
  }
  return maps;
}
/** 填每一个字，可以整体错开一点。 */
const fill = (g, each, color, dx = 0, dy = 0) => {
  g.fillStyle = color;
  g.save();
  g.translate(dx, dy);
  each((ch, x, y) => g.fillText(ch, x, y));
  g.restore();
};
/** 描每一个字的边，可以整体错开一点。 */
const line = (g, each, color, width, dx = 0, dy = 0) => {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.save();
  g.translate(dx, dy);
  each((ch, x, y) => g.strokeText(ch, x, y));
  g.restore();
};
/** 从上往下的渐变。 */
const down = (g, y0, y1, ...list) => {
  const v = g.createLinearGradient(0, y0, 0, y1);
  for (const [at, c] of list) v.addColorStop(at, c);
  return v;
};
/** 只在字里面画：另起一张，先画字，再盖只落在字上的光，最后贴回来。 */
function inside(g, each, act) {
  const c = document.createElement("canvas");
  c.width = g.canvas.width;
  c.height = g.canvas.height;
  const q = c.getContext("2d", { willReadFrequently: true });
  q.setTransform(g.getTransform());
  for (const key of ["font", "textAlign", "textBaseline", "lineJoin"]) q[key] = g[key];
  each((ch, x, y) => q.fillText(ch, x, y), q);
  q.globalCompositeOperation = "source-atop";
  act(q);
  g.save();
  g.resetTransform();
  g.drawImage(c, 0, 0);
  g.restore();
}

/** 四种字：size 是想要的字号，gap 是字距，tilt、hop 是每个字歪多少、错开多高，maps 里是怎么画。 */
const STYLES = [
  {
    // 讲知识：端正。深蓝的黑体，外面一圈白，像教科书的封面
    size: 268,
    gap: -6,
    font: (n) => `900 ${n}px "Noto Sans SC", sans-serif`,
    maps: {
      main(g, each, size, fine) {
        g.shadowColor = "rgba(6,44,74,.55)";
        g.shadowBlur = 40 * fine;
        g.shadowOffsetY = 18 * fine;
        line(g, each, "#ffffff", 40);
        g.shadowColor = "transparent";
        g.shadowBlur = g.shadowOffsetY = 0;
        for (let y = 16; y > 0; y -= 2) line(g, each, "#8fc0dc", 40, 0, y);
        line(g, each, "#ffffff", 40);
        fill(g, each, down(g, -130, 120, [0, "#0f5c94"], [0.55, "#0a3f6c"], [1, "#072b4c"]));
      },
    },
  },
  {
    // 推新品：圆润热乎。黄油体，一个个歪着挤在一起，芝士一样的黄，上面一层油亮
    size: 344,
    gap: 2,
    font: (n) => `400 ${n}px "站酷庆科黄油体", "Noto Sans SC", sans-serif`,
    tilt: (i) => [-0.055, 0.03, 0.06][i % 3],
    hop: (i) => [8, -10, 6][i % 3],
    maps: {
      main(g, each, size, fine) {
        g.shadowColor = "rgba(60,0,6,.6)";
        g.shadowBlur = 36 * fine;
        g.shadowOffsetY = 20 * fine;
        line(g, each, "#4a0308", 50, 0, 10);
        g.shadowColor = "transparent";
        g.shadowBlur = g.shadowOffsetY = 0;
        for (let y = 20; y > 0; y -= 2) line(g, each, "#4a0308", 50, 0, y);
        line(g, each, "#8e0b14", 50);
        for (let y = 10; y > 0; y -= 2) line(g, each, "#c9540a", 10, 0, y);
        line(g, each, "#ffc941", 10);
        fill(g, each, "#ffc941");
        inside(g, each, (q) => {
          // 上面奶黄，往下烤成焦糖色；每一笔的上沿挂着一线油光
          q.fillStyle = down(
            q,
            -size * 0.46,
            size * 0.4,
            [0, "#fffbe6"],
            [0.45, "#fff0b4"],
            [0.8, "#ffd25a"],
            [1, "#ffb02e"],
          );
          each.row(q, (top, tall) => q.fillRect(-WIDTH * 2, top, WIDTH * 4, tall));
        });
      },
    },
  },
  {
    // 做片头：贵。宋体，金，字和字隔得开
    size: 268,
    gap: 2,
    font: (n) => `780 ${n}px "Noto Serif SC", serif`,
    maps: {
      main(g, each, size, fine) {
        g.shadowColor = "rgba(0,12,8,.95)";
        for (const b of [70, 40, 16]) {
          g.shadowBlur = b * fine;
          g.shadowOffsetY = 6 * fine;
          fill(g, each, "#1b1204");
        }
        g.shadowColor = "transparent";
        g.shadowBlur = g.shadowOffsetY = 0;
        fill(g, each, "#5a3a0c", 2.5, 4);
        const gold = down(
          g,
          -112,
          108,
          [0, "#fff6d2"],
          [0.3, "#f6d78c"],
          [0.5, "#e2b257"],
          [0.54, "#fff3c4"],
          [0.8, "#e9c06a"],
          [1, "#b98532"],
        );
        fill(g, each, gold);
        line(g, each, gold, 3);
      },
      hot(g, each, size, fine) {
        g.shadowColor = "rgba(255,226,150,.9)";
        g.shadowBlur = 26 * fine;
        fill(g, each, "#fffdf2");
        g.shadowBlur = 0;
        line(g, each, "#fffdf2", 3);
      },
    },
  },
  {
    // 发新歌：带劲。得意黑，往前冲，跟着低音一顶。荡出去的圈在唱片那边画
    size: 318,
    gap: 4,
    font: (n) => `400 ${n}px "得意黑", "Noto Sans SC", sans-serif`,
    maps: {
      main(g, each) {
        for (let y = 26; y > 0; y -= 2) line(g, each, "#190b06", 24, y * 0.75, y);
        line(g, each, "#190b06", 24);
        fill(g, each, "#fff6e8");
      },
    },
  },
];

/** 画好的字图。 */
const baked = new Map();
/** 第 i 种字写的这个词。 */
function mapsOf(text, i) {
  const key = `${i}${text}`;
  if (!baked.has(key)) baked.set(key, bake(text, STYLES[i]));
  return baked.get(key);
}
/** 等这几个词用到的字体，再把字图都备好。 */
export async function loadWords(labels) {
  await Promise.all(
    labels.map((text, i) => document.fonts.load(STYLES[i].font(100), text).catch(() => {})),
  );
  labels.forEach(mapsOf);
}

/** 提前两格起步，切点那一帧已经到了八成。 */
const LEAD = 0.034;
/** 换字换到哪儿了，0 是还没换，1 是换完。冲过头一点再回来。 */
const shove = (t, at) => ease.outBack(seg(t, at - LEAD, at + 0.06), 0.8);
/** 第一个字没有人顶，从上面砸下来，这时候开始落。 */
const LAND = 0.035;
/** 被顶出去的字走这么远，正好出画面。 */
const TRAVEL = 1120;

/** 画第 t 秒的大字。words 是能挪的那样东西，labels 是几个词。 */
export function drawWords(ctx, words, labels, t) {
  // 字被挪开、放大以后，要多走一截才出得去
  const travel = TRAVEL + Math.abs(words.value("x")) + 460 * Math.max(words.value("scale") - 1, 0);
  labels.forEach((text, i) => {
    const at = STARTS[i];
    const end = STARTS[i + 1];
    if (t < at - LEAD || t > end + 0.08) return;
    if (!i && t < LAND) return;
    const leaving = i < labels.length - 1 ? end : end + 0.02;
    const place = (time) =>
      (i ? 1 - shove(time, at) : 0) - (time > end - LEAD ? shove(time, leaving) : 0);
    const go = place(t);
    const since = t - at;
    const p = clamp(since / (end - at));
    const drop = i ? 1 : seg(t, LAND, LAND + 0.075, ease.outCubic);
    const landed = i ? at : LAND + 0.03;
    const size = (1 + 0.1 * hit(t, landed, 15)) * (0.985 + 0.04 * p) * lerp(1.5, 1, drop);
    const lean = clamp(speedOf(place, t) * -0.012, -0.22, 0.22);
    // 第四个字跟着低音再顶一下
    const kick = i === 3 ? 1 + 0.06 * hit(since, 0.1875, 16) : 1;
    const maps = mapsOf(text, i);
    if (Math.abs(go) < 0.5) {
      const [wide, tall] = [(maps.wide / 2) * size * kick, (maps.tall / 2) * size * kick];
      // 框会跟着大小缩放，横着走的那一段先除掉
      const x = MIDDLE_X + (go * travel) / words.value("scale") - 8 * p;
      words.at([x - wide, MIDDLE_Y - tall, x + wide, MIDDLE_Y + tall], [MIDDLE_X, MIDDLE_Y]);
    }
    ctx.save();
    if (words.moved()) {
      // 进出是在画面上横着走，不跟着字的大小和方向变
      ctx.translate(go * travel, 0);
      ctx.transform(...words.matrix());
      ctx.translate(MIDDLE_X - 8 * p, MIDDLE_Y);
    } else ctx.translate(MIDDLE_X + go * TRAVEL - 8 * p, MIDDLE_Y);
    ctx.transform(1, 0, -lean, 1, 0, 0);
    ctx.globalAlpha = Math.min(1, drop * 1.6);
    ctx.scale(size * kick, size * kick);
    show(ctx, maps.main);
    if (maps.hot) sweep(ctx, maps.hot, lerp(-620, 640, clamp((p - 0.12) / 0.8)));
    ctx.restore();
  });
}
/** 贴一张字图，正中在原点。 */
const show = (ctx, picture) => ctx.drawImage(picture, -WIDTH / 2, -TALL / 2, WIDTH, TALL);
/** 扫过手表的那道光，接着扫过字：只露出斜着的一条，中间最亮。x 是扫到了哪里。 */
function sweep(ctx, hot, x) {
  for (const [wide, alpha] of [
    [230, 0.25],
    [150, 0.35],
    [70, 0.6],
  ]) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x - wide / 2 + 90, -TALL / 2);
    ctx.lineTo(x + wide / 2 + 90, -TALL / 2);
    ctx.lineTo(x + wide / 2 - 90, TALL / 2);
    ctx.lineTo(x - wide / 2 - 90, TALL / 2);
    ctx.clip();
    ctx.globalAlpha = alpha;
    show(ctx, hot);
    ctx.restore();
  }
}
