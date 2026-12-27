// 一句话框：你跟 AI 说的每一句都从这里进。边说边打字，按发送；说到的事一成真，那几个字就变成荧光绿。
// 用法：const bubble = createBubble(); 页面.append(bubble.el);
//   bubble.draw(t, [{ at: 0.8, until: 6, text: "来个人，骑上去", type: 0.7, send: 1.6, done: [["来个人", 1.2], ["骑上去", 2]] }, …]);
//   at 出来、until 收走；type 是打完字用几秒（也可以给每个字的时刻 [0.8, 0.95, …]，和人声对上）；send 是按下发送的时刻，不写就不按；
//   done 是哪几个字在哪一刻成真。x、y、size、scale 可以改，默认在 y 1290–1480，手机上被盖不住的地方。
import { clamp, ease, lerp, seg, spring } from "./motion.js";

const CSS = `
.bubble { position:absolute; left:0; top:0; transform-origin:50% 100%; }
.bubble .card { position:relative; min-width:520px; max-width:940px; padding:34px 150px 34px 40px; border-radius:34px; background:#1b1b1bf2; border:3px solid #4a4a4a; box-shadow:0 24px 70px #000a; font:800 62px/1.32 var(--sans); color:#f7f7f7; text-align:left; box-sizing:border-box; }
.bubble span.c { white-space:pre-wrap; }
.bubble i.caret { display:inline-block; width:5px; height:62px; margin:0 -9px -10px 4px; background:#c8e98c; }
.bubble b { position:absolute; right:26px; bottom:26px; width:88px; height:88px; border-radius:50%; background:#c8e98c; }
.bubble b svg { position:absolute; inset:22px; width:44px; height:44px; }
.bubble u { position:absolute; right:26px; bottom:26px; width:88px; height:88px; border-radius:50%; border:6px solid #c8e98c; box-sizing:border-box; }`;
let styled = false;

export function createBubble() {
  if (!styled) {
    styled = true;
    document.head.append(Object.assign(document.createElement("style"), { textContent: CSS }));
  }
  const el = document.createElement("div");
  el.className = "bubble";
  el.innerHTML = `<div class="card"><span class="text"></span><u></u><b><svg viewBox="0 0 44 44"><path d="M22 40V6M7 20 22 5l15 15" fill="none" stroke="#121212" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg></b></div>`;
  const card = el.firstChild,
    [text, ring, button] = card.children,
    caret = Object.assign(document.createElement("i"), { className: "caret" });
  let shown = "",
    letters = [];
  return {
    el,
    card,
    /** 第几个字的元素，想让它自己跳出去的时候用。 */
    letter: (n) => letters[n],
    /** 发送按钮的中心，在屏幕上。 */
    button() {
      const box = button.getBoundingClientRect();
      return [box.left + box.width / 2, box.top + box.height / 2];
    },
    draw(t, lines) {
      const one = lines.findLast((l) => t >= l.at - 0.001 && t < (l.until ?? 1e9));
      el.style.display = one ? "" : "none";
      if (!one) return;
      if (shown !== one.text) {
        shown = one.text;
        text.replaceChildren(
          ...[...one.text].map((c) =>
            Object.assign(document.createElement("span"), { className: "c", textContent: c }),
          ),
        );
        letters = [...text.children];
      }
      const {
          at,
          until = 1e9,
          type = letters.length * 0.09,
          send,
          done = [],
          x = 540,
          y = 1480,
          scale = 1,
          color = "#c8e98c",
        } = one,
        time = (n) =>
          Array.isArray(type)
            ? (type[n] ?? type.at(-1))
            : at + (type * n) / Math.max(1, letters.length),
        typed = letters.filter((_, n) => t >= time(n)).length;
      letters.forEach((letter, n) => {
        let hot = 0;
        for (const [part, when] of done) {
          const from = one.text.indexOf(part);
          if (from >= 0 && n >= from && n < from + part.length)
            hot = Math.max(hot, clamp((t - when) / 0.12));
        }
        const pop = done.length && hot > 0 && hot < 1 ? 1 + 0.18 * Math.sin(hot * Math.PI) : 1;
        letter.style.cssText = `opacity:${n < typed ? 1 : 0};color:${hot > 0 ? color : "#f7f7f7"};display:inline-block;transform:scale(${pop.toFixed(3)})`;
      });
      if (typed) letters[typed - 1].after(caret);
      else text.prepend(caret);
      caret.style.opacity =
        typed < letters.length || (send && t < send && (t * 2.2) % 1 < 0.55) ? 1 : 0;
      const come = spring(t - at, { freq: 3.4, damping: 0.62 }),
        go = seg(t, until - 0.16, until, ease.inQuad),
        pushed = send === undefined ? 0 : Math.exp(-Math.abs(t - send) * 22),
        sent = send !== undefined && t >= send,
        k = sent ? clamp((t - send) / 0.4) : 0;
      button.style.transform = `scale(${(1 - 0.2 * pushed).toFixed(3)})`;
      button.style.opacity = send === undefined ? 0 : 1;
      ring.style.transform = `scale(${lerp(1, 2.3, ease.outCubic(k)).toFixed(3)})`;
      ring.style.opacity = sent && k < 1 ? 1 - k : 0;
      el.style.opacity = clamp((t - at) / 0.08) * (1 - go);
      el.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%) translateY(${((1 - come) * 90 + go * 60).toFixed(1)}px) scale(${(scale * lerp(0.86, 1, come)).toFixed(4)})`;
    },
  };
}
