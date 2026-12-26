// 强拍那一下：整个实心的标一帧砸到，占画面宽一半多，从镜头扎进去的地方弹回定版的大小和位置，带着一团光；后面是品牌定版。
import { BRAND_IN, BRAND_LEAD, BRAND_MARK, createBrand } from "../../code/brand.js";
import { around, carry, inside, svg } from "../../code/brand/dom.js";
import { LOGO } from "../../code/logo.js";
import { clamp, quake, smooth } from "../../code/motion.js";
import { LAND_AT } from "./space.js";

/** 镜头往标里扎的那一点有多高。 */
const DIVE_Y = 850;
/** 砸下来以后，整张画面抖多久才完全停住。 */
const CALM = 0.9;

/** 标砸实那一刻的光：空气里一圈，贴着笔画一层。 */
function createFlare() {
  const { x, y, size } = BRAND_MARK;
  const blur = svg(
    "filter",
    {
      id: "flare",
      x: "-60%",
      y: "-60%",
      width: "220%",
      height: "220%",
      "color-interpolation-filters": "sRGB",
    },
    svg("feGaussianBlur", { stdDeviation: 0.9 }),
  );
  const air = svg("radialGradient", { id: "air" });
  for (const [offset, opacity] of [
    [0, 0.3],
    [0.45, 0.13],
    [1, 0],
  ])
    air.append(svg("stop", { offset, "stop-color": "#eaffd0", "stop-opacity": opacity }));
  const held = svg(
    "g",
    {},
    svg("circle", { cx: x, cy: y, r: 330, fill: "url(#air)" }),
    svg("path", {
      d: LOGO,
      fill: "#fff",
      stroke: "#fff",
      "stroke-linejoin": "round",
      filter: "url(#flare)",
      transform: `translate(${x} ${y}) scale(${size / 24}) translate(-12 -12)`,
    }),
  );
  const el = svg("svg", { viewBox: "0 0 1080 1920" }, blur, air, held);
  el.style.cssText = "position:absolute;left:0;top:0;width:1080px;height:1920px;overflow:visible";
  return { el, held };
}

/** holder 是放定版的那一层；things 是定版里能挪的那几样（见 code/brand.js）。 */
export function createLanding(holder, things) {
  const brand = createBrand(things),
    flare = createFlare(),
    { x, y } = BRAND_MARK;
  holder.append(brand.el);
  brand.behind.append(flare.el);
  brand.el.style.transformOrigin = `${x}px ${y}px`;
  return {
    draw(t) {
      const since = t - LAND_AT;
      holder.style.display = since >= 0 ? "" : "none"; // 强拍以前一点都不露
      if (since < 0) return;
      // 大两倍多砸下来，收过头一点再回来；后面那一点让它落定以后还在慢慢往里收
      let shake = "none";
      if (since < CALM) {
        const [left, down, turn] = quake(t, LAND_AT, { amount: 26, decay: 11 }),
          fall = (DIVE_Y - y) * Math.exp(-since * 26),
          scale =
            1 +
            1.25 * Math.exp(-since * 11) * Math.cos(since * 8.5) +
            0.055 * Math.exp(-since * 3.2) * (1 - smooth(since / CALM));
        shake = `translate(${left.toFixed(2)}px,${(down + fall).toFixed(2)}px) rotate(${turn.toFixed(3)}deg) scale(${scale.toFixed(5)})`;
      }
      brand.el.style.transform = shake;
      const matrix = around(x, y, new DOMMatrix(shake));
      brand.draw(clamp((since + BRAND_LEAD) / BRAND_IN), since, matrix);

      const glow = Math.exp(-since * 11) * (1 - smooth((since - 0.25) / 0.15));
      flare.el.style.display = since < 0.4 ? "" : "none";
      flare.el.style.opacity = glow.toFixed(4);
      carry(flare.held, inside(things.mark, matrix));
    },
  };
}
