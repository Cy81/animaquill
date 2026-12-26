import { test } from "@playwright/test";
import { expect, openLab, pageScene } from "./support.ts";

/** Draws with WebGL on a canvas of its page, and throws without. */
const ON_PAGE = `
  const gl = document.querySelector("canvas").getContext("webgl2");
  gl.clearColor(1, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);`;
/** Wants it for a canvas nobody sees, and gets along without. */
const OUT_OF_PAGE = `window.got = new OffscreenCanvas(9, 9).getContext("webgl") !== null;`;
const page = (code: string) =>
  `<body style="margin:0"><canvas width="90" height="90"></canvas><script>${code}</script>`;

// `--disable-3d-apis` would leave it to an `OffscreenCanvas`.
test.use({
  launchOptions: {
    args: ["--site-per-process", "--disable-gpu", "--disable-software-rasterizer"],
    ...(process.env.AQ_CHROME && { executablePath: process.env.AQ_CHROME }),
  },
});

test.beforeEach(({ page: lab }) => openLab(lab));

test("a scene says so before its picture and before what its code says", async ({ page: lab }) => {
  const scene = await pageScene(lab, page(ON_PAGE));
  expect(await scene.seek(3)).toBe(true);
  const { noWebGl, problems } = await scene.info();
  expect(noWebGl).toEqual([{ blocked: false, pictures: 0, problems: 0 }]);
  // Its code got what the browser gave.
  expect(problems).toMatchObject([{ kind: "error" }]);
});

test("a scene says so of a canvas that is not on its page", async ({ page: lab }) => {
  const scene = await pageScene(lab, page(OUT_OF_PAGE));
  expect(await scene.seek(3)).toBe(true);
  expect((await scene.info()).noWebGl).toEqual([{ blocked: false, pictures: 0, problems: 0 }]);
});
