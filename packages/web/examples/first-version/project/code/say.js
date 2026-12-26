// 甲方的话什么时候说、怎么进出，按全片的秒来排。说的是什么在 story.js，条子和气泡长什么样在 bar.js。
//   const say = createSay(LINES, { start, bar, bubble }); say.draw(T);
// T 是全片的秒，start 是从哪一秒开始看得见；bar、bubble 是对话条和气泡能怎么挪（things.js 的 thing）。
import { S16 } from "./beat.js";
import { BAR, BELOW, BUBBLE, badge, createSlab, flight, kick, resting, typing } from "./bar.js";
import { clamp, ease, lerp, quake, seg, smooth } from "./motion.js";
import { HEIGHT, WIDTH } from "./things.js";

/** 定版刚站稳，甲方的空条子又弹上来：他还有话。 */
const MORE = 29.4375;
/** 空条子在这一段沉到画面底下，下一个镜头换成大的那个顶上来。 */
const SINK = [29.89, 30];
/** 沉多深。 */
const SINK_BY = 720;
/** 回车以后这么久，旧气泡已经让开：新气泡这时才飞到半路，两句不叠在一起。 */
const CLEAR = 0.1;
/** 从镜头这边拍下来的一句，字最宽多宽。 */
const FALLING_WIDEST = 1020;
/** 被撞飞的，这么久飞出画面。 */
const FLUNG = 0.13;
/** 自己收走的，在那一刻前后各用多久。 */
const LEAVING = [0.14, 0.16];
/** 对话条、气泡缩放和转动绕着的地方。 */
const BAR_CENTER = [(BAR.x0 + BAR.x1) / 2, BAR.y];
const BUBBLE_CENTER = [BUBBLE.x, BUBBLE.y];
/** 东西完全出了画面，影子也看不见，要比它的边再远这么多。 */
const SHADOW = { below: 28, above: 80 };

/**
 * 每一句什么时候回车（enter）、弹出勾（check）、让开（end）。step 是打一个字多久，after 是这以前不开始打。
 * line4 说完被追加的两句撞飞，另外算。
 */
const TIMES = [
  { key: "line1", enter: 6, check: 8.25, end: 9, step: S16 / 2 }, // 说的就是快，打得也快一倍
  { key: "line2", enter: 9, check: 11.25, end: 12 },
  { key: "line3", enter: 12, check: 14.25, end: 15 },
  { key: "line4", enter: 15 },
  { key: "line5", enter: 18, check: 20.25, end: 22.5, after: 16.6 },
  { key: "line6", enter: 24, check: 24.75, end: 25.34 },
];
/**
 * 追加的两句不走条子，直接从镜头这边拍下来，把前一句撞飞，一个比一个大、比一个急。
 * at 拍到底，rush 是落下来多久，from 是从多大落下来，swell 是停住以后每秒胀大多少；hits 是撞到前一句的时刻，way 是把它撞向哪边。
 */
const SHOUTS = [
  {
    key: "more1",
    at: 15.75,
    y: 270,
    look: { size: 128, h: 182, pad: 88 },
    from: 1.5,
    swell: 0.012,
    rush: 0.075,
    hits: 15.66,
    way: -1,
  },
  {
    key: "more2",
    at: 16.5,
    y: 302,
    look: { size: 208, h: 240, pad: 112 },
    from: 1.65,
    swell: 0.036,
    rush: 0.06,
    hits: 16.42,
    way: 1,
  },
];
/** 喊完以后，最后一句什么时候弹出勾、让开。 */
const SETTLED = { check: 17.25, end: 18 };

/** 这一句怎么收场：后面有人撞就被撞飞，接着有下一句就被顶走，都没有就自己收走。 */
function planExits(words) {
  const has = (key) => words[key].trim() !== "";
  const shouts = SHOUTS.filter(({ key }) => has(key)),
    lines = TIMES.filter(({ key }) => has(key));
  const next = ({ end, ...line }) =>
    lines.some(({ enter }) => enter === end) ? { ...line, pushed: end } : { ...line, leave: end };
  const hitBy = (shout, line) =>
    shout
      ? { ...line, struck: shout.hits, way: line.key === "line4" ? -1 : 1 }
      : next({ ...line, ...SETTLED });
  return {
    lines: lines.map((line) => (line.key === "line4" ? hitBy(shouts[0], line) : next(line))),
    shouts: shouts.map((shout, i) => hitBy(shouts[i + 1], shout)),
  };
}

/** 一句话什么时候弹、打、回车：每 step 秒一个字，回车前空一格。字多得来不及，就打得快一点，after 以后才开始。 */
function sayTimes(text, { enter, step = S16 }, after) {
  const beats = [...text].length + 1,
    each = Math.min(step, (enter - after - 2 * S16) / beats),
    type = enter - beats * each;
  return { pop: type - 2 * S16, type, enter, step: each };
}

