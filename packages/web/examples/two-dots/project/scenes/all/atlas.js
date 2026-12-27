// 拼字用的一百多块真界面，提前拍成一张大图（图 all-atlas，五页并排，一页 1080×1920）。
// 前三页是不动的界面，这里写着每一块从哪里裁、放在图的哪里；第四页是会动的界面，第五页是会动的小画面，一种连着拍 8 格。
// 图是拍好的，名字对应的网页没有都放进项目：要换掉哪一块，就在那张图上改它占的那一格，位置见 SLOTS。
const PAGE = [1080, 1920],
  PAGES = 3,
  SCALE = 0.86; // 界面拍进图里缩到几成
/** [界面片段, 从左边、上边多少像素开始裁, 宽, 高]。 */
const BLOCKS = [
  ["lib-transitions", 0, 60, 360, 300],
  ["lib-transitions", 0, 360, 360, 300],
  ["lib-transitions", 0, 660, 360, 300],
  ["lib-effects", 0, 60, 360, 300],
  ["lib-effects", 0, 360, 360, 300],
  ["lib-effects", 0, 660, 360, 300],
  ["lib-templates", 0, 60, 360, 300],
  ["lib-templates", 0, 360, 360, 300],
  ["lib-templates", 0, 640, 360, 260],
  ["text-panel", 0, 60, 360, 280],
  ["text-panel", 0, 340, 360, 280],
  ["mixer", 0, 0, 337, 250],
  ["mixer", 0, 250, 337, 250],
  ["curve-editor", 236, 20, 460, 300],
  ["keys-panel", 0, 0, 360, 250],
  ["keys-panel", 300, 20, 400, 240],
  ["fx-eq", 0, 0, 336, 190],
  ["fx-reverb", 0, 0, 336, 233],
  ["fx-chroma-key", 0, 0, 336, 146],
  ["fx-mosaic", 0, 0, 336, 216],
  ["fx-shadow", 0, 0, 336, 168],
  ["fx-glow", 0, 0, 336, 120],
  ["fx-reflection", 0, 0, 336, 120],
  ["fx-aberration", 0, 0, 336, 120],
  ["fx-temperature", 0, 0, 336, 96],
  ["fx-flip", 0, 0, 336, 96],
  ["fx-grain", 0, 0, 336, 96],
  ["fx-outline", 0, 0, 336, 96],
  ["props-transform-keyed", 0, 0, 336, 248],
  ["props-motion", 0, 0, 336, 211],
  ["props-text", 0, 0, 336, 330],
  ["props-styles", 0, 0, 336, 154],
  ["props-place", 0, 0, 336, 147],
  ["props-speed", 0, 0, 336, 102],
  ["props-bars", 0, 0, 360, 300],
  ["props-bars", 0, 300, 360, 300],
  ["ease-menu", 0, 0, 380, 154],
  ["ease-menu-spring", 0, 0, 380, 193],
  ["ease-menu-bounce", 0, 0, 380, 203],
  ["noise-popover", 0, 0, 264, 121],
  ["color-picker", 0, 0, 248, 259],
  ["code-editor", 0, 0, 400, 240],
  ["code-editor", 0, 230, 400, 240],
  ["menu-timeline", 0, 0, 390, 260],
  ["menu-timeline-trim", 0, 0, 220, 340],
  ["menu-edit", 0, 0, 220, 280],
  ["clip-menu-scene", 0, 0, 220, 300],
  ["clip-menu-speed", 0, 0, 220, 234],
  ["menu-file", 0, 0, 220, 300],
  ["menu-view", 0, 0, 220, 300],
  ["keys-menu", 0, 0, 220, 300],
  ["captions-panel", 0, 0, 440, 240],
  ["caption-styles", 0, 0, 336, 154],
  ["caption-words", 0, 0, 336, 106],
  ["timeline-whole", 0, 32, 400, 300],
  ["timeline-whole", 270, 32, 400, 300],
  ["timeline-toolbar", 0, 0, 440, 32],
  ["timeline-heads", 0, 0, 148, 300],
  ["ai-timeline", 140, 40, 460, 300],
  ["preview-panel", 140, 40, 400, 400],
  ["voice-recording", 0, 0, 440, 174],
  ["script-dialog", 0, 0, 440, 280],
  ["export-dialog-tall", 0, 40, 528, 460],
  ["export-progress", 0, 0, 360, 112],
  ["chat-running", 0, 0, 344, 300],
  ["change-card", 0, 0, 344, 174],
  ["change-card-compare", 0, 80, 334, 330],
  ["plan-card", 0, 0, 344, 257],
  ["chat-done", 0, 180, 344, 300],
  ["shortcuts-dialog", 200, 60, 460, 300],
  ["settings-look", 200, 60, 460, 300],
  ["palette-empty", 0, 0, 460, 300],
  ["lib-sounds", 0, 60, 360, 300],
  ["lib-sound-effects", 0, 60, 360, 300],
  ["lib-sound-fades", 0, 60, 360, 300],
  ["fx-brightness", 0, 0, 336, 72],
  ["fx-hue", 0, 0, 336, 72],
  ["fx-blur", 0, 0, 336, 96],
  ["fx-sharpen", 0, 0, 336, 96],
  ["fx-pixelate", 0, 0, 336, 72],
  ["layout-switch", 0, 0, 204, 26],
  ["transport", 0, 0, 440, 34],
];
/** 会动的格子：一格多大、一排几格、一种几格、每一种从第几格开始。 */
export const LIVE = {
  w: 216,
  h: 162,
  across: 5,
  each: 8,
  page: 55,
  starts: [0, 8, 16, 24, 32, 40, 55, 63, 71, 79, 87, 95],
};
/** 第四、五页最下面一排放整张的小屏幕，一张 216×296。 */
const MINI = Array.from({ length: 10 }, (_, i) => ({
  page: i < 5 ? 3 : 4,
  x: (i % 5) * 216,
  y: 1622,
  w: 216,
  h: 296,
}));
/** 最后那一刻的整个屏幕，镜头就是从它退出来的。它最高，总是排在第一页的左上角。 */
const HERO = { shot: "hero", w: 270, h: 480 };

/** 一排一排摆：给回每一块在大图上的 { x, y, w, h }（像素）。 */
function pack() {
  const list = [
    HERO,
    ...BLOCKS.map(([name, sx, sy, w, h]) => ({
      name,
      sx,
      sy,
      w: Math.round(w * SCALE),
      h: Math.round(h * SCALE),
    })),
  ].toSorted((a, b) => b.h - a.h || b.w - a.w);
  // 每一排从高到矮往里塞，塞得下就塞
  const rows = [];
  for (const one of list) {
    let row = rows.find((r) => r.right + one.w <= PAGE[0] && r.h >= one.h);
    if (!row) {
      const page = [...Array(PAGES).keys()].find(
        (n) =>
          rows.filter((r) => r.page === n).reduce((sum, r) => sum + r.h + 4, 0) + one.h <= PAGE[1],
      );
      if (page === undefined) continue; // 三页都满了，这一块不要了
      row = {
        page,
        y: rows.filter((r) => r.page === page).reduce((sum, r) => sum + r.h + 4, 0),
        h: one.h,
        right: 0,
      };
      rows.push(row);
    }
    Object.assign(one, { page: row.page, x: row.right, y: row.y });
    row.right += one.w + 4;
  }
  return list.filter((one) => one.page !== undefined);
}
export const SLOTS = [...pack(), ...MINI];
export const SIZE = [PAGE[0] * (PAGES + 2), PAGE[1]];
export { PAGE, SCALE };
