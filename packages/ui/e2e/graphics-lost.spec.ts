import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createProject, writeProject } from "@animaquill/schema";
import type { Locator, Page } from "@playwright/test";
import { emulatedCard, holdBackWebGl, loseGraphics } from "./graphics-support.ts";
import {
  canCapture,
  chooseFolder,
  colorAt,
  content,
  distance,
  expect,
  findCompositor,
  goTo,
  openScene,
  previewButton,
  sceneFrames,
  tab,
  test,
} from "./scene-support.ts";
import { chooseLayout, resourcesIn, showTab, waitSaved } from "./support.ts";

/**
 * The graphics card goes away, as with a new driver or as the computer wakes up, and what canvases
 * held is gone. People see the picture blink at most, and then everything is as it was.
 */

test.use({ withProject: false, launchOptions: emulatedCard });

/** Where something is on the page. */
type Place = { x: number; y: number; width: number; height: number };

/** Longer than a new compositor takes on a busy machine, and than the browser takes for a canvas. */
const BACK = { timeout: 60_000 };

const file = (name: string, from: string, mimeType: string) => ({
  name,
  mimeType,
  buffer: readFileSync(new URL(`./fixtures/${from}`, import.meta.url)),
});

/** A red square that goes from left to right, and white words under it. */
async function openProject(page: Page): Promise<void> {
  const seconds = 60;
  const written = writeProject(
    createProject({
      name: "显卡",
      format: { id: "small", name: "小屏", width: 640, height: 360, fps: "30" },
    }),
  );
  const path = "timelines/main/timeline.json";
  const timeline = JSON.parse(written.get(path) as string) as {
    sections: { duration: string }[];
    tracks: { id: string; kind: string; clips: unknown[] }[];
  };
  const duration = String(seconds);
  timeline.sections = timeline.sections.map((section) => ({ ...section, duration }));
  timeline.tracks[0]?.clips.push({
    id: "square",
    start: "0",
    duration,
    source: { kind: "color", color: "#ff0000" },
    properties: {
      "transform.width": 300,
      "transform.height": 300,
      "transform.x": {
        keys: [
          { time: "0", value: -800 },
          { time: duration, value: 800 },
        ],
      },
    },
  });
  timeline.tracks.push({
    id: "front",
    kind: "video",
    clips: [
      {
        id: "words",
        start: "0",
        duration,
        source: { kind: "text", text: "字还在不在" },
        properties: { "transform.y": 300 },
      },
    ],
  });
  written.set(path, JSON.stringify(timeline));
  const folder = mkdtempSync(join(tmpdir(), "animaquill-graphics-"));
  try {
    for (const [name, text] of written) {
      mkdirSync(dirname(join(folder, name)), { recursive: true });
      writeFileSync(join(folder, name), text);
    }
    await chooseFolder(page, folder);
    await expect(tab(page, "preview")).toBeVisible(BACK);
  } finally {
    rmSync(folder, { recursive: true });
  }
  await expect.poll(async () => (await shown(page)).white, BACK).toBeGreaterThan(100);
}

/**
 * How much of the preview is nearly white, the words, and red, the square. Read through a canvas in
 * memory: one that is read itself is moved there by the browser, and then has nothing to lose.
 */
async function shown(page: Page): Promise<{ readonly white: number; readonly red: number }> {
  const read = (await findCompositor(page))?.evaluate(() => {
    const canvas = document.querySelector("canvas");
    if (!canvas || canvas.width === 0) return undefined;
    const copy = new OffscreenCanvas(canvas.width, canvas.height).getContext("2d", {
      willReadFrequently: true,
    });
    copy?.drawImage(canvas, 0, 0);
    const data = copy?.getImageData(0, 0, canvas.width, canvas.height).data ?? [];
    let [white, red] = [0, 0];
    for (let at = 0; at < data.length; at += 4) {
      const [r = 0, g = 0, b = 0] = [data[at], data[at + 1], data[at + 2]];
      if (r > 160 && g > 160 && b > 160) white += 1;
      else if (r > 160 && g < 90) red += 1;
    }
    return { white, red };
  });
  return (await read?.catch(() => undefined)) ?? { white: -1, red: -1 };
}

