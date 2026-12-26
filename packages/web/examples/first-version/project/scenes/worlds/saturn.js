// 土星：圆是星球；挪它，光环、碎冰和卫星一起走。
// 灯在左上，星球的影子落在后半圈光环上，光环的影子落在星球上。镜头一直绕着它飞：环不停地翻平，满天的星一起转，风暴、碎冰和卫星都往同一边走，脚下的冰原横着掠过去。
import { clamp, ease, lerp } from "../../code/motion.js";
import { TAU, disc, grain, linear, polar, radial, random, sheet } from "./kit.js";

/** 星球上的条纹压得多扁：从上往下看的角度。 */
const FLAT = 0.27;
/** 同一个角度，条纹的上下位置缩多少。 */
const HIGH = Math.sqrt(1 - FLAT * FLAT);
/** 环比真的小一点，两头留在画面里。 */
const RING_SIZE = 0.88;
/** 环的贴图有多大，和贴图里星球的半径。 */
const RING = 1300;
const UNIT = RING / 2 / 2.5;
/** 环从里到外的每一圈：[离球心是半径的几倍, 多实, 多亮]。中间空的几圈是环缝。 */
const BANDS = (() => {
  const rnd = random(44),
    list = [];
  for (let q = 1.24; q < 2.42; q += 0.0055) {
    const zone =
      q < 1.5
        ? 0.18 + (q - 1.24) * 0.9
        : q < 1.95
          ? 0.86
          : q < 2.03
            ? 0.03
            : q < 2.27
              ? 0.62
              : q < 2.29
                ? 0.05
                : q < 2.36
                  ? 0.4
                  : 0.16;
    list.push([
      q,
      zone * (0.66 + 0.34 * rnd()),
      0.72 + 0.28 * Math.sin(q * 31) * rnd() + 0.1 * rnd(),
    ]);
  }
  return list;
})();
/** 整个环，正着看是圆的，画的时候再压扁。 */
const RINGS = sheet(RING, RING, (g, w) => {
  g.translate(w / 2, w / 2);
  for (const [q, alpha, v] of BANDS) {
    g.strokeStyle = `rgba(${255 * v},${226 * v},${186 * v},${alpha})`;
    g.lineWidth = UNIT * 0.0068;
    disc(g, 0, 0, q * UNIT);
    g.stroke();
  }
  // 星球投下来的影子：灯在左上方，影子朝右后方拖出去
  g.globalCompositeOperation = "source-atop";
  g.rotate(-0.72);
  const edge = UNIT * 0.98,
    dark = linear(
      g,
      0,
      -edge * 1.06,
      0,
      edge * 1.06,
      [0, "rgba(3,3,9,0)"],
      [0.07, "rgba(3,3,9,.95)"],
      [0.93, "rgba(3,3,9,.95)"],
      [1, "rgba(3,3,9,0)"],
    );
  g.fillStyle = dark;
  g.fillRect(0, -edge * 1.06, w, edge * 2.12);
});
/** 星球的条纹，从北到南。 */
const TONES = [
  "#6b4a34",
  "#a5744a",
  "#c99a62",
  "#e8c58d",
  "#f6dfae",
  "#dcae72",
  "#f8e8c2",
  "#e2b679",
  "#b98352",
  "#edcf98",
  "#f9ecca",
  "#d3a067",
  "#f1d6a2",
  "#c08f5c",
  "#e6c18a",
  "#a97b50",
  "#cfa876",
  "#8a6a50",
  "#6f6358",
];
/** 球面上的风暴：[纬度, 经度, 多长, 多厚, 亮的还是暗的]。 */
const STORMS = (() => {
  const rnd = random(17);
  return Array.from({ length: 64 }, () => [
    -1.05 + rnd() * 2.1,
    rnd() * TAU,
    0.05 + rnd() * 0.2,
    0.008 + rnd() * 0.014,
    rnd() < 0.5,
  ]);
})();
/** 飞过去的星：[方向 x, 方向 y, 多远, 多粗, 多亮, 多近, 偏什么颜色]。 */
const STARS = (() => {
  const rnd = random(77);
  return Array.from({ length: 150 }, () => {
    const a = rnd() * TAU,
      d = 90 + 1150 * Math.sqrt(rnd()),
      deep = rnd() ** 3;
    return [Math.cos(a), Math.sin(a), d, 1 + 3.2 * deep, 0.3 + rnd() * 0.7, deep, rnd()];
  });
})();
/** 环上的碎冰：[离球心多远, 起始的角, 多大, 多亮]。 */
const ICE = (() => {
  const rnd = random(63);
  return Array.from({ length: 260 }, () => [
    1.52 + rnd() * 0.8,
    rnd() * TAU,
    0.7 + rnd() ** 3 * 2.6,
    rnd(),
  ]);
})();
/** 天要转，左右和上下各多画这么多。 */
const WIDE = [170, 110];
/** 天：几缕星云，压得很暗，再撒两千多颗小星。 */
const SKY = sheet(1080 + WIDE[0] * 2, 1920 + WIDE[1] * 2, (g, w, h) => {
  g.fillStyle = linear(g, 0, 0, w, h, [0, "#070a1c"], [0.5, "#04050d"], [1, "#050816"]);
  g.fillRect(0, 0, w, h);
  const rnd = random(9);
  g.save();
  g.globalCompositeOperation = "lighter";
  g.translate(540 + WIDE[0], 860 + WIDE[1]);
  g.rotate(-0.62);
  for (let k = 0; k < 460; k++) {
    const u = rnd() * 2 - 1,
      x = u * 1320,
      arm = 190 * Math.sin(u * 2.6) + 60 * Math.sin(u * 9),
      y = arm + (rnd() + rnd() + rnd() - 1.5) * 330,
      q = 40 + rnd() ** 2 * 210,
      tone =
        rnd() < 0.5
          ? "44,62,150"
          : rnd() < 0.55
            ? "104,48,120"
            : rnd() < 0.6
              ? "150,84,70"
              : "30,104,130";
    g.fillStyle = radial(g, x, y, 0, q, [0, `rgba(${tone},.11)`], [1, `rgba(${tone},0)`]);
    g.fillRect(x - q, y - q, q * 2, q * 2);
  }
  g.restore();
  for (let k = 0; k < 2500; k++) {
    const a = 0.12 + rnd() ** 3 * 0.8;
    g.fillStyle = `rgba(226,232,255,${a})`;
    const q = 0.8 + rnd() ** 6 * 2.4;
    g.fillRect(rnd() * w, rnd() * h, q, q);
  }
  grain(g, w, h, 0.35);
});

