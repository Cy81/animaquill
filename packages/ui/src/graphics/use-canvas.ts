import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { keepDrawn, type Draw } from "./canvas-life.ts";

/**
 * Draws a canvas, and draws it again after the graphics card went away with what was on it. Every
 * canvas people see goes through this. Returns the `key` for the element: one that the browser does
 * not give back makes way for another.
 *
 * `draw` comes from `useCallback`: another one ends the one before and draws anew. Where ending it
 * would disturb people, as in the middle of a drag, `redraw` is what a canvas that is back gets
 * instead.
 */
export function useCanvas(
  ref: RefObject<HTMLCanvasElement | null>,
  draw: Draw,
  redraw?: () => void,
): number {
  const [key, setKey] = useState(0);
  const latest = useRef(redraw);

  useLayoutEffect(() => {
    latest.current = redraw;
  });

  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    const redrawn = () => {
      latest.current?.();
      return latest.current !== undefined;
    };
    return keepDrawn(canvas, draw, redrawn, () => setKey(key + 1));
  }, [ref, draw, key]);

  return key;
}
