// 网页那一层：第一帧的大输入框、抽出来以后的整个软件（顶栏、预览、聊天、时间轴）、AI 的步骤。龙和箭头不在这里。
import { createFirst } from "../../code/first.js";
import { clamp, ease, lerp, quake, seg, smooth, spring } from "../../code/motion.js";
import { thing } from "../../code/things.js";
import { createTimeline } from "../../code/timeline.js";
import { createSteps } from "./chat.js";
import { LIME } from "../../code/screen/hud.js";

/** 时间轴在窗口最下面：从这么高开始，片段从第几个像素起，一秒多少像素。 */
const LINE = { y: 1610, left: 64, px: 172 };

export async function createPage(T) {
  const [first, steps] = await Promise.all([createFirst(), createSteps()]),
    line = createTimeline({ zoom: 2.5 }),
    lanes = [line.lane(), line.lane(), line.lane()],
    clip = line.clip({ kind: "scene", name: "龙" });
  document.body.prepend(first.el);
  first.app.append(steps.el, line.el);
  // 歪的时候四边不露底
  first.el.style.overflow = "visible";
  first.bar.style.height = "510px";
  first.bar.style.top = "-400px";
  const layer = (parent, css) => {
    const el = document.createElement("div");
    el.style.cssText = `position:absolute;pointer-events:none;${css}`;
    parent.append(el);
    return el;
  };
  // 预览的底：龙来了，天色也跟着来；spill 是龙身上的光映在后面，floor 是映在聊天栏上
  const night = layer(
      first.picture,
      "inset:0;background:radial-gradient(900px 820px at 1620px 470px,#1f3358,#141436 48%,#0b0c1c 78%,#0a0b17)",
    ),
    spill = layer(
      first.picture,
      "left:0;top:0;width:1400px;height:1400px;margin:-700px 0 0 -700px;background:radial-gradient(closest-side,#7ff0a855,#7ff0a800)",
    ),
    floor = layer(
      first.panel,
      "left:1080px;top:0;width:1080px;height:420px;background:linear-gradient(#5fe0a02e,#5fe0a000)",
    ),
    card = first.bubble.card,
    letters = () => [...card.querySelectorAll("span.c")];
  // 开头的大字和话框能在预览里拖
  const hook = thing("hook", "开头大字"),
    ask = thing("bubble", "话框");
  /** 登记它现在在哪；拖过，就在它自己的动作外面再套一层挪法。没拖过什么都不碰。inside 是真正占地方的那个元素。 */
  const settle = (one, el, inside = el) => {
    const { left, top, right, bottom } = inside.getBoundingClientRect();
    one.at([left, top, right, bottom]);
    if (!one.moved()) return;
    // 挪法从画面左上角量，元素的 transform 从它自己的 transform-origin 量，差的这一段先减掉再加回来
    const [x, y] = getComputedStyle(el).transformOrigin.split(" ").map(parseFloat),
      from = [el.offsetLeft + x, el.offsetTop + y];
    el.style.transform = `translate(${-from[0]}px,${-from[1]}px) ${one.css()} translate(${from[0]}px,${from[1]}px) ${el.style.transform}`;
  };
  let button = [0, 0];
  return {
    first,
    /** 光跟着龙：x、y 是屏幕上的像素，k 是多亮。 */
    shine(x, y, k) {
      spill.style.opacity = k;
      spill.style.transform = `translate(${(1080 + clamp(x, 0, 1080)).toFixed(1)}px,${(clamp(y, 150, 1130) - 110).toFixed(1)}px)`;
    },
    /** 画这一刻，返回发送按钮在屏幕上的位置。 */
    draw(t) {
      first.el.style.transform = ""; // 上一帧的歪先放下，下面才量得准
      // 点下去之前往里一缩，点完一抽到底
      const pull =
          t < T.send
            ? -0.05 * smooth(t / 0.36)
            : lerp(-0.05, 1, spring(t - T.send, { freq: 2.7, damping: 0.86 })),
        gone = seg(t, 1.84, 2, ease.inCubic) * (1 - seg(t, 3.76, 4, ease.outCubic)),
        sink = 200 * gone;
      button = first.pull(pull, 0, { send: 99, until: 99, y: lerp(1180, 1330, pull) - sink });
      first.bubble.el.style.opacity = 1 - gone;
      if (first.hook.style.opacity > 0) settle(hook, first.hook);
      if (gone < 1) settle(ask, first.bubble.el, card);
      if (ask.moved()) button = first.bubble.button(); // 话框挪了，箭头和那道亮线跟着按钮走
      if (t >= T.send) {
        // 话框自己的动作是按 0 秒画的，点下去以后的在这里补：按钮一缩，荡出一圈，字变成荧光绿
        const k = clamp((t - T.send) / 0.4),
          ring = card.querySelector("u").style;
        card.querySelector("b").style.transform =
          `scale(${(1 - 0.28 * Math.exp(-(t - T.send) * 16)).toFixed(3)})`;
        ring.transform = `scale(${lerp(1, 2.6, ease.outCubic(k)).toFixed(3)})`;
        ring.opacity = 1 - k;
        card.querySelector("i").style.opacity = 0;
      }
      // 蓄力：按钮越来越亮，点下去那一下最亮
      const charge = t < T.send ? ease.inQuad(clamp(t / T.send)) : Math.exp(-(t - T.send) * 7);
      card.querySelector("b").style.boxShadow =
        `0 0 ${(90 * charge).toFixed(1)}px ${(26 * charge).toFixed(1)}px #c8e98c${Math.round(
          150 * charge,
        )
          .toString(16)
          .padStart(2, "0")}`;
      letters().forEach((c, i) => (c.style.color = t > T.send + 0.1 + i * 0.03 ? LIME : "#f7f7f7"));
      const down = smooth(clamp(t / T.send));
      [...first.hook.children].forEach((c, i) => {
        c.style.transform = `translateY(${(Math.sin(t * 9 - i * 0.7) * 5 * Math.min(1, t * 8) * (1 - down * 0.5) + 14 * down * down).toFixed(2)}px)`;
      });
      steps.el.style.transform = `translateY(${(-sink).toFixed(1)}px)`;
      steps.el.style.opacity = clamp((t - 0.6) / 0.05) * (1 - gone);
      steps.draw(t);
      // 画到哪，时间轴上那一段就长到哪；播放头一直在走
      line.el.style.opacity = seg(t, 0.42, 0.55);
      line.view({ from: 0, px: LINE.px, left: LINE.left });
      line.ruler.set({ y: LINE.y });
      lanes.forEach((lane, i) => lane.set({ y: LINE.y + 60 + i * 112, h: 109 }));
      clip.set({
        from: 0,
        to: Math.max(0.001, 7.4 * seg(t, 0.6, T.face, ease.inOutQuad)),
        y: LINE.y + 64,
        h: 101,
        ai: 1,
      });
      line.playhead.set({ at: 0.2 + t, top: LINE.y + 30, bottom: 1925 });
      const near = seg(t, 0.5, 1.6, smooth);
      night.style.opacity = near;
      floor.style.opacity = near * 0.9;
      // 大脸刹住，界面一沉；撞上边框，整个软件一歪，晃三下
      const bump = t - T.bump,
        jolt = quake(t, T.bump, { amount: 40, freq: 15, decay: 6 }),
        lean = bump < 0 ? 0 : -3.8 * Math.exp(-bump * 6) * Math.cos(bump * 21),
        punch = quake(t, T.face, { amount: 18, freq: 18, decay: 10 }),
        shove = bump < 0 ? 0 : 34 * Math.exp(-bump * 9);
      first.el.style.transformOrigin = "1080px 640px";
      first.el.style.transform =
        t < T.face || t > 4.2
          ? ""
          : `translate(${(jolt[0] + shove + punch[0]).toFixed(2)}px,${(jolt[1] + punch[1]).toFixed(2)}px) rotate(${lean.toFixed(3)}deg)`;
      return button;
    },
  };
}
