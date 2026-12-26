// 片尾的一问一答：甲方那句收成一个大气泡，上面从下往上补出一路的改稿史，底下漆黑里只剩一个荧光绿的点，亮、灭、亮，“好的。”和小署名同一帧到位，然后一动不动。
// 「还是用第一版吧」（first）演到第 1.5 秒，「倒带」（rewind）从同一刻接着演，把它们一起拽走。这里的 t 一律从 first 的第一帧算起。
// 位置用输入框自己的单位：原点是框的左上角，y 向下。回话的地方在它下面整整一屏。
import { clamp, lerp, smooth } from "../motion.js";
import { S16 } from "../beat.js";
import { ANSWER, LAST, LINES, NAME as BRAND, SITE } from "../story.js";
import { LOGO_SHAPE } from "../logo.js";
import { boxOf } from "../things.js";
import { THREE, SOFT, light, slab, glyph, glow } from "./gfx.js";
import { canvas, letters, sans } from "./ui.js";

/** 最底下的小署名，前面带着标。写成空的就没有这一行。 */
const SIGN = `${BRAND} · ${SITE}`;
/** 改稿史的每一行是 story.js 里的哪几句，从早到晚；一行有两句，中间用省略号接。 */
const HISTORY = [["line1"], ["line2"], ["line3"], ["line4", "more2"], ["line5"], ["line6"]];
/** 改稿史的每一行字，删空了的不留。 */
const PAST = HISTORY.map((names) =>
  names
    .map((name) => LINES[name].trim())
    .filter(Boolean)
    .join("……"),
).filter(Boolean);
/** 甲方最后一句和 AI 的回答，一个一个字。删空了就当成一个空格，后面不用处处分开写。 */
export const SAID = [...(LAST.trim() || " ")];
const ANSWERED = [...(ANSWER.trim() || " ")];

await Promise.all(
  [
    [900, [...SAID, ...ANSWERED].join("")],
    [600, PAST.join("")],
    [500, SIGN],
  ].map(([weight, words]) => document.fonts.load(sans(40, weight), words)),
);

/* ── 时刻 ── */
/** 发出去（点从发送键那里飞出来）、“好的。”砸到、切到倒带、开始拽。 */
export const TIMES = { sent: 7 * S16 + 0.012, answer: 10 * S16, cut: 16 * S16, tug: 17 * S16 };
/** 拽走用多久。 */
export const PULLED = 0.14;

/* ── 空间 ── */
/** 输入框的一个单位是世界里的多少。 */
export const UNIT = 0.42;
/** 镜头的视角，上下多少度。 */
export const FOV = 58;
/** 镜头离多远时，世界里的一个单位正好是一个像素。 */
export const HALF = 960 / Math.tan(((FOV / 2) * Math.PI) / 180);
/** 输入框单位里的一点放到世界里。 */
export const toWorld = (x, y, z = 0) => new THREE.Vector3((x - 500) * UNIT, -y * UNIT, z * UNIT);
/** 镜头算出来的坐标（-1 到 1）换成画面上的像素。 */
export const TO_PIXELS = new THREE.Matrix4().set(
  ...[
    [540, 0, 0, 540],
    [0, -960, 0, 960],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
  ].flat(),
);
const FROM_PIXELS = TO_PIXELS.clone().invert();

/** 摆镜头。x、y 是看着输入框单位里的哪一点，k 是一个单位几个像素，yaw、pitch、roll 是左右、上下、歪多少（弧度）。 */
export function aim(camera, { x, y, k, yaw, pitch, roll }) {
  const away = HALF / (k / UNIT),
    turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(-pitch, yaw, 0, "YXZ"));
  camera.position.set(0, 0, away).applyQuaternion(turn).add(toWorld(x, y));
  camera.quaternion
    .copy(turn)
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll));
  camera.near = Math.max(1, away * 0.02);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
