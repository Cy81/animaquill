// 关键帧那一问下半边的界面（eight.js 的 keyframes 用）：编辑器里真的关键帧面板（curve-editor），加上播放控制那一条。
// 面板里的图（曲线、菱形、刻度）是画上去的，位置、颜色、大小和真面板一样，所以能动、能放得很大也不糊。
import { clamp, ease, lerp, seg } from "../../code/motion.js";
import { place } from "../../code/stage.js";
import { piece } from "../../code/ui.js";

const HEAD = 140, // 左边属性名那一栏多宽（真面板里能拖着调）
  WIDE = 1080 / 2.6, // 面板多宽、多高（没放大时的像素）
  TALL = 790 / 2.6,
  SECOND = 87.78; // 一秒多少像素
const NEAR = 2.6; // 放大几倍
const TOP = 1130; // 面板的上边在画面上哪里
/** 三颗关键帧在第几秒。 */
const SECONDS = [0.25, 1.25, 2.25];
const KX = SECONDS.map((s) => s * SECOND);
/** 图里各行的中线（从刻度的上边量起）。 */
const ROW = { group: 40, x: 64, low: 146, high: 96 };
const XY = [70, 62, 58]; // X 那一行三颗的高低
const STRIP = 90; // 播放控制那一条在画面上多高

const NS = "http://www.w3.org/2000/svg";
const svg = (html) => {
  const el = document.createElementNS(NS, "svg");
  el.setAttribute("class", "keys-svg");
  el.setAttribute("width", 1);
  el.setAttribute("height", 1);
  el.innerHTML = html;
  return el;
};
const diamond = (x, y, r) => `M${x} ${y - r}L${x + r} ${y}L${x} ${y + r}L${x - r} ${y}Z`;
const f = (n) => n.toFixed(2);