/** Which share of the pixels of two screenshots differ, by more than nobody would see. */
const difference = (page: Page, one: Buffer, other: Buffer) =>
  page.evaluate(
    async (both) => {
      const [a, b] = await Promise.all(
        both.map(async (base64) => {
          const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
          const image = await createImageBitmap(new Blob([bytes]));
          const context = new OffscreenCanvas(image.width, image.height).getContext("2d", {
            willReadFrequently: true,
          });
          context?.drawImage(image, 0, 0);
          return context?.getImageData(0, 0, image.width, image.height);
        }),
      );
      if (!a || !b || a.width !== b.width || a.height !== b.height) return 1;
      let differ = 0;
      for (let at = 0; at < a.data.length; at += 4) {
        const off = [0, 1, 2].map((part) =>
          Math.abs((a.data[at + part] ?? 0) - (b.data[at + part] ?? 0)),
        );
        if (Math.max(...off) > 24) differ += 1;
      }
      return differ / (a.width * a.height);
    },
    [one.toString("base64"), other.toString("base64")],
  );

/** As it is without what is only told for a moment, which lies over it. */
async function pictureOf(place: Locator): Promise<Buffer> {
  await place.page().evaluate(() => {
    const told = document.querySelector<HTMLElement>("[data-notifications]");
    if (told) told.style.visibility = "hidden";
  });
  return place.screenshot();
}

/** Waits until something looks as it did, with nobody touching anything. */
async function looksAsBefore(page: Page, place: Locator, before: Buffer): Promise<void> {
  try {
    await expect
      .poll(async () => difference(page, before, await pictureOf(place)), BACK)
      .toBeLessThan(0.002);
  } catch (error) {
    // To see what is not as it was.
    writeFileSync(test.info().outputPath("before.png"), before);
    writeFileSync(test.info().outputPath("after.png"), await pictureOf(place));
    throw error;
  }
}

/** A screenshot of something once it stopped changing. */
async function settled(page: Page, place: Locator): Promise<Buffer> {
  let last = await pictureOf(place);
  await expect
    .poll(
      async () => {
        const next = await pictureOf(place);
        const differs = await difference(page, last, next);
        last = next;
        return differs;
      },
      { ...BACK, intervals: [700] },
    )
    .toBeLessThan(0.0005);
  return last;
}

const time = (page: Page) =>
  page.getByRole("contentinfo").getByRole("button", { name: "当前时间和总时长" });
/** What there is to read on the preview, besides the time. */
const notices = (page: Page) =>
  content(page, "preview").getByRole("status").filter({ hasNotText: /^\d/ });
const stage = (page: Page) =>
  content(page, "timeline").getByRole("group", { name: "时间轴", exact: true });

/** Brings in a video and puts it on the timeline, as people do. */
async function addVideo(page: Page): Promise<void> {
  await showTab(page, "assets");
  const chooser = page.waitForEvent("filechooser");
  await content(page, "assets").getByRole("button", { name: "导入", exact: true }).click();
  await (await chooser).setFiles([file("两秒.mp4", "clip.mp4", "video/mp4")]);
  await expect(resourcesIn(page, "assets").locator("canvas")).toHaveCount(1, BACK);
  await resourcesIn(page, "assets").first().dblclick();
  await expect(content(page, "timeline").getByRole("option")).toHaveCount(4);
}

