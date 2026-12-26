import type { FromCompositor, ToCompositor } from "./index.ts";

/** How a compositor is coming to its end. Both can be so at once, in either order. */
export interface Ending {
  /**
   * It said that the graphics card went away, see `graphics-lost`. What it has from before is empty
   * by then, so nothing goes out any more but what sounds say, which have nothing to do with that.
   */
  readonly isLost: boolean;
  /** Nobody needs it any more, see `leave`. Whatever else it would say nobody wants. */
  readonly isLeaving: boolean;
}

/** What the page around it counts on for as long as it is there: it goes only once `left` came. */
const ALWAYS_SAID: ReadonlySet<FromCompositor["type"]> = new Set(["pong", "focus-checked", "left"]);
/** Scenes run in there until the end, and one of them can still do harm. */
const ALWAYS_HEARD: ReadonlySet<ToCompositor["type"]> = new Set([
  "ping",
  "focus-taken",
  "evict",
  "leave",
]);

const isOfSounds = (type: string) => type.startsWith("sound-");

export function stillSays(type: FromCompositor["type"], { isLost, isLeaving }: Ending): boolean {
  if ((!isLost && !isLeaving) || ALWAYS_SAID.has(type)) return true;
  return !isLeaving && isOfSounds(type);
}

export function stillHears(type: ToCompositor["type"], { isLost, isLeaving }: Ending): boolean {
  if ((!isLost && !isLeaving) || ALWAYS_HEARD.has(type)) return true;
  // Sounds take where they may run from the setup.
  return !isLeaving && (isOfSounds(type) || type === "setup");
}
