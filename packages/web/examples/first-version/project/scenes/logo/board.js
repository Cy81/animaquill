// 广告牌上的海报：把 code/poster.js 摆好的每个字、每条线画进一张贴图，一样东西一张小卡片，
// 标挤过来时能各自动。标题和标旁边的小字还能被人拖开。
import * as THREE from "three";
import { POSTER, createPoster } from "../../code/poster.js";
import { seg } from "../../code/motion.js";
import { put } from "./moves.js";
import {
  BOARD,
  DROP,
  FIRST_SIZE,
  FOCAL,
  NEAR,
  PIXEL,
  PULLS,
  SMALL_SIZE,
  project,
  sizeAt,
} from "./rig.js";

/** 贴图里一个海报像素画成几个点：放大一点也清楚。 */
const SCALE = 2;
/** 贴图多宽、至少多高（海报的像素）。字多了会更高。 */
const SHEET = [1080, 1200];
/** 贴图里格子之间的空，缩小时不会沾到旁边的。 */
const GAP = 24;

/** 每样东西在贴图里占一格，从左到右一行一行排。给回每格的中心，和一共要多高。 */
function arrangeSheet(things) {
  let left = GAP / 2,
    top = GAP / 2,
    tall = 0;
  const cells = things.map(({ w, h }) => {
    if (left + w + GAP > SHEET[0]) {
      left = GAP / 2;
      top += tall + GAP;
      tall = 0;
    }
    const middle = { u: left + w / 2, v: top + h / 2 };
    left += w + GAP;
    tall = Math.max(tall, h);
    return middle;
  });
  return { cells, height: Math.max(SHEET[1], Math.ceil(top + tall + GAP)) };
}

/** 画好的贴图（只有透明度：哪里有墨、多浓）、它多大，和每张卡片的位置。 */
export async function drawPoster() {
  const poster = createPoster(),
    all = [...poster.letters.map((l) => l.ch), ...poster.small.map((s) => s.text)].join("");
  await Promise.all(
    [900, 800, 500].map((weight) => document.fonts.load(`${weight} 100px "Noto Sans SC"`, all)),
  ).catch(() => {});
  const { cells, height } = arrangeSheet([...poster.letters, ...poster.small]),
    canvas = document.createElement("canvas");
  canvas.width = SHEET[0] * SCALE;
  canvas.height = height * SCALE;
  const ctx = canvas.getContext("2d");
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = "#fff";
  ctx.textBaseline = "alphabetic";
  const letters = poster.letters.map(({ el, x, y, w, h, ch, row }, i) => {
    const { u, v } = cells[i],
      glyph = el.children[0],
      size = parseFloat(glyph.style.fontSize);
    ctx.font = `900 ${size}px "Noto Sans SC"`;
    ctx.fillText(
      ch,
      u - w / 2 + parseFloat(glyph.style.left),
      v - h / 2 + parseFloat(glyph.style.top) + 1.16 * size,
    );
    return { x, y, u, v, w: w + 12, h: h + 12, row };
  });
  const small = poster.small.map(({ el, x, y, w, h, text }, i) => {
    const { u, v } = cells[letters.length + i];
    if (!text) ctx.fillRect(u - w / 2, v - h / 2, w, h);
    else {
      const size = parseFloat(el.style.fontSize),
        right = el.style.textAlign === "right";
      ctx.font = `${el.style.fontWeight} ${size}px "Noto Sans SC"`;
      ctx.textAlign = right ? "right" : "left";
      ctx.globalAlpha = y > 1200 ? 0.4 : 1; // 标旁边和页脚的小字都退后，只留标题和标
      ctx.fillText(text, right ? u + w / 2 : u - w / 2, v - h / 2 + 1.086 * size);
      ctx.globalAlpha = 1;
    }
    return { x, y, u, v, w: w + 8, h: h + 8, small: true };
  });
  const map = new THREE.CanvasTexture(canvas);
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = 8;
  map.flipY = true;
  return { map, sheet: [SHEET[0], height], items: [...letters, ...small] };
}

/** 第一记以后，标的上沿顶着标题：整行整行地抬起来，左边抬得多。[左端抬多少, 转几度, 晚多少]。 */
const LEVER = [
  [-100, 5.4, 0.011],
  [-115, 6.2, 0.007],
  [-130, 7.1, 0.003],
  [-146, 8, 0],
];
/** 标题的左边。 */
const LEFT = POSTER.left;
/** 标旁边的第一栏小字给标让开多远。 */
const ASIDE = 330;

/** 四行标题最低到这里；拖得更低、行数更多，被顶出去时就多飞一截。 */
const USUAL_BOTTOM = POSTER.top + DROP + POSTER.pitch * 4;

/** 几张卡片一起占多大一块：[左, 上, 右, 下]，海报的像素。 */
function around(cards) {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { x, y, w, h, tilt } of cards) {
    const [cos, sin] = [Math.abs(Math.cos(tilt)), Math.abs(Math.sin(tilt))],
      [halfW, halfH] = [(w * cos + h * sin) / 2, (w * sin + h * cos) / 2];
    box[0] = Math.min(box[0], x - halfW);
    box[1] = Math.min(box[1], y - halfH);
    box[2] = Math.max(box[2], x + halfW);
    box[3] = Math.max(box[3], y + halfH);
  }
  return box;
}

