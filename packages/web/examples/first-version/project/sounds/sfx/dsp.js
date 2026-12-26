// 音效的工具箱：滤波、振荡、撞击的共鸣、过采样的饱和、反馈延迟网络的混响、立体声。没有采样，全是算的。
const { sin, cos, tan, exp, min, max, abs, sqrt, tanh, PI, round, floor, pow } = Math;
const TAU = 2 * PI;
const fn = (v) => (typeof v === "function" ? v : () => v);
export const clamp = (x, a = 0, b = 1) => min(b, max(a, x));
export const mixTo = (a, b, x) => a + (b - a) * x;
/** 从 a 到 b 按音高（指数）走，x 从 0 到 1。 */
export const glide = (a, b, x) => a * pow(b / a, clamp(x));
export const smooth = (x) => ((x = clamp(x)), x * x * (3 - 2 * x));
/** 敲一下的包络：attack 秒起来，之后按 decay 秒衰减到 1/e。 */
export const perc = (attack, decay) => (t) =>
  t < attack ? smooth(t / attack) : exp(-(t - attack) / decay);
export const bump = (at, width) => (t) => exp(-(((t - at) / width) ** 2));

export function kit(rate, seed) {
  const rnd = maker(seed);
  const len = (sec) => max(1, round(sec * rate));
  const render = (sec, f) => {
    const x = new Float32Array(len(sec));
    for (let i = 0; i < x.length; i++) x[i] = f(i / rate, i);
    return x;
  };
  const env = (x, f) => {
    for (let i = 0; i < x.length; i++) x[i] *= f(i / rate);
    return x;
  };
  const scale = (x, g) => env(x, () => g);
  const add = (...all) => {
    const out = new Float32Array(max(...all.map((x) => x.length)));
    for (const x of all) for (let i = 0; i < x.length; i++) out[i] += x[i];
    return out;
  };
  const noise = (sec) => render(sec, () => rnd() * 2 - 1);
  /** 粉噪声，低频多、不刺耳。 */
  const pink = (sec) => {
    let a = 0,
      b = 0,
      c = 0;
    return render(sec, () => {
      const w = rnd() * 2 - 1;
      a = 0.99765 * a + w * 0.099;
      b = 0.963 * b + w * 0.2965;
      c = 0.57 * c + w * 1.0527;
      return (a + b + c + w * 0.1848) * 0.3;
    });
  };
  /** 状态变量滤波器（拓扑保持），频率和 Q 可以随时间变。 */
  const svf = (x, mode, freq, q = 0.707) => {
    const f = fn(freq),
      qq = fn(q),
      out = new Float32Array(x.length);
    const still = typeof freq !== "function" && typeof q !== "function";
    let s1 = 0,
      s2 = 0,
      a1 = 0,
      a2 = 0,
      a3 = 0,
      k = 1;
    for (let i = 0; i < x.length; i++) {
      if (i === 0 || (!still && i % 8 === 0)) {
        const t = i / rate,
          g = tan((PI * clamp(f(t), 10, rate * 0.46)) / rate);
        k = 1 / qq(t);
        a1 = 1 / (1 + g * (g + k));
        a2 = g * a1;
        a3 = g * a2;
      }
      const v3 = x[i] - s2,
        v1 = a1 * s1 + a2 * v3,
        v2 = s2 + a2 * s1 + a3 * v3;
      s1 = 2 * v1 - s1;
      s2 = 2 * v2 - s2;
      out[i] = mode === "lp" ? v2 : mode === "bp" ? v1 * k : x[i] - k * v1 - v2;
    }
    return out;
  };
  const lp = (x, f, q) => svf(x, "lp", f, q);
  const hp = (x, f, q) => svf(x, "hp", f, q);
  const bp = (x, f, q = 1) => svf(x, "bp", f, q);
  const sine = (sec, freq, phase = 0) => {
    const f = fn(freq);
    let p = phase * TAU;
    return render(sec, (t) => {
      const y = sin(p);
      p += (TAU * f(t)) / rate;
      return y;
    });
  };
  /** 频率调制：ratio 是调制器的倍数，index 随时间变。 */
  const fm = (sec, freq, ratio, index) => {
    const f = fn(freq),
      m = fn(index);
    let p = 0,
      q = 0;
    return render(sec, (t) => {
      const y = sin(p + m(t) * sin(q));
      p += (TAU * f(t)) / rate;
      q += (TAU * f(t) * ratio) / rate;
      return y;
    });
  };
  const blep = (p, d) =>
    p < d ? ((p /= d), p + p - p * p - 1) : p > 1 - d ? ((p = (p - 1) / d), p * p + p + p + 1) : 0;
  const saw = (sec, freq, phase = rnd()) => {
    const f = fn(freq);
    let p = phase;
    return render(sec, (t) => {
      const d = f(t) / rate,
        y = 2 * p - 1 - blep(p, d);
      p = (p + d) % 1;
      return y;
    });
  };
  const pulse = (sec, freq, width = 0.5) => {
    const f = fn(freq);
    let p = 0;
    return render(sec, (t) => {
      const d = f(t) / rate,
        y = (p < width ? 1 : -1) + blep(p, d) - blep((p + 1 - width) % 1, d);
      p = (p + d) % 1;
      return y;
    });
  };
  /** 一叠失谐的锯齿。 */
  const stack = (sec, freq, n = 5, cents = 14) => {
    const f = fn(freq);
    const all = Array.from({ length: n }, (_, i) => {
      const r = pow(2, ((n > 1 ? (i / (n - 1)) * 2 - 1 : 0) * cents) / 1200);
      return saw(sec, (t) => f(t) * r);
    });
    return scale(add(...all), 1 / sqrt(n));
  };

  /** 敲一个东西：短脉冲（硬的短、软的长）加一点噪声，激起一组共鸣。list 是 [倍数, 响度, 衰减秒]。 */
  const strike = (sec, base, list, { contact = 0.4, grit = 0.2 } = {}) => {
    const out = new Float32Array(len(sec)),
      n = max(2, round((contact / 1000) * rate));
    const push = new Float32Array(n);
    let area = 0;
    for (let i = 0; i < n; i++) area += push[i] = 0.5 - 0.5 * cos((TAU * (i + 0.5)) / n);
    for (let i = 0; i < n; i++) push[i] = (push[i] / area) * (1 + grit * 6 * (rnd() - 0.5));
    for (const [ratio, level, decay] of list) {
      const f = base * ratio;
      if (f > rate * 0.42 || f < 15) continue;
      const w = (TAU * f) / rate,
        r = exp(-1 / (decay * rate)),
        c = 2 * cos(w) * r,
        d = r * r,
        g = sin(w) * level;
      let y1 = 0,
        y2 = 0;
      for (let i = 0; i < out.length; i++) {
        const y = (i < n ? push[i] * g : 0) + c * y1 - d * y2;
        y2 = y1;
        y1 = y;
        out[i] += y;
      }
    }
    return out;
  };
  /** 极短的一下噪声：接触的那一瞬间。 */
  const tick = (freq, q, decay, sec = decay * 9) =>
    scale(
      env(bp(noise(sec), freq, q), perc(0.00015, decay)),
      min(6, 0.8 * sqrt((rate * q) / (3.14 * freq))),
    );
  /** 音高往下掉的一锤：底鼓的身体。 */
  const thump = (sec, from, to, fall, decay, attack = 0.0012) =>
    env(
      sine(sec, (t) => to + (from - to) * exp(-t / fall), 0.02),
      perc(attack, decay),
    );
  /** 水泡：音高微微往上。 */
  const drop = (sec, f, rise, decay) =>
    env(
      sine(sec, (t) => f * (1 + (rise * t) / decay)),
      perc(0.0015, decay),
    );

  // 四倍过采样的 tanh，没有混叠。
  const TAPS = 64,
    fir = Array.from({ length: TAPS }, (_, i) => {
      const x = i - (TAPS - 1) / 2,
        w = 0.42 - 0.5 * cos((TAU * (i + 0.5)) / TAPS) + 0.08 * cos((2 * TAU * (i + 0.5)) / TAPS);
      return (sin(PI * x * 0.23) / (PI * x)) * w;
    });
  const sat = (x, drive, lean = 0) => {
    const n = x.length,
      up = new Float32Array(n * 4 + TAPS),
      out = new Float32Array(n),
      off = tanh(lean),
      norm = 1 / tanh(max(1, drive));
    for (let i = 0; i < up.length; i++) {
      let y = 0;
      for (let k = i % 4; k < TAPS; k += 4) {
        const j = (i - k) / 4;
        if (j >= 0 && j < n) y += x[j] * fir[k];
      }
      up[i] = (tanh(y * 4 * drive + lean) - off) * norm;
    }
    // 来回两次滤波一共晚 63 个小样本，补回来，起音才准。
    for (let i = 0; i < n; i++) {
      let y = 0;
      const c = i * 4 + TAPS - 1;
      for (let k = 0; k < TAPS; k++) {
        const j = c - k;
        if (j < up.length) y += up[j] * fir[k];
      }
      out[i] = y;
    }
    return out;
  };
  /** 整件声音一起推进饱和：峰值先归一，压出来的是密度，不是音量。 */
  const crush = (S, drive) => {
    let top = 1e-9;
    for (const c of [S.l, S.r]) for (let i = 0; i < c.length; i++) top = max(top, abs(c[i]));
    return S.each((c) => sat(scale(c, 1 / top), drive));
  };
  const reverse = (x) => x.toReversed();
  /** 吉他弦一样的环：拨一下就响。 */
  const comb = (x, freq, feedback, damp = 0.4) => {
    const size = 4096,
      line = new Float32Array(size),
      f = fn(freq),
      out = new Float32Array(x.length);
    let low = 0;
    for (let i = 0; i < x.length; i++) {
      const d = clamp(rate / f(i / rate), 2, size - 4),
        p = i - d + size * 4,
        j = floor(p),
        u = p - j;
      const y = line[j % size] * (1 - u) + line[(j + 1) % size] * u;
      low += (1 - damp) * (y - low);
      out[i] = line[i % size] = x[i] + low * feedback;
    }
    return out;
  };

  const stereo = (sec) => {
    const S = { l: new Float32Array(len(sec)), r: new Float32Array(len(sec)), sec };
    /** 放一层：at 秒开始，pan -1 到 1，也可以是随时间变的函数。 */
    S.add = (x, at = 0, gain = 1, pan = 0) => {
      const from = round(at * rate),
        p = fn(pan),
        still = typeof pan !== "function";
      let a = 0,
        b = 0;
      for (let i = max(0, -from); i < x.length && i + from < S.l.length; i++) {
        if (i === max(0, -from) || (!still && i % 16 === 0)) {
          const g = ((clamp(p(i / rate), -1, 1) + 1) * PI) / 4;
          a = cos(g) * gain * Math.SQRT2;
          b = sin(g) * gain * Math.SQRT2;
        }
        S.l[i + from] += x[i] * a;
        S.r[i + from] += x[i] * b;
      }
      return S;
    };
    /** 左右各算一次（噪声不一样），宽。 */
    S.duo = (make, at = 0, gain = 1, width = 0.9) =>
      S.add(make(-1), at, gain * 0.72, -width).add(make(1), at, gain * 0.72, width);
    S.join = (o, at = 0, gain = 1) => {
      const from = round(at * rate);
      for (let i = 0; i < o.l.length && i + from < S.l.length; i++) {
        if (i + from < 0) continue;
        S.l[i + from] += o.l[i] * gain;
        S.r[i + from] += o.r[i] * gain;
      }
      return S;
    };
    S.each = (f) => {
      S.l = f(S.l, 0);
      S.r = f(S.r, 1);
      return S;
    };
    S.verb = (gain, options) => S.join(reverb(S, options), 0, gain);
    return S;
  };

  /** 十六条延迟的反馈网络：先打散，再绕圈，每条线慢慢晃，高频先没。 */
  const reverb = (S, { time = 1, damp = 6000, pre = 0.008, size = 1, low = 180 } = {}) => {
    const n = S.l.length,
      out = { l: new Float32Array(n), r: new Float32Array(n) };
    const base = [
      887, 1013, 1129, 1277, 1429, 1553, 1693, 1831, 1987, 2129, 2273, 2417, 2579, 2731, 2887, 3049,
    ];
    const N = 16,
      lines = base.map(() => new Float32Array(8192)),
      z = new Float64Array(N),
      y = new Float64Array(N);
    const d = base.map((b) => (b * size * rate) / 48000),
      g = d.map((x) => pow(10, (-3 * x) / (time * rate)));
    const a = 1 - exp((-TAU * damp) / rate),
      h = 1 - exp((-TAU * low) / rate);
    const diffuse = (x, sizes) => {
      let y2 = x;
      for (const s of sizes) {
        const m = round((s * rate) / 48000),
          line = new Float32Array(m),
          o = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          const b = line[i % m],
            v = y2[i] + 0.62 * b;
          o[i] = b - 0.62 * v;
          line[i % m] = v;
        }
        y2 = o;
      }
      return y2;
    };
    const inL = diffuse(S.l, [113, 163, 241, 397]),
      inR = diffuse(S.r, [127, 173, 263, 367]),
      wait = round(pre * rate);
    let hl = 0,
      hr = 0;
    for (let i = 0; i < n; i++) {
      const j = i - wait;
      let xl = j >= 0 ? inL[j] : 0,
        xr = j >= 0 ? inR[j] : 0;
      hl += h * (xl - hl);
      hr += h * (xr - hr);
      xl -= hl;
      xr -= hr;
      let ol = 0,
        or = 0,
        sum = 0;
      for (let k = 0; k < N; k++) {
        const w = d[k] + 5 * sin((TAU * i * (0.31 + k * 0.083)) / rate + k),
          p = i - w + 32768,
          q = floor(p),
          u = p - q,
          line = lines[k];
        const s = line[q & 8191] * (1 - u) + line[(q + 1) & 8191] * u;
        z[k] += a * (s - z[k]);
        y[k] = z[k] * g[k];
        sum += y[k];
        if (k & 1) or += k & 2 ? -z[k] : z[k];
        else ol += k & 2 ? -z[k] : z[k];
      }
      sum *= 2 / N;
      for (let k = 0; k < N; k++)
        lines[k][i & 8191] = y[(k + 5) & 15] - sum + (k & 1 ? xr : xl) * 0.5;
      out.l[i] = ol * 0.4;
      out.r[i] = or * 0.4;
    }
    return out;
  };

  /** 从身边掠过：近的时候响、音高从高变低、从一边到另一边。speed 是每秒多少米。 */
  const pass = (x, { at, speed = 40, near = 4, side = 1 }) => {
    const S = stereo(x.length / rate),
      n = x.length;
    for (let i = 0; i < n; i++) {
      const go = speed * (i / rate - at),
        r = sqrt(near * near + go * go);
      const p = i - ((r - near) / 340) * rate,
        j = floor(p);
      if (j < 0 || j + 1 >= n) continue;
      const y = (x[j] + (x[j + 1] - x[j]) * (p - j)) * pow(near / r, 1.2),
        g = (((go / r) * side * 0.95 + 1) * PI) / 4;
      S.l[i] = y * cos(g) * 1.414;
      S.r[i] = y * sin(g) * 1.414;
    }
    return S;
  };

  return {
    rate,
    rnd,
    len,
    render,
    env,
    scale,
    sum: add,
    noise,
    pink,
    lp,
    hp,
    bp,
    sine,
    fm,
    saw,
    pulse,
    stack,
    strike,
    tick,
    thump,
    drop,
    sat,
    crush,
    reverse,
    comb,
    stereo,
    reverb,
    pass,
    range: (a, b) => a + (b - a) * rnd(),
  };
}