/** 环的一半：near 是星球前面那半，不然是后面那半。 */
function ring(ctx, s, near) {
  const { cx, cy, r, spin, tilt, flat } = s,
    big = (r / UNIT) * RING * RING_SIZE;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);
  ctx.beginPath();
  ctx.rect(-1500, near ? 0 : -1500, 3000, 1500);
  ctx.clip();
  ctx.save();
  ctx.scale(1, flat);
  ctx.drawImage(RINGS(), -big / 2, -big / 2, big, big);
  ctx.restore();
  for (const [q, a, w, k] of ICE) {
    const A = a + (spin * 6) / q ** 1.5,
      y = Math.sin(A);
    if (
      y > 0 !== near ||
      (!near && Math.cos(A) > 0 && q * -y < 2.3 && Math.abs(q * Math.sin(A + 0.72)) < 1)
    )
      continue;
    disc(
      ctx,
      q * r * RING_SIZE * Math.cos(A),
      q * r * RING_SIZE * y * flat,
      w * (1.3 + 0.35 * y),
      `rgba(255,246,226,${0.25 + 0.75 * k})`,
    );
  }
  ctx.restore();
}
/** 星球的贴图按多大的半径画。 */
const BALL = 270;
/** 纬度 f 那一圈的 [半径, 上下位置]。 */
const lat = (r, f) => [r * Math.cos(f), -r * Math.sin(f) * HIGH];
/** 球面的条纹。 */
const STRIPES = sheet(BALL * 2, BALL * 2, (g) => {
  const r = BALL;
  g.translate(r, r);
  disc(g, 0, 0, r, TONES[0]);
  g.clip();
  const n = TONES.length * 4;
  for (let i = 0; i < n; i++) {
    // 每条再分四细条，深浅错开一点
    const [w, y] = lat(r, -1.25 + (i / n) * 2.7);
    g.beginPath();
    g.ellipse(0, y, w * 1.02, w * FLAT, 0, 0, Math.PI);
    g.lineTo(-r * 1.1, -r * 1.2);
    g.lineTo(r * 1.1, -r * 1.2);
    g.closePath();
    g.fillStyle = TONES[i >> 2];
    g.fill();
    if (i % 4) {
      g.fillStyle = i % 4 === 2 ? "rgba(255,240,210,.16)" : "rgba(96,50,24,.12)";
      g.fill();
    }
  }
});
/** 环投在球面上的影子，跟着环一起斜。 */
const RINGSHADE = sheet(BALL * 2, BALL * 2, (g) => {
  const r = BALL;
  g.translate(r, r);
  disc(g, 0, 0, r);
  g.clip();
  for (const [q, d, a] of [
    [1.42, 0.05, 0.3],
    [1.72, 0.17, 0.62],
    [2.12, 0.08, 0.4],
  ]) {
    g.beginPath();
    g.ellipse(0, -r * 0.3, q * r * 0.93, q * r * 0.43, 0, 0, Math.PI);
    g.lineWidth = d * r;
    g.strokeStyle = `rgba(20,8,6,${a})`;
    g.stroke();
  }
});
/** 球面的明暗。灯钉在左上，不跟着斜。 */
const SHADOW = sheet(BALL * 2 + 4, BALL * 2 + 4, (g, w) => {
  const r = BALL;
  g.translate(w / 2, w / 2);
  disc(
    g,
    0,
    0,
    r + 0.8,
    radial(
      g,
      -r * 0.46,
      -r * 0.5,
      r * 0.1,
      r * 1.62,
      [0, "rgba(255,240,206,.3)"],
      [0.3, "rgba(120,60,30,.02)"],
      [0.58, "rgba(14,6,14,.5)"],
      [0.82, "rgba(4,3,10,.93)"],
      [1, "rgba(3,3,9,.99)"],
    ),
  );
  g.save();
  disc(g, 0, 0, r);
  g.clip();
  g.lineWidth = r * 0.05;
  g.strokeStyle = linear(
    g,
    -r * 0.75,
    -r * 0.75,
    r * 0.1,
    r * 0.1,
    [0, "rgba(255,232,190,.85)"],
    [1, "rgba(255,220,170,0)"],
  );
  disc(g, 0, 0, r - 2);
  g.stroke();
  g.restore();
});
/** 星球：条纹、转着的风暴、环的影子、明暗。 */
function planet(ctx, s) {
  const { cx, cy, r, spin, tilt } = s,
    full = (r * (BALL + 2)) / BALL;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);
  ctx.drawImage(STRIPES(), -r, -r, r * 2, r * 2);
  ctx.save();
  disc(ctx, 0, 0, r - 0.5);
  ctx.clip();
  for (const [f, a, len, thin, light] of STORMS) {
    const A = a - spin * 3,
      z = Math.cos(A);
    if (z < 0.05) continue; // 和环同一个方向：近的一面往左走
    const [w, y] = lat(r, f);
    ctx.beginPath();
    ctx.ellipse(
      w * Math.sin(A),
      y + w * z * FLAT,
      len * 1.9 * r * z,
      thin * 1.9 * r,
      -Math.sin(A) * FLAT * 0.9,
      0,
      TAU,
    );
    ctx.fillStyle = light ? "rgba(255,248,226,.42)" : "rgba(116,58,28,.55)";
    ctx.fill();
  }
  // 大红斑一样的一个漩涡，看得出它在转
  {
    const A = 1.1 - (s.t - s.from + 0.16) * 5.2,
      z = Math.cos(A),
      [w, y] = lat(r, 0.3);
    if (z > 0) {
      const X = w * Math.sin(A),
        Y = y + w * z * FLAT;
      for (const [q, c] of [
        [0.24, "rgba(248,224,180,.55)"],
        [0.18, "#b8683a"],
        [0.15, "#cc7a48"],
        [0.1, "#b4603a"],
        [0.05, "#97492a"],
      ]) {
        ctx.beginPath();
        ctx.ellipse(X, Y, q * r * z, q * r * 0.55, -Math.sin(A) * 0.25, 0, TAU);
        ctx.fillStyle = c;
        ctx.fill();
      }
    }
  }
  ctx.restore();
  ctx.drawImage(RINGSHADE(), -r, -r, r * 2, r * 2);
  ctx.rotate(-tilt);
  ctx.drawImage(SHADOW(), -full, -full, full * 2, full * 2);
  ctx.restore();
}
/** 两颗卫星沿着环的平面绕：[离得多远, 起始的角, 多大, 一秒转多少]。大的那颗从镜头前面横穿过去，影子落在星球上。 */
const MOONS = [
  [2.62, 0.3, 0.135, 5.9],
  [2.3, 3.9, 0.06, 3.4],
];
/** 卫星，ahead 是正转到星球前面的那几颗。 */
function moon(ctx, s, ahead) {
  const { cx, cy, r, tilt, flat } = s,
    dt = s.t - s.from + 0.16,
    cos = Math.cos(tilt),
    sin = Math.sin(tilt);
  for (const [q, a, size, speed] of MOONS) {
    const A = a + dt * speed,
      near = Math.sin(A);
    if (near > 0 !== ahead) continue;
    const x0 = q * r * Math.cos(A),
      y0 = q * r * near * flat,
      x = cx + x0 * cos - y0 * sin,
      y = cy + x0 * sin + y0 * cos,
      w = size * r * (1 + 0.32 * near);
    if (ahead) {
      const X = x + r * 0.2,
        Y = y + r * 0.22;
      ctx.save();
      disc(ctx, cx, cy, r);
      ctx.clip();
      disc(
        ctx,
        X,
        Y,
        w * 1.25,
        radial(ctx, X, Y, w * 0.55, w * 1.25, [0, "rgba(14,5,8,.7)"], [1, "rgba(14,5,8,0)"]),
      );
      ctx.restore();
    }
    disc(
      ctx,
      x,
      y,
      w,
      radial(
        ctx,
        x - w * 0.5,
        y - w * 0.5,
        0,
        w * 1.7,
        [0, "#fffdf4"],
        [0.35, "#c4c0cc"],
        [0.62, "#5c596c"],
        [0.85, "#1a1a28"],
        [1, "#07070f"],
      ),
    );
  }
}
/** 冰原上的坑：[在哪个方向, 离边多远, 多大]。 */
const CRATERS = (() => {
  const rnd = random(28);
  return Array.from({ length: 34 }, () => [
    -1.95 + rnd() * 0.85,
    0.012 + rnd() ** 2 * 0.24,
    10 + rnd() ** 2 * 62,
  ]);
})();

