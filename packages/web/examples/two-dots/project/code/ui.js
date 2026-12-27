// 真编辑器的界面，一块一块从软件里搬下来的（code/ui/ 里）。放进片子里还是真的网页：能放大、能点亮、能改数。
// 用法：const menu = await piece("menu-edit"); stage.append(menu.el); menu.scale(3); menu.hover("[aria-keyshortcuts='Control+Z']", 开关);
const HERE = new URL("./ui/", import.meta.url);

/** 搬一块界面来。el 是外框，大小是真界面的大小；scale 放大几倍；find 找里面的一个东西。 */
export async function piece(name) {
  const answer = await fetch(new URL(`${name}.html`, HERE));
  const el = document.createElement("div");
  el.className = "piece";
  el.innerHTML = await answer.text();
  for (const each of el.querySelectorAll("[data-scroll]")) {
    const [x, y] = each.dataset.scroll.split(",").map(Number);
    queueMicrotask(() => each.scrollTo(x, y));
  }
  const inner = el.querySelector('[style*="position: absolute"]');
  const width = parseFloat(inner.style.width),
    height = parseFloat(inner.style.height);
  el.style.cssText = `position:absolute;left:0;top:0;width:${width}px;height:${height}px;transform-origin:0 0`;
  return {
    el,
    inner,
    width,
    height,
    find: (selector) => inner.querySelector(selector),
    all: (selector) => [...inner.querySelectorAll(selector)],
  };
}
