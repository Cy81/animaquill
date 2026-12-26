import type { Page } from "@playwright/test";

/**
 * How to start a browser with a graphics card that the processor stands in for. Without one, as the
 * browsers of the other tests run, pictures are kept in memory and there is nothing to lose.
 */
export const emulatedCard = {
  ignoreDefaultArgs: ["--hide-scrollbars"],
  args: [
    "--site-per-process",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
    "--enable-gpu-rasterization",
    "--enable-accelerated-2d-canvas",
    // Some tests take it away more often than people ever see: the browser would go without one.
    "--disable-gpu-process-crash-limit",
  ],
  ...(process.env["AQ_CHROME"] && { executablePath: process.env["AQ_CHROME"] }),
};

/**
 * Ends the process that draws for all pages, as a new driver does, or waking up a computer. What
 * canvases hold is gone, and so are pictures made from them. The browser starts another one itself.
 */
export async function loseGraphics(page: Page): Promise<void> {
  const session = await page.context().browser()?.newBrowserCDPSession();
  if (!session) throw new Error("Only a browser that this test started can lose it");
  // The answer never comes: what was asked is gone.
  await session.send("Browser.crashGpuProcess" as never).catch(() => {});
  await session.detach().catch(() => {});
}