/** 冰原的贴图多宽：比画面宽，要横着掠过去。 */
const SPAN = 1640;
/** 脚下的冰原，只露一条弧。 */
const GROUND = sheet(SPAN, 520, (g, W) => {
  const mx = W / 2 + 120,
    my = 3010 - 1480,
    mr = 1390;
  g.save();
  g.globalCompositeOperation = "lighter";
  disc(
    g,
    mx,
    my,
    mr + 70,
    radial(g, mx, my, mr - 4, mr + 70, [0, "rgba(120,170,255,.34)"], [1, "rgba(80,120,255,0)"]),
  );
  g.restore();
  disc(
    g,
    mx,
    my,
    mr,
    radial(
      g,
      mx - 560,
      my - mr * 0.94,
      0,
      1250,
      [0, "#dfe9ff"],
      [0.12, "#8fa6d6"],
      [0.4, "#2e3b63"],
      [0.8, "#0b1022"],
      [1, "#060814"],
    ),
  );
  g.save();
  g.clip();
  for (const [a, deep, q] of CRATERS) {
    const [x, y] = polar(mx, my, mr * (1 - deep), a),
      flat = 0.2 + deep * 1.6;
    g.beginPath();
    g.ellipse(x, y, q, q * flat, a + Math.PI / 2, 0, TAU);
    g.fillStyle = "rgba(4,6,18,.5)";
    g.fill();
    g.beginPath();
    g.ellipse(
      x + q * 0.1,
      y + q * flat * 0.18,
      q * 0.94,
      q * flat * 0.9,
      a + Math.PI / 2,
      0,
      Math.PI * 0.95,
    );
    g.lineWidth = 2.5;
    g.strokeStyle = "rgba(200,216,255,.4)";
    g.stroke();
  }
  g.restore();
  g.lineWidth = 4;
  g.strokeStyle = linear(
    g,
    0,
    0,
    W,
    0,
    [0, "rgba(236,243,255,1)"],
    [0.5, "rgba(190,210,255,.8)"],
    [1, "rgba(120,150,230,.12)"],
  );
  disc(g, mx, my, mr - 1);
  g.stroke();
});

