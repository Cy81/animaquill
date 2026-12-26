// 输入框摆在哪、怎么斜，都在这里；光要从它的上沿出来，所以画光的那边也用这份。
export const CARD = {
  x: 40,
  y: 634,
  w: 972,
  h: 924,
  round: 56, // 圆角
  eye: 2400, // 眼睛离画面多远
  turn: "rotateX(5deg) rotateY(-6deg) rotateZ(-4deg)",
};
/** 发送键在框里的哪里、多大。 */
export const SEND = { x: CARD.w - 236, y: CARD.h - 136, r: 98 };

/** 输入框里的一点（框自己的坐标）落在画面的哪里。 */
export function onScreen(x, y) {
  const point = new DOMMatrix(CARD.turn).transformPoint(
    new DOMPoint(x - CARD.w / 2, y - CARD.h / 2, 0),
  );
  const across = CARD.x + CARD.w / 2 - 540 + point.x;
  const down = CARD.y + CARD.h / 2 - 960 + point.y;
  const near = CARD.eye / (CARD.eye - point.z);
  return [540 + across * near, 960 + down * near];
}
/** 框里的几点一共占画面多大一块：[左, 上, 右, 下]。 */
export function boxOnScreen(points) {
  const [across, down] = [0, 1].map((i) => points.map((point) => onScreen(...point)[i]));
  return [Math.min(...across), Math.min(...down), Math.max(...across), Math.max(...down)];
}
