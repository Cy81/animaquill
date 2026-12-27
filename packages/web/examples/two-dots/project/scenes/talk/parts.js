// 能单独挪的东西：选中片段，在预览里点它、拖它、缩放、转动。每样只登记一次，画的时候包一层 put。
import { thing } from "../../code/things.js";

export const PARTS = {
  pink: thing("pink", "粉色的人"),
  orange: thing("orange", "橙色的人"),
  blue: thing("blue", "蓝色的人"),
  speaker: thing("speaker", "说话的人"),
  bun: thing("bun", "包子"),
  title: thing("title", "片名"),
  price: thing("price", "价签"),
  ren: thing("ren", "跳高的人"),
  star: thing("star", "星球名字"),
  dino: thing("dino", "小恐龙"),
  lamp: thing("lamp", "灯"),
  sign: thing("sign", "标题牌"),
  bars: thing("bars", "柱子"),
  worker: thing("worker", "上班的人"),
  yours: thing("yours", "最后一问"),
};
/** 片子满屏放着的时候才点得中；正从话框里长出来、或者缩在格子里的时候，只跟着挪过的样子画。 */
let live = true;
export const reachable = (yes) => (live = yes);
export const isLive = () => live;

/** 画一样东西。box 是它在这支片子里占哪一块：[左, 上, 右, 下]。 */
export function put(ctx, one, [left, top, right, bottom], draw) {
  if (live) {
    // 镜头推近、挪开以后它在屏幕上的哪里
    const m = ctx.getTransform(),
      p = m.transformPoint(new DOMPoint(left, top)),
      q = m.transformPoint(new DOMPoint(right, bottom));
    one.at([p.x, p.y, q.x, q.y]);
    one.draw(ctx, draw);
  } else if (one.moved()) {
    const [x, y] = [(left + right) / 2, (top + bottom) / 2];
    ctx.save();
    ctx.translate(x + one.value("x"), y + one.value("y"));
    ctx.rotate((one.value("rotation") * Math.PI) / 180);
    ctx.scale(one.value("scale"), one.value("scale"));
    ctx.translate(-x, -y);
    draw(ctx);
    ctx.restore();
  } else draw(ctx);
}