/** 回话的地方在输入框下面多远：整整一屏。 */
const REPLY_Y = 2380;
/** 回话时的镜头：端端正正，完全不动。 */
export const REPLY_VIEW = { x: 500, y: REPLY_Y + 58, k: 0.975, yaw: 0, pitch: 0, roll: 0 };
/** 回话的镜头里，画面上的多少像素是多少个单位。 */
const units = (pixels) => pixels / REPLY_VIEW.k;
/** 回话的镜头里，画面上的一点（像素）是单位里的哪一点；反过来。 */
const fromScreen = (x, y) => [REPLY_VIEW.x + units(x - 540), REPLY_VIEW.y + units(y - 960)];
const toScreen = (x, y) => [
  540 + (x - REPLY_VIEW.x) * REPLY_VIEW.k,
  960 + (y - REPLY_VIEW.y) * REPLY_VIEW.k,
];
/** 单位里的一个方框 [左, 上, 右, 下] 在画面上占多大一块。 */
export const onScreen = (camera, [left, top, right, bottom], z = 0) =>
  boxOf(
    [
      toWorld(left, top, z),
      toWorld(right, top, z),
      toWorld(right, bottom, z),
      toWorld(left, bottom, z),
    ],
    camera,
  );
/** 一个方框的正中。 */
export const middleOf = ([left, top, right, bottom]) => [(left + right) / 2, (top + bottom) / 2];

/* ── 字 ── */
/** 一问一答用的字模：map 是贴图，cells 是每个字在哪一格。 */
export function createFont() {
  const all = [...new Set([...SAID, ...ANSWERED])],
    font = letters(all, { size: 600, cell: 636, cols: 4, gap: 24 }),
    map = new THREE.CanvasTexture(font.canvas);
  map.premultiplyAlpha = true;
  map.anisotropy = 4;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  return { map, cells: font.cells };
}

/** 输入框里，字从左边多远写起，一行多宽。 */
export const LEFT = 33;
const ROOM = 884;
/** 一个字最大多大。 */
const BIGGEST = 340;
/** 这一行从 from 起，最好断在 even：附近有空格就断在空格上，不把单词拆开。 */
function breakNear(from, even) {
  for (let off = 0; off < (even - from) / 2; off++)
    for (const at of [even - off, even + off]) if (SAID[at] === " ") return at;
  return even;
}
/**
 * 甲方那句话的排法：每一行自己定字号，都铺满同样的宽。输入框里和气泡里是同一个排法，只差大小，飞过去时整块缩小，字不会叠。
 * all 是每个字：第几行（row）、字号（em）、中心（x、y）、右边（end）。em、middle 是每一行的字号和中心，top、bottom、width 是整块。
 */
export function setLine(cells) {
  const count = SAID.length <= 4 ? 1 : SAID.length <= 10 ? 2 : 3,
    rows = [];
  let from = 0;
  for (let r = 0; r < count; r++) {
    const even = from + Math.floor((SAID.length - from) / (count - r)), // 平均分，断在这里
      to = r < count - 1 ? breakNear(from, even) : even;
    rows.push(SAID.slice(from, to));
    from = SAID[to] === " " ? to + 1 : to;
  }
  const em = rows.map((row) =>
    Math.min(ROOM / row.reduce((sum, ch) => sum + cells[ch].advance, 0), BIGGEST),
  );
  const middle = [];
  em.forEach((size, r) =>
    middle.push(r ? middle[r - 1] + ((em[r - 1] + size) / 2) * 1.06 : 72 + size / 2),
  );
  const all = [];
  rows.forEach((row, r) => {
    let x = LEFT;
    for (const ch of row) {
      const w = cells[ch].advance * em[r];
      all.push({ ch, row: r, em: em[r], x: x + w / 2, y: middle[r], end: x + w });
      x += w;
    }
  });
  return {
    all,
    em,
    middle,
    top: middle[0] - em[0] * 0.46,
    bottom: middle.at(-1) + em.at(-1) * 0.46,
    width: Math.max(...all.map((c) => c.end)) - LEFT,
  };
}