/** 有种子的随机数。 */
export function maker(seed) {
  let a = Math.imul((seed | 0) + 101, 0x9e3779b1) | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 收尾：去掉直流，低频收到中间，按听感对齐响度（最响的 40 毫秒），再压住峰值。
 * room 是对齐响度时最多能推到哪（默认同 peak）：只收尖峰、不降响度时把 peak 调低，room 留着。
 * tail 是结尾淡出的秒数；air 是高频抬多少；low 是一百三十赫兹以下留多少（默认让给配乐的底鼓）。
 */
export function finish(
  S,
  rate,
  { loud = 0.2, peak = 0.89, room = peak, tail = 0.02, gain = 1, air = 1.1, low = 0.42 },
) {
  const k = kit(rate, 1),
    n = S.l.length;
  const mid = new Float32Array(n),
    side = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    mid[i] = (S.l[i] + S.r[i]) / 2;
    side[i] = (S.l[i] - S.r[i]) / 2;
  }
  // 手机喇叭只有五百赫兹以上：一千八以上抬一点（air 是抬多少），低频的东西也有自己的边。
  const lift = (x) => {
    const h = k.hp(x, 1800, 0.6);
    for (let i = 0; i < n; i++) x[i] += h[i] * air;
    return x;
  };
  const lean = (x) => {
    const deep = k.lp(x, 130, 0.6);
    for (let i = 0; i < n; i++) x[i] -= deep[i] * (1 - low);
    return x;
  };
  const m = lift(lean(k.hp(mid, 28))),
    s = lift(k.hp(side, 170));
  // 听感：低频打折，2 千赫以上加重。
  const w = k.hp(m, 110, 0.6),
    v = k.hp(m, 2000),
    hop = round(rate * 0.01),
    win = 4;
  const sums = [];
  let top = 1e-9;
  for (let i = 0; i < n; i++) {
    const h = floor(i / hop),
      y = w[i] + v[i] * 0.5;
    sums[h] = (sums[h] ?? 0) + y * y + s[i] * s[i];
    top = max(top, abs(m[i]) + abs(s[i]));
  }
  let best = 1e-12;
  for (let i = 0; i < sums.length; i++) {
    let e = 0;
    for (let j = 0; j < win; j++) e += sums[i + j] ?? 0;
    best = max(best, e / (win * hop));
  }
  const g = min(loud / sqrt(best), (room * 1.5) / top);
  const fade = min(n, round(tail * rate)),
    out = [new Float32Array(n), new Float32Array(n)];
  // 超过七成的地方圆滑地压下去，峰值不过 peak。
  const knee = peak * 0.7,
    soft = (x) => {
      const a = abs(x);
      return a <= knee
        ? x
        : Math.sign(x) * (knee + (peak - knee) * tanh((a - knee) / (peak - knee)));
    };
  for (let i = 0; i < n; i++) {
    const f = gain * min(1, i / 8, (n - 1 - i) / fade); // 开头八个样本淡入：第一个样本是 0，不会多一声咔
    out[0][i] = soft((m[i] + s[i]) * g) * f;
    out[1][i] = soft((m[i] - s[i]) * g) * f;
  }
  return out;
}
