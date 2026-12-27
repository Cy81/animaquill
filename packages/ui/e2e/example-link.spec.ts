import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import { askBox, projectCard, projectList } from "./start-support.ts";
import { chooseFromMenu, createProject, editorReady, expect, tab, test } from "./support.ts";

/**
 * A link that opens an example, as the buttons of the home page have them (`/?example=<id>`): for
 * many people the first they see of the editor. Something shows at once, it opens once, and what
 * they had before stays.
 */

test.use({ withProject: false });

const ID = "one-thing";
const NAME = "三十秒讲一件事";
const FOLDER = fileURLToPath(new URL(`../../web/examples/${ID}/`, import.meta.url));
const INDEX = {
  version: 1,
  examples: [
    {
      id: ID,
      ...JSON.parse(readFileSync(`${FOLDER}example.json`, "utf8")),
      files: readdirSync(`${FOLDER}project`, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => `${entry.parentPath}/${entry.name}`.slice(`${FOLDER}project/`.length)),
    },
  ],
};

/** The examples of a server that takes its time. `asked`: the paths the page wanted of it. */
async function serveExamples(
  page: Page,
  { wait = 0, breaks }: { wait?: number; breaks?: () => boolean } = {},
) {
  const asked: string[] = [];
  await page.route("**/examples/**", async (route) => {
    const path = decodeURIComponent(new URL(route.request().url()).pathname);
    asked.push(path);
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    if (path === "/examples/index.json") return route.fulfill({ json: INDEX });
    if (path.includes("/project/") && breaks?.()) return route.fulfill({ status: 503 });
    return route.fulfill({
      body: readFileSync(`${FOLDER}${path.slice(`/examples/${ID}/`.length)}`),
    });
  });
  return asked;
}

const notice = (page: Page, text: string) => page.getByText(text, { exact: true });
const atStart = (url: URL) => url.pathname === "/" && url.search === "";

test("opens the example at once, a single time, and leaves the projects there were", async ({
  page,
}) => {
  await createProject(page, "原来的");
  await serveExamples(page, { wait: 400 });
  // The frames in which people saw the start page with nothing on its way, before anything was.
  await page.addInitScript(() => {
    const seen = { bare: 0, waiting: false };
    Object.assign(window, { seenStart: seen });
    const look = () => {
      if (document.querySelector("dialog[open]")) seen.waiting = true;
      else if (document.querySelector('[data-testid="start-ask"]')) seen.bare += 1;
      if (!seen.waiting) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.goto(`/?example=${ID}`);
  await expect(page.getByRole("dialog", { name: "正在打开示例" })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("opening.png") });
  await expect(page).toHaveTitle(`${NAME} - AnimaQuill`);
  await expect(tab(page, "preview")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const seen = await page.evaluate(
    () => (window as unknown as { seenStart: { bare: number; waiting: boolean } }).seenStart,
  );
  expect(seen).toEqual({ bare: 0, waiting: true });

  const { pathname, search } = new URL(page.url());
  expect(pathname).toMatch(/^\/p\/[^/]+$/);
  expect(search).toBe("");
  await page.reload();
  await editorReady(page);
  await expect(page).toHaveTitle(`${NAME} - AnimaQuill`);
  expect(new URL(page.url()).pathname).toBe(pathname);
  await chooseFromMenu(page, "文件", "关闭项目");
  await expect(projectCard(page, NAME)).toHaveCount(1);
  await expect(projectCard(page, "原来的")).toHaveCount(1);
  await expect(projectList(page).locator("li[data-project]")).toHaveCount(2);
});

test("still opens where people reload while it is on its way, and once", async ({ page }) => {
  await serveExamples(page, { wait: 800 });
  await page.goto(`/?example=${ID}`);
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.reload();
  await expect(page).toHaveTitle(`${NAME} - AnimaQuill`);
  await chooseFromMenu(page, "文件", "关闭项目");
  await expect(projectList(page).locator("li[data-project]")).toHaveCount(1);
});

test("stays on the start page where there is no such example", async ({ page }) => {
  const asked = await serveExamples(page);
  await page.goto(`/?example=${encodeURIComponent("../secret")}`);
  await expect(notice(page, "没有找到这个示例，可以在开始页另选一个。")).toBeVisible();
  await expect(askBox(page)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(atStart);
  expect(asked.filter((path) => path.includes("secret"))).toEqual([]);
  await page.screenshot({ path: test.info().outputPath("missing.png") });
});

test("says so where the example does not come, and tries again", async ({ page, problems }) => {
  let isDown = true;
  await serveExamples(page, { breaks: () => isDown });
  await page.goto(`/?example=${ID}`);
  await expect(notice(page, "示例没有取下来，检查网络后再试一次。")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(atStart);
  await page.screenshot({ path: test.info().outputPath("unreachable.png") });
  isDown = false;
  await page.getByRole("button", { name: "重试", exact: true }).click();
  await expect(page).toHaveTitle(`${NAME} - AnimaQuill`);
  // The browser says of each file that it did not come.
  const others = problems.filter((problem) => !problem.includes("503"));
  problems.splice(0, problems.length, ...others);
});
