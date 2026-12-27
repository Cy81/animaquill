import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GraphicsWatch, isCardToBlame } from "./graphics-watch.ts";

/** Canvases as a browser has them, as far as whether something is on them goes. */
function browser({
  readBack = (alpha: number): number | undefined => alpha,
  offscreen = true,
} = {}) {
  const elements: FakeCanvas[] = [];
  const inCard: FakeCanvas[] = [];
  let reads = 0;
  class FakeCanvas extends EventTarget {
    alpha = 0;
    width: number;
    height: number;
    constructor(width = 0, height = 0) {
      super();
      this.width = width;
      this.height = height;
    }
    getContext(_: string, options?: { willReadFrequently?: boolean }) {
      if (!options?.willReadFrequently) inCard.push(this);
      return {
        fillRect: () => (this.alpha = 255),
        clearRect: () => (this.alpha = 0),
        drawImage: (source: FakeCanvas) => {
          this.alpha = Math.max(this.alpha, source.alpha);
        },
        getImageData: () => {
          reads += 1;
          const alpha = readBack(this.alpha);
          if (alpha === undefined) throw new Error("No reading here");
          return { data: [alpha, alpha, alpha, alpha] };
        },
      };
    }
  }
  vi.stubGlobal("document", {
    createElement: () => {
      const canvas = new FakeCanvas();
      elements.push(canvas);
      return canvas;
    },
  });
  vi.stubGlobal("OffscreenCanvas", offscreen ? FakeCanvas : undefined);
  return {
    /** How often anything was read so far, which waits for the card. */
    reads: () => reads,
    /** What was on the canvases is gone. */
    lose: () => {
      for (const canvas of inCard) canvas.alpha = 0;
    },
    tell: () => {
      const event = new Event("contextlost", { cancelable: true });
      for (const canvas of elements) canvas.dispatchEvent(event);
      return event;
    },
    /** As behind another tab, where the canvases of the page hear nothing. */
    tellOffscreen: () => {
      const event = new Event("contextlost", { cancelable: true });
      for (const canvas of inCard) if (!elements.includes(canvas)) canvas.dispatchEvent(event);
    },
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("a watch on the graphics card", () => {
  it("says nothing for as long as nothing happens", () => {
    browser();
    const onLost = vi.fn();
    const watch = new GraphicsWatch(onLost);
    for (let time = 0; time < 5; time += 1) expect(watch.isLost()).toBe(false);
    expect(onLost).not.toHaveBeenCalled();
  });

  it("finds it gone by looking, before the browser said anything", () => {
    const { lose, tell } = browser();
    const onLost = vi.fn();
    const watch = new GraphicsWatch(onLost);
    lose();
    expect(onLost).not.toHaveBeenCalled();
    expect(watch.isLost()).toBe(true);
    expect(watch.isLost()).toBe(true);
    tell();
    expect(onLost).toHaveBeenCalledTimes(1);
  });

  it("reads nothing before the first look, and one pixel for each look after that", () => {
    const { reads, tell } = browser();
    const watch = new GraphicsWatch(() => {});
    expect(reads()).toBe(0);
    watch.isLost();
    const first = reads();
    watch.isLost();
    watch.isLost();
    expect(reads()).toBe(first + 2);
    tell();
    watch.isLost();
    expect(reads()).toBe(first + 2);
  });

  it.each([1, 2, 3, 4, 5, 6, 7])(
    "finds it gone when that happens in the middle of the first look, at read %i",
    (at) => {
      let read = 0;
      const { lose } = browser({
        readBack: (alpha) => {
          read += 1;
          // What this one reads was copied before.
          if (read === at) lose();
          return alpha;
        },
      });
      const onLost = vi.fn();
      const watch = new GraphicsWatch(onLost);
      watch.isLost();
      expect(watch.isLost()).toBe(true);
      expect(onLost).toHaveBeenCalledTimes(1);
    },
  );

  it("hears it behind another tab, where canvases on the page hear nothing, until it is over", () => {
    const { tellOffscreen } = browser();
    const onLost = vi.fn();
    const watch = new GraphicsWatch(onLost);
    const over = new GraphicsWatch(onLost);
    over.dispose();
    tellOffscreen();
    expect(onLost).toHaveBeenCalledTimes(1);
    expect(watch.isLost()).toBe(true);
  });

  it("hears it from the browser, lets that restore the canvas, and stays lost", () => {
    const { tell } = browser();
    const onLost = vi.fn();
    const watch = new GraphicsWatch(onLost);
    expect(tell().defaultPrevented).toBe(false);
    tell();
    expect(onLost).toHaveBeenCalledTimes(1);
    expect(watch.isLost()).toBe(true);
  });

  it.each([
    ["is always full", () => 255],
    ["is always empty", () => 0],
    ["cannot be had", () => undefined],
  ])("goes by the browser alone where what is read %s", (_, readBack) => {
    const { lose, tell } = browser({ readBack });
    const onLost = vi.fn();
    const watch = new GraphicsWatch(onLost);
    lose();
    expect(watch.isLost()).toBe(false);
    tell();
    expect(watch.isLost()).toBe(true);
    expect(onLost).toHaveBeenCalledTimes(1);
  });

  it("goes by the browser alone where what is read is made up", () => {
    let at = 0;
    const made = [3, 200, 90, 250, 255, 7, 140];
    const { tell } = browser({ readBack: () => made[at++ % made.length] });
    const watch = new GraphicsWatch(() => {});
    for (let time = 0; time < 20; time += 1) expect(watch.isLost()).toBe(false);
    tell();
    expect(watch.isLost()).toBe(true);
  });

  it("works without canvases outside of pages", () => {
    const { tell } = browser({ offscreen: false });
    const watch = new GraphicsWatch(() => {});
    expect(watch.isLost()).toBe(false);
    tell();
    expect(watch.isLost()).toBe(true);
  });

  it("says nothing any more once it is over", () => {
    const { lose, tell } = browser();
    const onLost = vi.fn();
    const watch = new GraphicsWatch(onLost);
    watch.dispose();
    lose();
    tell();
    expect(watch.isLost()).toBe(false);
    expect(onLost).not.toHaveBeenCalled();
  });
});

describe("what a failure is blamed on", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("is the graphics card where that is found gone, right away or a moment later", async () => {
    await expect(isCardToBlame(() => true)).resolves.toBe(true);
    let lost = false;
    const blamed = isCardToBlame(() => lost);
    await vi.advanceTimersByTimeAsync(100);
    lost = true;
    await vi.advanceTimersByTimeAsync(400);
    await expect(blamed).resolves.toBe(true);
  });

  it("is what failed where the card is still there after a moment", async () => {
    const blamed = isCardToBlame(() => false);
    await vi.advanceTimersByTimeAsync(500);
    await expect(blamed).resolves.toBe(false);
  });
});
