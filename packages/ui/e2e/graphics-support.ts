import type { Frame, Page } from "@playwright/test";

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
    // One browser runs many tests, and holds WebGL back for up to two minutes after the card went twice
    // within two: the next test with a scene would wait for that. See `holdBackWebGl` for it.
    "--disable-domain-blocking-for-3d-apis",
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

/**
 * Canvases of scenes that open from now on get no WebGL, the way Chrome holds it back for two minutes
 * where the graphics card went away twice: from the sites that had some, so not from a compositor,
 * and an `OffscreenCanvas` still gets it. Each time a scene gets none it says HELD in the console.
 * Gives what ends it, everywhere.
 */
export async function holdBackWebGl(page: Page): Promise<() => Promise<void>> {
  const context = page.context();
  await context.addInitScript(() => {
    if (location.pathname !== "/scene.html") return;
    Object.assign(globalThis, { isWebGlHeld: true });
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      ...given: unknown[]
    ) {
      const isHeld = String(given[0]).includes("webgl") && Reflect.get(globalThis, "isWebGlHeld");
      if (!isHeld) return Reflect.apply(getContext, this, given);
      const statusMessage = "Web page caused context loss and was blocked";
      this.dispatchEvent(new WebGLContextEvent("webglcontextcreationerror", { statusMessage }));
      console.debug("HELD");
      return null;
    } as never;
  });
  return async () => {
    const end = () => void Object.assign(globalThis, { isWebGlHeld: false });
    await context.addInitScript(end);
    // One can be on its way out.
    const endIn = async (frame: Frame) => {
      if (frame.url().endsWith("/scene.html")) await frame.evaluate(end).catch(() => {});
    };
    // One that is just opening got its scripts before this one was among them, and does not have its
    // address yet. It would go without for good.
    for (const one of context.pages()) one.on("framenavigated", (frame) => void endIn(frame));
    await Promise.all(context.pages().flatMap((one) => one.frames().map(endIn)));
  };
}