/** 一样东西被挪成什么样，绕着 center：at 是没挪时的一个点现在在哪，frame 是把现在的框换回 thing.at() 要的没挪时的框。 */
function placeOf(thing, center) {
  const [x, y, scale, rotation] = ["x", "y", "scale", "rotation"].map(thing.value);
  const angle = (rotation * Math.PI) / 180,
    [cos, sin] = [Math.cos(angle) * scale, Math.sin(angle) * scale];
  const middle = [center[0] + x, center[1] + y];
  return {
    moved: thing.moved(),
    scale,
    rotation,
    at: ([px, py]) => {
      const [dx, dy] = [px - center[0], py - center[1]];
      return [middle[0] + cos * dx - sin * dy, middle[1] + sin * dx + cos * dy];
    },
    frame: ([px, py], [halfWidth, halfHeight]) => {
      const [cx, cy] = [px, py].map((v, i) => center[i] + (v - middle[i]) / scale),
        [w, h] = [halfWidth / scale, halfHeight / scale];
      return [cx - w, cy - h, cx + w, cy + h];
    },
  };
}

/** 从 from 的挪法走到 to 的挪法，走了 lead 这么多时，中心在 point 的一块在哪、多大、转了多少。 */
function between(from, to, lead, point) {
  const [a, b] = [from.at(point), to.at(point)],
    p = clamp(lead);
  return {
    point,
    x: lerp(a[0], b[0], lead),
    y: lerp(a[1], b[1], lead),
    scale: lerp(from.scale, to.scale, p),
    rotation: lerp(from.rotation, to.rotation, p),
  };
}
/** 写成 CSS 的 transform，后面还能接别的。 */
const css = ({ point, x, y, scale, rotation }) =>
  `translate(${x}px,${y}px) rotate(${rotation}deg) scale(${scale}) translate(${-point[0]}px,${-point[1]}px) `;
/** 一块转过以后，上下一半有多高。 */
const halfTall = ([w, h], { scale, rotation }) => {
  const angle = (rotation * Math.PI) / 180;
  return (Math.abs(Math.sin(angle)) * w + Math.abs(Math.cos(angle)) * h) * scale;
};

/** 离场时离开原位多少：被顶走、自己收走、被撞飞；没了就给 null。place 是它停在哪，half 是它的一半宽、一半高。 */
function exit(T, { pushed, leave, struck, way, look = BUBBLE }, place, half) {
  if (struck !== undefined && T > struck) {
    const p = ease.outQuad((T - struck) / FLUNG);
    if (T - struck > FLUNG) return null;
    // 平时飞 1100 就出去了；挪到了别处、放大了，就飞到真的出画面
    const edge = way < 0 ? place.x : WIDTH - place.x,
      far = Math.max(1100, edge + Math.hypot(...half) * place.scale);
    return { x: way * far * p, y: -420 * p, turn: way * 24 * p };
  }
  if (pushed !== undefined && T > pushed) {
    const p = (T - pushed) / CLEAR;
    if (p >= 1) return null;
    return {
      x: 6 * p,
      y: -(220 + look.h) * p * p,
      turn: 3 * p,
      opacity: 1 - smooth((p - 0.5) / 0.5),
    };
  }
  if (leave !== undefined && T > leave - LEAVING[0]) {
    if (T > leave + LEAVING[1]) return null;
    const far = Math.max(420, place.y + halfTall(half, place) + SHADOW.above);
    return {
      x: 0,
      y: -far * ease.inBack(seg(T, leave - LEAVING[0], leave + LEAVING[1]), 1.1),
      turn: 0,
    };
  }
  return { x: 0, y: 0, turn: 0 };
}

