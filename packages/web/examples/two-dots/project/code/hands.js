// 动手的三样东西：“你”的鼠标箭头、AI 的绿点、按下去的键帽。
import { clamp, ease, lerp, noise, seg, smoother, spring } from "./motion.js";

const CSS = `
.hand { position:absolute; left:0; top:0; width:0; height:0; will-change:transform; }
.hand svg { position:absolute; left:-6px; top:-6px; overflow:visible; }
.hand .tag { position:absolute; left:44px; top:58px; padding:5px 16px 7px; border-radius:10px; font:800 34px/44px var(--sans); white-space:nowrap; }
.hand .ring { position:absolute; left:0; top:0; width:0; height:0; border-radius:50%; border:0 solid #fff; }
.hand.you .tag { background:#f7f7f7; color:#121212; }
.hand.ai .tag { left:34px; top:26px; background:#c8e98c; color:#141414; }
.hand.ai .ball { position:absolute; left:-26px; top:-26px; width:52px; height:52px; border-radius:50%; background:radial-gradient(circle at 40% 36%,#f4ffdf,#c8e98c 52%,#a9d35d); box-shadow:0 0 26px 6px #c8e98c99,0 0 90px 24px #c8e98c55; }
.caps { position:absolute; left:0; top:0; display:flex; gap:16px; transform-origin:50% 100%; }
.caps b { position:relative; min-width:112px; height:112px; padding:0 28px; border-radius:18px; display:grid; place-items:center; font:800 46px/1 var(--sans); color:#141414; background:linear-gradient(#ffffff,#e2e2e2); box-shadow:0 12px 0 #a9a9a9,0 22px 40px #0009, inset 0 2px 0 #fff; }
`;
let styled = false;
const style = () => {
  if (styled) return;
  styled = true;
  document.head.append(Object.assign(document.createElement("style"), { textContent: CSS }));
};
const div = (cls, html = "") =>
  Object.assign(document.createElement("div"), { className: cls, innerHTML: html });

/**
 * 沿着几个点走：stops 是 [[到的时刻, x, y], …]。每一段从上一个点歇到该走的时候再走，路线带一点弧，两头慢中间快。
 * quick 是一段最多走多久（秒）。
 */
function travel(t, stops, quick = 0.5) {
  if (t <= stops[0][0]) return [stops[0][1], stops[0][2]];
  for (let i = 1; i < stops.length; i++) {
    const [at, x, y] = stops[i],
      [before, px, py] = stops[i - 1];
    if (t < at) {
      const k = smoother(seg(t, Math.max(before, at - quick), at)),
        dx = x - px,
        dy = y - py,
        bow = Math.sin(k * Math.PI) * 0.09 * (i % 2 ? 1 : -1);
      return [lerp(px, x, k) - dy * bow, lerp(py, y, k) + dx * bow];
    }
  }
  const last = stops.at(-1);
  return [last[1], last[2]];
}

/**
 * “你”的箭头。cursor.go(t, 走的点, 点下去的时刻们, { hold: [[从, 到], …] 按住的时候 })；自己算位置就用 cursor.draw。
 * 给回这一刻箭头尖的位置 [x, y]。
 */
