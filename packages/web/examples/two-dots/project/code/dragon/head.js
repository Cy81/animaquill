// 龙头。先有一张脸，再让它立起来：宽吻、如意鼻、火焰眉、鼓腮、一层层外翻的鬃。
// 头的坐标：+z 是脸朝的方向，y 朝上，x 是正对着看时画面的右边。头长约 1：鼻尖 z≈0.6，后脑 z≈-0.4。
// 骨头（kind.x）：0 不动，1/2 左右眉，3/4 左右耳。下巴不是骨头，是每个点跟着转多少（misc.x）。
import {
  Clay,
  add,
  ball,
  box,
  clamp,
  cross,
  curve,
  hash,
  join,
  lerp,
  mix3,
  reach,
  rgb,
  smooth,
  stick,
  unit,
} from "./clay.js";

export const TINT = {
  deep: rgb("#0b3b36"),
  teal: rgb("#127562"),
  jade: rgb("#1fae82"),
  mint: rgb("#62dba6"),
  neon: rgb("#c8e98c"),
  gold: rgb("#e9b949"),
  amber: rgb("#e2862c"),
  ivory: rgb("#fff0cf"),
  coral: rgb("#f0533f"),
  wine: rgb("#7c1424"),
  night: rgb("#2a0610"),
  tooth: rgb("#fffdf4"),
};
const C = TINT;

/** 眼睛：在头里的位置、半径、朝哪边（正对前方往外撇一点）。 */
export const EYE = { at: [0.185, 0.262, 0.16], r: 0.15, out: 0.32, up: 0.04 };
/** 头和脖子接上的地方。 */
export const NECK = [0, 0.02, -0.3];

const mirror = (p) => [Math.abs(p[0]), p[1], p[2]];
/** 嘴缝有多高：中间低，往嘴角翘起来，是笑着的。 */
const seam = (x, z) =>
  -0.092 +
  0.13 * clamp((0.42 - z) / 0.5) ** 2 +
  (0.075 * clamp(Math.abs(x) / 0.3) ** 2 - 0.016 * Math.exp(-((x / 0.05) ** 2))) *
    smooth(-0.1, 0.35, z);

const skull = (q) => {
  const p = mirror(q);
  let d = ball(p, [0, 0.12, -0.13], [0.28, 0.25, 0.28]);
  d = join(d, ball(p, [0, 0.27, -0.03], [0.15, 0.15, 0.17]), 0.1);
  d = join(d, ball(p, [0.17, 0.22, 0.03], [0.15, 0.15, 0.15]), 0.06);
  d = join(d, box(p, [0, -0.0, 0.26], [0.2, 0.095, 0.24], 0.08), 0.09);
  d = join(d, ball(p, [0.135, -0.012, 0.4], [0.165, 0.1, 0.15]), 0.05);
  d = join(d, stick(p, [0, 0.17, 0.06], [0, 0.1, 0.42], 0.075, 0.08), 0.06);
  return d;
};
const upper = (p) => -join(-skull(p), p[1] - seam(p[0], p[2]) + 0.0, 0.03);
const chin = (q) => {
  const p = mirror(q);
  let d = box(p, [0, -0.135, 0.17], [0.175, 0.06, 0.25], 0.055);
  d = join(d, ball(p, [0, -0.145, 0.34], [0.175, 0.075, 0.125]), 0.05);
  d = join(d, ball(p, [0.12, -0.1, -0.08], [0.13, 0.11, 0.14]), 0.08);
  return d;
};
const lower = (p) => -join(-chin(p), seam(p[0], p[2]) - 0.012 - p[1], 0.02);
/** 绕着吻走半圈：th 是角度（0 正前方，正的往画面右边），还你那一点和朝外的方向。 */
function around(sdf, th, y, back = 0.12) {
  const from = [0, y, back],
    dir = [Math.sin(th), 0, Math.cos(th)];
  return { p: add(from, dir, reach(sdf, from, dir)), dir };
}

