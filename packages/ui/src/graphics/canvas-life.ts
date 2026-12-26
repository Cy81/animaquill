/**
 * How long the browser gets to give a canvas back, in milliseconds. It takes up to three seconds,
 * and after a few tries in vain it never does.
 */
export const GIVE_BACK_MS = 6000;

export interface CanvasLife {
  /** The canvas is there again, and empty: all of it has to be drawn. */
  readonly back: () => void;
  /** The browser does not give it back: another one has to take its place. */
  readonly gone: () => void;
}

/** Those that somebody follows. */
const followed = new Set<HTMLCanvasElement>();

/** Those that are gone and not back yet, also where nobody follows them for a moment. */
const lost = new WeakSet<EventTarget>();

/**
 * What the browser paints for a canvas that is gone is white, with a broken picture on it. Marked
 * with this one is not to be seen, see `tokens.css`: it keeps its place, the pointer and the keyboard,
 * and whatever its component says about how it looks.
 */
const hide = ({ dataset }: HTMLCanvasElement) => {
  dataset["blank"] = "";
};

/**
 * Hides those that are gone where the page draws every frame anyway, as while it plays: the browser
 * may paint one more before it says so with `contextlost`. Nothing runs before that one while the
 * page is at rest, and a loop only for this would keep computers busy that do nothing.
 */
export function hideLost(): void {
  for (const canvas of followed) if (canvas.getContext("2d")?.isContextLost()) hide(canvas);
}

/**
 * Shows it again with the next picture of the page. What draws right before that, as most do, has
 * drawn by then. This goes on where nobody follows the canvas any more, or it would stay hidden.
 */
const showDrawn = (canvas: HTMLCanvasElement) =>
  requestAnimationFrame(() => {
    if (!lost.has(canvas)) delete canvas.dataset["blank"];
  });

/**
 * Follows a canvas of the page after the graphics card went away with what was on it, and hides it
 * until it is drawn again. Returns how to stop. Nothing prevents the default of `contextlost`, or
 * the browser would not give it back.
 */
export function followCanvas(canvas: HTMLCanvasElement, { back, gone }: CanvasLife): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const onLost = () => {
    lost.add(canvas);
    hide(canvas);
    timer ??= setTimeout(gone, GIVE_BACK_MS);
  };
  const stopWaiting = () => {
    clearTimeout(timer);
    timer = undefined;
  };
  const onRestored = () => {
    lost.delete(canvas);
    stopWaiting();
    back();
    showDrawn(canvas);
  };
  if (lost.has(canvas)) onLost();
  followed.add(canvas);
  canvas.addEventListener("contextlost", onLost);
  canvas.addEventListener("contextrestored", onRestored);
  return () => {
    stopWaiting();
    followed.delete(canvas);
    canvas.removeEventListener("contextlost", onLost);
    canvas.removeEventListener("contextrestored", onRestored);
  };
}

/** Draws on a canvas, and returns what ends it if there is anything to end. */
export type Draw<Canvas = HTMLCanvasElement> = (canvas: Canvas) => (() => void) | undefined;

/**
 * Draws on a canvas, and again whenever it is back. `redraw` can take care of that instead, and says
 * whether it did. Returns what ends all of it.
 */
export function keepDrawn<Canvas extends HTMLCanvasElement>(
  canvas: Canvas,
  draw: Draw<Canvas>,
  redraw: () => boolean,
  gone: () => void,
): () => void {
  let end = draw(canvas);
  const back = () => {
    if (redraw()) return;
    end?.();
    end = draw(canvas);
  };
  const stop = followCanvas(canvas, { back, gone });
  return () => {
    stop();
    end?.();
  };
}
