type GetContext = (this: unknown, type: unknown, ...options: unknown[]) => unknown;

/** The first look comes soon: right after the card went it can be missing for a moment only. */
const FIRST_LOOK_MS = 1000;
const LOOK_EVERY_MS = 10_000;
/** A little longer than the two minutes that a browser holds it back for. */
const MOST_LOOKS = 19;

export interface WebGlWatch {
  /** Code of the project wants WebGL that no canvas of this page gets. Before the code hears of it. */
  readonly onNone: (blocked: boolean) => void;
  /** A canvas of this page would get it now. */
  readonly onThere: () => void;
  /** In real time: that of the scene can stand still. */
  readonly later: (run: () => void, ms: number) => void;
}

/**
 * Whether a browser says, in `webglcontextcreationerror`, that it could give WebGL and does not.
 * Without this it looks like a computer that has none.
 */
const saysBlocked = (event: Event) =>
  /\bblocked\b/i.test(String((event as WebGLContextEvent).statusMessage));

/**
 * Says once when code of the project wants WebGL that this page gets none of right now, and once
 * more when it would. A canvas can get none for reasons of its own, as with another context on it or
 * with more asked of the context than there is: a new canvas without any wishes gets one then, and
 * there is nothing to say. What code gets is what the browser gave, either way: the second time,
 * where it was missing for a moment only.
 *
 * Where the graphics card went away twice within two minutes, Chrome gives none to the canvas
 * elements of the sites that had some both times, until the two minutes are over; after the third
 * time to those of no site. So only a page itself can tell whether it gets any. An `OffscreenCanvas`
 * gets it all the time, which is why nobody looks at those of workers.
 */
export function watchWebGl({ onNone, onThere, later }: WebGlWatch): void {
  // The project can replace all of these later.
  const { addEventListener } = EventTarget.prototype;
  const create = document.createElement.bind(document);
  const Offscreen = OffscreenCanvas;
  /**
   * What new canvases got here while one with a reason of its own did not. A card that goes away
   * takes this page with it.
   */
  const there = new Set<unknown>();
  let isSaid = false;

  const watch = (prototype: object, fresh: () => EventTarget) => {
    const canvas = prototype as { getContext: GetContext };
    const { getContext } = canvas;
    /** Whether a new canvas gets one, and if not, whether the browser says that it holds it back. */
    const ask = (type: unknown) => {
      let blocked = false;
      const other = fresh();
      addEventListener.call(other, "webglcontextcreationerror", (event) => {
        if (saysBlocked(event)) blocked = true;
      });
      const context = getContext.call(other, type) as WebGLRenderingContext | null;
      // There are only so many at a time, and the oldest would make room for this one.
      context?.getExtension("WEBGL_lose_context")?.loseContext();
      return { isThere: context !== null, blocked };
    };
    const lookAgain = (type: unknown, ms: number, times: number): void =>
      later(() => {
        if (ask(type).isThere) onThere();
        else if (times > 1) lookAgain(type, LOOK_EVERY_MS, times - 1);
      }, ms);
    canvas.getContext = function getContextOrSay(type, ...options) {
      const context = getContext.call(this, type, ...options);
      if (context !== null || isSaid || there.has(type)) return context;
      if (!/^(experimental-)?webgl2?$/.test(String(type))) return null;
      const { isThere, blocked } = ask(type);
      if (isThere) {
        // Right after the card went there can be none for a moment. Then it is there for this
        // canvas as well by now, and nothing is missing.
        const second = getContext.call(this, type, ...options);
        // The canvas has a reason of its own, which does not change.
        if (second === null) there.add(type);
        return second;
      }
      isSaid = true;
      onNone(blocked);
      lookAgain(type, FIRST_LOOK_MS, MOST_LOOKS);
      return null;
    };
  };
  watch(HTMLCanvasElement.prototype, () => create("canvas"));
  watch(Offscreen.prototype, () => new Offscreen(1, 1));
}
