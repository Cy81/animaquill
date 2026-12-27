import type { Page } from "@playwright/test";
import {
  canCapture,
  chooseFolder,
  colorAt,
  goTo,
  importFolder,
  openForScenes,
  previewButton,
  projectFolder,
} from "./scene-support.ts";
import { content, expect, group, showTab, tab, test } from "./support.ts";

/** The pictures of scenes on the timeline, and what they must not cost. */

test.use({ withProject: false });
// Pictures of scenes are captured ones: as normal pages they are only shown.
test.skip(!canCapture, "needs a browser that can capture");

const card = (color: string) => ({
  "index.html": `<!doctype html><style>html,body{margin:0;height:100%;background:${color}}</style>`,
});

/** How many pixels of the timeline have a color, or nearly: scenes fill their pictures with it. */
const pixelsOf = (page: Page, color: readonly [number, number, number]) =>
  content(page, "timeline")
    .locator("canvas")
    .evaluateAll((canvases, [red, green, blue]) => {
      let count = 0;
      for (const canvas of canvases as HTMLCanvasElement[]) {
        if (canvas.width === 0 || canvas.height === 0) continue;
        const copy = new OffscreenCanvas(canvas.width, canvas.height).getContext("2d");
        copy?.drawImage(canvas, 0, 0);
        const data = copy?.getImageData(0, 0, canvas.width, canvas.height).data ?? [];
        for (let at = 0; at < data.length; at += 4) {
          const off =
            Math.abs((data[at] ?? 0) - red) +
            Math.abs((data[at + 1] ?? 0) - green) +
            Math.abs((data[at + 2] ?? 0) - blue);
          if (off < 24) count += 1;
        }
      }
      return count;
    }, color);

interface Heard {
  /** When the compositor of the preview said hello last, or 0. */
  hello: number;
  /** What the preview said of its scenes, by clip, and when. */
  readonly statuses: { layer: string; state: string; at: number }[];
  /** When the first compositor for small pictures was put into the page, or 0. */
  pictures: number;
}

/** Notes what happens in the editor page, from its very start on. */
const listen = (page: Page) =>
  page.addInitScript(() => {
    if (window !== window.top) return;
    const heard: Heard = { hello: 0, statuses: [], pictures: 0 };
    Object.assign(window, { aqHeard: heard });
    addEventListener("message", (event) => {
      const preview = document.querySelector<HTMLIFrameElement>(
        'iframe[data-compositor="preview"]',
      );
      if (!preview || event.source !== preview.contentWindow) return;
      const { type, layer, status } = event.data ?? {};
      if (type === "ready") heard.hello = performance.now();
      if (type !== "scene-status") return;
      heard.statuses.push({ layer, state: status.state, at: performance.now() });
    });
    new MutationObserver(() => {
      if (heard.pictures || !document.querySelector('iframe[data-compositor="clips"]')) return;
      heard.pictures = performance.now();
    }).observe(document, { childList: true, subtree: true });
  });

const heardIn = (page: Page) =>
  page.evaluate(() => (window as unknown as { aqHeard: Heard }).aqHeard);

/** When the preview said that the scene of a clip is ready, or 0 as long as it did not. */
const readyAt = async (page: Page, clip: string) =>
  (await heardIn(page)).statuses.find(({ layer, state }) => layer === clip && state === "ready")
    ?.at ?? 0;

/** A red scene at the playhead and a green one further along. */
const redAndGreen = () =>
  projectFolder({ a: card("#e02020"), b: card("#20c040") }, [
    { scene: "a", start: "0", duration: "5" },
    { scene: "b", start: "10", duration: "5" },
  ]);

const showsRedAndGreen = async (page: Page) => {
  for (const color of [
    [224, 32, 32],
    [32, 192, 64],
  ] as const) {
    await expect.poll(() => pixelsOf(page, color), { timeout: 60_000 }).toBeGreaterThan(500);
  }
};

test("show scenes on their clips", async ({ page }) => {
  await openForScenes(page);
  const pieces = Array.from({ length: 6 }, (_, index) => ({
    scene: "b",
    start: String(10 + index * 2),
    duration: "2",
    offset: String(index * 2),
  }));
  await importFolder(
    page,
    projectFolder({ a: card("#e02020"), b: card("#20c040"), c: card("#2040e0") }, [
      { scene: "a", start: "0", duration: "8" },
      ...pieces,
      { scene: "c", start: "0", duration: "20", above: true },
    ]),
  );
  for (const color of [
    [224, 32, 32],
    [32, 192, 64],
    [32, 64, 224],
  ] as const) {
    await expect.poll(() => pixelsOf(page, color), { timeout: 60_000 }).toBeGreaterThan(500);
  }
});

