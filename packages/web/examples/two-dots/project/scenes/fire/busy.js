// AI 忙起来的那一秒半（2.45–3.95）：绕着“人”飞、拿尺子量、描一遍轮廓、敲两下、越转越快；4.0 一下子全收掉，“人”一点没变。
// 绿点自己和它照在“人”身上的光在 world/dark.js 里；这里是它拖的光、尺子、描的线、火花。
import { clamp, ease, lerp, seg, smooth } from "../../code/motion.js";
import { paintRen, STAND } from "../../code/ren.js";
import { T } from "./times.js";

/** 一段一段的时刻：量、描、敲两下、猛转、收。 */
export const BUSY = {
  out: 2.4,
  measure: [2.5, 2.86],
  trace: [2.86, 3.34],
  knocks: [3.4, 3.6],
  spin: [3.62, 3.96],
  stop: T.made,
};
const GREEN = "200,233,140";
const hash = (n) => (((Math.sin(n * 127.1) * 43758.5453) % 1) + 1) % 1;

/** “人”站直时外面那一圈，从右脚底出发，绕过头顶，到左脚底；再从里面回来。每个点是字高的倍数。开场时描一次。 */
const OUTLINE = (() => {
  const N = 220,
    canvas = Object.assign(document.createElement("canvas"), { width: N, height: N }),
    ctx = canvas.getContext("2d", { willReadFrequently: true });
  paintRen(ctx, { x: N / 2, y: N - 14, h: N - 28, pose: STAND, fill: "#fff", eye: "" });
  const data = ctx.getImageData(0, 0, N, N).data,
    on = (x, y) => x >= 0 && y >= 0 && x < N && y < N && data[(y * N + x) * 4 + 3] > 127;
  let start;
  for (let y = N - 1; y > 0 && !start; y--)
    for (let x = N - 1; x > 0 && !start; x--) if (on(x, y)) start = [x, y];
  // 贴着边走一圈（摩尔邻域）
  const way = [
      [1, 0],
      [1, 1],
      [0, 1],
      [-1, 1],
      [-1, 0],
      [-1, -1],
      [0, -1],
      [1, -1],
    ],
    out = [];
  let [x, y] = start,
    from = 0;
  for (let i = 0; i < 4000; i++) {
    out.push([x, y]);
    let next;
    for (let k = 0; k < 8 && !next; k++) {
      const d = (from + 8 - k) % 8;
      if (on(x + way[d][0], y + way[d][1])) next = d;
    }
    if (next === undefined) break;
    [x, y] = [x + way[next][0], y + way[next][1]];
    from = (next + 2) % 8;
    if (x === start[0] && y === start[1] && i > 3) break;
  }
  const n = out.length,
    even = out.map((point, i) =>
      [0, 1].map(
        (c) =>
          Array.from({ length: 7 }, (_, k) => out[(i + k - 3 + n) % n][c]).reduce((a, b) => a + b) /
          7,
      ),
    );
  return even
    .filter((_, i) => i % 3 === 0)
    .map(([px, py]) => [(px - N / 2) / (N - 28), (N - 14 - py) / (N - 28)]);
})();
const outline = (k) => {
  const at = clamp(k) * (OUTLINE.length - 1),
    i = Math.min(OUTLINE.length - 2, Math.floor(at));
  return OUTLINE[i].map((v, c) => lerp(v, OUTLINE[i + 1][c], at - i));
};