test("the preview comes back by itself, where it was", async ({ page }) => {
  test.setTimeout(180_000);
  // Each compositor says how its canvas is as soon as anything about that changes, before the
  // browser paints again. The one that lost it is taken away right after.
  const hidden: string[] = [];
  await page.addInitScript(() => {
    if (!location.pathname.endsWith("compositor.html")) return;
    addEventListener("DOMContentLoaded", () => {
      const canvas = document.querySelector("canvas");
      if (!canvas) return;
      let last = canvas.style.visibility;
      new MutationObserver(() => {
        const { visibility } = canvas.style;
        if (visibility !== last) console.debug(`CANVAS ${visibility}`);
        last = visibility;
      }).observe(canvas, { attributeFilter: ["style"] });
    });
  });
  page.on("console", (message) => {
    const [what, how = ""] = message.text().split(" ");
    if (what === "CANVAS") hidden.push(how);
  });
  await page.reload();
  await openProject(page);
  await goTo(page, "0:20/00");
  await expect.poll(async () => (await shown(page)).red, BACK).toBeGreaterThan(100);
  const before = await shown(page);
  const at = await time(page).textContent();
  await loseGraphics(page);
  // Gone for a moment, or the test would see nothing. What the browser paints in place of a canvas
  // that is gone, white with a broken picture on it, nobody gets to see: it is hidden right then.
  await expect.poll(() => hidden, BACK).toEqual(["hidden"]);
  await expect.poll(() => shown(page), BACK).toEqual(before);
  // And the one that took its place is there to see.
  const now = await findCompositor(page);
  const canvas = now?.locator("body > canvas");
  await expect(canvas ?? page.locator("none")).toHaveCSS("visibility", "visible");
  expect(await time(page).textContent()).toBe(at);
  // Nothing to read about it: it only blinked.
  await expect(notices(page)).toHaveCount(0);
  await expect(page.getByText(/显卡反复|重新启动|没有响应/)).toHaveCount(0);
});

/** Which share of each place is nearly white at most, in what the page showed over some time. */
const mostWhite = (page: Page, pictures: readonly string[], places: readonly Place[]) =>
  page.evaluate(
    async ([all, boxes]) => {
      const most = boxes.map(() => 0);
      for (const base64 of all) {
        const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
        // oxlint-disable-next-line no-await-in-loop -- one after the other
        const image = await createImageBitmap(new Blob([bytes]));
        const context = new OffscreenCanvas(image.width, image.height).getContext("2d", {
          willReadFrequently: true,
        });
        context?.drawImage(image, 0, 0);
        const scale = image.width / innerWidth;
        for (const [index, { x, y, width, height }] of boxes.entries()) {
          const box = [x, y, width, height].map((side) => Math.round(side * scale));
          const [left = 0, top = 0, wide = 0, high = 0] = box;
          const data = context?.getImageData(left, top, wide, high).data ?? [];
          let white = 0;
          for (let at = 0; at < data.length; at += 4) {
            if (Math.min(data[at] ?? 0, data[at + 1] ?? 0, data[at + 2] ?? 0) > 230) white += 1;
          }
          most[index] = Math.max(most[index] ?? 0, white / (wide * high));
        }
      }
      return most;
    },
    [pictures, places] as const,
  );

/**
 * Waits until small pictures show what the video does. A compositor of its own draws that after a
 * moment, which takes long on a busy machine, and until then there is a sample. The video has a bar
 * in magenta, and nothing on the sample comes near that.
 */
async function showVideo(page: Page, list: Locator): Promise<void> {
  const magenta = async () =>
    page.evaluate(
      async (base64) => {
        const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
        const image = await createImageBitmap(new Blob([bytes]));
        const context = new OffscreenCanvas(image.width, image.height).getContext("2d", {
          willReadFrequently: true,
        });
        context?.drawImage(image, 0, 0);
        const data = context?.getImageData(0, 0, image.width, image.height).data ?? [];
        let count = 0;
        for (let at = 0; at < data.length; at += 4) {
          const [r = 0, g = 0, b = 0] = [data[at], data[at + 1], data[at + 2]];
          if (r > 180 && g < 110 && b > 180) count += 1;
        }
        return count;
      },
      (await pictureOf(list)).toString("base64"),
    );
  await expect.poll(magenta, BACK).toBeGreaterThan(100);
}

