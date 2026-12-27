/** Between how opaque a pixel is that is gone, and one that is there. */
const HALF = 127;

/** Says how opaque a pixel of a canvas is, or of none. Undefined where the browser does not let it. */
type Read = (canvas?: OffscreenCanvas) => number | undefined;

/**
 * Says when the graphics card, or the connection to it, went away since this was made, and with it
 * whatever canvases and the pictures made from them held. The browser gives canvases back empty and
 * goes on as if nothing had been, so without this what comes next has holes in it.
 *
 * Two things tell. Canvases hear `contextlost`: an element only while the page is on the screen, one
 * out of the page also behind other tabs, so there is one of each. And a small canvas that was
 * painted once and never again is empty from then on, which is there to be read right before
 * something goes out: also while the page is too busy to hear anything. Where canvases are in
 * memory, neither ever happens.
 *
 * Reading waits until the card has done all it has to do, which takes seconds while a page opens on
 * a slow one. So making a watch only paints, and nothing is read before the first look.
 */
export class GraphicsWatch {
  readonly #onLost: () => void;
  /** Out of the page, and only for what it hears. */
  readonly #canvas: HTMLCanvasElement | undefined;
  readonly #probe: OffscreenCanvas | undefined;
  /** Undefined before the first look, which finds out once whether what is read can be believed. */
  #read: Read | "no" | undefined;
  #lost = false;
  #isOver = false;

  constructor(onLost: () => void) {
    this.#onLost = onLost;
    this.#canvas = listeningCanvas();
    this.#canvas?.addEventListener("contextlost", this.#gone);
    this.#probe = painted();
    this.#probe?.addEventListener("contextlost", this.#gone);
  }

  /**
   * Looks, which takes about a millisecond where the card has nothing else to do, and for as long as
   * it has: so not before a page shows its first picture. Once it is lost it stays lost: another
   * watch starts over.
   */
  isLost(): boolean {
    if (this.#lost || this.#isOver || !this.#probe) return this.#lost;
    this.#read ??= reading() ?? "no";
    if (this.#read === "no") return false;
    const seen = this.#read(this.#probe);
    if (seen !== undefined && seen <= HALF) this.#gone();
    return this.#lost;
  }

  dispose(): void {
    this.#isOver = true;
    this.#canvas?.removeEventListener("contextlost", this.#gone);
    this.#probe?.removeEventListener("contextlost", this.#gone);
  }

  // Nothing prevents the default of the event: that would tell the browser not to restore the canvas.
  #gone = (): void => {
    if (this.#lost || this.#isOver) return;
    this.#lost = true;
    this.#onLost();
  };
}

function listeningCanvas(): HTMLCanvasElement | undefined {
  if (typeof document === "undefined") return undefined;
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 16;
  // One that nothing was drawn on has nothing to lose, and hears nothing.
  const context = canvas.getContext("2d");
  if (!context) return undefined;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, 16, 16);
  return canvas;
}

/** A small canvas that is full, on the card where the browser has canvases there. */
function painted(): OffscreenCanvas | undefined {
  try {
    if (typeof OffscreenCanvas !== "function") return undefined;
    const canvas = new OffscreenCanvas(16, 16);
    const context = canvas.getContext("2d");
    if (!context) return undefined;
    context.fillStyle = "#fff";
    context.fillRect(0, 0, 16, 16);
    return canvas;
  } catch {
    return undefined;
  }
}

/**
 * What reads the probe, once that was seen to work. Some browsers and extensions change what is
 * read, against telling people apart, or do not let anything be read: what a probe says there means
 * nothing. That is tried on canvases of its own: the probe may be empty by now, because the card
 * went away before anybody looked, and would pass for one that cannot be read.
 */
function reading(): Read | undefined {
  // In memory, so that reading it does not wait for more than the pixel, and it stays.
  const reader = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
  if (!reader) return undefined;
  const read: Read = (canvas) => {
    try {
      reader.clearRect(0, 0, 1, 1);
      if (canvas) reader.drawImage(canvas, 0, 0);
      return reader.getImageData(0, 0, 1, 1).data[3];
    } catch {
      return undefined;
    }
  };
  const first = tryOut(read);
  // The card can go away right in between, too: what came back empty gets another try.
  return (first === "empty" ? tryOut(read) : first) === "right" ? read : undefined;
}

function tryOut(read: Read): "right" | "wrong" | "empty" {
  const canvas = painted();
  if (!canvas) return "wrong";
  // More than once: what is made up can be right by chance.
  for (let time = 0; time < 3; time += 1) {
    const nothing = read();
    if (nothing === undefined || nothing > HALF) return "wrong";
    const something = read(canvas);
    if (something === undefined || something <= HALF) return "empty";
  }
  return "right";
}

/** After this what draws has noticed what a codec said first. */
const NOTICED_AFTER_MS = 500;

/**
 * Whether something failed because the graphics card went away, which says nothing about the encoder,
 * the file or the scene. A codec on the card, or a page that draws on it, says that it failed before
 * the canvases here are found empty, so there is another look a moment later.
 */
export async function isCardToBlame(isLost: () => boolean): Promise<boolean> {
  if (isLost()) return true;
  await new Promise((resolve) => setTimeout(resolve, NOTICED_AFTER_MS));
  return isLost();
}