/** 绿点在哪：x、y、z 是字高的倍数，z 正的是在身后。 */
export function fly(t) {
  const orbit = (a, wide, y) => [Math.cos(a) * wide, y, Math.sin(a) * wide];
  const [m0, m1] = BUSY.measure,
    [r0, r1] = BUSY.trace,
    [s0, s1] = BUSY.spin,
    [k0, k1] = BUSY.knocks;
  const traced = (k) => [...outline(k).map((v, c) => (c ? v : v * 1.04)), -0.2];
  // 量：从脚边绕着往上，一圈半
  const measure = (p) => orbit(-0.6 + p * Math.PI * 3, 0.52, 0.06 + 0.98 * p);
  // 敲：先举高，落在头顶；再绕到右边，落在肩上
  const tops = [
      [0.02, 0.97, -0.3],
      [0.2, 0.62, -0.3],
    ],
    knock = () => {
      if (t < k0)
        return mix3(
          traced(1),
          [0.24, 1.2, -0.3],
          ease.outCubic(seg(t, r1, k0 - 0.02)),
          tops[0],
          ease.inCubic(seg(t, k0 - 0.04, k0)),
        );
      return mix3(
        tops[0],
        [0.56, 0.86, -0.3],
        ease.outCubic(seg(t, k0, k1 - 0.06)),
        tops[1],
        ease.inCubic(seg(t, k1 - 0.06, k1)),
      );
    };
  // 猛转：四圈半，越转越快，从肩膀转到脚边，再一路卷上来，最后停在头的右上
  const spin = (p) =>
    orbit(
      -0.35 + p ** 1.6 * Math.PI * 9,
      lerp(0.36, 0.6, Math.sin(p * Math.PI)),
      0.62 - 0.46 * Math.sin(p * Math.PI * 1.5) + 0.2 * p,
    );
  if (t < m0) return mix3([0.4, -0.18, -0.6], measure(0), ease.outCubic(seg(t, BUSY.out, m0)));
  if (t < r0) return measure(ease.inOutQuad(seg(t, m0, m1)));
  if (t < r1)
    return mix3(
      measure(1),
      traced(ease.inOutQuad(seg(t, r0, r1))),
      ease.outCubic(seg(t, r0, r0 + 0.08)),
    );
  if (t < k1) return knock();
  if (t < s1) return mix3(tops[1], spin(seg(t, s0, s1)), ease.outCubic(seg(t, k1, k1 + 0.1)));
  return mix3(spin(1), [0.42, 0.86, -0.3], ease.outCubic(seg(t, s1, s1 + 0.08)));
}
const mix3 = (a, b, p, c, q = 0) => a.map((v, i) => lerp(lerp(v, b[i], p), c ? c[i] : 0, q));