export async function createPanel() {
  const [keys, preview] = await Promise.all([piece("curve-editor"), piece("preview-panel")]);

  /* ---------- 把面板摆成这一问要的样子 ---------- */
  const box = keys.inner;
  for (const el of [keys.el, box]) {
    el.style.width = `${WIDE}px`;
    el.style.height = `${TALL}px`;
  }
  keys.find('[class*="_searchArea_"]').style.width = `${HEAD}px`;
  const headers = keys.find('[class*="_headers_"]');
  headers.style.width = `${HEAD}px`;
  keys.find('[data-testid="keyframes-sound"]').style.display = "none"; // 这个片段没有声音，没有波形那一行
  keys.find('[class*="_headerList_"]').style.overflow = "hidden";
  keys.find('[class*="_barRight_"]').style.paddingTop = "28px";
  // 往下滚过了头两行；“位置 Y”拉高，看得见曲线；“缩放”收回来
  keys.find('[class*="_rows_"]').style.transform = "translateY(-48px)";
  const lane = (name) => keys.find(`[role=treeitem][aria-label="${name}"]`),
    tall = lane("位置 Y"),
    was = lane("缩放"),
    icon = (row) => row.querySelector('[class*="_chevron_"]');
  [icon(tall).innerHTML, icon(was).innerHTML] = [icon(was).innerHTML, icon(tall).innerHTML];
  icon(tall).dataset.tall = "true";
  delete icon(was).dataset.tall;
  tall.dataset.tall = "true";
  delete was.dataset.tall;
  let top = 0;
  for (const row of keys.all("[role=treeitem]")) {
    const high = row === tall ? 120 : 24;
    row.style.top = `${top}px`;
    row.style.height = `${high}px`;
    top += high;
  }
  // 播放控制：预览面板最下面那一条
  const strip = preview.find('[class*="_transport_"]');
  preview.find('[class*="_stage_"]').style.display = "none";
  for (const el of [preview.el, preview.inner]) {
    el.style.width = `${WIDE}px`;
    el.style.height = "34px";
  }
  const time = strip.querySelector("output"),
    whole = strip.querySelector("output + span"),
    play = strip.querySelector('[aria-label="播放"]'),
    icons = [
      play.innerHTML,
      play.innerHTML
        .replace(/<path[^>]*>(<\/path>)?/g, "")
        .replace(
          "</svg>",
          '<rect x="14" y="3" width="5" height="18" rx="1"/><rect x="5" y="3" width="5" height="18" rx="1"/></svg>',
        ),
    ];
  whole.textContent = "| 0:03/00";

  /* ---------- 图 ---------- */
  const canvas = keys.find('img[class*="_canvas_"]'),
    head = keys.find('[aria-label="播放头"]'),
    rows = [
      [28, 24],
      [52, 24],
      [76, 120],
      [196, 24],
      [220, 24],
      [244, 24],
      [268, 24],
    ],
    ticks = Array.from(
      { length: 24 },
      (_, i) => `<path d="M${f(i * 0.2 * SECOND)} ${i % 10 ? 22 : 17}V28" stroke="#5c5c5c"/>`,
    ).join("");
  const art = svg(`
    <rect width="340" height="300" fill="#171717"/><rect width="340" height="28" fill="#252525"/>${ticks}
    <text x="4" y="15" font-size="11" fill="#ababab" font-family="'AQ B612',sans-serif">0:00/00</text>
    <text x="${f(2 * SECOND + 4)}" y="15" font-size="11" fill="#ababab" font-family="'AQ B612',sans-serif">0:02/00</text>
    ${rows.map(([y, h]) => `<rect y="${y}" width="340" height="${h - 1}" fill="#202020"/>`).join("")}
    <path data-is="group" stroke="#8c8c8c" stroke-opacity=".45"/>
    <path data-is="xline" fill="none" stroke="#f7f7f7" stroke-width="1.5" stroke-linejoin="round"/>
    <path data-is="edge" fill="none" stroke="#f7f7f7" stroke-opacity=".4" stroke-width="1.5"/>
    <path data-is="curve" fill="none" stroke="#f7f7f7" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>
    <g data-is="keys"></g>`);
  art.style.overflow = "hidden";
  art.setAttribute("width", 300);
  art.setAttribute("height", 300);
  canvas.replaceWith(art);
  const part = Object.fromEntries(
    [...art.querySelectorAll("[data-is]")].map((el) => [el.dataset.is, el]),
  );
  // 九颗关键帧：位置、X、Y 三行，每行三颗；每颗外面有一圈落下时的光
  const marks = ["group", "x", "y"].flatMap((row) =>
    [0, 1, 2].map((i) => {
      const el = document.createElementNS(NS, "path"),
        ring = document.createElementNS(NS, "circle");
      ring.setAttribute("fill", "none");
      ring.setAttribute("stroke", "#f7f7f7");
      el.setAttribute("fill", { group: "#a4a4a4", x: "#d6d6d6", y: "#f7f7f7" }[row]);
      part.keys.append(ring, el);
      return { row, i, el, ring };
    }),
  );

  const levelY = (v) => lerp(ROW.high, ROW.low, v);

  const el = document.createElement("div");
  el.style.cssText = "position:absolute;left:0;top:0;width:1080px;height:1920px";
  el.append(keys.el, preview.el);
  place(keys, { y: TOP, scale: NEAR });
  place(preview, { y: TOP - STRIP, scale: NEAR });
  // “自动关键帧”一直开着
  const record = keys.find('[aria-label="自动关键帧"]');
  record.toggleAttribute("data-recording", true);
  record.setAttribute("aria-pressed", true);
  keys.find('[class*="_frame_"]').style.display = "";
  const field = { x: lane("位置 X").querySelector("input"), y: tall.querySelector("input") };
  let playing;

  return {
    el,
    /** t 是这一问的第几秒；now 播放头在第几秒；curve(s) 曲线；drops 三颗各在几时放下；values 是 [X, Y] 两格里的数。 */
    draw(t, { now, curve, drops, values, isPlaying }) {
      if (playing !== isPlaying) {
        playing = isPlaying;
        play.innerHTML = icons[playing ? 1 : 0];
      }
      const frames = Math.round(now * 60);
      time.textContent = `0:${String(Math.floor(frames / 60)).padStart(2, "0")}/${String(frames % 60).padStart(2, "0")}`;
      head.style.transform = `translateX(${f(now * SECOND)}px)`;
      field.x.value = String(Math.round(values[0]));
      field.y.value = String(Math.round(values[1]));

      const down = drops.map((at) => seg(t, at, at + 0.1, ease.inQuad)),
        shown = down.map((k) => (k > 0 ? 1 : 0)),
        // 线跟着手长出来：放下一颗之前，先连到播放头
        reach = (i) => clamp((now * SECOND - KX[i]) / (KX[i + 1] - KX[i]));
      let d = "",
        x = "";
      if (shown[0]) {
        for (const i of [0, 1]) {
          const upto = shown[i + 1] ? 1 : shown[i] ? reach(i) : 0;
          if (upto <= 0) break;
          for (let n = i ? 1 : 0; n <= 40; n++) {
            const s = (n / 40) * upto,
              v = i ? 1 - curve(s) : curve(s);
            d += `${d ? "L" : "M"}${f(lerp(KX[i], KX[i + 1], s))} ${f(levelY(v))}`;
          }
        }
      }
      part.curve.setAttribute("d", d);
      part.edge.setAttribute(
        "d",
        shown[2]
          ? `M0 ${ROW.high}H${KX[0]}M${KX[2]} ${ROW.high}H340M0 ${XY[0]}H${KX[0]}M${KX[2]} ${XY[2]}H340`
          : "",
      );
      part.group.setAttribute(
        "d",
        shown[1] ? `M${KX[0]} ${ROW.group}H${shown[2] ? KX[2] : KX[1]}` : "",
      );
      if (shown[0]) {
        const end = shown[2] ? 2 : shown[1] ? 1 : 0;
        x = `M${KX[0]} ${XY[0]}`;
        if (end) x += `L${f(KX[1])} ${XY[1]}${end > 1 ? `L${KX[2]} ${XY[2]}` : ""}`;
        if (end < 2) {
          const k = reach(end);
          if (k > 0)
            x += `L${f(lerp(KX[end], KX[end + 1], k))} ${f(lerp(XY[end], XY[end + 1], k))}`;
        }
      }
      part.xline.setAttribute("d", x);
      for (const { row, i, el: mark, ring } of marks) {
        const k = down[i],
          since = t - drops[i] - 0.1;
        mark.style.display = k > 0 ? "" : "none";
        ring.style.display = since > 0 && since < 0.4 ? "" : "none";
        if (!(k > 0)) continue;
        const y = row === "group" ? ROW.group : row === "x" ? XY[i] : levelY(i === 1 ? 1 : 0),
          size =
            (row === "group" ? 4.4 : 5.6) *
            lerp(3.2, 1, k) *
            (since > 0 ? 1 + 0.9 * Math.exp(-since * 9) * Math.cos(since * 30) : 1);
        mark.setAttribute("d", diamond(KX[i], y - (1 - k) * 40, size));
        const u = clamp(since / 0.4);
        ring.setAttribute("cx", KX[i]);
        ring.setAttribute("cy", y);
        ring.setAttribute("r", 5 + 16 * ease.outCubic(u));
        ring.setAttribute("stroke-width", 2.4 * (1 - u));
      }
    },
  };
}
