/**
 * The line along the bottom of the ruler: nothing while everything plays well, and where something
 * does not, what is to blame and what people can do about it right there. That of a video that is
 * too large is in `proxies.spec.ts`.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Locator, Page } from "@playwright/test";
import { addAnthropic, closeSettings } from "./ai-support.ts";
import { canCapture, goTo, importFolder, openForScenes, projectFolder } from "./scene-support.ts";
import { content, expect, test } from "./support.ts";

const launchOptions = {
  args: ["--site-per-process", "--enable-experimental-web-platform-features"],
  ...(process.env["AQ_CHROME"] && { executablePath: process.env["AQ_CHROME"] }),
};
test.use({ launchOptions });
test.setTimeout(150_000);

const bar = (page: Page) =>
  content(page, "timeline").getByRole("group", { name: "播放得不好的地方" });
const stretches = (page: Page) => bar(page).getByRole("button");
const bubble = (page: Page, name: RegExp) => page.getByRole("dialog", { name });
const toggle = (page: Page, name: "播放" | "暂停") =>
  content(page, "preview").getByRole("button", { name, exact: true });

/** Plays from the start until the playhead has passed this many seconds. */
async function playPast(page: Page, seconds: number) {
  await goTo(page, "0");
  await toggle(page, "播放").click();
  const playhead = content(page, "timeline").getByRole("slider", { name: "播放头" });
  await expect
    .poll(async () => Number(await playhead.getAttribute("aria-valuenow")), { timeout: 60_000 })
    .toBeGreaterThan(seconds * 30);
  const pause = toggle(page, "暂停");
  if (await pause.isVisible()) await pause.click();
}

/**
 * Plays until the ruler says something: seconds in which the page stood still say nothing, which may
 * be all of them on a busy computer. The first one never does.
 */
const playUntilSlow = (page: Page) =>
  expect(async () => {
    await playPast(page, 5);
    await expect(stretches(page).first()).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 80_000 });

/** Keeps the page of a scene busy for real milliseconds: its own clock follows the timeline. */
const giveBurn = (page: Page) =>
  page.addInitScript(() => {
    const now = performance.now.bind(performance);
    Object.assign(window, {
      burn(ms: number) {
        const until = now() + ms;
        while (now() < until);
      },
    });
  });

const scene = (code: string) => ({
  "index.html": `<style>body{margin:0;background:#206}</style><h1>星</h1><script>${code}</script>`,
});
const SLOW = scene("aq.frame(() => burn(80));");
const FAST = scene(
  "aq.frame((at) => { document.body.style.background = at % 1 > 0.5 ? '#206' : '#602'; });",
);

/** Small, so that a machine without a graphics card draws it in time. */
const FORMAT = { id: "small", name: "小屏", width: 320, height: 180, fps: "30" };

/** Opens a project with a clip of eight seconds of this scene. */
async function openWith(page: Page, files: Readonly<Record<string, string>>, entry = "index.html") {
  await giveBurn(page);
  await openForScenes(page);
  const folder = projectFolder({ stars: files }, [{ duration: "8" }], FORMAT, {
    stars: { name: "星空", entry },
  });
  await importFolder(page, folder);
  await expect(content(page, "timeline").getByRole("option")).toHaveCount(1);
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("Not on the page");
  return box;
}

/** The middle of a stretch, where its line is: the ruler under it has the pointer. */
async function lineOf(page: Page) {
  const box = await boxOf(stretches(page).first());
  return { x: box.x + box.width / 2, y: box.y + box.height - 2, width: box.width };
}

async function clickLine(page: Page) {
  const { x, y } = await lineOf(page);
  await page.mouse.click(x, y);
}