/** 演到了哪里（p）和镜头绕了多少（swing）。只露六格，所以一进来就在动作的正中间，卫星和流星都已经在画面里。 */
function orbiting(s) {
  const p = 0.45 + 0.55 * s.p;
  return { p, swing: lerp(p, ease.outQuad(p), 0.45) };
}
/** 天、往外飞的星、远处的太阳、流星。 */
function back(ctx, s) {
  const { t, from, cx, cy } = s,
    { p, swing } = orbiting(s),
    turn = 0.2 * swing;
  const around = (paint) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(turn);
    paint();
    ctx.restore();
  }; // 天绕着圆心转
  around(() => {
    const k = 1 + p * 0.08;
    ctx.scale(k, k);
    ctx.drawImage(SKY(), -cx - WIDE[0], -cy - WIDE[1]);
  });
  around(() => {
    // 星星往外飞：进来那一下最快，近的比远的快，拖着尾巴
    const rush = 1 - Math.exp(-4 * p),
      speed = 0.7 + 1.3 * Math.exp(-4 * p);
    ctx.lineCap = "round";
    for (const [x, y, d, w, a, deep, tone] of STARS) {
      const far = d * (0.9 + rush * (0.06 + deep * 0.5) + p * (0.06 + deep * 0.5)),
        tail = d * speed * (0.012 + deep * 0.16);
      ctx.strokeStyle =
        tone < 0.2
          ? `rgba(255,214,170,${a})`
          : tone < 0.45
            ? `rgba(170,200,255,${a})`
            : `rgba(255,255,255,${a})`;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x * (far - tail), y * (far - tail));
      ctx.lineTo(x * far, y * far);
      ctx.stroke();
    }
    // 远处的太阳：只给个方向，不抢土星
    ctx.globalCompositeOperation = "lighter";
    const X = -372,
      Y = -398;
    disc(
      ctx,
      X,
      Y,
      560,
      radial(
        ctx,
        X,
        Y,
        0,
        560,
        [0, "rgba(255,226,176,.4)"],
        [0.05, "rgba(255,196,130,.2)"],
        [0.3, "rgba(160,110,110,.09)"],
        [1, "rgba(60,60,140,0)"],
      ),
    );
    for (const [w, h] of [
      [190, 2.4],
      [2.4, 140],
    ]) {
      // 星芒：中间粗，两头尖
      ctx.fillStyle = radial(
        ctx,
        X,
        Y,
        0,
        Math.max(w, h),
        [0, "rgba(255,246,230,.3)"],
        [0.4, "rgba(255,222,176,.14)"],
        [1, "rgba(255,210,160,0)"],
      );
      ctx.beginPath();
      ctx.moveTo(X - w, Y);
      ctx.lineTo(X, Y - h);
      ctx.lineTo(X + w, Y);
      ctx.lineTo(X, Y + h);
      ctx.fill();
    }
    disc(
      ctx,
      X,
      Y,
      18,
      radial(
        ctx,
        X,
        Y,
        0,
        18,
        [0, "rgba(255,252,244,.9)"],
        [0.3, "rgba(255,240,216,.6)"],
        [1, "rgba(255,226,180,0)"],
      ),
    );
  });
  // 一颗流星从右上划到土星背后去
  const fly = clamp((t - from + 0.09) / 0.26);
  if (fly > 0 && fly < 1) {
    const x = lerp(1150, 210, fly),
      y = lerp(330, 640, fly),
      long = 430 * Math.sin(Math.PI * fly) ** 0.7 + 30,
      [ux, uy] = [0.95, -0.313],
      shine = Math.sin(Math.PI * fly) ** 0.5;
    ctx.lineCap = "round";
    ctx.strokeStyle = linear(
      ctx,
      x,
      y,
      x + ux * long,
      y + uy * long,
      [0, `rgba(255,250,236,${shine})`],
      [0.2, `rgba(200,220,255,${0.6 * shine})`],
      [1, "rgba(160,190,255,0)"],
    );
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + ux * long, y + uy * long);
    ctx.stroke();
    disc(
      ctx,
      x,
      y,
      30,
      radial(
        ctx,
        x,
        y,
        0,
        30,
        [0, `rgba(255,255,255,${shine})`],
        [0.3, `rgba(220,232,255,${0.5 * shine})`],
        [1, "rgba(180,205,255,0)"],
      ),
    );
  }
}
/** 星球、环和卫星，从后往前。镜头从上往下绕：环越来越平，一直到切走都没停。 */
function ball(ctx, scene) {
  const { swing } = orbiting(scene);
  const s = { ...scene, tilt: lerp(-0.6, -0.2, swing), flat: lerp(0.38, 0.235, swing) };
  moon(ctx, s, false);
  ring(ctx, s, false);
  planet(ctx, s);
  ring(ctx, s, true);
  moon(ctx, s, true);
}
/** 脚下的冰原。 */
function front(ctx, s) {
  const { cx, cy, zoom } = s,
    { p, swing } = orbiting(s);
  // 从画面外升上来，横着掠过去，越来越近。top 是地平线最高处在画面上的位置
  const top = lerp(1900, 1560, ease.outExpo(Math.min(1, p * 1.25 + 0.12))) - 60 * p,
    near = (1.12 + p * 0.22) / zoom;
  ctx.save();
  ctx.translate(cx - lerp(-110, 130, p) / zoom, cy + (top - cy) / zoom);
  ctx.rotate(0.05 * swing);
  ctx.scale(near, near);
  ctx.drawImage(GROUND(), -SPAN / 2, -140);
  ctx.restore();
}
export default { back, ball, front };
