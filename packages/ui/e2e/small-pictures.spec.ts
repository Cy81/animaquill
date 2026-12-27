import { readFileSync } from "node:fs";
import { crc32, deflateSync } from "node:zlib";
import type { Page } from "@playwright/test";
import { clips } from "./property-helpers.ts";
import { compositor, content, expect, resourcesIn, showTab, test } from "./support.ts";

/**
 * Pictures with more pixels than the preview has room for. The photo is what tells here: Chrome makes
 * the frames of a video it decoded itself small evenly, and Firefox and graphics cards do not.
 */

/**
 * A photo of 4000 by 2250 of black and white lines next to each other: one pixel wide in its upper
 * half and two in the lower one. `stripes.webm` is the same in 3840 by 2160.
 */
function stripes(): Buffer {
  const [width, height] = [4000, 2250];
  const chunk = (type: string, data: Buffer) => {
    const named = Buffer.concat([Buffer.from(type, "latin1"), data]);
    const [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
    length.writeUInt32BE(data.length);
    sum.writeUInt32BE(crc32(named));
    return Buffer.concat([length, named, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  // A byte for each pixel, which is how light it is.
  header.set([8, 0, 0, 0, 0], 8);
  const line = (wide: number) =>
    Buffer.from(
      Array.from({ length: width + 1 }, (_, at) => (Math.ceil(at / wide) % 2 === 1 ? 255 : 0)),
    ).fill(0, 0, 1);
  const lines = Buffer.concat(
    Array.from({ length: height }, (_, at) => line(at < height / 2 ? 1 : 2)),
  );
  return Buffer.concat([
    Buffer.from("\x89PNG\r\n\x1a\n", "latin1"),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(lines)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** How wide the preview draws, and the darkest and the lightest there is in the middle of it. */
const shadesIn = async (page: Page) =>
  (await compositor(page)).evaluate(() => {
    const canvas = document.querySelector("canvas") as HTMLCanvasElement;
    const { width, height } = canvas;
    const [across, down] = [Math.floor(width / 2), Math.floor(height / 2)];
    const copy = new OffscreenCanvas(across, down);
    const context = copy.getContext("2d", { willReadFrequently: true });
    context?.drawImage(canvas, -Math.floor(width / 4), -Math.floor(height / 4));
    const data = context?.getImageData(0, 0, across, down).data ?? [];
    let [darkest, lightest] = [255, 0];
    for (let at = 1; at < data.length; at += 4) {
      darkest = Math.min(darkest, data[at] as number);
      lightest = Math.max(lightest, data[at] as number);
    }
    return { width, darkest, lightest };
  });

const large = {
  "a photo": () => ({ name: "条纹.png", mimeType: "image/png", buffer: stripes() }),
  "a video of 4K": () => ({
    name: "条纹.webm",
    mimeType: "video/webm",
    buffer: readFileSync(new URL("./fixtures/stripes.webm", import.meta.url)),
  }),
};
for (const [name, file] of Object.entries(large)) {
  test(`${name}: fine lines are an even gray in a small preview`, async ({ page }) => {
    await showTab(page, "assets");
    const chooser = page.waitForEvent("filechooser");
    await content(page, "assets").getByRole("button", { name: "导入" }).click();
    await (await chooser).setFiles(file());
    await resourcesIn(page, "assets").first().dblclick();
    await expect(clips(page)).toHaveCount(1);
    const seen = new Set<number>();
    for (const [width, height] of [
      [1440, 900],
      [1180, 760],
      [1900, 1000],
    ] as const) {
      await page.setViewportSize({ width, height });
      // It draws at the new size once the window stands still for a moment.
      await expect
        .poll(async () => {
          const { width: drawn, darkest, lightest } = await shadesIn(page);
          if (seen.has(drawn)) return "the size before";
          if (darkest < 110 || lightest > 145) return `${darkest} to ${lightest} at ${drawn}`;
          seen.add(drawn);
          return "even";
        })
        .toBe("even");
    }
    expect(Math.max(...seen)).toBeLessThan(1900);
  });
}
