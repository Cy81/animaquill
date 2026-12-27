// 开头 0.8 秒：上一场的演唱会忽然被“刮”地打断。最后那一帧（图 all-stop）变成一张唱片，箭头当唱针，按住往回一拧，停住。
import { clamp, ease, lerp, seg, spring } from "../../code/motion.js";
import { circle, set, sheet } from "./draw.js";
import { movable } from "../../code/stage.js";
import { box } from "./eight.js";
import { SCRATCH } from "./times.js";

const HUB = [540, 900]; // 唱片的轴心

const photo = new Image();
photo.src = aq.asset("all-stop");
await photo.decode();

export function createOpen(words) {
  photo.style.cssText = "position:absolute;left:0;top:0;width:1080px;height:1920px";
  const disc = box("width:1080px;height:1920px;transform-origin:540px 900px", photo),
    grooves = sheet(
      `<path data-k="lines" fill="none" stroke="#000" stroke-width="7" d="${Array.from({ length: 26 }, (_, i) => circle(...HUB, 190 + i * 46)).join("")}"/><path data-k="shine" fill="#fff" opacity=".2" d="M540 900L-300 -460L200 -860ZM540 900L1380 2260L880 2660Z"/><path fill="#ff5c9a" d="${circle(...HUB, 150)}"/><path fill="#120a38" d="${circle(...HUB, 26)}"/>`,
    ),
    cold = box("width:1080px;height:1920px;background:#1a1440;mix-blend-mode:color"), // 停住以后褪色
    shade = box(
      "width:1080px;height:1920px;background:linear-gradient(#0d0826 0 21%, #0d0826b0 28%, #0d082640 36% 62%, #0d0826c0)",
    ),
    say = document.createElement("div");
  say.className = "last";
  say.style.cssText = "font-size:154px;top:190px;line-height:1.12";
  say.innerHTML = words
    .map((line) => [...line].map((c) => `<span>${c}</span>`).join(""))
    .join("<br>");
  const letters = [...say.querySelectorAll("span")],
    title = movable("title", "开头的话");
  title.el.append(say);
  const el = box(
    "width:1080px;height:1920px;overflow:hidden;background:#0d0826",
    disc,
    grooves.el,
    cold,
    shade,
    title.el,
  );
  /** 拧到几度：先被带着往回一大截，再猛地往前，最后弹一下停死。 */
  const turn = (t) =>
    t < 0.04
      ? 0
      : t < 0.13
        ? lerp(0, -34, ease.inOutQuad(seg(t, 0.04, 0.13)))
        : t < SCRATCH
          ? lerp(-34, 13, ease.inOutQuad(seg(t, 0.13, SCRATCH)))
          : 13 * (1 - spring(t - SCRATCH, { freq: 3.4, damping: 0.4 }));
  return {
    el,
    /** 给回箭头在哪。 */
    draw(t) {
      const a = turn(t),
        record = seg(t, 0.02, 0.07) * (1 - seg(t, SCRATCH, SCRATCH + 0.1)),
        still = seg(t, SCRATCH, SCRATCH + 0.12),
        low = seg(t, 0.13, SCRATCH + 0.06, ease.inOutQuad); // 画面往上让一让：旧的大字退到暗处，两张脸留在当中
      disc.style.transform = `translate(0,${(-150 * low).toFixed(1)}px) rotate(${a.toFixed(3)}deg) scale(${(1 + 0.12 * Math.max(record, low) + 0.05 * seg(t, SCRATCH, 0.8)).toFixed(4)})`;
      grooves.el.style.opacity = record * 0.62;
      set(grooves.k.shine, { transform: `rotate(${(a * 0.4).toFixed(2)} 540 900)` });
      cold.style.opacity = 0.62 * still;
      shade.style.opacity = seg(t, 0.02, 0.14);
      letters.forEach((c, i) => {
        const at = 0.04 + i * 0.07,
          k = spring(t - at, { freq: 5, damping: 0.5 });
        c.style.opacity = clamp((t - at) / 0.04);
        c.style.transform = `translateY(${((1 - k) * 60).toFixed(1)}px) scale(${lerp(1.5, 1, k).toFixed(3)})`;
      });
      title.at([
        60,
        190,
        60 + 154 * Math.max(...words.map((line) => [...line].length)),
        190 + 172 * words.length,
      ]);
      const r = ((a + 24) * Math.PI) / 180,
        far = 430;
      return { x: HUB[0] + Math.cos(r) * far, y: HUB[1] + Math.sin(r) * far };
    },
  };
}
