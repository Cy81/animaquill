// 卡尺：一把数字算出来的钢尺。单位是球看上去的半径，球心是原点，x 向右，y 向上，z 朝镜头。
// 每个零件是一段轮廓拉出厚度，再磨出倒角。part：0 尺身（带主尺刻线），1 固定的钳口，2 滑动的钳口和尺框。
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]],
  len = (a) => Math.hypot(a[0], a[1]) || 1e-9,
  unit = (a) => {
    const l = len(a);
    return [a[0] / l, a[1] / l];
  };
/** 轮廓的角磨圆：点写成 [x, y, 圆角半径]。逆时针。 */
function round(points) {
  const out = [],
    n = points.length;
  points.forEach((p, i) => {
    const r = p[2] ?? 0;
    if (!r) {
      out.push([p[0], p[1]]);
      return;
    }
    const a = unit(sub(points[(i + n - 1) % n], p)),
      b = unit(sub(points[(i + 1) % n], p)),
      half = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1]))) / 2,
      t = r / Math.tan(half);
    const s = [p[0] + a[0] * t, p[1] + a[1] * t],
      e = [p[0] + b[0] * t, p[1] + b[1] * t],
      m = unit([a[0] + b[0], a[1] + b[1]]),
      c = [p[0] + (m[0] * r) / Math.sin(half), p[1] + (m[1] * r) / Math.sin(half)];
    const from = Math.atan2(s[1] - c[1], s[0] - c[0]);
    let to = Math.atan2(e[1] - c[1], e[0] - c[0]) - from;
    if (to > Math.PI) to -= 2 * Math.PI;
    if (to < -Math.PI) to += 2 * Math.PI;
    const k = Math.max(3, Math.ceil(Math.abs(to) * 9));
    for (let j = 0; j <= k; j++)
      out.push([
        c[0] + Math.cos(from + (to * j) / k) * r,
        c[1] + Math.sin(from + (to * j) / k) * r,
      ]);
  });
  return out;
}
function ears(p) {
  // 切耳三角化
  const id = p.map((_, i) => i),
    out = [],
    area = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let guard = 0; id.length > 3 && guard < 9000; guard++) {
    let done = false;
    for (let i = 0; i < id.length; i++) {
      const a = p[id[(i + id.length - 1) % id.length]],
        b = p[id[i]],
        c = p[id[(i + 1) % id.length]];
      if (area(a, b, c) <= 1e-12) continue;
      if (
        id.some((j) => {
          const q = p[j];
          return (
            q !== a &&
            q !== b &&
            q !== c &&
            area(a, b, q) >= 0 &&
            area(b, c, q) >= 0 &&
            area(c, a, q) >= 0
          );
        })
      )
        continue;
      out.push(id[(i + id.length - 1) % id.length], id[i], id[(i + 1) % id.length]);
      id.splice(i, 1);
      done = true;
      break;
    }
    if (!done) id.splice(0, 1);
  }
  out.push(...id);
  return out;
}
/** 顶点：位置 3、法线 3、磨纹方向 3、零件 1、面 1（0 正面，1 侧面，2 倒角，3 滚花）。 */
export function build() {
  const v = [],
    put = (p, n, b, part, face) => v.push(...p, ...n, ...b, part, face);
  const extrude = (outline, z0, z1, c, part, grain) => {
    const p = round(outline),
      n = p.length,
      nor = [],
      miter = [];
    for (let i = 0; i < n; i++) {
      const a = unit(sub(p[i], p[(i + n - 1) % n])),
        b = unit(sub(p[(i + 1) % n], p[i])),
        na = [a[1], -a[0]],
        nb = [b[1], -b[0]],
        soft = na[0] * nb[0] + na[1] * nb[1] > 0.86,
        m = unit([na[0] + nb[0], na[1] + nb[1]]);
      nor.push([soft ? m : na, soft ? m : nb]);
      miter.push([
        m[0] / Math.max(0.4, m[0] * na[0] + m[1] * na[1]),
        m[1] / Math.max(0.4, m[0] * na[0] + m[1] * na[1]),
      ]);
    }
    const inset = p.map((q, i) => [q[0] - miter[i][0] * c, q[1] - miter[i][1] * c]),
      quad = (a, b, d, e, na, nb, g, face) => {
        for (const [q, m] of [
          [a, na],
          [b, nb],
          [d, nb],
          [a, na],
          [d, nb],
          [e, na],
        ])
          put(q, m, g, part, face);
      };
    const tri = ears(inset);
    for (let i = 0; i < tri.length; i += 3)
      for (const [z, s, o] of [
        [z1, 1, [0, 1, 2]],
        [z0, -1, [0, 2, 1]],
      ])
        for (const j of o) put([...inset[tri[i + j]], z], [0, 0, s], grain, part, 0);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n,
        A = p[i],
        B = p[j],
        a = inset[i],
        b = inset[j],
        na = nor[i][1],
        nb = nor[j][0],
        along = [...unit(sub(B, A)), 0],
        h = Math.SQRT1_2;
      quad(
        [...A, z0 + c],
        [...B, z0 + c],
        [...B, z1 - c],
        [...A, z1 - c],
        [...na, 0],
        [...nb, 0],
        [0, 0, 1],
        1,
      );
      quad(
        [...A, z1 - c],
        [...B, z1 - c],
        [...b, z1],
        [...a, z1],
        [na[0] * h, na[1] * h, h],
        [nb[0] * h, nb[1] * h, h],
        along,
        2,
      );
      quad(
        [...B, z0 + c],
        [...A, z0 + c],
        [...a, z0],
        [...b, z0],
        [nb[0] * h, nb[1] * h, -h],
        [na[0] * h, na[1] * h, -h],
        along,
        2,
      );
    }
  };
  const box = (x0, y0, x1, y1, z0, z1, c, part, r = 0) =>
    extrude(
      [
        [x0, y0, r],
        [x1, y0, r],
        [x1, y1, r],
        [x0, y1, r],
      ],
      z0,
      z1,
      c,
      part,
      [1, 0, 0],
    );
  /** 滚花的圆钮，轴朝 dir（0 = x，1 = y，2 = z）。 */
  const knob = (o, r, h, dir, part) => {
    const K = 72,
      at = (a, rr, t) => {
        const c = Math.cos(a) * rr,
          s = Math.sin(a) * rr;
        return dir === 1 ? [o[0] + c, o[1] + t, o[2] - s] : [o[0] + c, o[1] + s, o[2] + t];
      },
      no = (a, k, up) => {
        const c = Math.cos(a) * k,
          s = Math.sin(a) * k;
        return dir === 1 ? [c, up, -s] : [c, s, up];
      },
      axis = dir === 1 ? [0, 1, 0] : [0, 0, 1],
      q = h * 0.14;
    for (let i = 0; i < K; i++) {
      const a = (i / K) * 6.283185,
        b = ((i + 1) / K) * 6.283185,
        m = (a + b) / 2,
        rr = r * 0.965,
        H = Math.SQRT1_2;
      const quad = (p1, p2, p3, p4, n1, n2, f) => {
        for (const [p, n] of [
          [p1, n1],
          [p2, n2],
          [p3, n2],
          [p1, n1],
          [p3, n2],
          [p4, n1],
        ])
          put(p, n, axis, part, f);
      };
      const t1 = a + 0.55,
        t2 = b - 0.55; // 一颗齿的两个斜面
      quad(
        at(a, rr, q),
        at(m, r, q),
        at(m, r, h - q),
        at(a, rr, h - q),
        no(t2, 1, 0),
        no(t2, 1, 0),
        3,
      );
      quad(
        at(m, r, q),
        at(b, rr, q),
        at(b, rr, h - q),
        at(m, r, h - q),
        no(t1, 1, 0),
        no(t1, 1, 0),
        3,
      );
      quad(
        at(a, rr, h - q),
        at(b, rr, h - q),
        at(b, rr * 0.88, h),
        at(a, rr * 0.88, h),
        no(a, H, H),
        no(b, H, H),
        2,
      );
      for (const g of [a, b]) put(at(g, rr * 0.88, h), no(0, 0, 1), [1, 0, 0], part, 0);
      put(at(0, 0, h), no(0, 0, 1), [1, 0, 0], part, 0);
    }
  };
  const up = [0, 1, 0],
    W = 0.3;
  // 钳口：里面一条直的量面，外面收成一把刀
  const jaw = (s, part, x1) => {
    const q = [
      [1, -0.66, 0.015],
      [1.13, -0.74, 0.035],
      [1.3, -0.58, 0.12],
      [1.62, 0.52, 0.7],
      [1.98, 1.14, 0.25],
      [x1, 1.3, 0.03],
      [x1, s < 0 ? 2.02 : 1.46],
      [1.0, s < 0 ? 2.02 : 1.46],
      [1.0, 1.3],
      [1.1, 1.24, 0.03],
      [1.1, 0.86, 0.03],
      [1, 0.76, 0.02],
    ];
    extrude(s > 0 ? q : q.map((p) => [-p[0], p[1], p[2]]).toReversed(), -W, W, 0.019, part, up);
  };
  jaw(-1, 1, 2.35);
  jaw(1, 2, 3.05);
  box(-1.6, 1.3, 13, 2.02, -0.2, 0.2, 0.02, 0); // 尺身
  box(1.0, 1.24, 4.1, 1.46, 0.1, W, 0.022, 2);
  box(1.0, 1.9, 4.1, 2.12, -W, W, 0.024, 2);
  box(1.0, 1.24, 1.26, 2.12, 0.1, W + 0.004, 0.024, 2, 0.02);
  box(3.8, 1.24, 4.1, 2.12, 0.1, W + 0.004, 0.024, 2, 0.02);
  knob([2.45, 2.12, 0], 0.15, 0.26, 1, 2);
  knob([3.95, 1.68, W + 0.004], 0.085, 0.045, 2, 2);
  knob([1.13, 1.68, W + 0.004], 0.075, 0.035, 2, 2);
  return new Float32Array(v);
}
/** 刻在尺子上的数字：自己用线画，不靠字体。一排 0–9，每格 64×96。 */
export function digits() {
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = 96;
  const g = c.getContext("2d");
  g.fillStyle = "#000";
  g.fillRect(0, 0, 640, 96);
  g.strokeStyle = "#fff";
  g.lineWidth = 8.5;
  g.lineCap = "round";
  g.lineJoin = "round";
  const P = Math.PI,
    d = [
      (k) => {
        k.ellipse(32, 48, 17, 30, 0, 0, 2 * P);
      },
      (k) => {
        k.moveTo(21, 29);
        k.lineTo(35, 18);
        k.lineTo(35, 78);
      },
      (k) => {
        k.arc(32, 34, 16, -P * 0.95, P * 0.22);
        k.lineTo(15, 78);
        k.lineTo(50, 78);
      },
      (k) => {
        k.arc(31, 33, 15, -P * 0.85, P * 0.5);
        k.arc(31, 63, 15.5, -P * 0.5, P * 0.85);
      },
      (k) => {
        k.moveTo(39, 78);
        k.lineTo(39, 18);
        k.lineTo(13, 61);
        k.lineTo(51, 61);
      },
      (k) => {
        k.moveTo(47, 18);
        k.lineTo(20, 18);
        k.lineTo(17, 45);
        k.arc(31, 59, 18.5, -P * 0.72, P * 0.8);
      },
      (k) => {
        k.moveTo(42, 18);
        k.lineTo(18, 52);
        k.moveTo(49, 60);
        k.arc(32, 60, 17.5, 0, 2 * P);
      },
      (k) => {
        k.moveTo(15, 18);
        k.lineTo(49, 18);
        k.lineTo(26, 78);
      },
      (k) => {
        k.arc(32, 32, 14, P * 0.5, P * 2.5);
        k.moveTo(48.5, 62);
        k.arc(32, 62, 16.5, 0, 2 * P);
      },
      (k) => {
        k.moveTo(22, 78);
        k.lineTo(46, 44);
        k.moveTo(49, 36);
        k.arc(32, 36, 17.5, 0, 2 * P);
      },
    ];
  d.forEach((f, i) => {
    g.save();
    g.translate(i * 64, 0);
    g.beginPath();
    f(g);
    g.stroke();
    g.restore();
  });
  return c;
}