/* ── 版面，都是画面上的像素 ── */
/**
 * 气泡和“好的。”一样宽，左右对齐，叠成一摞：气泡从 top 起，隔 gap 是“好的。”，再长也不过 bottom，下面是署名。右边让开短视频界面的按钮。
 * most 是气泡最高多高；padX、padY 是字离边多远；r、tail 是圆角和右下角的尾巴。
 */
const STACK = {
  left: 84,
  right: 930,
  top: 552,
  bottom: 1402,
  gap: 37,
  most: 620,
  padX: 84,
  padY: 34,
  r: 56,
  tail: 18,
};
const MIDDLE = (STACK.left + STACK.right) / 2;
const WIDE = units(STACK.right - STACK.left);
/**
 * 改稿史：一条一行小气泡，靠右，和甲方那句同一边。最底下一条先出来，一条一条往上补，到 0.92 秒全部站定。
 * top 是第一行多高，h、step 是一条多高、隔多远；from、each 是从哪一刻起、隔多久出一条；dim、bright 是最早和最晚的一条多亮。
 */
const LOG = {
  top: 188,
  h: 53,
  step: 59,
  size: 37,
  pad: 24,
  tick: 50,
  r: 17,
  tail: 6,
  from: 0.722,
  each: 0.026,
  dim: 0.3,
  bright: 0.66,
};
/** 署名：中心多高，一行多高，字多大，标多大，两个离多远，多亮。 */
const NAME = { y: 1455, h: 60, size: 40, mark: 42, gap: 14, alpha: 0.45 };