export function createCursor(name = "你") {
  style();
  const el = div(
    "hand you",
    `<i class="ring"></i><svg width="64" height="84" viewBox="0 0 64 84"><path d="M6 6v62l15.500-14.500 10.200 23.700 12.600-5.400-10-23.300H56z" fill="#fff" stroke="#111" stroke-width="5" stroke-linejoin="round"/></svg><span class="tag">${name}</span>`,
  );
  const [ring, arrow, tag] = el.children;
  const draw = ({ x, y, press = 0, since = 9, scale = 1, show = 1, label = true }) => {
    el.style.display = show > 0.002 ? "" : "none";
    el.style.opacity = show;
    el.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) scale(${(scale * (1 - press * 0.13)).toFixed(4)})`;
    const k = clamp(since / 0.42),
      r = ease.outCubic(k) * 74;
    ring.style.cssText = `left:${-r}px;top:${-r}px;width:${2 * r}px;height:${2 * r}px;border-width:${lerp(14, 0, k).toFixed(2)}px;opacity:${since < 0.42 ? 1 : 0}`;
    tag.style.display = label ? "" : "none";
    arrow.style.transform = `rotate(${(-press * 6).toFixed(2)}deg)`;
  };
  return {
    el,
    draw,
    go(t, stops, clicks = [], { hold = [], quick = 0.5, scale = 1, show = 1, label = true } = {}) {
      const [x, y] = travel(t, stops, quick),
        last = clicks.filter((at) => at <= t).at(-1) ?? -9,
        next = clicks.find((at) => at > t) ?? 99;
      let press = Math.max(1 - clamp((next - t) / 0.08), Math.exp(-(t - last) * 14));
      for (const [from, to] of hold)
        press = Math.max(press, seg(t, from - 0.06, from) * (1 - seg(t, to, to + 0.12)));
      draw({ x, y, press, since: t - last, scale, show, label });
      return [x, y];
    },
  };
}

/** AI 的绿点。用法和箭头一样；它总在轻轻浮着，busy 是 1 时呼吸得快。 */
export function createAi(name = "AI") {
  style();
  const el = div(
    "hand ai",
    `<i class="ring"></i><i class="ball"></i><span class="tag">${name}</span>`,
  );
  const [ring, ball, tag] = el.children;
  const draw = (t, { x, y, since = 9, scale = 1, show = 1, busy = 0, label = true }) => {
    el.style.display = show > 0.002 ? "" : "none";
    el.style.opacity = show;
    const float = [noise(t * 0.9, 5) * 7, noise(t * 1.1, 9) * 9],
      breath =
        1 + Math.sin(t * lerp(3.4, 11, busy)) * lerp(0.05, 0.12, busy) + Math.exp(-since * 9) * 0.5;
    el.style.transform = `translate(${(x + float[0]).toFixed(2)}px,${(y + float[1]).toFixed(2)}px) scale(${scale.toFixed(4)})`;
    ball.style.transform = `scale(${breath.toFixed(4)})`;
    const k = clamp(since / 0.55),
      r = 26 + ease.outCubic(k) * 110;
    ring.style.cssText = `border-color:#c8e98c;left:${-r}px;top:${-r}px;width:${2 * r}px;height:${2 * r}px;border-width:${lerp(16, 0, k).toFixed(2)}px;opacity:${since < 0.55 ? 1 : 0}`;
    tag.style.display = label ? "" : "none";
  };
  return {
    el,
    draw,
    go(t, stops, clicks = [], { quick = 0.7, scale = 1, show = 1, busy = 0, label = true } = {}) {
      const [x, y] = travel(t, stops, quick),
        last = clicks.filter((at) => at <= t).at(-1) ?? -9;
      draw(t, { x, y, since: t - last, scale, show, busy, label });
      return [x, y];
    },
  };
}

/**
 * 键帽：keys.draw(t, [{ at: 1.2, keys: ["Ctrl", "K"] }, …], { x, y })。at 是按到底的那一刻，提前 0.25 秒出来，按完弹起、收走。
 * x、y 是这一排键帽底边的中点。
 */
export function createKeys() {
  style();
  const el = div("caps");
  let shown = "";
  return {
    el,
    draw(t, list, { x = 540, y = 1100, scale = 1, stay = 0.45 } = {}) {
      const one = list.find((each) => t >= each.at - 0.25 && t < each.at + (each.stay ?? stay));
      el.style.display = one ? "" : "none";
      if (!one) return;
      const text = one.keys.join("|");
      if (text !== shown) {
        shown = text;
        el.replaceChildren(
          ...one.keys.map((key) =>
            Object.assign(document.createElement("b"), { textContent: key }),
          ),
        );
      }
      const come = spring(t - one.at + 0.25, { freq: 4.5, damping: 0.62 }),
        go = seg(t, one.at + (one.stay ?? stay) - 0.12, one.at + (one.stay ?? stay), ease.inCubic);
      [...el.children].forEach((cap, i) => {
        const at = one.at - (one.keys.length - 1 - i) * 0.07,
          down = seg(t, at - 0.05, at) * (1 - seg(t, one.at + 0.1, one.at + 0.2));
        cap.style.transform = `translateY(${(down * 11).toFixed(2)}px)`;
        cap.style.boxShadow = `0 ${(12 - down * 11).toFixed(2)}px 0 #a9a9a9,0 ${(22 - down * 14).toFixed(1)}px ${(40 - down * 20).toFixed(1)}px #0009, inset 0 2px 0 #fff`;
      });
      el.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%) translateY(${((1 - come) * 120 + go * 60).toFixed(2)}px) scale(${scale})`;
      el.style.opacity = clamp(come * 1.6) * (1 - go);
    },
  };
}