/** Everything the page shows from here on: a flash falls between pictures that are asked for. */
async function film(page: Page) {
  const session = await page.context().newCDPSession(page);
  const pictures: string[] = [];
  session.on("Page.screencastFrame", ({ data, sessionId }) => {
    pictures.push(data);
    void session.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await session.send("Page.startScreencast", { format: "png", everyNthFrame: 1 });
  const stop = async () => {
    await session.send("Page.stopScreencast");
    await session.detach();
  };
  return { pictures, stop };
}

test("neither the preview nor the timeline turns white while it plays", async ({ page }) => {
  test.setTimeout(180_000);
  await openProject(page);
  await previewButton(page, "播放").click();
  await page.mouse.move(2, 2);
  await expect.poll(async () => (await shown(page)).red, BACK).toBeGreaterThan(100);
  const places = await Promise.all(
    [content(page, "preview"), content(page, "timeline")].map(async (place) => {
      const box = await place.boundingBox();
      if (!box) throw new Error("Not on screen");
      return box;
    }),
  );
  const usual = await mostWhite(page, [(await page.screenshot()).toString("base64")], places);
  await page.evaluate(() => {
    const seen = { lost: 0, back: 0 };
    Object.assign(window, { seen });
    addEventListener("contextlost", () => (seen.lost += 1), true);
    addEventListener("contextrestored", () => (seen.back += 1), true);
  });
  const { pictures, stop } = await film(page);
  await loseGraphics(page);
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const { seen } = window as unknown as { seen: { lost: number; back: number } };
          return seen.lost > 0 && seen.back >= seen.lost;
        }),
      BACK,
    )
    .toBe(true);
  // Drawn again, and there to see.
  await expect(page.locator("canvas[data-blank]")).toHaveCount(0);
  // The canvases can be back before the browser shows anything of the page again. What it shows
  // then is what counts.
  const before = pictures.length;
  await expect.poll(() => pictures.length, BACK).toBeGreaterThan(before + 3);
  await stop();
  const most = await mostWhite(page, pictures, places);
  const said = `${pictures.length} pictures, usually ${usual.join()}, at most ${most.join()}`;
  for (const [index, white] of most.entries()) {
    expect(white, said).toBeLessThan((usual[index] ?? 0) + 0.03);
  }
});

test("the preview plays on", async ({ page }) => {
  test.setTimeout(180_000);
  await openProject(page);
  await previewButton(page, "播放").click();
  await expect.poll(async () => (await shown(page)).red, BACK).toBeGreaterThan(100);
  const { white } = await shown(page);
  await loseGraphics(page);
  // The words come back, and the square goes on.
  await expect
    .poll(async () => (await shown(page)).white, { ...BACK, intervals: [50] })
    .toBeLessThan(white / 2);
  await expect.poll(async () => (await shown(page)).white, BACK).toBeGreaterThan(white * 0.9);
  await expect(previewButton(page, "暂停")).toBeVisible();
  const at = await time(page).textContent();
  await expect.poll(() => time(page).textContent()).not.toBe(at);
  await expect(notices(page)).toHaveCount(0);
});

test("the timeline and the cards look as they did", async ({ page }) => {
  test.setTimeout(240_000);
  await openProject(page);
  await addVideo(page);
  await goTo(page, "0:20/00");
  await page.mouse.move(2, 2);
  const picture = resourcesIn(page, "assets").first();
  const [timeline, card] = [await settled(page, stage(page)), await settled(page, picture)];
  // It has to be lost, or the test would see nothing.
  await stage(page)
    .locator("canvas")
    .evaluate((canvas) => {
      canvas.addEventListener("contextlost", () => Object.assign(window, { wentAway: true }));
    });
  await loseGraphics(page);
  await page.waitForFunction(() => "wentAway" in window);
  await looksAsBefore(page, stage(page), timeline);
  await looksAsBefore(page, picture, card);
  // Again: what was drawn from has to last.
  await loseGraphics(page);
  await page.waitForTimeout(3000);
  await looksAsBefore(page, stage(page), timeline);
  await looksAsBefore(page, picture, card);
});

for (const kind of ["transitions", "effects"] as const) {
  test(`the small pictures of ${kind} look as they did`, async ({ page }) => {
    test.setTimeout(240_000);
    await openProject(page);
    await addVideo(page);
    await showTab(page, kind);
    await page.mouse.move(2, 2);
    const list = content(page, kind);
    await expect(list.locator("canvas").nth(8)).toBeVisible(BACK);
    await showVideo(page, list);
    const before = await settled(page, list);
    await loseGraphics(page);
    await page.waitForTimeout(3000);
    await looksAsBefore(page, list, before);
  });
}

