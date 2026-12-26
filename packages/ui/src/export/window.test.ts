import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CLOSES_AFTER_MS, pictureInPictureWindows } from "./window.ts";

/** A window as the browser gives one, as far as closing it goes. */
function browser() {
  const close = vi.fn(() => opened.dispatchEvent(new Event("pagehide")));
  const opened = Object.assign(new EventTarget(), {
    document: { documentElement: {}, head: { append: () => {} } },
    close,
  });
  vi.stubGlobal("documentPictureInPicture", { requestWindow: async () => opened });
  vi.stubGlobal("document", { documentElement: { lang: "zh-CN" }, querySelectorAll: () => [] });
  const stop = vi.fn();
  return { opened, close, stop, windows: pictureInPictureWindows(() => stop) };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the window of an export that is over", () => {
  it("closes once what is in it left, and does nothing for people until then", async () => {
    const { close, stop, windows } = browser();
    const place = await windows.open();
    const left = Promise.withResolvers<void>();
    place?.close(left.promise);
    expect(stop).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(CLOSES_AFTER_MS - 1);
    expect(close).not.toHaveBeenCalled();
    left.resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(close).toHaveBeenCalledTimes(1);
    await place?.closed;
    await vi.advanceTimersByTimeAsync(CLOSES_AFTER_MS);
    expect(close).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it("does not wait for ever", async () => {
    const { close, windows } = browser();
    const place = await windows.open();
    place?.close(new Promise(() => {}));
    await vi.advanceTimersByTimeAsync(CLOSES_AFTER_MS);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("is left alone where it went meanwhile, as when another one took its place", async () => {
    const { opened, close, windows } = browser();
    const place = await windows.open();
    place?.close(new Promise(() => {}));
    opened.dispatchEvent(new Event("pagehide"));
    await place?.closed;
    await vi.advanceTimersByTimeAsync(CLOSES_AFTER_MS);
    expect(close).not.toHaveBeenCalled();
  });
});
