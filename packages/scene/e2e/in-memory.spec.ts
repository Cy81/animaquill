import { test, type Page } from "@playwright/test";
import { expect, openLab, pageScene, type TestScene } from "./support.ts";

/**
 * A scene that sends its pictures from memory, for browsers that lose those on the graphics card on
 * the way. The processor stands in for the card: without one all pictures are in memory anyway.
 */
test.use({
  launchOptions: {
    args: [
      "--site-per-process",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "--ignore-gpu-blocklist",
      "--enable-gpu-rasterization",
      "--enable-accelerated-2d-canvas",
      "--disable-gpu-process-crash-limit",
    ],
    ...(process.env["AQ_CHROME"] && { executablePath: process.env["AQ_CHROME"] }),
  },
});

test.skip(!process.env["AQ_CHROME"], "needs a browser that can capture");

/** What is opaque at the top left, half see-through in the middle, and nothing at the bottom left. */
const PARTS = `<!doctype html><style>
  body { margin: 0 }
  div { position: absolute }
  #solid { left: 0; top: 0; width: 30vw; height: 30vh; background: #f80 }
  #half { left: 40vw; top: 40vh; width: 20vw; height: 20vh; background: rgb(0 128 255 / 50%) }
</style><div id="solid"></div><div id="half"></div>`;

/** Counts the pictures from memory, from before the runtime takes what makes them. */
const countCopies = (page: Page) =>
  page.addInitScript(() => {
    Object.assign(window, { copies: 0 });
    const { transferToImageBitmap } = OffscreenCanvas.prototype;
    OffscreenCanvas.prototype.transferToImageBitmap = function () {
      (window as unknown as { copies: number }).copies += 1;
      return transferToImageBitmap.call(this);
    };
  });
const copiesOf = (scene: TestScene) =>
  scene.read(() => (window as unknown as { copies: number }).copies);

const newest = async (scene: TestScene, width: number) => {
  await expect.poll(async () => (await scene.info()).pictures.at(-1)?.width).toBe(width);
  return (await scene.info()).pictures.at(-1);
};

test("pictures from memory look the same, also in another size", async ({ page }) => {
  test.slow();
  await countCopies(page);
  await openLab(page);
  const both = [
    await pageScene(page, PARTS, { comparePictures: true }),
    await pageScene(page, PARTS, { comparePictures: true, inMemory: true }),
  ] as const;
  for (const capture of [1, 0.5, 1.5]) {
    const seen = [];
    for (const scene of both) {
      // oxlint-disable-next-line no-await-in-loop -- one after the other
      await (capture === 1 ? scene.seek(5) : scene.call("resolution", capture));
      // oxlint-disable-next-line no-await-in-loop -- see above
      seen.push(await newest(scene, 1280 * capture));
    }
    const [usual, inMemory] = seen;
    expect(usual).toMatchObject({
      height: 720 * capture,
      corners: [
        [255, 136, 0, 255],
        [0, 0, 0, 0],
      ],
    });
    const alpha = usual?.middle[3] ?? 0;
    expect(Math.abs(alpha - 128)).toBeLessThan(2);
    expect(usual?.hash).toBeDefined();
    expect(inMemory).toEqual(usual);
  }
  expect(await copiesOf(both[0])).toBe(0);
  expect(await copiesOf(both[1])).toBe(3);
});

test("code of the project cannot get in the way of that, and is not blamed for it", async ({
  page,
}) => {
  await openLab(page);
  const scene = await pageScene(
    page,
    `<!doctype html><head><script>
      OffscreenCanvas.prototype.getContext = () => null;
      OffscreenCanvas.prototype.transferToImageBitmap = () => null;
      OffscreenCanvasRenderingContext2D.prototype.drawImage = () => {};
      Object.defineProperty(OffscreenCanvasRenderingContext2D.prototype, "globalCompositeOperation", {
        set() { throw new Error("Not for the runtime"); },
      });
      Object.prototype.alpha = false;
      OffscreenCanvas = undefined;
    </script><style>
      body { margin: 0 }
      div { width: 60vw; height: 60vh; background: #f80 }
    </style></head><body><div></div>`,
    { inMemory: true },
  );
  await scene.seek(5);
  const { pictures, problems, noWebGl, failures } = await scene.info();
  expect(pictures.at(-1)).toMatchObject({
    middle: [255, 136, 0, 255],
    // What is see-through stays so.
    corners: [
      [255, 136, 0, 255],
      [0, 0, 0, 0],
    ],
  });
  expect({ problems, noWebGl, failures }).toEqual({ problems: [], noWebGl: [], failures: [] });
});

test("a picture from memory is still there when the graphics card went away, another is not", async ({
  page,
}) => {
  await openLab(page);
  const html = `<!doctype html><body style="background:#f80">`;
  const usual = await pageScene(page, html, { keepPicture: true });
  const inMemory = await pageScene(page, html, { keepPicture: true, inMemory: true });
  const orange = [255, 136, 0, 255];
  for (const scene of [usual, inMemory]) {
    // oxlint-disable-next-line no-await-in-loop -- one after the other
    await scene.seek(5);
    // oxlint-disable-next-line no-await-in-loop -- see above
    expect(await scene.call("kept")).toEqual(orange);
  }
  // No other picture comes that would take their place.
  const session = await page.context().browser()?.newBrowserCDPSession();
  // The answer never comes: what was asked is gone.
  await session?.send("Browser.crashGpuProcess" as never).catch(() => {});
  await expect.poll(() => usual.call("kept"), { timeout: 20_000 }).toEqual([0, 0, 0, 0]);
  expect(await inMemory.call("kept")).toEqual(orange);
});
