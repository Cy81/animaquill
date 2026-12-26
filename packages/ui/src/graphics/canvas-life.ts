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

/** Those that are gone and not back yet, also where nobody follows them for a moment. */
const lost = new WeakSet<EventTarget>();

/**
 * Follows a canvas of the page after the graphics card went away with what was on it. Returns how
 * to stop. Nothing prevents the default of `contextlost`, or the browser would not give it back.
 */
export function followCanvas(canvas: EventTarget, { back, gone }: CanvasLife): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const onLost = () => {
    lost.add(canvas);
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
  };
  if (lost.has(canvas)) onLost();
  canvas.addEventListener("contextlost", onLost);
  canvas.addEventListener("contextrestored", onRestored);
  return () => {
    stopWaiting();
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
export function keepDrawn<Canvas extends EventTarget>(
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