/** 建好每一句的条子和气泡。words 就是 story.js 的 LINES，空的那句当没有。 */
export function createSay(words, { start, bar, bubble }) {
  const el = document.createElement("div");
  el.style.cssText = "position:absolute;inset:0";
  const plan = planExits(words);
  const lines = plan.lines.map((line, i) => {
    const text = words[line.key].trim(),
      after = line.after ?? (i ? plan.lines[i - 1].enter + 0.3 : start);
    return { ...line, slab: createSlab(text), ...sayTimes(text, line, after) };
  });
  const shouts = plan.shouts.map((shout) => ({
    ...shout,
    slab: createSlab(words[shout.key].trim(), {
      ...shout.look,
      r: shout.look.h * 0.3,
      weight: 800,
    }),
  }));
  const empty = createSlab("");
  for (const { slab } of [...lines, ...shouts, { slab: empty }]) el.append(slab.el);

  /** 这一刻对话条、气泡各被挪成什么样。 */
  let barPlace, bubblePlace;
  /** 这一刻的气泡在哪。两个都在时是新的那个。 */
  let shown;

  /** 画条子。挪高了、缩小了，也要从画面底下弹上来；sunk 是沉下去了几成，多出来的那段路早一点走完，最后一帧才来得及。 */
  function drawBar(slab, state, sunk = 0) {
    if (!state) return slab.draw(null);
    const middle = [(state.x0 + state.x1) / 2, (state.y0 + state.y1) / 2 + SINK_BY * sunk],
      half = [(state.x1 - state.x0) / 2, (state.y1 - state.y0) / 2];
    const place = between(barPlace, barPlace, 0, middle);
    /** 中心在 y 时，还要再低多少才全在画面底下。 */
    const lower = (y) =>
      Math.max(
        0,
        HEIGHT +
          halfTall([half[0], BAR.h * 0.55], place) +
          SHADOW.below -
          barPlace.at([middle[0], y])[1],
      );
    place.y += lower(BELOW) * state.hidden + (sunk && lower(BAR.y + SINK_BY) * clamp(sunk / 0.6));
    if (sunk) state.move = { x: 0, y: SINK_BY * sunk, cx: BAR_CENTER[0], cy: BAR.y, s: 1 };
    slab.draw(state, { carry: barPlace.moved ? css(place) : "" });
    bar.at(
      barPlace.frame(
        [place.x, place.y],
        half.map((v) => v * place.scale),
      ),
      BAR_CENTER,
    );
  }

  /** 画气泡：从条子那里飞过来，飞了 state.lead 这么多；要走的，照 line 说的走。 */
  function drawBubble(line, state, T) {
    const { slab } = line,
      { move } = state;
    const middle = [move.cx, move.cy],
      half = [(state.x1 - state.x0) / 2, (state.y1 - state.y0) / 2];
    const place = between(barPlace, bubblePlace, state.lead ?? 1, middle),
      away = exit(T, line, place, half);
    if (!away) return slab.draw(null);
    const moved = barPlace.moved || bubblePlace.moved,
      leaving = away.x !== 0 || away.y !== 0;
    const going = moved ? place : move; // 挪过、转过的，也朝画面的上下左右走
    going.x += away.x;
    going.y += away.y;
    move.turn += away.turn;
    state.opacity = away.opacity;
    slab.draw(state, {
      carry: moved ? css(place) : "",
      left: barPlace.moved ? css(between(barPlace, barPlace, 0, BAR_CENTER)) : "none",
    });
    if (shown && leaving) return;
    const stretch = [move.stretch ?? 1, move.squash ?? 1];
    shown = bubblePlace.frame(
      [place.x + move.x * place.scale, place.y + move.y * place.scale],
      half.map((v, i) => v * place.scale * move.s * stretch[i]),
    );
  }

  /** 从镜头这边拍下来的一句：越来越快，at 那一刻拍到底，压扁，弹回来。 */
  function shoutAt(T, { slab, at, y, look, from, swell, rush, check, struck }) {
    const fall = seg(T, at - rush, at, (p) => p ** 1.7),
      u = T - at,
      live = clamp(u * 2);
    const squash = u > 0 ? 1 - 0.22 * Math.exp(-u * 13) * Math.cos(u * 34) : 1,
      shake = quake(T, at, { amount: look.size / 8, freq: 24, decay: 9, seed: 9 });
    const to = slab.bubble(BUBBLE.x, y),
      wide = to.x1 - to.x0 - look.pad * 2;
    const big = Math.min(from, FALLING_WIDEST / wide); // 话长的，落下来时字也不冲出画面
    return resting(
      slab,
      to,
      {
        x: shake[0],
        y: lerp(-70, 0, fall) + 3 * Math.sin(u * 2.3) * live,
        s: lerp(big, 1, fall) * (1 + 0.05 * kick(u, 30) + swell * live * u),
        squash,
        stretch: 1 + (1 - squash) * 0.35,
        turn: shake[2] * 2.2 + lerp(-4, 0, fall),
      },
      badge({ t: T, since: at, check, off: struck }),
    );
  }

  /** 画全片第 T 秒。 */
  function draw(T) {
    barPlace = placeOf(bar, BAR_CENTER);
    bubblePlace = placeOf(bubble, BUBBLE_CENTER);
    shown = undefined;
    const waiting = typing(empty, { t: T, pop: MORE, type: Infinity, enter: Infinity, step: S16 });
    if (waiting) waiting.caret.o = (T - MORE) % (2 * S16) < 1.15 * S16 ? 1 : 0; // 光标一拍闪两下
    drawBar(
      empty,
      waiting,
      seg(T, ...SINK, (p) => p ** 2.6),
    );
    for (const line of lines) {
      const { slab, enter, check, struck } = line;
      if (T < enter) drawBar(slab, typing(slab, { ...line, t: T }));
      else
        drawBubble(
          line,
          flight(slab, {
            t: T,
            enter,
            from: typing(slab, { ...line, t: enter }),
            to: slab.bubble(),
            check,
            off: struck,
            seed: enter,
          }),
          T,
        );
    }
    for (const shout of shouts)
      if (T < shout.at - shout.rush) shout.slab.draw(null);
      else drawBubble(shout, shoutAt(T, shout), T);
    if (shown) bubble.at(shown, BUBBLE_CENTER);
  }
  return { el, draw };
}
