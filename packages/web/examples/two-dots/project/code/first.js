// 全片的第一帧，也是最后一帧，首尾相接能循环：“别眨眼。”，贴得很近的一句话框“画一条龙。”，箭头压在发送按钮上，后面是软件的窗口。
// eyes 从这一帧开始，end 收在这一帧。
//   const first = await createFirst();  页面.append(first.el);
//   first.pull(k)   k=0 贴近（第一帧），k=1 退到整个窗口都看得见：顶栏 y 0–110，预览 110–1130，聊天 1130–1920，话框在 y 1290–1480
//   first.rest()    就是第一帧，一动不动。end 的最后 4 帧必须是它
// 预览在 first.picture 里（左右都多画了一截），预览上面盖的东西放 first.over，窗口外面是什么颜色改 first.el.style.background。
import { createBubble } from "./bubble.js";
import { createCursor } from "./hands.js";
import { clamp, ease, lerp } from "./motion.js";
import { ask, wish } from "./story.js";
import { piece } from "./ui.js";

/** 顶栏放大几倍、多高；预览和聊天的分界。 */
const BAR = { zoom: 2.9, h: 110 };
const SPLIT = 1130;
/** 贴近的时候：窗口放大几倍、以哪里为中心；话框放大几倍、底边在哪。 */
const NEAR = { zoom: 1.5, x: 540, y: 1385, bubble: 1.86, bottom: 1180 };

const div = (parent, style) => {
  const el = document.createElement("div");
  el.style.cssText = `position:absolute;${style}`;
  parent?.append(el);
  return el;
};

export async function createFirst() {
  const title = await piece("title-bar");
  const el = div(undefined, "inset:0;overflow:hidden;background:#070707");
  const app = div(el, "left:0;top:0;width:1080px;height:1920px;transform-origin:0 0");
  const picture = div(
    app,
    `left:-1080px;width:3240px;top:${BAR.h}px;height:${SPLIT - BAR.h}px;background:#0c0c0c`,
  );
  div(
    picture,
    "left:1080px;top:0;width:1080px;height:100%;background:radial-gradient(620px 760px at 540px 560px,#262626,#0c0c0c00)",
  );
  const over = div(app, `left:0;top:${BAR.h}px;width:1080px;height:${SPLIT - BAR.h}px`);
  const panel = div(
    app,
    `left:-1080px;width:3240px;top:${SPLIT}px;height:1900px;background:#252525;border-top:10px solid #171717`,
  );
  const chat = div(panel, "left:1080px;top:0;width:1080px");
  const bar = div(app, `left:-1080px;top:0;width:5000px;height:${BAR.h}px;background:#171717`);
  app.append(title.el);
  title.el.style.transform = `scale(${BAR.zoom})`;
  const bubble = createBubble(),
    you = createCursor(),
    hook = div(
      undefined,
      "left:60px;top:470px;font:900 208px/1 var(--sans);color:#f7f7f7;white-space:nowrap;transform-origin:0 50%",
    );
  hook.replaceChildren(
    ...[...ask].map((c) =>
      Object.assign(document.createElement("span"), {
        textContent: c,
        style: "display:inline-block",
      }),
    ),
  );
  el.append(hook, bubble.el, you.el);
  return {
    el,
    app,
    picture,
    over,
    panel,
    chat,
    bar,
    title,
    bubble,
    you,
    hook, // “别眨眼。”，一个字一个 span
    /** 退多远。more 可以加话框自己的参数，比如 { send, done, until }。返回发送按钮的位置，箭头照着放。 */
    pull(k, t = 0, more = {}) {
      const z = lerp(NEAR.zoom, 1, k);
      app.style.transform = `translate(${((540 - NEAR.x * z) * (1 - k)).toFixed(2)}px,${((lerp(NEAR.bottom - 150, NEAR.y, k) - NEAR.y * z) * (1 - k)).toFixed(2)}px) scale(${z.toFixed(5)})`;
      hook.style.transform = `translateY(${(-420 * ease.inQuad(clamp(k * 1.6))).toFixed(1)}px)`;
      hook.style.opacity = 1 - clamp(k * 2.4 - 1);
      bubble.draw(t, [
        {
          at: -9,
          text: wish,
          type: 0,
          scale: lerp(NEAR.bubble, 1, k),
          y: lerp(NEAR.bottom, 1480, k),
          ...more,
        },
      ]);
      return bubble.button();
    },
    rest() {
      const [x, y] = this.pull(0, 0, { send: 99 });
      you.draw({ x: x + 6, y: y + 8, press: 0.6, scale: 1.5 });
    },
    clamp,
  };
}
