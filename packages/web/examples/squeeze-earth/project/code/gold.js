// 把南美洲染成金色：在地貌贴图上改，海和别的大陆不动。只为好认，形状、宽度一个像素不加。
const SHORE = [
  [-77.4, 8.6],
  [-72, 13],
  [-60, 11.6],
  [-48, 6.5],
  [-33, -3],
  [-33, -12],
  [-44, -30],
  [-56, -41],
  [-62, -56],
  [-70, -57.5],
  [-78, -50],
  [-76, -20],
  [-83, -6],
  [-82.5, 2],
  [-78.2, 7],
];
/** 金色，红、绿、蓝各 0 到 255。back、clock、line 三镜都用它。 */
const GOLD = [255, 124, 8];
/** 别的地方压暗几成，金色才跳得出来。 */
const CALM = 0.42;
export async function gilded() {
  const open = async (src) => {
      const i = new Image();
      i.src = src;
      await i.decode();
      return i;
    },
    [a, b] = await Promise.all([open(aq.asset("land")), open(aq.asset("water"))]);
  const w = a.naturalWidth,
    h = a.naturalHeight,
    canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  g.drawImage(a, 0, 0);
  g.fillStyle = `rgb(10 26 52 / ${CALM})`;
  g.fillRect(0, 0, w, h);
  const X = (lon) => ((lon + 180) / 360) * w,
    Y = (lat) => ((90 - lat) / 180) * h,
    x = Math.floor(X(-84)),
    y = Math.floor(Y(14)),
    W = Math.ceil(X(-32)) - x,
    H = Math.ceil(Y(-58)) - y;
  const mask = document.createElement("canvas");
  mask.width = W;
  mask.height = H;
  const m = mask.getContext("2d", { willReadFrequently: true });
  m.drawImage(
    b,
    (x / w) * b.naturalWidth,
    (y / h) * b.naturalHeight,
    (W / w) * b.naturalWidth,
    (H / h) * b.naturalHeight,
    0,
    0,
    W,
    H,
  );
  const sea = m.getImageData(0, 0, W, H).data;
  m.clearRect(0, 0, W, H);
  m.beginPath();
  for (const [lo, la] of SHORE) m.lineTo(X(lo) - x, Y(la) - y);
  m.fill();
  const inside = m.getImageData(0, 0, W, H).data,
    pic = g.getImageData(x, y, W, H),
    p = pic.data;
  for (let i = 0; i < p.length; i += 4) {
    const k = (1 - sea[i] / 255) * (inside[i + 3] / 255);
    if (k <= 0) continue;
    const l = 0.8 + 0.45 * ((p[i] * 0.3 + p[i + 1] * 0.6 + p[i + 2] * 0.1) / 255 - 0.4);
    for (let c = 0; c < 3; c++) p[i + c] += (Math.min(255, GOLD[c] * l * 1.12) - p[i + c]) * k;
  }
  g.putImageData(pic, x, y);
  return canvas;
}