test.describe("a scene", () => {
  test.skip(!canCapture, "scenes draw in the preview only where the browser captures them");

  test("that keeps up leaves the ruler as it was", async ({ page }) => {
    await openWith(page, FAST);
    await playPast(page, 5);
    await expect(bar(page)).toHaveCount(0);
  });

  test("that takes 80 ms for a frame shows on the ruler, by its name, and goes to AI", async ({
    page,
  }) => {
    await openWith(page, SLOW);
    await expect(bar(page)).toHaveCount(0);
    await playUntilSlow(page);
    await expect(stretches(page).first()).toHaveAccessibleName(/^掉帧 · 0:0[1-5] – 0:0[2-8]$/);
    // Pointing at it opens the bubble, without taking the focus, and leaving closes it.
    const line = await lineOf(page);
    const words = bubble(page, /^掉帧/);
    await page.mouse.move(line.x, line.y, { steps: 3 });
    await expect(words.getByText(/^场景「星空」每秒只画出 \d+ 张$/)).toBeVisible();
    await expect(words.locator(":focus")).toHaveCount(0);
    await page.mouse.move(line.x, line.y + 300, { steps: 3 });
    await expect(words).toHaveCount(0);
    // From the keyboard it stays open, with the focus in it, and gives it back.
    await stretches(page).first().focus();
    await page.keyboard.press("Enter");
    // Fewer pixels help where getting the picture takes the time, and the code cannot.
    await expect(words.getByRole("button", { name: "降低画质" })).toBeFocused();
    const optimize = words.getByRole("button", { name: "让 AI 优化" });
    await expect(optimize).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(words).toHaveCount(0);
    await expect(stretches(page).first()).toBeFocused();
    // What AI gets is written, and people send it.
    await addAnthropic(page, "sk-ant-test-0123456789abcdef", "claude-test");
    await closeSettings(page);
    await clickLine(page);
    await optimize.click();
    await expect(words).toHaveCount(0);
    const draft = content(page, "chat").getByRole("textbox", { name: /给 AI 发消息/ });
    await expect(draft).toContainText("星空");
    await expect(draft).toContainText(/每秒只画出 \d+ 张，应该有 30 张/);
    await expect(draft).toBeFocused();
  });

  test("is judged also under an image whose file is missing", async ({ page }) => {
    await page.addInitScript(() => {
      const heard = { judged: 0, asked: 0 };
      Object.assign(window, { heard });
      addEventListener("message", ({ data }) => {
        if (data?.type === "health") heard.judged += data.second.judged;
        if (data?.type === "needs") heard.asked += 1;
      });
    });
    await openForScenes(page);
    const folder = projectFolder(
      { stars: FAST },
      [{ duration: "8" }, { duration: "8", above: true }],
      FORMAT,
    );
    const path = join(folder, "timelines/main/timeline.json");
    const timeline = JSON.parse(readFileSync(path, "utf8"));
    timeline.tracks[1].clips[0].source = { kind: "image", media: { asset: "logo" } };
    writeFileSync(path, JSON.stringify(timeline));
    const logo = {
      name: "角标.png",
      kind: "image",
      path: "assets/logo.png",
      hash: `sha256-${"A".repeat(43)}`,
      size: 70,
      info: { width: 1, height: 1 },
    };
    writeFileSync(join(folder, "assets.json"), JSON.stringify({ assets: { logo } }));
    await importFolder(page, folder);
    await page
      .getByRole("dialog", { name: "项目已导入" })
      .getByRole("button", { name: "关闭" })
      .click();
    const heard = () =>
      page.evaluate(
        () => (window as unknown as { heard: { judged: number; asked: number } }).heard,
      );
    // Seconds in which the page stood still say nothing.
    await expect(async () => {
      await playPast(page, 4);
      expect((await heard()).judged).toBeGreaterThan(1);
    }).toPass({ timeout: 60_000 });
    // Not for each frame.
    expect((await heard()).asked).toBe(1);
  });

  test("shows on a line that takes nothing from the ruler under it", async ({ page }) => {
    await openWith(page, SLOW);
    await playUntilSlow(page);
    const timeline = content(page, "timeline");
    const frameOf = async (name: string) =>
      Number(await timeline.getByRole("slider", { name }).getAttribute("aria-valuenow"));
    await expect(stretches(page).first()).toBeVisible();
    await goTo(page, "0");
    const { x, y } = await lineOf(page);
    // A click goes there, as anywhere on the ruler, and says what is wrong there.
    await page.mouse.click(x, y);
    const words = bubble(page, /^掉帧/);
    await expect(words).toBeVisible();
    const clicked = await frameOf("播放头");
    expect(clicked).toBeGreaterThan(30);
    await page.keyboard.press("Escape");
    await expect(words).toHaveCount(0);
    const drag = async (from: number, to: number) => {
      await page.mouse.move(from, y);
      await page.mouse.down();
      await page.mouse.move(to, y, { steps: 5 });
      await page.mouse.up();
    };
    // A drag from it takes the playhead along, and then the in point that is right there.
    await drag(x, x + 60);
    expect(await frameOf("播放头")).toBeGreaterThan(clicked);
    await drag(x + 60, x);
    expect(await frameOf("播放头")).toBe(clicked);
    await page.keyboard.press("i");
    expect(await frameOf("入点")).toBe(clicked);
    await drag(x, x + 60);
    expect(await frameOf("入点")).toBeGreaterThan(clicked);
    expect(await frameOf("播放头")).toBe(clicked);
    await expect(words).toHaveCount(0);
  });

  test("that stopped shows as what cannot play", async ({ page }) => {
    await openWith(page, scene(""), "没有.html");
    await page
      .getByRole("dialog", { name: "项目已导入" })
      .getByRole("button", { name: "关闭" })
      .click();
    await goTo(page, "1");
    await clickLine(page);
    const words = bubble(page, /^不能播放 · 0:00 – 0:08$/);
    await expect(words).toContainText("星空");
    await expect(words.getByRole("button", { name: "让 AI 修" })).toBeVisible();
  });
});
