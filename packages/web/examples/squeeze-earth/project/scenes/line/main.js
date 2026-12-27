// 那条线：和“松手”同一个机位、同一个动作。凑近了看它被捏过红线，松开手等着它炸，结果它往里塌
import { grip } from "../../code/hero.js";
import { ease, lerp, seg, spring } from "../../code/motion.js";
import { LIMIT, line as shot } from "../../code/shots.js";
import { gilded } from "../../code/gold.js";
import { stage } from "../../code/stage.js";
import { frame, thing } from "../../code/things.js";

const $ = (selector) => document.querySelector(selector);
const S = await stage($("canvas"), {
  maps: { land: await gilded() },
  draws: ["crack", "streaks", "disc"],
});
const ball = thing("earth", "地球", { round: true }),
  tool = thing("caliper", "卡尺");
$(".over").innerHTML =
  `<path class="spare" fill-rule="evenodd"/>${`<circle class="in" fill="none" stroke="#FFB07A"/>`.repeat(6)}<circle class="case" fill="none" stroke="#05070B"/><circle class="limit" fill="none"/><path class="lead" fill="none" stroke-width="4"/>`;
$(".layer").innerHTML =
  `<div class="tag mark" style="left: -400px; top: -30px; width: 400px; text-align: right; font-size: 50px; line-height: 60px; text-shadow: 0 0 16px #000, 0 0 6px #000"><b>${LIMIT.toFixed(2)}</b><span style="font-size: 36px; margin-left: 10px">毫米</span></div>`;
const svgIn = document.querySelectorAll(".in");
const { CROSS, FREE, DONE, bites } = shot,
  R = 240,
  // 红线画多大（像素）：第一帧的球和上一镜最后一帧一样大
  LINE = R / shot.edge(0);
