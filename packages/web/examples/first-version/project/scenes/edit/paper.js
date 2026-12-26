// 第一段“每个字”，平着的海报：标一缩，字一行一行滑回来；光标划过最后一行，一拍换成新的词，镜头推到它占满画宽，再退回来读整句。
import { EDITED, POSTER, createPoster, drawLetter } from "../../code/poster.js";
import { clamp, ease, lerp, seg } from "../../code/motion.js";
import { FULL, div, drawing, shape } from "./dom.js";
import { held } from "./curve.js";
import { flat, onFlat } from "./camera.js";
import { CORNER, markSize, wholeAt } from "./stones.js";
import { BACK, BEFORE, BEFORE_END, DOT, DRAG, LANDED, PICKED, SLAM, isDot } from "./plan.js";

/** 选中的那一块，海报的像素：比字宽出一圈。 */
const BLOCK = { left: POSTER.left - 8, right: BEFORE_END + 8, top: 1014, bottom: 1210 };
/** 选中的一块从左划到右，划了多少。 */
const swipe = (t) => seg(t, ...PICKED, ease.inOutQuad);

/** poster 是「海报」这样东西，moved 是跟着它走的（见 move.js），stones 说它在哪。 */
export function createPaper(parent, poster, moved, stones) {
  const sheet = createPoster();
  sheet.text(EDITED);
  /** 人挪海报，挪的是这一层；外面的纸色一直铺到画面外，不动。 */
  const carried = div(FULL, parent),
    paper = div(FULL, carried);
  paper.append(sheet.el);
  const { letters, small, logo } = sheet,
    fresh = letters.filter((l) => l.row === 3 && !isDot(l));
  // 换掉的那个词：和换上的站在同一个地方。选中的一块是深底白字，盖在上面，跟着光标从左划到右
  const block = div("left:0;top:0;width:1080px;height:1920px;background:#171717"),
    chosen = BEFORE.letters.filter((l) => l.row === 3 && l.ch !== "。"),
    old = chosen.map((letter) => drawLetter(letter, BEFORE.size, sheet.title));
  chosen.forEach((letter) => {
    drawLetter(letter, BEFORE.size, block).style.color = "#ffffff";
  });
  sheet.el.append(block);
  // 选框：四条边，八个小方块
  const box = drawing(carried),
    under = shape(box, "polygon", { fill: "none", stroke: "#171717" }),
    line = shape(box, "polygon", { fill: "none", stroke: "#fff" }),
    grips = Array.from({ length: 8 }, () =>
      shape(box, "rect", { fill: "#fff", stroke: "#171717", "stroke-width": 4 }),
    );
  /** 海报上的一点在屏幕哪里，人挪过的也算进去。 */
  const onPaper = (t, x, y) => moved.to(onFlat(flat(t), x, y), stones.centerAt(t));

  /** 选框只套着大的标，一缩就淡掉。 */
  function drawBox(t, p, size) {
    const show = seg(t, 0.05, 0.13) * (1 - seg(t, 0.42, 0.485)),
      side = lerp(18, 32, clamp(size / 700)),
      thick = 6;
    box.style.visibility = show > 0.01 ? "visible" : "hidden";
    box.style.opacity = show;
    if (show <= 0.01) return;
    const corners = [
        [CORNER[0], CORNER[1] - size],
        [CORNER[0] + size, CORNER[1] - size],
        [CORNER[0] + size, CORNER[1]],
        [CORNER[0], CORNER[1]],
      ].map(([x, y]) => onFlat(p, x, y)),
      points = corners.map((corner) => corner.map((n) => n.toFixed(2)).join(",")).join(" ");
    under.setAttribute("points", points);
    line.setAttribute("points", points);
    line.setAttribute("stroke-width", thick);
    under.setAttribute("stroke-width", thick * 2);
    corners.forEach((corner, i) => {
      const next = corners[(i + 1) % 4];
      [corner, [(corner[0] + next[0]) / 2, (corner[1] + next[1]) / 2]].forEach(([x, y], n) => {
        const caught = i === 1 && n === 0, // 光标抓着的那个大一圈
          s = side * (caught ? 1 + 0.6 * held(t, [[DRAG, 0.5]]) : 1);
        const grip = grips[i * 2 + n];
        grip.setAttribute("x", x - s / 2);
        grip.setAttribute("y", y - s / 2);
        grip.setAttribute("width", s);
        grip.setAttribute("height", s);
      });
    });
  }

  return {
    /** 排好的海报，石碑和地上的小字照它做。 */
    sheet,
    show(on) {
      parent.style.display = on ? "" : "none";
    },
    /** 光标要抓的几处：大标的角、选中的词的末尾、句号。 */
    corner: (t) => onPaper(t, CORNER[0] + markSize(t), CORNER[1] - markSize(t)),
    word: (t) => {
      const [x, y] = onFlat(flat(t), lerp(BLOCK.left + 8, BLOCK.right + 6, swipe(t)), 1176),
        kept = x < 740 ? x : 740 + 90 * (1 - Math.exp((740 - x) / 90)); // 推近的时候别被甩出右边
      return moved.to([kept, y], stones.centerAt(t));
    },
    dot: (t) => onPaper(t, DOT.x, DOT.y),
    draw(t) {
      const p = flat(t),
        size = markSize(t),
        whole = wholeAt(t); // 推近的时候只有那个词
      carried.style.transform = poster.css();
      paper.style.transform = `translate(${p.x}px,${p.y}px) rotate(${p.r}deg) scale(${p.s}) translate(${-p.ox}px,${-p.oy}px)`;
      sheet.guides.style.opacity = 0.09 * (1 - seg(t, 1.28, 1.42));
      logo.el.style.opacity = whole;
      logo.el.style.transform = `translate(${CORNER[0] + size / 2 - logo.x}px,${CORNER[1] - size / 2 - logo.y}px) scale(${size / logo.size})`;

      // 四行字从右边滑回来
      const slide = (row) => {
        const at = LANDED[row] ?? LANDED[3];
        return {
          x: 150 * (1 - seg(t, at - 0.075, at, ease.outCubic)),
          seen: seg(t, at - 0.075, at - 0.03),
        };
      };
      const swapped = t >= SLAM - 1e-4,
        apart = 9 * (swapped ? 1 - seg(t, BACK[0], BACK[1] - 0.04, ease.inOutCubic) : 0); // 新词的字距松一点
      letters.forEach((letter) => {
        const { x, seen } = slide(letter.row),
          i = fresh.indexOf(letter),
          aside = i < 0 ? 0 : (2 * i - fresh.length + 1) * apart;
        letter.el.style.transform = `translate(${(x + aside).toFixed(2)}px,0)`;
        if (i < 0) letter.el.style.opacity = seen * whole;
        else letter.el.style.visibility = swapped ? "visible" : "hidden";
      });
      old.forEach((el) => {
        const { x, seen } = slide(3);
        el.style.visibility = swapped ? "hidden" : "visible";
        el.style.opacity = seen;
        el.style.transform = `translate(${x.toFixed(2)}px,0)`;
      });
      block.style.visibility = t > PICKED[0] && !swapped && old.length ? "visible" : "hidden";
      block.style.clipPath = `inset(${BLOCK.top}px ${1080 - lerp(BLOCK.left, BLOCK.right, swipe(t))}px ${1920 - BLOCK.bottom}px ${BLOCK.left}px)`;
      small.forEach((note, i) => {
        const come = seg(t, 0.49 + i * 0.004, 0.555, ease.outCubic);
        note.el.style.opacity = note.y < 1200 ? 0 : come * whole; // 上面那几条在黑条背后
        note.el.style.transform = `translate(${((1 - come) * 60).toFixed(2)}px,0)`;
      });
      drawBox(t, p, size);
    },
  };
}
