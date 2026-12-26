import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { followCanvas, GIVE_BACK_MS, keepDrawn } from "./canvas-life.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function setup() {
  const canvas = new EventTarget();
  const back = vi.fn();
  const gone = vi.fn();
  const stop = followCanvas(canvas, { back, gone });
  const say = (type: string) => canvas.dispatchEvent(new Event(type, { cancelable: true }));
  return { back, gone, stop, say };
}

it("says that a canvas is there again, and asks for no other one", () => {
  const { back, gone, say } = setup();
  // Prevented, the browser would not give it back.
  expect(say("contextlost")).toBe(true);
  vi.advanceTimersByTime(GIVE_BACK_MS - 1);
  say("contextrestored");
  expect(back).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(GIVE_BACK_MS);
  expect(gone).not.toHaveBeenCalled();
});

it("asks for another one when it does not come back", () => {
  const { back, gone, say } = setup();
  say("contextlost");
  vi.advanceTimersByTime(GIVE_BACK_MS);
  expect(gone).toHaveBeenCalledTimes(1);
  expect(back).not.toHaveBeenCalled();
});

it("knows one that went before it was followed anew", () => {
  const canvas = new EventTarget();
  followCanvas(canvas, { back: () => {}, gone: () => {} })();
  const stop = followCanvas(canvas, { back: () => {}, gone: () => {} });
  canvas.dispatchEvent(new Event("contextlost"));
  stop();
  const gone = vi.fn();
  followCanvas(canvas, { back: () => {}, gone });
  vi.advanceTimersByTime(GIVE_BACK_MS);
  expect(gone).toHaveBeenCalledTimes(1);
});

it("stops", () => {
  const { back, gone, stop, say } = setup();
  say("contextlost");
  stop();
  say("contextrestored");
  vi.advanceTimersByTime(GIVE_BACK_MS);
  expect(back).not.toHaveBeenCalled();
  expect(gone).not.toHaveBeenCalled();
});

it("draws again on one that is back, and ends what was there before", () => {
  const canvas = new EventTarget();
  const end = vi.fn();
  const draw = vi.fn(() => end);
  const stop = keepDrawn(canvas, draw, () => false, vi.fn());
  expect(draw).toHaveBeenCalledTimes(1);
  canvas.dispatchEvent(new Event("contextrestored"));
  expect(end).toHaveBeenCalledTimes(1);
  expect(draw).toHaveBeenCalledTimes(2);
  stop();
  expect(end).toHaveBeenCalledTimes(2);
});

it("ends nothing where something else draws the picture again", () => {
  const canvas = new EventTarget();
  const end = vi.fn();
  const draw = vi.fn(() => end);
  keepDrawn(canvas, draw, () => true, vi.fn());
  canvas.dispatchEvent(new Event("contextrestored"));
  expect(draw).toHaveBeenCalledTimes(1);
  expect(end).not.toHaveBeenCalled();
});
