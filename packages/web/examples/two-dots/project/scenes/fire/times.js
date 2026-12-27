// 这一场的时刻（场景秒，和音乐、台词对死），和几样算动作用的工具。
export const T = {
  light: 0.06, // 光打下来
  last: 0.4, // “最后一句。”
  bubble: 1.3, // 话框出来
  type: [1.62, 1.86, 2.08, 2.2], // “让它火。”一个字一个字，跟着人声
  send: 2.4,
  made: 4.0, // “做好了。”
  dots: 4.9, // “就差两点。”
  rings: 5.1, // 左边的圈亮起来，右边晚 0.2 秒
  hops: [5.6, 6.0], // 两个圈跳两下
  left: 6.4, // 点左边
  right: 8.0, // 点右边
  kindle: 8.8, // 火苗从字里亮起来
  boom: 9.6, // 炸
  fire: 11.2, // “火了！”
  talk: [14.4, 14.6, 14.8], // 副歌唱“会说话”，一个字一个字亮
  enough: 15.2, // 唱到“就够了”：先是“就○○”
  fills: [15.4, 15.6], // “够”“了”填进圈里
  enoughEnd: 15.96,
  hits: [16, 16.8, 17.6, 18.4], // 你说，它画。你点，它活。
  shrink: 19.2, // 缩进软件
  here: 19.95, // “全在这儿，”
  end: 20.8,
};

/**
 * 平滑地经过几个点：[[时刻, 值], …]，值可以是一样长的数组。经过每一点时速度都连着，不会一顿一顿；头尾速度是 0。
 * 镜头、大小这些慢慢变的量都用它。
 */
export function track(t, list) {
  const n = list.length;
  if (t <= list[0][0]) return list[0][1];
  if (t >= list[n - 1][0]) return list[n - 1][1];
  let i = 0;
  while (t > list[i + 1][0]) i++;
  const many = Array.isArray(list[0][1]),
    get = (k, c) => (many ? list[k][1][c] : list[k][1]);
  const one = (c) => {
    const slope = (k) => {
      if (k <= 0 || k >= n - 1) return 0;
      const a = (get(k, c) - get(k - 1, c)) / (list[k][0] - list[k - 1][0]),
        b = (get(k + 1, c) - get(k, c)) / (list[k + 1][0] - list[k][0]);
      return a * b <= 0 ? 0 : (2 * a * b) / (a + b); // 不会冲过头
    };
    const h = list[i + 1][0] - list[i][0],
      x = (t - list[i][0]) / h,
      [a, b, p, q] = [get(i, c), get(i + 1, c), slope(i) * h, slope(i + 1) * h];
    return a + x * (p + x * (3 * (b - a) - 2 * p - q + x * (2 * (a - b) + p + q)));
  };
  return many ? list[0][1].map((_, c) => one(c)) : one(0);
}

/** 一条路：给几个点，连成顺滑的线，按走了多长取点。龙的头走在前面，身子就是它刚走过的那一段。 */
export function rope(points, fine = 60) {
  const all = [points[0]],
    marks = [0];
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const p = [
    points[0].map((v, k) => 2 * v - points[1][k]),
    ...points,
    points.at(-1).map((v, k) => 2 * v - points.at(-2)[k]),
  ];
  for (let i = 1; i < p.length - 2; i++) {
    // 向心的 Catmull-Rom：点疏密不匀也不打结
    const k = [0];
    for (let j = 0; j < 3; j++) k.push(k[j] + Math.sqrt(far(p[i - 1 + j], p[i + j])) + 1e-6);
    for (let s = 1; s <= fine; s++) {
      const t = k[1] + ((k[2] - k[1]) * s) / fine,
        mix = (a, b, x, y) => a.map((v, c) => (v * (y - t) + b[c] * (t - x)) / (y - x));
      const a1 = mix(p[i - 1], p[i], k[0], k[1]),
        a2 = mix(p[i], p[i + 1], k[1], k[2]),
        a3 = mix(p[i + 1], p[i + 2], k[2], k[3]);
      all.push(mix(mix(a1, a2, k[0], k[2]), mix(a2, a3, k[1], k[3]), k[1], k[2]));
    }
    marks.push(all.length - 1);
  }
  const long = [0];
  for (let i = 1; i < all.length; i++) long.push(long[i - 1] + far(all[i], all[i - 1]));
  return {
    length: long.at(-1),
    /** 走到第几个点时一共走了多长。 */
    mark: (i) => long[marks[i]],
    /** 走了 s 长的时候在哪；超出两头就顺着头尾的方向接着走。 */
    at(s) {
      let lo = 0,
        hi = all.length - 2;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (long[mid] <= s) lo = mid;
        else hi = mid - 1;
      }
      const x = (s - long[lo]) / (long[lo + 1] - long[lo] || 1);
      return all[lo].map((v, c) => v + (all[lo + 1][c] - v) * x);
    },
  };
}
