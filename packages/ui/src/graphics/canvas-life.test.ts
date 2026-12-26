import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { followCanvas, GIVE_BACK_MS, hideLost, keepDrawn } from "./canvas-life.ts";

/** What the browser does before it paints next. */
let beforePaint: (() => void)[] = [];
const paint = () => {
  for (const run of beforePaint.splice(0)) run();
};

beforeEach(() => {
  vi.useFakeTimers();
  beforePaint = [];
  vi.stubGlobal("requestAnimationFrame", (run: () => void) => beforePaint.push(run));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const newCanvas = () =>
  Object.assign(new EventTarget(), {
    dataset: {},
    getContext: () => null,
  }) as unknown as HTMLCanvasElement;
const isHidden = ({ dataset }: HTMLCanvasElement) => dataset["blank"] !== undefined;
const tell = (canvas: HTMLCanvasElement, type: string) =>
  canvas.dispatchEvent(new Event(type, { cancelable: true }));

function setup() {
  const canvas = newCanvas();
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
  const canvas = newCanvas();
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
  const canvas = newCanvas();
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
  const canvas = newCanvas();
  const end = vi.fn();
  const draw = vi.fn(() => end);
  keepDrawn(canvas, draw, () => true, vi.fn());
  canvas.dispatchEvent(new Event("contextrestored"));
  expect(draw).toHaveBeenCalledTimes(1);
  expect(end).not.toHaveBeenCalled();
});

it("hides one that lost its picture right then, and shows it once it is drawn again", () => {
  const canvas = newCanvas();
  const seen: boolean[] = [];
  // As the timeline does while people scroll: it draws before the browser paints next.
  const draw = () => {
    requestAnimationFrame(() => seen.push(isHidden(canvas)));
    return undefined;
  };
  keepDrawn(canvas, draw, () => false, vi.fn());
  paint();
  expect(seen).toEqual([false]);
  tell(canvas, "contextlost");
  expect(isHidden(canvas)).toBe(true);
  tell(canvas, "contextrestored");
  expect(isHidden(canvas)).toBe(true);
  paint();
  expect(seen).toEqual([false, true]);
  expect(isHidden(canvas)).toBe(false);
});

it("keeps one hidden that is gone again, and shows one that nobody follows any more", () => {
  const canvas = newCanvas();
  const stop = keepDrawn(
    canvas,
    () => undefined,
    () => false,
    vi.fn(),
  );
  tell(canvas, "contextlost");
  tell(canvas, "contextrestored");
  tell(canvas, "contextlost");
  paint();
  expect(isHidden(canvas)).toBe(true);
  tell(canvas, "contextrestored");
  // Drawn by something else from now on.
  stop();
  paint();
  expect(isHidden(canvas)).toBe(false);
});

it("hides one that is gone before the browser says so, where the page draws every frame", () => {
  let isGone = false;
  const canvas = Object.assign(newCanvas(), {
    getContext: () => ({ isContextLost: () => isGone }),
  }) as unknown as HTMLCanvasElement;
  const stop = followCanvas(canvas, { back: () => {}, gone: () => {} });
  hideLost();
  expect(isHidden(canvas)).toBe(false);
  isGone = true;
  hideLost();
  expect(isHidden(canvas)).toBe(true);
  tell(canvas, "contextlost");
  isGone = false;
  tell(canvas, "contextrestored");
  paint();
  hideLost();
  expect(isHidden(canvas)).toBe(false);
  // Whoever takes it over looks after it.
  stop();
  isGone = true;
  hideLost();
  expect(isHidden(canvas)).toBe(false);
});
