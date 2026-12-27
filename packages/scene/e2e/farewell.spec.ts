import { test, type Page } from "@playwright/test";
import { expect, openLab, pageScene } from "./support.ts";

test.beforeEach(({ page }) => openLab(page));

/** Its code keeps count, so that it cannot go back without starting over. */
const COUNTING = `<!doctype html><p id="count"></p><script>
  let count = 0;
  const step = () => {
    document.getElementById("count").textContent = count += 1;
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
</script>`;

const leaving = (page: Page) => page.evaluate(() => window.lab.call("leaving")) as Promise<number>;

type Slow = typeof globalThis & { slow(): void; block(ms: number): void };

/**
 * A scene that takes this long over each frame from now on. It stands still for real, which code of
 * a scene cannot do by itself: no time passes for it within a frame.
 */
async function slowScene(page: Page, frameMs: number) {
  await page.addInitScript(() => {
    const now = performance.now.bind(performance);
    const block = (ms: number) => {
      const until = now() + ms;
      while (now() < until);
    };
    Object.assign(window, { block });
  });
  const scene = await pageScene(
    page,
    `<!doctype html><script>
      let isSlow = false;
      aq.frame(() => {
        if (!isSlow) return;
        block(${frameMs});
      });
      window.slow = () => (isSlow = true);
    </script>`,
  );
  await scene.seek(0);
  await (await scene.frame()).evaluate(() => (globalThis as Slow).slow());
  return scene;
}

/**
 * Closes it in the middle of a frame, and says how long it was there after that. All of it within
 * the page: Playwright looks into each frame between two steps, and waits for one that is stuck.
 */
const closeOnTheWay = (page: Page, { id }: { readonly id: number }) =>
  page.evaluate(async (scene) => {
    const { lab } = window;
    const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
    const seeking = lab.call("seek", scene, 5);
    await wait(300);
    const started = performance.now();
    await lab.call("close", scene);
    while ((await lab.call("leaving")) !== 0) await wait(20);
    return { reached: await seeking, stayed: performance.now() - started };
  }, id);

test.describe("a scene that nobody needs any more", () => {
  test("goes as soon as it says so, with another one there that took over from it", async ({
    page,
  }) => {
    const scene = await pageScene(page, COUNTING);
    await scene.seek(60);
    const old = await scene.frame();
    expect(await leaving(page)).toBe(0);
    expect(await scene.seek(20)).toBe(true);
    const started = Date.now();
    await expect.poll(() => leaving(page), { intervals: [20] }).toBe(0);
    expect(Date.now() - started).toBeLessThan(1000);
    expect(old.isDetached()).toBe(true);
    expect((await scene.info()).frames).toBe(1);
    expect(await scene.problems()).toEqual([]);
    expect((await scene.info()).failures).toEqual([]);
  });

  test("goes right away while it plays, too", async ({ page }) => {
    const scene = await pageScene(page, COUNTING);
    await scene.seek(0);
    await scene.call("play", 0);
    const frame = await scene.frame();
    const count = () => frame.evaluate(() => Number(document.getElementById("count")?.textContent));
    await expect.poll(count).toBeGreaterThan(5);
    const started = Date.now();
    await scene.call("close");
    await expect.poll(() => leaving(page), { intervals: [20] }).toBe(0);
    expect(Date.now() - started).toBeLessThan(1000);
    expect(frame.isDetached()).toBe(true);
  });

  test("goes only after the frame it is at, however long that takes to draw", async ({ page }) => {
    const scene = await slowScene(page, 3500);
    const { reached, stayed } = await closeOnTheWay(page, scene);
    expect(reached).toBe(false);
    // A normal page never sends a picture, so there is nothing to wait for.
    const isPlain = test.info().project.metadata.stage === "plain";
    expect(stayed).toBeGreaterThan(isPlain ? 0 : 2700);
    expect(stayed).toBeLessThan(isPlain ? 1000 : 5000);
  });

  test("goes right after its last picture", async ({ page }) => {
    const scene = await pageScene(page, `<!doctype html><p>still</p>`);
    await scene.seek(5);
    const started = Date.now();
    await scene.call("close");
    await expect.poll(() => leaving(page), { intervals: [20] }).toBe(0);
    expect(Date.now() - started).toBeLessThan(1000);
  });
});