export function createBusy() {
  const density = globalThis.aq?.view?.pixelRatio ?? 1,
    el = Object.assign(document.createElement("canvas"), {
      width: 1080 * density,
      height: 1920 * density,
    }),
    ctx = el.getContext("2d");
  el.style.cssText = "position:absolute;left:0;top:0;width:1080px;height:1920px";
  /** 一条发光的线：外面一圈虚的，当中一根亮的。 */
  const glow = (alpha, wide, draw) => {
    if (alpha < 0.004) return;
    for (const [w, a, color] of [
      [7, 0.1, GREEN],
      [3, 0.22, GREEN],
      [1, 1, "236,252,205"],
    ]) {
      ctx.lineWidth = wide * w;
      ctx.strokeStyle = `rgba(${color},${(a * alpha).toFixed(3)})`;
      ctx.beginPath();
      draw();
      ctx.stroke();
    }
  };
  return {
    el,
    /** at 是“人”脚下在画面哪里、字多高；pose 是它这一刻的姿势。 */
    draw(t, at, pose) {
      const on = t > BUSY.out && t < BUSY.stop + 0.12;
      el.style.display = on ? "" : "none";
      if (!on) return;
      ctx.setTransform(density, 0, 0, density, 0, 0);
      ctx.clearRect(0, 0, 1080, 1920);
      ctx.lineCap = ctx.lineJoin = "round";
      ctx.globalCompositeOperation = "lighter";
      const X = (x) => at.x + x * at.h,
        Y = (y) => at.y - y * at.h,
        shut = 1 - smooth(seg(t, BUSY.stop - 0.02, BUSY.stop + 0.06)); // 光一收
      /* 拖的光：它刚才走过的地方。转得越快拖得越长 */
      const wild = seg(t, ...BUSY.spin),
        long = lerp(0.16, 0.36, wild),
        N = 64 + Math.round(96 * wild),
        path = Array.from({ length: N }, (_, i) => fly(Math.max(BUSY.out, t - (long * i) / N)));
      const trail = (behind) => {
        for (let i = 1; i < N; i++) {
          const a = path[i - 1],
            b = path[i];
          if (a[2] > 0 !== behind) continue;
          const k = (1 - i / N) ** 1.6 * shut;
          glow(
            k * (behind ? 0.6 : 0.95),
            (12 + 9 * wild) * k + 1,
            () => (ctx.moveTo(X(a[0]), Y(a[1])), ctx.lineTo(X(b[0]), Y(b[1]))),
          );
        }
      };
      trail(true);
      // 身后的光被“人”挡住
      ctx.globalCompositeOperation = "destination-out";
      paintRen(ctx, { ...at, pose, fill: "#000", eye: "" });
      ctx.globalCompositeOperation = "lighter";
      trail(false);

      /* 量：一把尺子从脚拉到头，头顶、脚底各一条线，格子一格格亮 */
      {
        const up = ease.inOutQuad(seg(t, ...BUSY.measure)),
          show = clamp((t - BUSY.measure[0]) / 0.05) * (1 - seg(t, 3.1, 3.3)),
          x = X(-0.5);
        if (show > 0) {
          glow(show, 4, () => (ctx.moveTo(x, Y(0)), ctx.lineTo(x, Y(0.99 * up))));
          for (let i = 0; i <= 20; i++)
            if (i / 20 <= up)
              glow(
                show * (i % 5 ? 0.55 : 1),
                3.4,
                () => (
                  ctx.moveTo(x, Y((0.99 * i) / 20)),
                  ctx.lineTo(x + (i % 5 ? 22 : 46), Y((0.99 * i) / 20))
                ),
              );
          glow(
            show * 0.8,
            3,
            () => (
              ctx.moveTo(x, Y(0.99 * up)),
              ctx.lineTo(X(-0.5 + 0.9 * Math.min(1, up * 2)), Y(0.99 * up))
            ),
          );
        }
      }
      /* 描：沿着轮廓走一圈，线留在身上，敲的时候亮两下 */
      {
        const k = ease.inOutQuad(seg(t, ...BUSY.trace)),
          hit = BUSY.knocks.reduce((sum, h) => sum + (t < h ? 0 : Math.exp(-(t - h) * 12)), 0),
          show = seg(t, BUSY.trace[0], BUSY.trace[0] + 0.04) * shut * (0.75 + 0.5 * hit);
        glow(Math.min(1, show), 5, () => {
          for (let i = 0; i <= 160 * k; i++) {
            const [x, y] = outline(i / 160);
            ctx.lineTo(X(x), Y(y));
          }
        });
      }
      /* 火花：敲的两下各炸一把，猛转的时候一直甩 */
      const spark = (n, born, [x, y], power) => {
        const u = t - born,
          life = 0.22 + 0.24 * hash(n);
        if (u < 0 || u > life) return;
        const a = hash(n + 0.31) * Math.PI * 2,
          v = power * (0.4 + 0.9 * hash(n + 0.77)),
          far = (s) => [
            X(x) + (Math.cos(a) * v * (1 - Math.exp(-s * 7))) / 7,
            Y(y) - (Math.sin(a) * v * (1 - Math.exp(-s * 7))) / 7 + 900 * s * s,
          ];
        const [ax, ay] = far(u),
          [bx, by] = far(Math.max(0, u - 0.035));
        glow((1 - u / life) * shut, 4.5, () => (ctx.moveTo(ax, ay), ctx.lineTo(bx, by)));
      };
      BUSY.knocks.forEach((h, i) => {
        for (let n = 0; n < 34; n++) spark(n + i * 50, h, i ? [0.2, 0.62] : [0.02, 0.97], 2900);
      });
      const [s0, s1] = BUSY.spin;
      for (let n = 0; n < 90; n++) {
        const born = lerp(s0, s1, Math.sqrt(n / 90));
        if (t >= born && t < born + 0.5) spark(n + 200, born, fly(born), 2400);
      }
    },
  };
}
