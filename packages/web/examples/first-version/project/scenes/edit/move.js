// 被人拖开的东西，跟着它的一切照这里算：光标、影子、连线、星星要落的地方。

/**
 * 跟着一样东西走：每一帧开头 read() 一次，记下它这一刻被挪了多少；
 * to(点, 中心) 是画面上的一点跟着它挪到哪，back 反过来。没挪过时，点原样给回。
 */
export function follow(thing) {
  const now = { moved: false, x: 0, y: 0, scale: 1, turn: 0 };
  let [cos, sin] = [1, 0];
  return Object.assign(now, {
    read() {
      now.moved = thing.moved();
      now.x = thing.value("x");
      now.y = thing.value("y");
      now.scale = thing.value("scale");
      now.turn = ((thing.value("rotation") ?? 0) * Math.PI) / 180;
      [cos, sin] = [Math.cos(now.turn), Math.sin(now.turn)];
    },
    to(point, [cx, cy]) {
      if (!now.moved) return point;
      const [dx, dy] = [(point[0] - cx) * now.scale, (point[1] - cy) * now.scale];
      return [cx + now.x + dx * cos - dy * sin, cy + now.y + dx * sin + dy * cos];
    },
    back(point, [cx, cy]) {
      if (!now.moved) return point;
      const [dx, dy] = [(point[0] - cx - now.x) / now.scale, (point[1] - cy - now.y) / now.scale];
      return [cx + dx * cos + dy * sin, cy - dx * sin + dy * cos];
    },
  });
}

/** 几个框合起来多大：[左, 上, 右, 下]。一个都没有就没有。 */
export const around = (boxes) =>
  boxes.length
    ? [0, 1, 2, 3].map((i) => Math[i < 2 ? "min" : "max"](...boxes.map((box) => box[i])))
    : undefined;
