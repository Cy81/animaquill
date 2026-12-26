import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GraphicsWatch, isCardToBlame } from "./graphics-watch.ts";

/** Canvases as a browser has them, as far as whether something is on them goes. */
function browser({
  readBack = (alpha: number): number | undefined => alpha,
  offscreen = true,
} = {}) {
  const elements: FakeCanvas[] = [];
  const inCard: FakeCanvas[] = [];
  class FakeCanvas extends EventTarget {
    alpha = 0;
    reads = 0;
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