const ringPath = (x, y, a, b) =>
  [a, b]
    .map((r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`)
    .join("");
frame((t) => {
  const d = shot.mm(t),
    q = shot.shake(t),
    held = t < FREE,
    s = t - FREE,
    // 过线以前凑上去，好看清那条边；最后一头扎进黑里，接下一镜从黑里退出来
    close = seg(t, 0.5, CROSS - 0.02, ease.inOutCubic),
    near = seg(t, DONE - 0.12, DONE + 0.42, ease.inOutCubic),
    flood = seg(t, 2.84, 3.2, ease.inCubic),
    z = lerp(lerp(1, 1.56, close) * (1 + 0.03 * seg(t, CROSS, DONE)), 1.78, near),
    bite = bites.reduce((v, at) => v + (t >= at ? Math.exp(-(t - at) * 12) : 0), 0),
    done = t >= DONE ? Math.exp(-(t - DONE) * 6) : 0,
    crossed = t >= CROSS ? Math.exp(-(t - CROSS) * 5) : 0,
    // 塌到头：真身只剩这么大，黑影是它的两倍半，一下张开
    bloom = t < DONE ? 0 : 1 - Math.exp(-(t - DONE + 0.012) * 22);
  const at = [lerp(lerp(1330, 1385, close), 960, flood) + q[0], lerp(540, 520, flood) + q[1]],
    line = LINE * z,
    jaws = grip(tool, at, 335 * z),
    [x, y, r] = ball.circle(
      ...at,
      lerp(line * shot.edge(t) * (1 - 0.02 * bite * (t < CROSS ? 1 : 0)), R * z, bloom) +
        1500 * flood,
    ),
    // 挪过、放大过的地球，红线跟着它
    grown = r / line,
    limit = line * (t < DONE ? grown / shot.edge(t) : 1);
  // 越捏转得越快：南美洲从正背面转开，那圈金边让出来，边上只剩红线
  const lon = 113.6 - 56 * seg(t, 0, 1.15, ease.inOutQuad) - 6 * Math.max(0, t - 1);
  // 钳口松开以后停在原地，不跟着球往里走。松开的样子和第一次一模一样
  const open = held ? 0 : 0.42 * spring(s + 0.012, { freq: 3.4, damping: 0.5 }),
    stay = held ? 1 : (limit * shot.edge(FREE)) / r;
  // 过了线，裂纹一下爬满，眼看要炸；然后一条条缩回去，灭了
  const tense = 0.3 * seg(t, 0.5, CROSS, ease.inQuad) + 0.7 * seg(t, CROSS, FREE, ease.outQuad),
    out = seg(t, FREE + 0.36, DONE - 0.04, ease.inQuad),
    black = seg(t, FREE + 0.5, DONE, ease.inCubic);
  S.begin();
  S.earth({
    d,
    x,
    y,
    r,
    lon,
    lat: 14 + 4 * seg(t, 0, 1.6),
    clouds: 0.16 * (1 - tense),
    lights: 0,
    glow: 0.25,
    exposure: 1.25,
    dim: 0.62 * (1 - black) * (1 - 0.25 * seg(t, 0, FREE)),
    rim: 0.5,
    milky: 0.5 + 0.5 * near,
    stars: 1.3,
    sun: [-0.62, 0.48, 0.62],
    galaxy: { turn: 73.2 - 2 * t, tilt: 10, roll: 30 },
    jaws: {
      ...jaws,
      // 黑影张开时把钳口顶开
      open: Math.max((1 + open) * stay, t < DONE ? 0 : 1.04) - 1,
      angle: -90,
      mm: 71.5,
      slide: -open,
      blue: 0.25 * (1 - black),
      key: 1.3 * (0.25 + 0.75 * seg(t, 0, 0.14)),
      fill: 1.1 * seg(t, 0, 0.14),
      opacity: seg(t, 0, 0.1) * (1 - seg(near, 0.75, 1)),
    },
  });
  if (tense * (1 - out) > 0.001)
    S.crack({
      x,
      y,
      r,
      grow: tense * (1 - out),
      gain: 1.35 * (1 - out),
      turn: ((113.6 - lon) * Math.PI) / 180,
      t,
    });
  if (t >= DONE) S.disc({ x, y, r, gain: 0.5 + 1.8 * done, solid: 1 });
  for (const [i, when] of bites.entries())
    for (const side of [-1, 1])
      if (t > when && t < when + 0.4)
        S.streaks({
          x,
          y: y + side * r,
          tau: t - when,
          len: 0.022,
          drag: 7,
          speed: 1900 + 250 * i,
          wide: 1.5,
          seed: 40 + i * 3 + side,
          life: 0.16,
          gain: 1.1,
          count: 70,
          aim: Math.PI,
          spread: 1.15,
          fall: 500,
        });
  S.end({
    bloom: 0.75 + 0.5 * done,
    vignette: 0.6,
    zoom: [x, y, 0.05 * done + 0.05 * flood],
    shade: [500, 1100, 0, 0.35 * (1 - flood)],
  });
  const red = aq.param("limit"),
    drawn = seg(t, 0.16, 0.42, ease.outCubic),
    show = drawn * (1 - seg(t, FREE + 0.5, DONE - 0.05));
  const put = (e, radius, wide, alpha) => {
    e.setAttribute("cx", x);
    e.setAttribute("cy", y);
    e.setAttribute("r", Math.max(0, radius));
    e.setAttribute("stroke-width", wide);
    e.setAttribute("opacity", alpha);
  };
  // 红线。球还在线外的那一圈涂红：越捏越窄，窄到没有，就是过线了
  const wide = 7 + 9 * crossed,
    from = limit * lerp(1.3, 1, drawn);
  put($(".case"), from, wide + 10, 0.75 * show);
  put($(".limit"), from, wide, show);
  $(".limit").setAttribute("stroke", red);
  // 过了线，线和球边之间空出来的一圈压黑，看得清球在里面
  $(".spare").setAttribute("d", ringPath(x, y, r, limit));
  $(".spare").setAttribute("fill", r > limit ? red : "#05070B");
  $(".spare").setAttribute(
    "opacity",
    (r > limit ? 0.42 : 0.55 * seg(t, CROSS, CROSS + 0.3)) * show,
  );
  // 线是多少，写在它左下
  const [cos, sin] = [-Math.cos(0.6), Math.sin(0.6)],
    tip = [x + cos * from, y + sin * from],
    text = [tip[0] - 42, tip[1] + 24];
  $(".lead").setAttribute("d", `M${tip}L${text}h-14`);
  $(".lead").setAttribute("stroke", red);
  $(".lead").setAttribute("opacity", show);
  $(".mark").style.color = red;
  $(".mark").style.transform = `translate(${text[0] - 24}px, ${text[1]}px)`;
  $(".mark").style.opacity = show;
  // 一圈一圈往里掉：从红线掉进球里
  svgIn.forEach((e, i) => {
    const p = seg(t, FREE + 0.28 + i * 0.055, FREE + 0.55 + i * 0.048, ease.inCubic);
    put(e, lerp(limit, r * 0.3, p), 5 - 2 * p, p > 0 && p < 1 ? 0.7 * Math.min(1, p * 12) : 0);
  });
});
