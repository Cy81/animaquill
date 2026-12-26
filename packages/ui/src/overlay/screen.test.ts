import { transformPoint } from "@animaquill/core";
import { describe, expect, it } from "vitest";
import { drawSize, scaledSize } from "../preview/draw-size.ts";
import { pixelsOn, placePicture, worldToScreen } from "./screen.ts";

const HD = { width: 1920, height: 1080 };
const camera = {};

describe("where the picture is on the screen", () => {
  it("fills a frame of its shape that is smaller than the full resolution", () => {
    expect(placePicture({ width: 960, height: 540 }, { full: HD })).toEqual({
      x: 0,
      y: 0,
      width: 960,
      height: 540,
    });
  });

  it("is never larger than the full resolution, in the middle of a frame that has more room", () => {
    expect(placePicture({ width: 2400, height: 1400 }, { full: HD })).toEqual({
      x: 240,
      y: 160,
      width: 1920,
      height: 1080,
    });
  });

  it("keeps its shape in a frame of another shape, in the middle of it", () => {
    expect(placePicture({ width: 960, height: 1000 }, { full: HD })).toEqual({
      x: 0,
      y: 230,
      width: 960,
      height: 540,
    });
    const tall = { width: 1080, height: 1920 };
    expect(placePicture({ width: 960, height: 540 }, { full: tall })).toEqual({
      x: 328,
      y: 0,
      width: 304,
      height: 540,
    });
  });

  it.each([1, 1.25, 1.5, 2, 3])("has its edges on pixels of a screen of %d", (ratio) => {
    const formats = [HD, { width: 1080, height: 1920 }, { width: 1366, height: 769 }];
    for (const full of formats) {
      for (let width = 300; width < 340; width += 1) {
        const { x, y, ...size } = placePicture({ width, height: 471 }, { full }, ratio);
        for (const edge of [x, y, size.width, size.height]) {
          expect(Math.abs(edge * ratio - Math.round(edge * ratio))).toBeLessThan(1e-6);
        }
        // And stays within half a pixel of where it would be without that.
        expect(Math.abs(x + size.width / 2 - width / 2) * ratio).toBeLessThanOrEqual(0.5 + 1e-6);
        expect(Math.abs(y + size.height / 2 - 471 / 2) * ratio).toBeLessThanOrEqual(0.5 + 1e-6);
        const drawn = drawSize({ full, quality: 1, screen: pixelsOn(size, ratio), moving: true });
        if (size.width * ratio <= full.width) expect(drawn).toEqual(pixelsOn(size, ratio));
      }
    }
  });
});

describe("from the world to the screen", () => {
  it.each([1, 0.5, 0.25])("puts the stage on the picture at a quality of %d", (scale) => {
    const shown = scaledSize(1920, 1080, scale);
    const matrix = worldToScreen(
      { camera },
      { frame: { width: 960, height: 540 }, full: HD, shown },
      0,
    );
    if (!matrix) throw new Error("no matrix");
    const middle = transformPoint(matrix, { x: 0, y: 0 });
    const corner = transformPoint(matrix, { x: 960, y: 540 });
    expect(middle.x).toBeCloseTo(480, 9);
    expect(middle.y).toBeCloseTo(270, 9);
    expect(corner.x).toBeCloseTo(960, 9);
    expect(corner.y).toBeCloseTo(540, 9);
  });

  it("follows what the compositor draws of an odd format at a lower quality", () => {
    const full = { width: 1366, height: 769 };
    const shown = scaledSize(1366, 769, 0.25);
    expect(shown).toEqual({ width: 342, height: 192 });
    const frame = { width: 700, height: 500 };
    const matrix = worldToScreen({ camera }, { frame, full, shown }, 0);
    if (!matrix) throw new Error("no matrix");
    const rect = placePicture(frame, { full });
    // Fewer pixels are a little off the shape of the full picture, and show a little more of the
    // world at the sides: 192 pixels high is 5.625 units a pixel, and the middle is pixel 171.
    const scale = rect.width / 342;
    const down = rect.height / 192;
    expect(Math.abs(scale - down)).toBeLessThan(0.01);
    const middle = transformPoint(matrix, { x: 0, y: 0 });
    expect(middle.x).toBeCloseTo(rect.x + rect.width / 2, 9);
    expect(middle.y).toBeCloseTo(rect.y + rect.height / 2, 9);
    const stageLeft = (-1366 * (1080 / 769)) / 2;
    const left = transformPoint(matrix, { x: stageLeft, y: 0 });
    expect(left.x).toBeCloseTo(rect.x + (171 + stageLeft / 5.625) * scale, 9);
    expect(transformPoint(matrix, { x: 0, y: 540 }).y).toBeCloseTo(rect.y + rect.height, 9);
  });

  it("is nothing while there is no room, or no picture", () => {
    const sizes = { full: HD, shown: HD };
    expect(
      worldToScreen({ camera }, { ...sizes, frame: { width: 0, height: 0 } }, 0),
    ).toBeUndefined();
    const nothing = { width: 0, height: 0 };
    expect(worldToScreen({ camera }, { frame: HD, full: HD, shown: nothing }, 0)).toBeUndefined();
  });
});
