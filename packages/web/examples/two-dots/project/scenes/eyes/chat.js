// 聊天里 AI 干活的步骤，一条条出来、一条条打勾。样子是真界面的（code/ui/chat-running.html），放大到看得清，最多看见三条，多了往上滚。
import { clamp, ease, seg, spring } from "../../code/motion.js";
import { piece } from "../../code/ui.js";

/** 每一条：什么时候出来，什么时候打上勾，做了什么。 */
const STEPS = [
  { at: 0.66, done: 0.92, name: "改了项目", what: "画出一条龙的身子" },
  { at: 0.86, done: 1.14, name: "改了项目", what: "长出鳞片和爪子" },
  { at: 1.06, done: 1.38, name: "改了项目", what: "安上鬃、须和角" },
  { at: 1.36, done: 1.6, name: "看了画面", what: "好像，还差一点点…" },
];
const ROWS = { x: 54, y: 1366, scale: 3.15, tall: 76 };
const SPIN = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#c8e98c" stroke-width="3" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>`,
  TICK = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#c8e98c" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`;

export async function createSteps() {
  const chat = await piece("chat-running"),
    el = document.createElement("div"),
    line = chat.find("[data-testid=chat-tool]"),
    list = chat.find("[data-testid=chat-steps]");
  el.style.cssText = `position:absolute;left:0;top:${ROWS.y - 6}px;width:1080px;height:${ROWS.tall * 3 + 12}px;overflow:hidden`;
  // 别的都藏起来，只留步骤那一栏，里面换成我们的四条
  for (const other of chat.all("[data-testid=chat-user], [data-testid=chat-work]"))
    if (other.parentElement === list.parentElement) other.style.display = "none";
    else (other.closest("[class*=_userWrap_]") ?? other).style.setProperty("display", "none");
  const rows = STEPS.map(({ name, what }) => {
    const row = line.cloneNode(true);
    row.querySelector("[class*=_toolName_]").textContent = name;
    row.querySelector("[class*=_toolArgs_]").textContent = what;
    row.querySelector("[class*=_chevron_]").remove();
    row.style.cssText = `position:absolute;left:0;top:0;width:310px;height:${ROWS.tall / ROWS.scale}px;font-size:13px`;
    return row;
  });
  list.replaceChildren(...rows);
  list.style.cssText =
    "position:absolute;left:0;top:0;width:320px;height:200px;margin:0;padding:0;border:0;display:block";
  // 步骤栏外面那几层不要再占地方
  for (let up = list.parentElement; up && up !== chat.inner; up = up.parentElement)
    if (up.style.display !== "contents") Object.assign(up.style, { margin: 0, padding: 0 });
  chat.el.style.transform = `translate(${ROWS.x}px,6px) scale(${ROWS.scale})`;
  el.append(chat.el);
  const icons = rows.map((row) => row.querySelector("[class*=_toolIcon_]"));
  return {
    el,
    draw(t) {
      const roll = seg(t, STEPS[3].at - 0.05, STEPS[3].at + 0.12, ease.inOutCubic);
      rows.forEach((row, i) => {
        const { at, done } = STEPS[i],
          come = spring(t - at, { freq: 4.2, damping: 0.62 }),
          tall = ROWS.tall / ROWS.scale;
        row.style.opacity = clamp((t - at) / 0.06) * (i ? 1 : 1 - roll);
        row.style.transform = `translate(${((1 - come) * 26).toFixed(2)}px,${((i - roll) * tall).toFixed(2)}px)`;
        const ok = t >= done;
        if (icons[i].dataset.ok !== String(ok)) {
          icons[i].dataset.ok = ok;
          icons[i].innerHTML = ok ? TICK : SPIN;
        }
        icons[i].style.transform = ok
          ? `scale(${(0.4 + 0.6 * spring(t - done, { freq: 5, damping: 0.4 })).toFixed(3)})`
          : `rotate(${((t * 620) % 360).toFixed(1)}deg)`;
      });
    },
  };
}