test("small pictures wait where the browser holds WebGL back, and come back with it", async ({
  page,
}) => {
  test.setTimeout(240_000);
  // As a browser does for two minutes, where the graphics card went away twice.
  await page.addInitScript(() => {
    if (window !== top) return;
    const { getContext } = OffscreenCanvas.prototype;
    OffscreenCanvas.prototype.getContext = function (this: OffscreenCanvas, ...given: unknown[]) {
      const isHeldBack = given[0] === "webgl2" && "heldBack" in window;
      return isHeldBack ? null : getContext.apply(this, given as never);
    } as never;
  });
  await page.reload();
  await openProject(page);
  await addVideo(page);
  await showTab(page, "effects");
  await page.mouse.move(2, 2);
  const list = content(page, "effects");
  await expect(list.locator("canvas").nth(8)).toBeVisible(BACK);
  await showVideo(page, list);
  const before = await settled(page, list);
  await page.evaluate(() => Object.assign(window, { heldBack: true }));
  await loseGraphics(page);
  await page.waitForTimeout(3000);
  const without = await settled(page, list);
  // Or the test would see nothing.
  expect(await difference(page, before, without)).toBeGreaterThan(0.002);
  // They wait, and nobody is told that this browser cannot show them.
  await expect(list.locator("[aria-disabled=true]")).toHaveCount(0);
  await page.evaluate(() => Reflect.deleteProperty(window, "heldBack"));
  await looksAsBefore(page, list, before);
});

test("a scene that gets no WebGL for a while starts over when it is there, and no error is left", async ({
  page,
  problems,
}) => {
  test.skip(!canCapture, "This browser cannot capture scenes");
  test.setTimeout(240_000);
  const green = [0, 255, 0, 255];
  const isGreen = async () => distance(await colorAt(page, 100, 100), green) < 10;
  // Without WebGL this throws.
  await openScene(
    page,
    `<!doctype html><body style="margin:0;background:#00f">
    <canvas id="c" style="display:block;width:100vw;height:100vh"></canvas>
    <script>
      const gl = document.getElementById("c").getContext("webgl2");
      aq.frame(() => { gl.clearColor(0, 1, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); });
    </script>`,
  );
  await expect.poll(isGreen, BACK).toBe(true);
  await showTab(page, "problems");
  const wrong = content(page, "problems").getByText(/clearColor|TypeError/);
  let held = 0;
  page.context().on("console", (message) => {
    if (message.text() === "HELD") held += 1;
  });
  const giveBack = await holdBackWebGl(page);
  await loseGraphics(page);
  // It is there all the same meanwhile, without what it draws with WebGL.
  await expect
    .poll(async () => distance(await colorAt(page, 100, 100), [0, 0, 255, 255]) < 10, BACK)
    .toBe(true);
  expect(held).toBeGreaterThan(0);
  await expect(wrong).toHaveCount(0);
  // Longer than until it looks for the first time. Compositors get WebGL all along, which says
  // nothing of scenes: it does not start over for that.
  // Only of the preview: what small pictures are made from comes and goes.
  const scenes = async () => {
    const around = await findCompositor(page);
    return (await sceneFrames(page)).filter((frame) => frame.parentFrame() === around);
  };
  const without = await scenes();
  expect(without).toHaveLength(1);
  await page.waitForTimeout(5000);
  expect(await scenes()).toEqual(without);
  expect(await isGreen()).toBe(false);
  await expect(wrong).toHaveCount(0);
  await giveBack();
  await expect.poll(isGreen, BACK).toBe(true);
  await expect(wrong).toHaveCount(0);
  // It keeps what it has.
  await page.waitForTimeout(3000);
  expect(await isGreen()).toBe(true);
  // Its code did throw, which only the console of the browser has.
  expect(problems).toContainEqual(expect.stringContaining("clearColor"));
  problems.splice(0, problems.length, ...problems.filter((text) => !text.includes("clearColor")));
});