/** 把一组卡片照人拖的挪开、缩放、转动：绕着这一组的正中。给回挪完以后的框（没转过的）、中心和最低的地方。 */
function carry(cards, thing) {
  if (!cards.length) return undefined;
  const box = around(cards),
    [cx, cy] = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
  if (!thing.moved()) return { box, center: [cx, cy], bottom: box[3] };
  const [x, y, scale, rotation] = ["x", "y", "scale", "rotation"].map(thing.value),
    turn = (rotation * Math.PI) / 180,
    [cos, sin] = [Math.cos(turn) * scale, Math.sin(turn) * scale];
  for (const card of cards) {
    const [dx, dy] = [card.x - cx, card.y - cy];
    card.x = cx + x + dx * cos - dy * sin;
    card.y = cy + y + dx * sin + dy * cos;
    card.tilt += turn;
    card.scale = scale;
  }
  const grown = box.map((v, i) => (i % 2 ? cy + y + (v - cy) * scale : cx + x + (v - cx) * scale));
  const bottom = Math.max(...cards.map((card) => card.y + (card.h * scale) / 2));
  return { box: grown, center: [cx + x, cy + y], bottom };
}

/**
 * 每张卡片怎么动：第一记被标顶开，第二记整块标题被顶出画外。给回一个函数，每一帧问它一次：
 * 它说出标题和小字在哪（框），给回每张卡片在世界里的位置、大小、歪多少，free 是跟着镜头走、不在牌子上。
 */
export function createCards(items, { title, notes }) {
  // 标右边的两栏小字：第一栏让开标，第二栏让开第一栏
  const beside = items.filter((it) => it.small && it.y > 1200 && it.y < 1400),
    first = beside.filter((it) => it.x < 560),
    second = beside.filter((it) => it.x >= 560),
    edges = (list, side) => list.map((it) => it.x + side * (it.w / 2 - 4));
  const further = Math.max(
    46,
    Math.max(...edges(first, 1)) + ASIDE + 26 - Math.min(...edges(second, -1)),
  );
  const letters = items.filter((it) => !it.small);
  /** 标长了多少，标题就被顶开多少：0 是没动，1 是第一记停住的样子。 */
  const press = (t) =>
    Math.max((sizeAt(Math.min(t, 0.65)) - SMALL_SIZE) / (FIRST_SIZE - SMALL_SIZE), 0);
  /** 一个字被顶到哪、歪多少（弧度，顺时针）。 */
  const lifted = (it, t) => {
    const [lift, turn, wait] = LEVER[Math.min(it.row, LEVER.length - 1)],
      k = press(t - wait),
      tilt = (turn * k * Math.PI) / 180,
      base = POSTER.top + DROP + POSTER.pitch * (it.row + 0.5),
      dx = it.x - LEFT,
      dy = it.y + DROP - base;
    return {
      x: LEFT + 14 * k + dx * Math.cos(tilt) - dy * Math.sin(tilt),
      y: base + lift * k + dx * Math.sin(tilt) + dy * Math.cos(tilt),
      tilt,
    };
  };
  /** 标旁边的小字让到哪：比标早一点让开，尖不碰字。 */
  const parted = (it, t) => {
    const k = press(t + 0.005);
    return {
      x: it.x + (first.includes(it) ? ASIDE : further) * k,
      y: it.y + (DROP + 30 * k),
      tilt: 0,
    };
  };
  return (t, s) => {
    const cards = new Map(
      items.map((it) => {
        const where = !it.small
          ? lifted(it, t)
          : beside.includes(it)
            ? parted(it, t)
            : { x: it.x, y: it.y, tilt: 0 };
        return [it, { ...where, w: it.w, h: it.h, scale: 1 }];
      }),
    );
    const titleAt = carry(
        letters.map((it) => cards.get(it)),
        title,
      ),
      notesAt = carry(
        beside.map((it) => cards.get(it)),
        notes,
      );
    const onBoard = (x, y) => [(x - 540) * PIXEL, BOARD.y + (960 - y) * PIXEL, 0.02];
    // 牌子被拽走了，标往上一顶，整块标题原样被顶出画外：一个字都不散
    const flying = t > PULLS[0],
      leave = seg(t, PULLS[0] - 0.012, 0.735, (p) => p ** 1.6),
      away = 1750 + Math.max((titleAt?.bottom ?? 0) - USUAL_BOTTOM, 0);
    const show = (thing, at, toScreen) => {
      const [left, top] = toScreen(at.box[0], at.box[1]),
        [right, bottom] = toScreen(at.box[2], at.box[3]);
      put(thing, [left, top, right, bottom], toScreen(...at.center));
    };
    const printed = (x, y) => project(s, onBoard(x, y));
    if (notesAt && !flying) show(notes, notesAt, printed);
    if (titleAt && t < 0.735)
      show(title, titleAt, flying ? (x, y) => [x + 70 * leave, y - away * leave] : printed);
    const { distance, camera, forward, right, up } = s;
    return items.map((it) => {
      const { x, y, tilt, scale } = cards.get(it);
      if (it.small || !flying) return { at: onBoard(x, y), scale, tilt: -tilt, free: false };
      const across = ((x + 70 * leave - 540) / FOCAL) * distance,
        above = ((960 - y + away * leave) / FOCAL) * distance;
      return {
        at: camera.map((v, i) => v + forward[i] * distance + right[i] * across + up[i] * above),
        scale: (distance / NEAR) * (1 + 0.12 * leave) * (1 - seg(t, 0.735, 0.738)) * scale,
        tilt: -tilt,
        free: true,
      };
    });
  };
}
