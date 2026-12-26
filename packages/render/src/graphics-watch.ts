/** Sees how much of a pixel is there: of one that is gone nothing is, and of one that is here, all. */
const HALF = 127;

interface Probe {
  readonly canvas: OffscreenCanvas;
  /** Reads it, as how opaque a pixel of it is. Undefined where the browser does not let it. */
  readonly look: () => number | undefined;
}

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
 */
export class GraphicsWatch {
  readonly #onLost: () => void;
  /** Out of the page, and only for what it hears. */
  readonly #canvas: HTMLCanvasElement | undefined;
  readonly #probe: Probe | undefined;
  #lost = false;
  #isOver = false;

  constructor(onLost: () => void) {
    this.#onLost = onLost;
    this.#canvas = listeningCanvas();
    this.#canvas?.addEventListener("contextlost", this.#gone);
    this.#probe = paintProbe();
    this.#probe?.canvas.addEventListener("contextlost", this.#gone);
  }

  /** Looks, which takes about a millisecond. Once it is lost it stays lost: another watch starts over. */
  isLost(): boolean {
    if (this.#lost || this.#isOver) return this.#lost;
    const seen = this.#probe?.look();
    if (seen !== undefined && seen <= HALF) this.#gone();
    return this.#lost;
  }

  dispose(): void {
    this.#isOver = true;
    this.#canvas?.removeEventListener("contextlost", this.#gone);
    this.#probe?.canvas.removeEventListener("contextlost", this.#gone);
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

/**
 * Paints the probe and returns it with what reads it, once that was seen to work. Some browsers and
 * extensions change what is read, against telling people apart, or do not let anything be read: what
 * a probe says there means nothing, and there is none.
 */
function paintProbe(): Probe | undefined {
  try {
    if (typeof OffscreenCanvas !== "function") return undefined;
    const probe = new OffscreenCanvas(16, 16);
    const painter = probe.getContext("2d");
    // In memory, so that reading it does not wait for more than the pixel, and it stays.
    const reader = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
    if (!painter || !reader) return undefined;
    painter.fillStyle = "#fff";
    painter.fillRect(0, 0, 16, 16);
    const read = () => reader.getImageData(0, 0, 1, 1).data[3];
    const look = () => {
      try {
        reader.clearRect(0, 0, 1, 1);
        reader.drawImage(probe, 0, 0);
        return read();
      } catch {
        return undefined;
      }
    };
    // More than once: what is made up can be right by chance.
    for (let time = 0; time < 3; time += 1) {
      reader.clearRect(0, 0, 1, 1);
      const nothing = read();
      const something = look();
      if (nothing === undefined || nothing > HALF) return undefined;
      if (something === undefined || something <= HALF) return undefined;
    }
    return { canvas: probe, look };
  } catch {
    return undefined;
  }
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