test("scenes send pictures from memory once compositors were cut off twice, and look the same", async ({
  page,
}) => {
  test.skip(!canCapture, "This browser cannot capture scenes");
  test.setTimeout(240_000);
  // Before the runtime takes the real one.
  await page.addInitScript(() => {
    if (location.pathname !== "/scene.html") return;
    Object.assign(window, { fromMemory: 0 });
    const { transferToImageBitmap } = OffscreenCanvas.prototype;
    OffscreenCanvas.prototype.transferToImageBitmap = function () {
      (window as unknown as { fromMemory: number }).fromMemory += 1;
      return transferToImageBitmap.call(this);
    };
  });
  await page.reload();
  // One color stays. The other goes with the time.
  await openScene(
    page,
    `<!doctype html><body style="margin:0;background:#00c864">
    <div id="t" style="position:absolute;left:50vw;top:0;width:50vw;height:100vh"></div>
    <script>
      aq.frame((seconds) => {
        document.getElementById("t").style.background = \`rgb(200, \${Math.round(seconds * 25)}, 0)\`;
      });
    </script>`,
  );
  const still = [0, 200, 100, 255];
  const isThere = async () => distance(await colorAt(page, 100, 100), still) < 4;
  const moving = async () => (await colorAt(page, 1800, 100))[1];
  const fromMemory = async () => {
    const around = await findCompositor(page);
    const scenes = (await sceneFrames(page)).filter((frame) => frame.parentFrame() === around);
    const counts = scenes.map((frame) =>
      frame.evaluate(() => (window as unknown as { fromMemory: number }).fromMemory),
    );
    return Promise.all(counts).catch(() => []);
  };
  await expect.poll(isThere, BACK).toBe(true);
  await goTo(page, "0:02/00");
  await expect.poll(moving, BACK).toBe(50);
  const before = [await colorAt(page, 100, 100), await colorAt(page, 1800, 100)];
  for (const cut of [1, 2]) {
    expect(await fromMemory()).toEqual([0]);
    const cutOff = await findCompositor(page);
    if (!cutOff) throw new Error("No compositor");
    // The browser does this to its process while the card is fine, and it notices by itself.
    await cutOff.evaluate(() => parent.postMessage({ type: "graphics-lost" }, "*"));
    await expect.poll(async () => (await findCompositor(page)) !== cutOff, BACK).toBe(true);
    await expect
      .poll(async () => [await colorAt(page, 100, 100), await colorAt(page, 1800, 100)], BACK)
      .toEqual(before);
    // Longer than what counts as one.
    if (cut === 1) await page.waitForTimeout(1200);
  }
  await expect.poll(async () => (await fromMemory())[0] ?? 0, BACK).toBeGreaterThan(0);
  const [sent = 0] = await fromMemory();
  await previewButton(page, "播放").click();
  await expect.poll(moving, BACK).toBeGreaterThan(80);
  expect(await isThere()).toBe(true);
  expect((await fromMemory())[0]).toBeGreaterThan(sent);
  await expect(notices(page)).toHaveCount(0);
});

test("the keyframes, the handles and the samples of texts look as they did", async ({ page }) => {
  test.setTimeout(240_000);
  await openProject(page);
  await showTab(page, "text");
  await expect(content(page, "text").locator("canvas").nth(3)).toBeVisible(BACK);
  await stage(page).focus();
  await page.keyboard.press("ControlOrMeta+a");
  await chooseLayout(page, "动画");
  await showTab(page, "keyframes");
  await showTab(page, "text");
  await page.mouse.move(2, 2);
  const places = [
    content(page, "text"),
    content(page, "keyframes").locator("canvas").first(),
    content(page, "preview").locator("canvas").first(),
  ];
  const before: Buffer[] = [];
  // oxlint-disable-next-line no-await-in-loop -- one after the other
  for (const place of places) before.push(await settled(page, place));
  await loseGraphics(page);
  await page.waitForTimeout(3000);
  for (const [index, place] of places.entries()) {
    // oxlint-disable-next-line no-await-in-loop -- one after the other
    await looksAsBefore(page, place, before[index] as Buffer);
  }
});