export function buildHead() {
  const clay = new Clay();

  /* ---- 上半个头 ---- */
  // 沿 z 一圈圈量表面，前后两头收密一点
  const sweep = (sdf, [z0, z1], cy, nu, nv, paint, more) =>
    clay.grid(
      nu,
      nv,
      (u, v) => {
        const k = 0.5 - 0.5 * Math.cos(u * Math.PI),
          z = lerp(z0, z1, lerp(u, k, 0.75)),
          a = v * Math.PI * 2,
          from = [0, cy(z), z],
          d = [Math.sin(a), Math.cos(a), 0],
          far = sdf(from) >= 0 ? 0 : reach(sdf, from, d),
          p = add(from, d, far);
        return { p, ...paint(p, d) };
      },
      { loop: true, ...more },
    );
  sweep(
    upper,
    [-0.405, 0.3 + reach(upper, [0, 0.03, 0.3], [0, 0, 1]) - 0.0004],
    (z) => lerp(0.12, 0.03, smooth(-0.1, 0.3, z)),
    72,
    88,
    (p, d) => {
      const x = Math.abs(p[0]),
        inMouth = p[1] < seam(x, p[2]) + 0.008 && d[1] < -0.25 && p[2] > -0.1; // 上颚：颜色在着色器里按嘴缝切（kind.w 是 2 的认得出来），边才利
      // 眼眶一圈深，鼻梁和吻是亮的
      const e = Math.hypot(x - EYE.at[0], p[1] - EYE.at[1], p[2] - EYE.at[2]);
      let c = mix3(C.teal, C.jade, smooth(-0.25, 0.25, p[2]));
      c = mix3(c, C.mint, smooth(0.075, 0.0, x) * smooth(0.02, 0.1, p[1]) * 0.55);
      c = mix3(c, C.deep, smooth(0.215, 0.15, e) * 0.9);
      return {
        c,
        line:
          Math.abs(x - lerp(0.09, 0.055, smooth(0.1, 0.4, p[2]))) +
          (p[1] < 0.07 || p[2] < 0.0 ? 9 : 0),
        ao: inMouth ? lerp(0.45, 0.95, smooth(0, 0.4, p[2])) : 1,
        heat: 2,
      };
    },
  );

  /* ---- 下巴 ---- */
  sweep(
    lower,
    [-0.21, 0.3 + reach(lower, [0, -0.13, 0.3], [0, 0, 1]) - 0.0004],
    (z) => -0.13 + 0.02 * smooth(0.2, -0.2, z),
    60,
    84,
    (p, d) => {
      const x = Math.abs(p[0]),
        top = p[1] > seam(x, p[2]) - 0.03 && d[1] > 0.2;
      if (top)
        return {
          c: mix3(C.wine, C.coral, smooth(0.0, 0.4, p[2])),
          ao: lerp(0.35, 1, smooth(0, 0.35, p[2])),
          heat: 1,
        };
      const rib = Math.abs((((p[2] + 0.04 * (x / 0.18) ** 2 + 5) / 0.075) % 1) - 0.5) * 0.075;
      return {
        c: mix3(C.ivory, C.gold, smooth(-0.13, -0.08, p[1])),
        line: 9,
        ao: p[1] < -0.17 && rib < 0.007 ? 0.6 : 1,
      };
    },
    { jaw: 1 },
  );

  /* ---- 嘴唇：两道，上面那道在嘴角打一个卷 ---- */
  const lipArc = 1.95;
  const lip = (sdf, dy, out, r, jaw, colors) => {
    const at = (u) => {
      const th = (u * 2 - 1) * lipArc;
      let { p } = around(sdf, th, seam(0.2, 0.3) + dy);
      const y = seam(p[0], p[2]) + dy;
      const again = around(sdf, th, y);
      return add(again.p, again.dir, out);
    };
    const pts = Array.from({ length: 41 }, (_, i) => at(i / 40));
    clay.tube({
      path: curve(pts),
      radius: (u) => r * (0.55 + 0.45 * Math.sin(u * Math.PI) ** 0.5),
      colors,
      nu: 80,
      nv: 10,
      face: [0, 1, 0],
      squash: 1.15,
      jaw,
      flip: true,
      gloss: 0.6,
      heat: 0.8,
    });
  };
  lip(skull, 0.02, -0.002, 0.027, 0, [C.gold, C.ivory, C.gold]);
  lip(chin, -0.03, -0.004, 0.02, 1, [C.amber, C.gold, C.amber]);

  /* ---- 喉咙：嘴张开时拉长的一个口袋 ---- */
  clay.blob([0, -0.05, -0.02], (p) => ball(p, [0, -0.05, -0.02], [0.215, 0.085, 0.17]), {
    nu: 16,
    nv: 28,
    paint: (p) => ({
      c: mix3(C.night, C.wine, smooth(0.02, 0.15, p[2]) * 0.8),
      jaw: smooth(0.03, -0.13, p[1]),
      ao: 0.6,
      heat: 3,
    }),
  });
  // 小舌头：吼的时候才看得见
  clay.blob(
    [0, -0.045, 0.15],
    (p) =>
      join(
        ball(p, [0, -0.03, 0.15], [0.016, 0.04, 0.016]),
        ball(p, [0, -0.07, 0.15], [0.026, 0.03, 0.024]),
        0.02,
      ),
    { nu: 18, nv: 18, color: C.coral, gloss: 0.6, heat: 1, jaw: 0.1 },
  );
  /* ---- 舌头 ---- */
  clay.grid(
    26,
    22,
    (u, v) => {
      const a = v * Math.PI * 2,
        w =
          0.105 *
          Math.sqrt(Math.max(0, 1 - (u * 2 - 1) ** 6)) *
          lerp(0.9, 1.08, u) *
          Math.min(1, (1 - u) * 8 + 0.02),
        z = lerp(-0.08, 0.36, u),
        x = Math.sin(a) * w,
        y =
          Math.cos(a) * 0.026 * Math.min(1, (1 - u) * 6 + 0.05) -
          (Math.cos(a) > 0 ? 0.012 * Math.exp(-((x / 0.018) ** 2)) : 0) +
          0.035 * Math.max(0, u - 0.55) ** 1.4 * 4;
      return {
        p: [x, -0.09 + y + 0.02 * Math.sin(u * 3), z],
        c: mix3(C.coral, rgb("#ff8a76"), smooth(0.3, 1, u)),
        ao: lerp(0.4, 1, smooth(0, 0.5, u)),
      };
    },
    { loop: true, flip: false, jaw: 1, gloss: 0.18, heat: 1 },
  );

  /* ---- 牙：沿着嘴唇里侧一圈，两颗大虎牙露在外面 ---- */
  const tooth = (sdf, th, y, size, long, down, jaw, lean = 0, out = -0.018) => {
    const rough = around(sdf, th, y),
      base = around(sdf, th, seam(rough.p[0], rough.p[2]));
    const p = add(base.p, base.dir, out),
      yy = seam(p[0], p[2]) + (down > 0 ? 0.012 : -0.022),
      s = Math.sign(th || 1);
    clay.blade({
      path: [
        [p[0], yy, p[2]],
        [p[0] + s * lean * 0.6, yy - down * long * 0.5, p[2] + base.dir[2] * 0.01],
        [p[0] + s * lean * 0.2, yy - down * long, p[2] - base.dir[2] * 0.004],
      ],
      wide: size,
      thick: size * 0.85,
      face: base.dir,
      colors: [C.ivory, C.tooth, C.tooth],
      root: 0.95,
      belly: 0.2,
      sharp: 1.25,
      nu: 9,
      nv: 10,
      edge: 0,
      flow: 0,
      jaw,
      flip: true,
      gloss: 0.8,
      rootShade: 0.75,
    });
  };
  for (const s of [-1, 1]) {
    for (const [th, k] of [
      [0.07, 0.8],
      [0.2, 0.95],
      [0.35, 1.05],
      [0.92, 1.1],
      [1.12, 1],
      [1.32, 0.85],
    ])
      tooth(skull, s * th, -0.06, 0.029 * k, 0.07 * k, 1, 0);
    tooth(skull, s * 0.55, -0.06, 0.042, 0.145, 1, 0, 0.02, -0.006);
    for (const [th, k] of [
      [0.09, 0.8],
      [0.27, 0.95],
      [0.85, 1],
      [1.1, 0.9],
    ])
      tooth(chin, s * th, -0.09, 0.03 * k, 0.078 * k, -1, 1);
    tooth(chin, s * 0.52, -0.09, 0.042, 0.135, -1, 1, 0.01, -0.02);
  }

  /* ---- 如意鼻 ---- */
  const nose = (q) => {
    const p = mirror(q);
    return join(
      ball(p, [0, 0.112, 0.505], [0.1, 0.082, 0.095]),
      ball(p, [0.112, 0.072, 0.482], [0.084, 0.07, 0.082]),
      0.03,
    );
  };
  clay.blob([0, 0.09, 0.48], nose, {
    nu: 40,
    nv: 48,
    pole: [1, 0, 0],
    gloss: 1,
    heat: 0.7,
    paint: (p) => ({ c: mix3(C.jade, C.mint, smooth(0.05, 0.17, p[1])) }),
  });
  clay.both((s) => {
    // 鼻孔：一片乌黑的圆窝，外面一圈细边。k 是离正中多远，a 绕一圈
    const from = [s * 0.106, 0.066, 0.46],
      on = (k, a, lift) => {
        const d = unit([
          s * 0.14 + Math.cos(a) * 0.4 * k,
          -0.17 + Math.sin(a) * 0.3 * k + 0.05 * k * Math.cos(a) * s,
          1,
        ]);
        return add(from, d, reach(nose, from, d) + lift);
      };
    clay.grid(
      10,
      32,
      (u, v) => ({
        p: on(u, v * Math.PI * 2, 0.003),
        c: mix3(C.night, C.wine, smooth(0.35, 1, u) * 0.5),
      }),
      { loop: true, ao: 0.5, heat: 1.6 },
    );
    clay.tube({
      path: (u) => on(1, u * Math.PI * 2, 0.001),
      radius: (u) => 0.0105 * (0.75 + 0.25 * Math.cos((u - 0.25) * Math.PI * 2)),
      colors: [C.mint],
      nu: 44,
      nv: 8,
      flip: true,
      gloss: 0.6,
    });
    // 须根旁边三颗金点
    for (const [x, y, r] of [
      [0.19, 0.028, 0.0125],
      [0.225, 0.0, 0.0105],
      [0.24, 0.04, 0.0095],
    ]) {
      const f = [0, y, 0.3],
        d = unit([s * x, 0, 0.2]),
        c = add(f, d, reach(skull, f, d));
      clay.blob(c, (p) => ball(p, c, [r, r, r]), {
        nu: 8,
        nv: 12,
        color: C.gold,
        gloss: 0.6,
        heat: 1.2,
      });
    }
  });
  // 鼻翼往后卷的如意云头
  clay.both((s) => {
    const c = [0.235, 0.075, 0.4];
    clay.tube({
      path: (u) => {
        const a = lerp(-2.6, 3.7, u),
          r = lerp(0.075, 0.012, u);
        return [
          s * (c[0] + 0.02 * Math.sin(u * 3) - r * Math.cos(a) * 0.35),
          c[1] + r * Math.sin(a),
          c[2] - r * Math.cos(a),
        ];
      },
      radius: (u) => lerp(0.03, 0.017, u) * Math.min(1, (1 - u) * 6 + 0.3),
      colors: [C.mint, C.neon],
      nu: 40,
      nv: 10,
      face: [1, 0, 0],
      flip: true,
      gloss: 0.5,
    });
  });
  // 鼻梁上三道皱
  [
    [0.36, 0.1, 0.02],
    [0.285, 0.092, 0.018],
    [0.215, 0.08, 0.016],
  ].forEach(([z, , r]) => {
    const pts = Array.from({ length: 13 }, (_, i) => {
      const a = ((i / 12) * 2 - 1) * 1.05,
        from = [0, 0.03, z - 0.05 * Math.abs(a) ** 1.5],
        d = [Math.sin(a), Math.cos(a), 0];
      return add(from, d, reach(skull, from, d) + 0.002);
    });
    clay.tube({
      path: curve(pts),
      radius: (u) => r * Math.sin(Math.PI * clamp(u, 0.03, 0.97)) ** 0.6,
      colors: [C.jade, C.mint, C.jade],
      nu: 26,
      nv: 8,
      face: [0, 0, 1],
      flip: true,
      gloss: 0.4,
    });
  });

  /* ---- 鼓腮，上面一个漩涡 ---- */
  clay.both((s) => {
    const c = [s * 0.292, 0.02, 0.09],
      out = unit([s * 0.8, -0.12, 0.6]);
    clay.blob(c, (p) => ball(p, c, [0.128, 0.122, 0.13]), {
      nu: 30,
      nv: 40,
      pole: out,
      gloss: 0.3,
      paint: (p, d) => ({
        c: mix3(
          C.coral,
          C.jade,
          smooth(0.35, 0.9, Math.acos(clamp(d[0] * out[0] + d[1] * out[1] + d[2] * out[2], -1, 1))),
        ),
      }),
    });
    // 漩涡：一根细线从外往里盘，浮在腮上
    const up = unit(add([0, 1, 0], out, -out[1])),
      side = unit(cross(up, out));
    clay.tube({
      path: (u) => {
        const a = lerp(-2.2, 9.6, u),
          r = lerp(1.05, 0.1, u ** 0.85),
          d = unit(
            add(
              add(
                [out[0] * Math.cos(r), out[1] * Math.cos(r), out[2] * Math.cos(r)],
                side,
                Math.sin(r) * Math.cos(a) * s,
              ),
              up,
              Math.sin(r) * Math.sin(a),
            ),
          );
        return add(c, d, reach((p) => ball(p, c, [0.128, 0.122, 0.13]), c, d) + 0.001);
      },
      radius: (u) => 0.0085 * Math.sin(Math.PI * clamp(u * 0.9 + 0.08)) ** 0.5,
      colors: [C.neon, C.gold, C.ivory],
      nu: 90,
      nv: 6,
      face: out,
      flip: true,
      heat: 1.3,
    });
  });

  /* ---- 额头：一朵金如意托着一颗珠子 ---- */
  clay.blob([0, 0.4, 0.09], (p) => ball(p, [0, 0.4, 0.09], [0.047, 0.056, 0.047]), {
    nu: 18,
    nv: 24,
    color: C.coral,
    gloss: 1,
    heat: 1.4,
  });
  for (const s of [-1, 1])
    clay.tube({
      path: (u) => {
        const a = lerp(-1.9, 3.2, u),
          r = lerp(0.075, 0.014, u);
        return [
          s * (0.066 + r * Math.sin(a) * -0.62 + 0.012),
          0.36 + r * Math.cos(a) * 0.95 - 0.02 + u * 0.03,
          0.135 - 0.03 * u - 0.25 * (r * Math.cos(a)),
        ];
      },
      radius: (u) => lerp(0.022, 0.013, u),
      colors: [C.gold, C.ivory],
      nu: 36,
      nv: 9,
      flip: true,
      gloss: 0.7,
      heat: 1,
    });

  /* ---- 火焰眉 ---- */
  clay.both((s, k) => {
    const tufts = [
      // 根、中、尖，宽
      [[0.075, 0.325, 0.255], [0.13, 0.42, 0.255], [0.15, 0.51, 0.15], [0.115, 0.61, 0.02], 0.052],
      [[0.12, 0.345, 0.27], [0.22, 0.435, 0.25], [0.29, 0.54, 0.12], [0.27, 0.68, -0.05], 0.062],
      [[0.19, 0.355, 0.255], [0.31, 0.42, 0.21], [0.41, 0.51, 0.06], [0.42, 0.65, -0.12], 0.06],
      [[0.25, 0.335, 0.225], [0.37, 0.365, 0.16], [0.485, 0.43, 0.05], [0.54, 0.555, -0.06], 0.052],
    ];
    tufts.forEach(([a, b, c, d, w], i) =>
      clay.blade({
        path: [a, b, c, d].map(([x, y, z], n) => [
          s * x,
          y + 0.035 + (n ? 0 : 0.03),
          z + 0.004 * i - (n ? 0 : 0.03),
        ]),
        wide: w,
        thick: 0.034,
        face: [s * 0.25, 0.25, 1],
        colors: [C.amber, C.gold, C.gold, C.neon],
        bone: 1 + k,
        flow: 0.18,
        phase: i * 0.7 + k,
        root: 0.75,
        belly: 0.4,
        nu: 20,
        nv: 14,
        flip: true,
        heat: 1.2,
      }),
    );
    // 眉骨：压在眼睛上沿的一道厚边
    clay.tube({
      path: [
        [0.045, 0.27, 0.285],
        [0.1, 0.345, 0.305],
        [0.19, 0.378, 0.295],
        [0.28, 0.35, 0.235],
        [0.345, 0.27, 0.15],
      ].map(([x, y, z]) => [s * x, y + 0.038, z]),
      radius: (u) => 0.037 * Math.sin(Math.PI * clamp(u * 0.86 + 0.12, 0.02, 0.98)) ** 0.7,
      colors: [C.amber, C.gold, C.gold],
      nu: 30,
      nv: 12,
      flip: true,
      bone: 1 + k,
      heat: 1.2,
      gloss: 0.5,
    });
  });

  /* ---- 角：往后上方，分三叉 ---- */
  clay.both((s) => {
    const horn = (pts, r0, r1, nu = 34) =>
      clay.tube({
        path: pts.map(([x, y, z]) => [s * x, y, z]),
        radius: (u) => lerp(r0, r1, u ** 0.8) * Math.min(1, (1 - u) * 9 + 0.12),
        colors: [C.amber, C.gold, C.ivory, C.ivory],
        nu,
        nv: 14,
        flip: true,
        gloss: 0.5,
        heat: 0.9,
        paint: (u) => ({ ao: u < 0.55 && (u * 13) % 1 < 0.22 ? 0.55 : 1 }),
      });
    horn(
      [
        [0.12, 0.33, -0.12],
        [0.19, 0.5, -0.17],
        [0.29, 0.66, -0.27],
        [0.34, 0.84, -0.4],
        [0.31, 1.02, -0.5],
      ],
      0.056,
      0.02,
      60,
    );
    horn(
      [
        [0.24, 0.585, -0.22],
        [0.225, 0.7, -0.14],
        [0.17, 0.83, -0.1],
      ],
      0.036,
      0.014,
      20,
    );
    horn(
      [
        [0.315, 0.75, -0.33],
        [0.42, 0.83, -0.33],
        [0.5, 0.95, -0.38],
      ],
      0.034,
      0.013,
      20,
    );
    // 角根的一圈绒
    clay.blob(
      [s * 0.125, 0.345, -0.125],
      (p) => ball(p, [s * 0.125, 0.345, -0.125], [0.08, 0.05, 0.08]),
      { nu: 12, nv: 20, color: C.jade },
    );
  });

  /* ---- 耳朵 ---- */
  clay.both((s, k) => {
    const path = [
      [0.27, 0.2, -0.1],
      [0.42, 0.25, -0.08],
      [0.58, 0.32, -0.12],
      [0.74, 0.33, -0.22],
    ].map(([x, y, z]) => [s * x, y, z]);
    clay.blade({
      path,
      wide: 0.098,
      thick: 0.03,
      face: [0, 0.2, 1],
      colors: [C.teal, C.jade, C.mint],
      bone: 3 + k,
      flow: 0.12,
      phase: 2 + k,
      root: 0.5,
      belly: 0.42,
      flip: true,
      nu: 22,
      nv: 16,
    });
    clay.blade({
      path: path.map(([x, y, z], i) => [lerp(x, s * 0.55, 0.3), y - 0.004, z + 0.03 - i * 0.002]),
      wide: 0.045,
      thick: 0.014,
      face: [0, 0.2, 1],
      colors: [C.jade, C.mint, C.neon],
      bone: 3 + k,
      flow: 0.12,
      phase: 2 + k,
      root: 0.4,
      belly: 0.42,
      edge: 0,
      flip: true,
    });
  });

  /* ---- 鬃：三层，从脸后面往外翻，像太阳也像水草 ---- */
  const ring = (count, r0, long, back, wide, colors, seed, z0) => {
    for (let i = 0; i < count; i++) {
      // 从左下绕过头顶到右下，正下方留给胡子
      const a = lerp(-2.62, 2.62, (i + 0.5) / count) + (hash(seed + i) - 0.5) * 0.08,
        s = Math.sin(a),
        c = Math.cos(a),
        L = long * (0.85 + 0.3 * hash(seed + i * 3.1)) * (1 - 0.2 * smooth(0.7, 1, c)),
        root = [s * r0 * 1.02, 0.09 + c * r0 * 0.92, z0],
        // 尖往上翘
        curl = 0.34 * L * Math.sign(s || 1);
      clay.blade({
        path: [
          root,
          add(root, [s * L * 0.38, c * L * 0.36, -back * 0.18]),
          add(root, [s * L * 0.78, c * L * 0.62 + L * 0.1, -back * 0.55]),
          add(root, [s * L * 0.98 - curl * 0.12, c * L * 0.72 + L * 0.34, -back]),
        ],
        wide: wide * (0.85 + 0.3 * hash(seed + i * 1.7)),
        thick: 0.03,
        face: [s * 0.3, c * 0.3 + 0.1, 1],
        colors,
        root: 0.7,
        belly: 0.36,
        flow: 0.55,
        phase: i * 0.8 + seed,
        flip: true,
        heat: 1.1,
        nu: 20,
      });
    }
  };
  ring(15, 0.25, 0.45, 0.32, 0.078, [C.deep, C.teal, C.teal, C.jade], 1, -0.13);
  ring(17, 0.27, 0.66, 0.62, 0.086, [C.deep, C.teal, C.jade, C.neon], 40, -0.2);
  ring(19, 0.27, 0.84, 0.84, 0.09, [C.amber, C.gold, C.neon], 80, -0.27);

  /* ---- 胡子：下巴正中一撮，两边各三缕，跟着下巴走 ---- */
  const beard = [
    [0, 0.37, 0.4, 0.062],
    [0.075, 0.33, 0.35, 0.054],
    [0.135, 0.25, 0.3, 0.05],
    [0.17, 0.15, 0.28, 0.05],
    [0.19, 0.04, 0.26, 0.05],
  ];
  for (const s of [-1, 1])
    for (const [x, z, L, w] of beard) {
      if (x === 0 && s < 0) continue;
      const y = -0.17;
      clay.blade({
        path: [
          [s * x, y, z],
          [s * (x * 1.15), y - L * 0.4, z + 0.03],
          [s * (x * 1.5 + 0.01), y - L * 0.75, z - 0.01],
          [s * (x * 1.7 + 0.06), y - L * 0.98, z - 0.02],
        ],
        wide: w,
        thick: 0.03,
        face: [s * 0.5 * (x > 0.15), 0, 1],
        colors: [C.deep, C.teal, C.jade, C.neon],
        jaw: 1,
        flow: 0.4,
        phase: x * 20 + s,
        root: 0.7,
        belly: 0.35,
        flip: true,
        heat: 1.1,
      });
    }

  /* ---- 两条长须 ---- */
  clay.both((s, k) =>
    clay.tube({
      path: [
        [0.13, 0.05, 0.42],
        [0.31, -0.03, 0.54],
        [0.47, -0.17, 0.47],
        [0.65, -0.17, 0.34],
        [0.78, 0.0, 0.14],
        [0.88, 0.16, -0.14],
        [0.96, 0.12, -0.48],
        [1.04, -0.06, -0.85],
      ].map(([x, y, z]) => [s * x, y, z]),
      radius: (u) => 0.024 * (1 - u) ** 0.7 * Math.min(1, 0.55 + u * 9) + 0.002,
      colors: [C.gold, C.neon, C.neon],
      nu: 70,
      nv: 8,
      flip: true,
      flow: 1.0,
      phase: k * 1.3,
      heat: 1.2,
      gloss: 0.4,
    }),
  );
  // 件和件挨着的地方压暗
  clay.shade(
    [
      [[0, 0.02, 0.3], 0.2],
      [[0.27, 0.03, 0.05], 0.12],
      [[-0.27, 0.03, 0.05], 0.12],
      [[0.18, 0.23, 0.13], 0.15],
      [[-0.18, 0.23, 0.13], 0.15],
      [[0, 0.1, -0.15], 0.28],
    ],
    0.5,
  );
  return clay.geometry();
}
