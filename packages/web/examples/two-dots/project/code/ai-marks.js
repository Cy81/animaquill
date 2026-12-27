// AI 在画面上、时间轴上的绿记号。真编辑器里它们画在 canvas 上，搬不下来，这里照源码的尺寸用网页画（overlay/ai-marks.ts、timeline/paint.ts）。
// 用法：const m = aiMark("picture", { x, y, width, height }); 放进和界面一样大的框里（跟着界面一起放大）；m.set("looking" | "changing" | "changed" | "")
const AI = "#c8e98c",
  ON = "#141414",
  HALO = "rgba(0,0,0,.55)";
export function aiMark(where, { x, y, width, height }, label = "AI") {
  const el = document.createElement("div");
  const clip = where === "clip",
    away = clip ? 0 : 6;
  const w = width + away * 2,
    h = height + away * 2;
  el.style.cssText = `position:absolute;left:${x - away}px;top:${y - away}px;width:${w}px;height:${h}px;pointer-events:none`;
  const svg = (inside) =>
    `<svg width="${w}" height="${h}" style="position:absolute;inset:0;overflow:visible" fill="none">${inside}</svg>`;
  const both = (shape, thick, dash = "") =>
    `<g stroke="${HALO}" stroke-width="${thick + 2}">${shape}</g><g stroke="${AI}" stroke-width="${thick}" ${dash}>${shape}</g>`;
  const box = `<rect width="${w}" height="${h}"/>`;
  const c = Math.min(16, w / 3, h / 3);
  const corners = `<path d="M0 ${c}V0H${c}M${w - c} 0H${w}V${c}M${w} ${h - c}V${h}H${w - c}M${c} ${h}H0V${h - c}"/>`;
  const size = clip ? 10 : 11,
    tall = clip ? 15 : 17;
  const tag = `<span style="position:absolute;left:-1px;top:${1 - tall}px;height:${tall}px;padding:0 ${clip ? 5 : 6}px;border-radius:${clip ? "3px 3px 3px 0" : "3px"};background:${AI};color:${ON};font:600 ${size}px/${tall}px var(--aq-font, sans-serif);white-space:nowrap">${label}</span>`;
  const line = `<i style="position:absolute;left:0;top:0;width:100%;height:3px;border-radius:3px 3px 0 0;background:${AI}"></i>`;
  const looks = {
    "": "",
    looking: clip
      ? svg(
          `<rect x="1.5" y="1.5" width="${w - 3}" height="${h - 3}" rx="3" stroke="${AI}" stroke-dasharray="3 3"/>`,
        )
      : svg(both(box, 1, 'stroke-dasharray="4 4"')),
    changing: clip
      ? line +
        svg(`<rect width="${w}" height="${h}" rx="3" stroke="${AI}" stroke-width="2"/>`) +
        tag
      : svg(both(box, 2)) + tag,
    changed: clip ? line : svg(both(corners, 2)) + tag,
  };
  let now;
  const set = (doing) => {
    if (doing !== now) el.innerHTML = looks[(now = doing)];
  };
  set("changing");
  return { el, set };
}