test("what is shown on its own comes back too", async ({ page }) => {
  test.setTimeout(240_000);
  await openProject(page);
  await addVideo(page);
  await resourcesIn(page, "assets")
    .first()
    .click({ modifiers: ["ControlOrMeta"] });
  const screen = content(page, "properties").locator('iframe[data-compositor="audition"]');
  await expect(screen).toHaveAttribute("data-shown", "", BACK);
  await screen.evaluate((frame: HTMLElement) => (frame.dataset["old"] = ""));
  await loseGraphics(page);
  // Another one took its place, and shows the picture.
  await expect(screen.and(page.locator("[data-shown]:not([data-old])"))).toHaveCount(1, BACK);
  await expect(screen).toHaveCount(1);
});

test("a strip that was being saved is not kept empty", async ({ page }) => {
  test.setTimeout(240_000);
  // Holds the strip where it was drawn and is about to be encoded, for the card to go right then.
  await page.addInitScript(() => {
    if (window !== top) return;
    const { convertToBlob } = OffscreenCanvas.prototype;
    const { promise, resolve } = Promise.withResolvers<void>();
    Object.assign(window, { goOn: resolve });
    OffscreenCanvas.prototype.convertToBlob = async function (options) {
      if (options?.type === "image/webp" && this.height === 54) {
        Object.assign(window, { isEncoding: true });
        await promise;
      }
      return convertToBlob.call(this, options);
    };
  });
  await page.reload();
  await openProject(page);
  await showTab(page, "assets");
  const chooser = page.waitForEvent("filechooser");
  await content(page, "assets").getByRole("button", { name: "导入", exact: true }).click();
  await (await chooser).setFiles([file("两秒.mp4", "clip.mp4", "video/mp4")]);
  await page.waitForFunction(() => "isEncoding" in window, undefined, BACK);
  await loseGraphics(page);
  await page.waitForTimeout(1500);
  await page.evaluate(() => (window as unknown as { goOn: () => void }).goOn());
  const picture = resourcesIn(page, "assets").locator("canvas");
  await expect(picture).toHaveCount(1, BACK);
  await waitSaved(page);
  // The strip it opens with now is the one that was kept.
  await page.reload();
  await expect(tab(page, "preview")).toBeVisible(BACK);
  await showTab(page, "assets");
  await expect(picture).toHaveCount(1, BACK);
  await page.evaluate(() => (window as unknown as { goOn: () => void }).goOn());
  await expect
    .poll(
      () =>
        picture.evaluate((canvas: HTMLCanvasElement) => {
          const { width, height } = canvas;
          const copy = new OffscreenCanvas(width, height).getContext("2d");
          copy?.drawImage(canvas, 0, 0);
          const data = copy?.getImageData(0, 0, width, height).data ?? [];
          let colored = 0;
          for (let at = 0; at < data.length; at += 4) {
            if (Math.max(data[at] ?? 0, data[at + 1] ?? 0, data[at + 2] ?? 0) > 120) colored += 1;
          }
          return colored / (width * height);
        }),
      BACK,
    )
    .toBeGreaterThan(0.3);
});

test("it stops where the card goes time and again, says so, and comes back when asked", async ({
  page,
}) => {
  test.setTimeout(240_000);
  await openProject(page);
  const before = await shown(page);
  const again = content(page, "preview").getByRole("button", { name: "重新启动预览", exact: true });
  for (let loss = 1; loss <= 5; loss += 1) {
    await loseGraphics(page);
    if (loss < 5) {
      await page.waitForTimeout(500);
      await expect.poll(() => shown(page), BACK).toEqual(before);
      await expect(again).toHaveCount(0);
    }
  }
  await expect(again).toBeVisible(BACK);
  await expect(content(page, "preview").getByText(/显卡/)).toBeVisible();
  await again.click();
  await expect.poll(() => shown(page), BACK).toEqual(before);
  await expect(again).toHaveCount(0);
});