/** 改稿史和署名，画在一张图上，一行一块平板。给回每一行：m 是平板，to 是停在哪，w、h 多大，born 什么时候出来，alpha 多亮，late 拽的时候晚多少。 */
function createNotes(past, sign) {
  const [WIDTH, HEIGHT] = [900, 480],
    [c, g] = canvas(WIDTH, HEIGHT, 2),
    map = new THREE.CanvasTexture(c);
  map.premultiplyAlpha = true;
  map.anisotropy = 4;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  g.textAlign = "left";
  g.textBaseline = "alphabetic";
  g.lineCap = g.lineJoin = "round";
  /** 换上字体，太长就缩小到 room 那么宽。给回这行字多宽、基线在中线下面多远。 */
  const measure = (words, size, weight, room) => {
    g.font = sans(size, weight);
    const long = g.measureText(words).width;
    if (long > room) g.font = sans((size * room) / long, weight);
    const m = g.measureText("要");
    return {
      long: Math.min(long, room),
      low: (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2,
    };
  };
  /** 图上从 y 起、w × h 的一块，变成一块平板，中心停在画面的 x、middle。 */
  const piece = (group, y, w, h, x, middle) => {
    const m = slab({
      w: units(w) * UNIT,
      h: units(h) * UNIT,
      alpha: 0,
      map,
      uv: [0, 1 - (y + h) / HEIGHT, w / WIDTH, h / HEIGHT],
      lit: 0,
      order: 27,
    });
    group.add(m);
    const [toX, toY] = fromScreen(x, middle);
    return { m, w: units(w), h: units(h), to: { x: toX, y: toY, z: 0 } };
  };
  const { h, pad, size, r, tail, tick } = LOG,
    most = STACK.right - STACK.left;
  const rows = PAST.map((words, i) => {
    const y = i * 56,
      { long, low } = measure(words, size, 600, most - pad * 2 - tick),
      w = Math.ceil(long + pad * 2 + tick),
      older = PAST.length - 1 - i, // 后面还有几条
      place = HISTORY.length - 1 - older; // 少了几条，剩下的还是挨着气泡
    g.beginPath();
    g.roundRect(1, y + 1, w - 2, h - 2, [r, r, tail, r]);
    g.fillStyle = "#3a3a3a";
    g.fill();
    g.strokeStyle = "#5a5a5a";
    g.lineWidth = 1.5;
    g.stroke();
    g.fillStyle = "#ffffff";
    g.fillText(words, pad, y + h / 2 + low);
    // 做完了的勾
    g.beginPath();
    g.moveTo(w - pad - 29, y + h / 2 + 1);
    g.lineTo(w - pad - 18, y + h / 2 + 11);
    g.lineTo(w - pad, y + h / 2 - 11);
    g.strokeStyle = "#c8e98c";
    g.lineWidth = 6;
    g.stroke();
    return {
      ...piece(past, y, w, h, STACK.right - w / 2, LOG.top + place * LOG.step + h / 2),
      born: LOG.from + older * LOG.each,
      alpha: lerp(LOG.dim, LOG.bright, PAST.length > 1 ? i / (PAST.length - 1) : 1),
      late: 0.004 * older,
    };
  });
  if (!SIGN) return { rows, names: [] };

  const y = 410,
    { long, low } = measure(SIGN, NAME.size, 500, most - NAME.mark - NAME.gap - 4),
    w = Math.ceil(NAME.mark + NAME.gap + long + 4);
  g.fillStyle = "#f7f7f7";
  g.fillText(SIGN, NAME.mark + NAME.gap, y + NAME.h / 2 + low);
  g.save();
  g.translate(0, y + (NAME.h - NAME.mark) / 2);
  g.scale(NAME.mark / 24, NAME.mark / 24);
  g.fill(LOGO_SHAPE);
  g.restore();
  const name = {
    ...piece(sign, y, w, NAME.h, MIDDLE, NAME.y),
    born: TIMES.answer,
    alpha: NAME.alpha,
    late: 0.03,
    still: true, // 当场就在，不从下面顶上来
  };
  return { rows, names: [name] };
}

/* ── 挪 ── */
/**
 * thing 是怎么挪的：给回一个函数，没挪时在画面 [x, y] 的一点，现在在哪（x、y），放大几倍（scale），转了多少弧度（turn）。
 * center 是它缩放和转动绕着的点。没挪过就没有。
 */
export function movedBy(thing, [cx, cy]) {
  if (!thing.moved()) return undefined;
  const scale = thing.value("scale"),
    turn = (thing.value("rotation") * Math.PI) / 180,
    [cos, sin] = [Math.cos(turn) * scale, Math.sin(turn) * scale];
  return ([x, y]) => ({
    x: cx + thing.value("x") + cos * (x - cx) - sin * (y - cy),
    y: cy + thing.value("y") + sin * (x - cx) + cos * (y - cy),
    scale,
    turn,
  });
}
/** 停在原处，没有挪。 */
const inPlace = ([x, y]) => ({ x, y, scale: 1, turn: 0 });

/**
 * 一样能挪的东西 thing 和装它的一组（group）。rest 是它停好时的中心，画面上的像素。
 * 它是从输入框里飞来的，输入框也可能挪过：从那边挪到的地方出发，飞到自己挪到的地方。
 */
function createCarrier(scene, thing, rest) {
  const group = new THREE.Group(),
    slide = new THREE.Matrix4();
  group.matrixAutoUpdate = false;
  scene.add(group);
  let from = rest, // 没挪时，它这一刻的中心
    now; // 那一点挪到了哪；没挪过就没有
  return {
    group,
    /** 把这一组摆好。here 是没挪时它这一刻的中心；start 是出发的地方怎么挪的（movedBy），gone 是飞了几成。 */
    place(camera, here = rest, start = undefined, gone = 1) {
      const end = movedBy(thing, rest);
      from = here;
      now = undefined;
      group.matrix.identity();
      if (end || (start && gone < 1)) {
        const [a, b, p] = [(start ?? inPlace)(here), (end ?? inPlace)(here), clamp(gone)];
        now = Object.fromEntries(Object.keys(a).map((key) => [key, lerp(a[key], b[key], p)]));
        const [cos, sin] = [Math.cos(now.turn) * now.scale, Math.sin(now.turn) * now.scale],
          [x, y] = here;
        slide.set(
          ...[
            [cos, -sin, 0, now.x - cos * x + sin * y],
            [sin, cos, 0, now.y - sin * x - cos * y],
            [0, 0, 1, 0],
            [0, 0, 0, 1],
          ].flat(),
        );
        // 世界 → 画面上的像素 → 挪 → 回到世界
        group.matrix
          .copy(camera.matrixWorld)
          .multiply(camera.projectionMatrixInverse)
          .multiply(FROM_PIXELS)
          .multiply(slide)
          .multiply(TO_PIXELS)
          .multiply(camera.projectionMatrix)
          .multiply(camera.matrixWorldInverse);
      }
      group.matrixWorldNeedsUpdate = true;
    },
    /** 说好它这一刻在画面的哪里。box 是没挪时的框。 */
    tell(box) {
      if (!box) return;
      if (!now) {
        thing.at(box, rest);
        return;
      }
      // things.js 会按它自己的挪法再算一遍，先倒推回去：飞在半路上时，两边不一样
      const own = thing.value("scale");
      const back = (value, axis) => {
        const [key, k] = axis ? ["y", 1] : ["x", 0];
        const shown = now[key] + (value - from[k]) * now.scale;
        return rest[k] + (shown - rest[k] - thing.value(key)) / own;
      };
      thing.at(
        box.map((value, i) => back(value, i % 2)),
        rest,
      );
    },
    /** 放大了几倍。 */
    scale: () => now?.scale ?? 1,
    /** 这一组里的一点（世界坐标），现在真正在哪。 */
    carried: (point) => (now ? point.applyMatrix4(group.matrix) : point),
    /**
     * 要在画面上往右 dx，在这一组里该往哪走（x、y）：转过、缩放过的，也是横着被拽走。
     * level 是算框用的左右：框不跟着转，只跟着缩放。
     */
    sideways: (dx) =>
      now
        ? {
            x: (dx * Math.cos(now.turn)) / now.scale,
            y: (-dx * Math.sin(now.turn)) / now.scale,
            level: dx / now.scale,
          }
        : { x: dx, y: 0, level: dx },
  };
}

/** 倒带把一样东西拽到哪了：先往右一顶，再越来越快地往左，一路拉长。late 是晚多少。 */
function tug(t, late) {
  const u = t - TIMES.tug - late,
    v = clamp(u / PULLED);
  return { dx: 16 * smooth((u + 0.09) / 0.09) - 3200 * v ** 2.3, stretch: 1 + 1.1 * v ** 1.6 };
}

/** 几个方框合起来有多大。 */
const union = (boxes) => [
  Math.min(...boxes.map((box) => box[0])),
  Math.min(...boxes.map((box) => box[1])),
  Math.max(...boxes.map((box) => box[2])),
  Math.max(...boxes.map((box) => box[3])),
];
/** 中心在 x、y，w × h 的方框。 */
const around = (x, y, w, h) => [x - w / 2, y - h / 2, x + w / 2, y + h / 2];

/**
 * 气泡、点、回话、改稿史和署名。font 是 createFont 给的；后面四个是能挪的东西（things.js 的 thing），点归“好的。”。
 * 给回 pose(t, flight)：摆成 t 这一刻的样子，连同它照出来的光。flight 说还没到位的东西在哪，不给就是都停好了：
 * letter(i, 停好的样子) 是第 i 个字，body 是气泡的底，dot 是点；still 给停在屏幕上不动的，只抵掉镜头的走动；
 * gone 是气泡和点各飞了几成，start 是输入框怎么挪的（movedBy）。
 */
export function createReply(scene, camera, { map, cells }, { bubble, answer, past, sign }) {
  const said = SAID.some((ch) => ch.trim()),
    answered = ANSWERED.some((ch) => ch.trim());

  // 改稿史、署名：中心是全部站定以后的
  const history = new THREE.Group(),
    names = new THREE.Group(),
    notes = createNotes(history, names);
  const noteSets = [
    [past, history, notes.rows],
    [sign, names, notes.names],
  ]
    .filter(([, , rows]) => rows.length)
    .map(([thing, group, rows]) => {
      const box = union(rows.map(({ to, w, h }) => around(to.x, to.y, w, h))),
        carrier = createCarrier(scene, thing, toScreen(...middleOf(box)));
      carrier.group.add(group);
      return { carrier, rows };
    });

  // 气泡：输入框里那一块字，整块缩小；字少就窄一点，还是靠右
  const line = setLine(cells),
    k = Math.min(
      (WIDE - 2 * units(STACK.padX)) / ROOM,
      (units(STACK.most) - 2 * units(STACK.padY)) / (line.bottom - line.top),
    ),
    w = line.width * k + 2 * units(STACK.padX),
    h = said ? (line.bottom - line.top) * k + 2 * units(STACK.padY) : 0,
    [centerX, top] = fromScreen(MIDDLE, STACK.top),
    bubbleX = centerX + (WIDE - w) / 2;
  const rest = {
    x: bubbleX,
    y: top + h / 2,
    w,
    h,
    r: units(STACK.r),
    tail: units(STACK.tail),
    alpha: 1,
    z: 0,
  };
  const bubbleAt = createCarrier(scene, bubble, toScreen(rest.x, rest.y));
  const body = slab({ fill: "#313131", edge: 2.4 * UNIT, edgeColor: "#4a4a4a", order: 28 });
  bubbleAt.group.add(body);
  const words = line.all.map((c, i) => {
    const m = glyph(map, cells[c.ch], 30, { both: true });
    bubbleAt.group.add(m);
    return {
      i,
      m,
      to: {
        x: bubbleX + (c.x - LEFT - line.width / 2) * k,
        y: rest.y + (c.y - (line.top + line.bottom) / 2) * k,
        z: 3,
        em: c.em * k,
        depth: 0.05,
      },
    };
  });

  // “好的。”：有墨的地方和气泡一样宽，下面不碰到署名
  let x = 0;
  const spots = ANSWERED.map((ch, i) => {
    const { advance, ink, box } = cells[ch],
      middle = x + advance / 2;
    x += advance;
    const [left, low, right, high] = ink.map((v) => (v - 0.5) * box); // 有墨的那一块，从字的中心量
    return { ch, i, middle, left, low, right, high };
  });
  const left = spots[0].middle + spots[0].left,
    right = spots.at(-1).middle + spots.at(-1).right,
    high = Math.max(...spots.map((s) => s.high)),
    low = Math.min(...spots.map((s) => s.low)),
    highest = top + h + (said ? units(STACK.gap) : 0),
    room = fromScreen(0, STACK.bottom)[1] - highest;
  const em = Math.min(WIDE / (right - left), 620, room / (high - low)),
    base = highest + high * em,
    middle = answered ? base - ((high + low) / 2) * em : highest + units(175); // 没有回答，点还在原来那么高
  /** 被拽走时一个字比前一个晚多少；字多了就挨紧一点，不然后面的来不及走。 */
  const lag = Math.min(0.012, 0.024 / Math.max(spots.length - 1, 1));
  /** 字往后有多厚，按字号算。 */
  const DEEP = 0.1;
  const answerAt = createCarrier(scene, answer, toScreen(centerX, middle));
  for (const s of spots) {
    s.x = centerX + (s.middle - (left + right) / 2) * em;
    s.m = glyph(map, cells[s.ch], 74, { both: true });
    answerAt.group.add(s.m);
    s.m.u.uAiInk.value = 1;
    s.m.u.uFace.value.copy(light.uAi.value);
  }

  // 点：发送键飞出来变的
  const dot = slab({ w: 1, h: 1, fill: "#c8e98c", lit: 0, order: 76 }),
    halo = glow({ order: 75 }),
    dotRest = { x: centerX, y: middle, size: units(62) };
  answerAt.group.add(dot, halo);

  /** 点：亮着飞到，灭一下，再亮，第三下就是“好的。” */
  function poseDot(t, flight) {
    const shown = Boolean(flight) && t >= TIMES.sent && t < TIMES.answer;
    dot.visible = halo.visible = shown;
    if (!shown) return;
    const v = flight.dot(dotRest),
      on = 1 - 0.94 * smooth((t - 0.772) / 0.022) + 0.94 * smooth((t - 0.846) / 0.018),
      p = toWorld(v.x, v.y, v.z),
      size = v.size * (0.86 + 0.14 * on);
    const box = onScreen(camera, around(v.x, v.y, size, size), v.z);
    answerAt.place(camera, box && middleOf(box), flight.start, flight.gone.dot);
    answerAt.tell(box);
    const bigger = answerAt.scale();
    dot.position.copy(p);
    dot.u.uSize.value.set(size * UNIT, size * UNIT);
    dot.u.uRadius.value = (size * UNIT) / 2;
    dot.u.uAlpha.value = on;
    halo.position.copy(p);
    halo.u.uSize.value = size * UNIT * 2.6 * bigger;
    halo.u.uI.value = 0.34 * on;
    const shine = answerAt.carried(p);
    light.uBtn.value.set(shine.x, shine.y, 0.42 * on, 46 * bigger);
  }

  /** “好的。”：当帧整句到位，砸下来冲过头一点，0.1 秒站定，然后死死停住。 */
  function poseAnswer(t) {
    const u = t - TIMES.answer,
      shown = u >= 0 && answered,
      live = 1 - smooth((u - 0.07) / 0.05),
      pop = u >= 0 && live > 0 ? Math.exp(-u * 26) * Math.cos(u * 46) * live : 0,
      big = 1 + 0.12 * pop,
      flash = u >= 0 ? Math.exp(-u * 30) * live : 0,
      size = em * big * UNIT;
    if (shown) answerAt.place(camera);
    const boxes = [];
    for (const s of spots) {
      const { dx, stretch } = tug(t, 0.02 + lag * s.i),
        pull = answerAt.sideways(dx),
        m = s.m;
      m.visible = shown && t < TIMES.tug + PULLED + 0.05;
      if (!m.visible) continue;
      const spotX = centerX + (s.x - centerX) * big,
        spotY = middle + (base - middle) * big;
      m.position.copy(toWorld(spotX + pull.x, spotY + pull.y)).setZ(-DEEP * size);
      m.scale.set(size * stretch, size, size);
      m.u.uDepth.value = DEEP;
      m.u.uDim.value = 1.15;
      m.u.uGlow.value = 0.35 * flash;
      m.count = m.u.uN.value = SOFT ? 14 : 30;
      const wide = em * big * stretch;
      if (s.ch.trim())
        boxes.push([
          spotX + pull.level + s.left * wide,
          spotY - s.high * em * big,
          spotX + pull.level + s.right * wide,
          spotY - s.low * em * big,
        ]);
    }
    if (boxes.length) answerAt.tell(onScreen(camera, union(boxes)));
    if (u >= 0) {
      const p = answerAt.carried(toWorld(centerX, middle)),
        glowing = (0.09 + 0.7 * flash) * (1 - clamp((t - TIMES.tug) / PULLED));
      light.uBtn.value.set(p.x, p.y, answered ? glowing : 0, 210 * answerAt.scale());
    }
  }

  /** 改稿史和署名：当场站定，然后和两句话一起被拽走。 */
  function poseNotes(t, flight) {
    for (const { carrier, rows } of noteSets) {
      carrier.place(camera);
      const boxes = [];
      for (const { m, to, w: wide, h: tall, born, alpha, late, still } of rows) {
        const { dx, stretch } = tug(t, late),
          pull = carrier.sideways(dx),
          age = t - born;
        m.visible = age >= 0 && t < TIMES.tug + PULLED + 0.05;
        if (!m.visible) continue;
        const v = flight ? flight.still(to) : to,
          behind = still ? 0 : (1 - clamp(age / 0.066)) ** 3,
          y = v.y + units(14) * behind;
        m.position.copy(toWorld(v.x + pull.x, y + pull.y, v.z));
        m.scale.set(stretch, 1, 1);
        m.u.uAlpha.value = alpha * (1 - behind);
        boxes.push(around(v.x + pull.level, y, wide * stretch, tall));
      }
      if (boxes.length) carrier.tell(onScreen(camera, union(boxes)));
    }
  }

  /** 气泡：整块一起被拽，比“好的。”早半步。 */
  function poseBubble(t, flight) {
    const { dx, stretch } = tug(t, 0),
      here = said && t >= TIMES.sent && t < TIMES.tug + PULLED + 0.02;
    body.visible = here;
    for (const one of words) one.m.visible = here;
    if (!here) return;
    const b = flight ? flight.body(rest) : rest,
      flying = flight && onScreen(camera, around(b.x, b.y, b.w, b.h), b.z);
    bubbleAt.place(camera, flying && middleOf(flying), flight?.start, flight?.gone.bubble);
    const pull = bubbleAt.sideways(dx);
    bubbleAt.tell(onScreen(camera, around(b.x + pull.level, b.y, b.w * stretch, b.h), b.z));
    body.position.copy(toWorld(b.x + pull.x, b.y + pull.y, b.z));
    body.u.uSize.value.set(b.w * UNIT * stretch, b.h * UNIT);
    body.u.uRadius.value = b.r * UNIT;
    body.u.uTail.value = b.tail * UNIT;
    body.u.uAlpha.value = b.alpha;
    for (const { i, m, to } of words) {
      const v = flight ? flight.letter(i, to) : to,
        size = v.em * UNIT;
      m.position.copy(toWorld(bubbleX + (v.x - bubbleX) * stretch + pull.x, v.y + pull.y, v.z));
      m.scale.set(size * stretch, size, size);
      m.u.uDepth.value = v.depth;
      m.count = m.u.uN.value = SOFT ? 8 : 20;
    }
  }

  return (t, flight) => {
    // 照画的先后：叠在一起时，点到的是前面那个
    poseNotes(t, flight);
    poseBubble(t, flight);
    poseDot(t, flight);
    poseAnswer(t);
  };
}

/** 镜头看得见墙上的哪一块（世界坐标的左、下、宽、高），四边多留一点。光只算这一块。 */
export function ground(camera) {
  const ray = new THREE.Vector3(),
    spot = new THREE.Vector3();
  let [left, right, bottom, top] = [1e9, -1e9, 1e9, -1e9];
  for (const [x, y] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    ray.set(x, y, 0.5).unproject(camera).sub(camera.position);
    const far = ray.z < -1e-3 ? Math.min(-camera.position.z / ray.z, 1e4) : 1e4;
    spot.copy(camera.position).addScaledVector(ray, far);
    left = Math.min(left, spot.x);
    right = Math.max(right, spot.x);
    bottom = Math.min(bottom, spot.y);
    top = Math.max(top, spot.y);
  }
  const wide = (right - left) * 0.06,
    high = (top - bottom) * 0.06;
  return [left - wide, bottom - high, right - left + 2 * wide, top - bottom + 2 * high];
}
/** 字后面那堵漆黑的墙，只有被照到才看得见。 */
export function createWall() {
  const wall = slab({ w: 3600 * UNIT, h: 4800 * UNIT, fill: "#0b0b0b", order: 3 });
  wall.position.copy(toWorld(500, REPLY_Y - 900));
  return wall;
}
