// 最后露出来的软件，一个连着的镜头：画面缩进预览 → 右边聊天里就这几句话 → 下面时间轴上一格一格是刚才的每一场 → 停在上半屏预览、下半屏时间轴。
// 最后一帧就是下一场 end 的第一帧，数都在 code/bigline.js 的 JOIN 里。
import { SCENES } from "../../code/beat.js";
import { clamp, ease, lerp } from "../../code/motion.js";
import { wish as firstWish } from "../../code/story.js";
import { piece } from "../../code/ui.js";
import { createBigLine, JOIN } from "../../code/bigline.js";
import { T, track } from "./times.js";

/** 这部片子就是这几句话做出来的。都是前面真的打过的，一字不差：story.js、sea、live；最后一句是这一场的。 */
const SAID = [firstWish, "来个人，骑上去，\n从海底，飞到太空！", "一万条！"];
/** 第一句什么时候亮，隔多久亮下一句。 */
const FIRST = 0.18,
  EACH = 0.1;
/** 聊天那一栏在时间轴右边：左边、多宽、比真界面大几倍。 */
const CHAT = { x: 1092, w: 1080, k: 5.5 };

export async function createSoftware(wish) {
  const atlas = new Image();
  atlas.src = aq.asset("film");
  await atlas.decode();
  const [big, talk] = await Promise.all([createBigLine(atlas), piece("chat-done")]);
  const make = (parent, css) => {
    const one = document.createElement("div");
    one.style.cssText = css;
    parent.append(one);
    return one;
  };
  const el = make(document.body, "position:absolute;inset:0;overflow:hidden"),
    win = make(el, "position:absolute;left:0;top:0;width:0;height:0;transform-origin:0 0");
  make(win, "position:absolute;left:-1400px;top:-900px;width:1400px;height:3700px;background:#000");
  make(win, "position:absolute;left:0;top:-900px;width:1080px;height:900px;background:#000");
  make(win, "position:absolute;left:0;top:1920px;width:1080px;height:900px;background:#111");
  win.append(big.el);

  /* ---------- 聊天 ---------- */
  const panel = make(
      win,
      `position:absolute;left:1080px;top:-900px;width:1500px;height:3700px;background:#1b1b1b;box-shadow:inset 12px 0 0 #0d0d0d`,
    ),
    room = talk.find("[data-testid=chat]") ?? talk.inner,
    user = talk.find("[data-testid=chat-user]").cloneNode(true),
    work = talk.find("[data-testid=chat-work]").cloneNode(true);
  panel.append(talk.el);
  talk.el.style.transform = `translate(${CHAT.x - 1080}px,900px) scale(${CHAT.k})`;
  for (const one of room.children) one.style.display = "none";
  const chat = make(
    room,
    `position:absolute;left:14px;top:92px;width:${CHAT.w / CHAT.k - 28}px;display:flex;flex-direction:column;gap:7px`,
  );
  /** 每句话底下，AI 做了什么。 */
  const did = [...SAID, wish].map((_, i) => {
    const one = work.cloneNode(true),
      lines = document.createTreeWalker(one, NodeFilter.SHOW_TEXT);
    let first = true;
    for (let n = lines.nextNode(); n; n = lines.nextNode()) {
      n.textContent = first ? `做了 ${3 + ((i * 5) % 4)} 步` : "";
      first = false;
    }
    return one;
  });
  const said = [...SAID, wish].map((words, i) => {
    const one = user.cloneNode(true);
    one.firstChild.textContent = words;
    one.style.cssText +=
      ";align-self:flex-end;white-space:pre;max-width:none;transform-origin:100% 100%";
    chat.append(one, did[i]);
    return one;
  });
  for (const one of win.querySelectorAll("*")) one.style.willChange = "auto"; // 推近的时候字要重新画，不能拿小的放大

  /** 镜头：对着哪里、放大几倍。最后正好是 JOIN 那个样子。 */
  const [px, py, pw, ph] = JOIN.picture,
    middle = CHAT.x + CHAT.w / 2 - 6;
  const pose = (t) => {
    const [cx, cy, z] = track(t - T.shrink, [
        [0, [px + pw / 2, py + ph / 2, Math.log(1080 / pw)]],
        [0.26, [760, 700, Math.log(0.96)]],
        [0.48, [middle, 930, 0]],
        [0.96, [middle + 6, 962, Math.log(1.03)]],
        [1.24, [700, 1270, Math.log(1.42)]],
        [1.56, [540, 960, 0]],
      ]),
      k = Math.exp(z);
    return { k, x: 540 - cx * k, y: 960 - cy * k };
  };
  return {
    el,
    /** 画布这一刻画到哪一块。 */
    picture(t) {
      if (t < T.shrink) return {};
      const { k, x, y } = pose(t);
      return { into: [x + px * k, y + py * k, pw * k, ph * k], corner: 3 };
    },
    draw(t) {
      const on = t >= T.shrink;
      el.style.display = on ? "" : "none";
      if (!on) return;
      const { k, x, y } = pose(t),
        u = t - T.shrink - FIRST;
      win.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) scale(${k.toFixed(5)})`;
      big.draw({ at: SCENES.fire[0] + t, from: JOIN.at }); // 时间轴不动，播放头自己走到 JOIN 那里
      // 一句一句亮；最后一句是火的颜色
      said.forEach((one, i) => {
        const v = u - i * EACH,
          last = i === said.length - 1,
          hot = v < 0 ? 0 : last ? clamp(v / 0.12) : Math.exp(-v * 9);
        one.style.opacity = clamp(v / 0.05);
        did[i].style.opacity = clamp((v - 0.08) / 0.08);
        const s = ease.outBack(clamp(v / 0.12));
        one.style.transform =
          s === 1
            ? ""
            : `translateY(${lerp(16, 0, s).toFixed(2)}px) scale(${lerp(0.8, 1, s).toFixed(3)})`;
        one.style.color = "#f7f7f7";
        one.style.boxShadow = last
          ? `0 0 ${(13 * hot).toFixed(1)}px rgb(255 120 40 / ${(0.75 * hot).toFixed(3)}), inset 0 0 0 1px rgb(255 170 80 / ${hot.toFixed(3)})`
          : `inset 0 0 0 1px rgb(247 247 247 / ${(0.8 * clamp(hot)).toFixed(3)})`;
      });
    },
  };
}