test("run a scene that hangs once, however it is cut, and leave the rest to the preview and exports", async ({
  page,
  problems,
}) => {
  test.setTimeout(300_000);
  const said: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes("No picture of this scene")) said.push(message.text());
  });
  await openForScenes(page);
  await importFolder(
    page,
    projectFolder(
      {
        a: card("#c00000"),
        bad: { "index.html": `<!doctype html><script>for (;;);</script>` },
        b: card("#00c000"),
      },
      [
        { scene: "a", start: "0", duration: "5" },
        ...Array.from({ length: 10 }, (_, index) => ({
          scene: "bad",
          start: String(5 + index),
          duration: "1",
          offset: String(index),
        })),
        { scene: "b", start: "22", duration: "5" },
      ],
    ),
  );
  await expect.poll(() => colorAt(page, 10, 10), { timeout: 60_000 }).toEqual([192, 0, 0, 255]);
  await expect.poll(() => said.length, { timeout: 120_000 }).toBe(1);
  // Long enough for the next one to start, which would hang for as long again.
  await page.waitForTimeout(5000);
  await expect(page.locator('iframe[data-compositor="clips"]')).toHaveCount(0);
  await goTo(page, "0:24/00");
  await expect.poll(() => colorAt(page, 10, 10), { timeout: 60_000 }).toEqual([0, 192, 0, 255]);
  const download = page.waitForEvent("download", { timeout: 90_000 });
  await page.locator("header").getByRole("button", { name: "文件", exact: true }).click();
  await page.getByRole("menu").getByRole("menuitem", { name: "导出当前画面（PNG）" }).click();
  await download;
  expect(said).toHaveLength(1);
  // What the page says of the scene that hangs is what this is about.
  problems.splice(0);
});

test("give way in the middle of one without a word about it", async ({ page }) => {
  test.setTimeout(120_000);
  const said: string[] = [];
  let drew = 0;
  page.on("console", (message) => {
    if (message.text() === "DREW") drew += 1;
    if (/^(No look|No still|Not encoded)/.test(message.text())) said.push(message.text());
  });
  await openForScenes(page);
  // Far from the playhead, so that only the small pictures run it, and slow, for there to be a middle.
  const slow = `<!doctype html><p>a</p><script>
    aq.frame(() => {
      console.log("DREW");
      let sum = 0;
      for (let index = 0; index < 3e8; index += 1) sum += Math.sqrt(index);
      document.body.dataset.sum = sum;
    });
  </script>`;
  const clip = { scene: "a", start: "18", duration: "12" };
  await importFolder(page, projectFolder({ a: { "index.html": slow } }, [clip]));
  await expect.poll(() => drew, { timeout: 60_000 }).toBeGreaterThan(0);
  const unseen = page.locator('iframe[data-compositor="clips"]');
  await expect(unseen).toHaveCount(1);
  await previewButton(page, "播放").click();
  await expect(unseen).toHaveCount(0, { timeout: 20_000 });
  expect(said).toEqual([]);
});

test("start no small picture before the preview has its own", async ({ page }) => {
  test.setTimeout(120_000);
  // As from far away: it takes a while until the scene at the playhead is there.
  await page.route(/\/scene\.html/, async (route) => {
    await new Promise((resolve) => {
      setTimeout(resolve, 4000);
    });
    await route.continue().catch(() => {});
  });
  await listen(page);
  await openForScenes(page);
  await importFolder(page, redAndGreen());
  await expect.poll(async () => (await heardIn(page)).pictures, { timeout: 60_000 }).not.toBe(0);
  const ready = await readyAt(page, "clip0");
  expect(ready).not.toBe(0);
  expect((await heardIn(page)).pictures).toBeGreaterThan(ready);
  await showsRedAndGreen(page);
});

test("do not wait for a preview behind another tab, where nothing is drawn", async ({ page }) => {
  test.setTimeout(120_000);
  await listen(page);
  await openForScenes(page);
  // Without any code in it, so that there is nothing to ask about.
  await chooseFolder(page, projectFolder({}, []));
  await expect(tab(page, "preview")).toBeVisible();
  // Dropped onto the picture, the code joins the preview and stands in front of it.
  await showTab(page, "code");
  const from = await tab(page, "code").boundingBox();
  const to = await group(page, "preview").boundingBox();
  if (!from || !to) throw new Error("No tab to drag");
  const [x, y] = [from.x + from.width / 2, from.y + from.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 8, y + 8, { steps: 3 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 10 });
  await page.mouse.up();
  await expect(content(page, "code")).toBeVisible();
  await expect(content(page, "preview")).toBeHidden();
  expect((await heardIn(page)).pictures).toBe(0);

  await importFolder(page, redAndGreen());
  await expect.poll(async () => (await heardIn(page)).pictures, { timeout: 60_000 }).not.toBe(0);
  await expect(content(page, "preview")).toBeHidden();
  const { hello, pictures } = await heardIn(page);
  // Waiting for its scene would take 20 seconds from there.
  expect(pictures - hello).toBeLessThan(12_000);
  await expect.poll(() => pixelsOf(page, [32, 192, 64]), { timeout: 60_000 }).toBeGreaterThan(500);
});

test("make the small pictures that waited once the page shows again", async ({ page }) => {
  test.setTimeout(120_000);
  // Only the editor page: the compositors and scenes go on as they are.
  await page.addInitScript(() => {
    if (window !== window.top) return;
    let hidden = true;
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => (hidden ? "hidden" : "visible"),
    });
    Object.assign(window, {
      aqShow: () => {
        hidden = false;
        document.dispatchEvent(new Event("visibilitychange"));
      },
    });
  });
  await listen(page);
  await openForScenes(page);
  await importFolder(page, redAndGreen());
  await expect.poll(() => readyAt(page, "clip0"), { timeout: 60_000 }).not.toBe(0);
  // Well past the time they take to start after the preview is there.
  await page.waitForTimeout(5000);
  expect((await heardIn(page)).pictures).toBe(0);
  await page.evaluate(() => (window as unknown as { aqShow: () => void }).aqShow());
  await showsRedAndGreen(page);
});
