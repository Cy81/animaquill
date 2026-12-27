import { describe, expect, it } from "vitest";
import type { Context2D } from "./compose.ts";
import { videoPicture, type VideoSampleLike } from "./picture.ts";
import { drawPart, halvingsOf, KeptHalves, PassingHalves, type Drawable } from "./shrink.ts";

const PHOTO = { width: 4000, height: 2250 };

/** Notes what is drawn on what, by name. */
function studio() {
  const log: string[] = [];
  let sheets = 0;
  const contextOf = (name: string, canvas: object, scale = 1) => ({
    canvas,
    getTransform: () => ({ a: scale, b: 0, c: 0, d: scale }),
    drawImage: (image: { name: string }, ...where: number[]) =>
      void log.push(`${image.name} -> ${name}: ${where.join(" ")}`),
  });
  const make = (width: number, height: number) => {
    const name = `sheet ${(sheets += 1)}`;
    const canvas = {
      name,
      width,
      height,
      transferToImageBitmap: () => ({
        name: `${name} kept`,
        width,
        height,
        close: () => void log.push(`close ${name}`),
      }),
    };
    return contextOf(name, canvas) as unknown as OffscreenCanvasRenderingContext2D;
  };
  const target = (scale: number) => contextOf("picture", {}, scale) as unknown as Context2D;
  const photo = (name = "photo", { width, height } = PHOTO): Drawable => ({
    width,
    height,
    draw: (onto, ...where) => onto.drawImage({ name } as unknown as CanvasImageSource, ...where),
  });
  const taken = () => log.splice(0);
  return { make, target, photo, taken };
}

describe("how often a picture is halved", () => {
  it.each([
    [2, 0],
    [0.7, 0],
    [0.5, 0],
    // A hair under a half is a half that did not come out even.
    [0.499, 0],
    [0.48, 1],
    [0.25, 1],
    [0.24, 2],
    [0.19, 2],
    [0.01, 6],
  ])("at %s of its size: %i times, so that never less than half is left to do", (scale, times) => {
    expect(halvingsOf(scale, PHOTO)).toBe(times);
  });

  it("has an end, however small it gets", () => {
    expect(halvingsOf(1e-9, { width: 8, height: 2 })).toBe(3);
    expect(halvingsOf(0, PHOTO)).toBe(0);
    expect(halvingsOf(Number.NaN, PHOTO)).toBe(0);
  });
});

describe("drawing a picture small", () => {
  const all = { x: 0, y: 0, ...PHOTO };

  it("changes nothing down to half its size", () => {
    const { target, photo, taken } = studio();
    const picture = photo();
    const none = () => {
      throw new Error("Not halved");
    };
    drawPart(target(0.5), picture, none, { x: 10, y: 20, width: 300, height: 200 });
    expect(taken()).toEqual(["photo -> picture: 10 20 300 200 10 20 300 200"]);
  });

  it("draws the same part of the half that fits", () => {
    const { make, target, photo, taken } = studio();
    const halves = new KeptHalves(photo(), make);
    const part = { x: 400, y: 200, width: 2000, height: 1000 };
    drawPart(target(0.2), photo(), (count) => halves.of(count), part);
    expect(taken()).toEqual([
      "photo -> sheet 1: 0 0 4000 2250 0 0 2000 1125",
      "sheet 1 kept -> sheet 2: 0 0 2000 1125 0 0 1000 563",
      `sheet 2 kept -> picture: 100 ${200 * (563 / 2250)} 500 ${1000 * (563 / 2250)} 400 200 2000 1000`,
    ]);
  });

  it("makes the halves of a photo once, and lets go of them with it", () => {
    const { make, target, photo, taken } = studio();
    const halves = new KeptHalves(photo(), make);
    const draw = (scale: number) =>
      drawPart(target(scale), photo(), (count) => halves.of(count), all);
    draw(0.2);
    taken();
    draw(0.19);
    draw(0.4);
    expect(taken().map((line) => line.split(":")[0])).toEqual([
      "sheet 2 kept -> picture",
      "sheet 1 kept -> picture",
    ]);
    halves.close();
    expect(taken()).toEqual(["close sheet 1", "close sheet 2"]);
  });

  it("halves each frame of a video, on the same sheets", () => {
    const { make, target, photo, taken } = studio();
    const halves = new PassingHalves(make);
    for (const name of ["one", "two"]) {
      const frame = photo(name, { width: 3840, height: 2160 });
      halves.of(frame, 2).draw(target(1), 0, 0, 1, 1, 0, 0, 1, 1);
    }
    expect(taken().map((line) => line.split(":")[0])).toEqual([
      "one -> sheet 1",
      "sheet 1 -> sheet 2",
      "sheet 2 -> picture",
      "two -> sheet 1",
      "sheet 1 -> sheet 2",
      "sheet 2 -> picture",
    ]);
  });

  it("makes no sheet anew for the next frame, however many sizes one takes", () => {
    let made = 0;
    const halves = new PassingHalves((width, height) => {
      made += 1;
      return studio().make(width, height);
    });
    const { photo } = studio();
    const frame = (sizes: number) => {
      for (let size = 0; size < sizes; size += 1) {
        halves.of(photo("video", { width: 1000 + 10 * size, height: 600 }), 2);
      }
      halves.end();
    };
    frame(12);
    expect(made).toBe(24);
    frame(12);
    // One that shows only every other frame, as in slow motion, is still there for the next.
    frame(1);
    frame(12);
    expect(made).toBe(24);
    // What nothing took for two frames is let go of.
    frame(1);
    frame(1);
    expect(halves.held).toBe(2);
    frame(12);
    expect(made).toBe(24 + 22);
  });

  it("goes by the pixels a frame has, not by those of the video it stands in for", () => {
    const { make, target, taken } = studio();
    const sample: VideoSampleLike = {
      displayWidth: 960,
      displayHeight: 540,
      rotation: 0,
      flip: false,
      draw: () => {},
      toCanvasImageSource: () => ({ name: "stand-in" }) as unknown as CanvasImageSource,
    };
    const picture = videoPicture(sample, {
      standsFor: { width: 3840, height: 2160 },
      halves: new PassingHalves(make),
    });
    // As small as 768 across, for which it has pixels enough and not too many.
    picture.draw(target(0.2), 0, 0, 3840, 2160);
    expect(taken()).toEqual(["stand-in -> picture: 0 0 960 540 0 0 3840 2160"]);
    picture.draw(target(0.1), 0, 0, 3840, 2160);
    expect(taken()).toEqual([
      "stand-in -> sheet 1: 0 0 960 540 0 0 480 270",
      "sheet 1 -> picture: 0 0 480 270 0 0 3840 2160",
    ]);
    // Quickly, it is drawn as it is however small it gets.
    const quick = videoPicture(sample, {
      standsFor: { width: 3840, height: 2160 },
      halves: new PassingHalves(make),
      quick: true,
    });
    quick.draw(target(0.02), 0, 0, 3840, 2160);
    expect(taken()).toEqual(["stand-in -> picture: 0 0 960 540 0 0 3840 2160"]);
  });
});
