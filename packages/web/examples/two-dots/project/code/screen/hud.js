// 平的东西，画在龙的前面：眼窝里的空圈、那滴墨、鼻孔喷的气、大字。样子和 code/dots.js、code/say.js 一样，
// 只是它们是网页，会被龙挡住，这里照着用画布再画一遍。
import { clamp, ease, lerp, random, spring } from "../motion.js";

const FONT = '"Noto Sans SC", sans-serif';
export const WHITE = "#f7f7f7",
  LIME = "#c8e98c";
export const loadFont = (text) => document.fonts.load(`900 200px ${FONT}`, `${text}你`);

/** 虚线空圈。born 出来多久，pop 破了多久（没破不写），call 越大越急着叫人看。 */
export function ring(ctx, t, { x, y, r, born, pop = -1, call = 0 }) {
  if (born < 0 || pop > 0.5) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = "round";
  ctx.strokeStyle = WHITE;
  if (pop < 0) {
    const size =
        r *
        lerp(1.9, 1, clamp(spring(born, { freq: 3.6, damping: 0.5 }), 0, 1.3)) *
        (1 + 0.05 * Math.sin(t * 15) * call),
      halo = (born % 0.4) / 0.4;
    ctx.globalAlpha = clamp(born / 0.06);
    // 白眼睛上也要看得见：先垫一圈暗的
    ctx.shadowColor = "#000c";
    ctx.shadowBlur = 16;
    ctx.lineWidth = r * 0.13;
    const dash = (2 * Math.PI * size) / 16;
    ctx.setLineDash([dash * 0.55, dash * 0.45]);
    ctx.lineDashOffset = -t * r * 0.9;
    ctx.beginPath();
    ctx.arc(0, 0, size, 0, 7);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha *= (1 - halo) * 0.8;
    ctx.lineWidth = r * 0.07 * (1 - halo);
    ctx.beginPath();
    ctx.arc(0, 0, size * (1 + 0.75 * ease.outCubic(halo)), 0, 7);
    ctx.stroke();
  } else {
    const k = ease.outCubic(clamp(pop / 0.42));
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * 2 * Math.PI + 0.4,
        far = r * (1 + 1.4 * k * (0.7 + 0.1 * ((i * 7) % 5)));
      ctx.lineWidth = r * 0.14 * (1 - k);
      ctx.beginPath();
      ctx.arc(0, 0, far, a - 0.24 * (1 - k), a + 0.24 * (1 - k));
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** 一滴墨：u 是从点下去算起的秒，负的时候在往下掉。落进去溅开、荡出一圈圈。 */
export function ink(ctx, u, { x, y, r }) {
  if (u < -0.1 || u > 0.55) return;
  ctx.save();
  ctx.translate(x, y);
  if (u < 0) {
    const k = 1 + u / 0.1,
      up = -r * 1.5 * (1 - k * k),
      s = r * 0.3;
    ctx.translate(0, up);
    ctx.scale(1 - 0.15 * k, 1 + 0.45 * k);
    ctx.fillStyle = "#0c0c0c";
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = r * 0.05;
    ctx.beginPath();
    ctx.moveTo(0, -s * 2);
    ctx.bezierCurveTo(s * 0.4, -s, s, -s * 0.5, s, 0);
    ctx.arc(0, 0, s, 0, Math.PI);
    ctx.bezierCurveTo(-s, -s * 0.5, -s * 0.4, -s, 0, -s * 2);
    ctx.stroke();
    ctx.fill();
  } else {
    for (let i = 0; i < 3; i++) {
      const k = clamp((u - i * 0.07) / 0.4);
      if (k <= 0 || k >= 1) continue;
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = i === 1 ? LIME : "#0c0c0c";
      ctx.lineWidth = r * 0.12 * (1 - k);
      ctx.beginPath();
      ctx.arc(0, 0, r * lerp(0.4, 1.45, ease.outCubic(k)), 0, 7);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = WHITE;
    const roll = random(9);
    for (let i = 0; i < 12; i++) {
      const a = -Math.PI * (0.06 + 0.88 * roll()),
        v = r * (5 + 6 * roll()),
        s = r * (0.05 + 0.09 * roll()) * (1 - u / 0.55);
      ctx.beginPath();
      ctx.arc(Math.cos(a) * v * u, Math.sin(a) * v * u + r * 22 * u * u, Math.max(0, s), 0, 7);
      ctx.fillStyle = "#0c0c0c";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fill();
    }
  }
  ctx.restore();
}

/** 弹出一样东西时蹦的一圈小短线。 */
export function burst(ctx, u, { x, y, size, color = LIME }) {
  const k = clamp(u / 0.28);
  if (u < 0 || k >= 1) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  ctx.lineWidth = Math.max(3, size * 0.09) * (1 - k);
  ctx.beginPath();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + size,
      far = size * lerp(0.4, 1.25, ease.outCubic(k)) * (i % 2 ? 1 : 0.78),
      near = far - size * 0.4 * (1 - k);
    ctx.moveTo(Math.cos(a) * near, Math.sin(a) * near);
    ctx.lineTo(Math.cos(a) * far, Math.sin(a) * far);
  }
  ctx.stroke();
  ctx.restore();
}

/** 眼睛一亮：一道横的长光，一道竖的短光，中间一团。k 是多亮。hole 是中间让开多大：星芒从瞳仁边上往外，不盖住瞳仁。笔尖也用它。 */
export function flare(ctx, { x, y, size, k, hole = 0 }) {
  if (k < 0.01) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalCompositeOperation = "lighter";
  if (hole) {
    ctx.beginPath();
    ctx.rect(-size, -size, size * 2, size * 2);
    ctx.arc(0, 0, hole, 0, Math.PI * 2);
    ctx.clip("evenodd");
  }
  for (const [w, h] of [
    [size, size * 0.035],
    [size * 0.03, size * 0.5],
    ...(hole ? [] : [[size * 0.3, size * 0.3]]),
  ]) {
    ctx.save();
    ctx.scale(w * (0.5 + 0.5 * k), h);
    const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    light.addColorStop(0, `rgba(248,255,226,${k})`);
    light.addColorStop(0.35, `rgba(200,233,140,${0.55 * k})`);
    light.addColorStop(1, "rgba(200,233,140,0)");
    ctx.fillStyle = light;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  ctx.restore();
}

/** 鼻孔喷出来的一口气：两股，往两边散。 */
export function puffs(ctx, u, { x, y, size }) {
  if (u < 0 || u > 0.7) return;
  const roll = random(4);
  for (const side of [-1, 1])
    for (let i = 0; i < 9; i++) {
      const late = u - roll() * 0.12,
        a = 0.35 + roll() * 0.5,
        v = 0.6 + 0.5 * roll(),
        k = clamp(late / 0.55);
      if (late <= 0 || k >= 1) continue;
      const far = size * v * ease.outCubic(k),
        px = x + side * (size * 0.13 + Math.cos(a) * far),
        py = y + size * 0.05 + Math.sin(a) * far * 0.8,
        r = size * (0.05 + 0.17 * ease.outQuad(k)),
        fog = ctx.createRadialGradient(px, py, 0, px, py, r);
      fog.addColorStop(0, `rgba(235,255,240,${0.34 * (1 - k)})`);
      fog.addColorStop(1, "rgba(235,255,240,0)");
      ctx.fillStyle = fog;
      ctx.fillRect(px - r, py - r, r * 2, r * 2);
    }
}

/**
 * 一句大字，左边从 x 起，y 是字的上边。一个字一个字砸上来，收的时候往上走。
 * hot 是哪几个字用别的颜色：{ AI: "#c8e98c" }；slam 是一起大、大着砸下来（宣言用）；lit: ["点睛", 7.2] 是那几个字在那一刻亮起来。
 */
export function words(
  ctx,
  t,
  { text, from, until = 99, x = 60, y, size, hot = {}, slam = false, lit },
) {
  if (t < from || t >= until) return;
  const u = t - from,
    out = ease.inCubic(clamp((0.14 - (until - t)) / 0.14));
  ctx.save();
  ctx.font = `900 ${size}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.shadowColor = "#000b";
  ctx.shadowBlur = size * 0.16;
  ctx.shadowOffsetY = size * 0.03;
  let left = x;
  [...text].forEach((c, i) => {
    const w = ctx.measureText(c).width,
      late = u - i * (slam ? 0.016 : 0.03),
      k = spring(late, slam ? { freq: 5, damping: 0.7 } : { freq: 4.2, damping: 0.56 }),
      s = slam ? lerp(1.32, 1, k) : 0.6 + 0.4 * k;
    const part = Object.keys(hot).find(
      (h) => text.indexOf(h) <= i && i < text.indexOf(h) + h.length,
    );
    ctx.save();
    ctx.globalAlpha = clamp(late / 0.05) * (1 - out);
    ctx.translate(left + w / 2, y + size * 0.88 + (slam ? 0 : (1 - k) * 70) - out * 50);
    ctx.scale(s, s);
    ctx.fillStyle = part ? hot[part] : WHITE;
    ctx.fillText(c, 0, 0);
    if (lit && t >= lit[1] && lit[0].includes(c)) {
      const glow = 0.35 + 0.65 * Math.exp(-(t - lit[1]) * 4);
      ctx.shadowOffsetY = 0;
      ctx.shadowColor = LIME;
      ctx.shadowBlur = size * 0.42 * glow;
      ctx.fillStyle = "#fdfff4";
      ctx.fillText(c, 0, 0);
    }
    ctx.restore();
    left += w;
  });
  ctx.restore();
}
/** 这句话占多大：[左, 上, 右, 下]。 */
export function wordsBox(ctx, { text, x = 60, y, size }) {
  ctx.font = `900 ${size}px ${FONT}`;
  return [x, y, x + ctx.measureText(text).width, y + size];
}
