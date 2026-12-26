/**
 * Pictures that last. What a canvas on the graphics card holds is gone once the card goes away, and
 * so is a picture made from one. What is in the memory of the page stays, and a canvas that is
 * asked for reading is there.
 */

export interface MemoryCanvas {
  readonly canvas: OffscreenCanvas;
  readonly context: OffscreenCanvasRenderingContext2D;
}

/** An empty canvas in memory. Drawing on one of the page from it costs what it does from any other. */
export function memoryCanvas(width: number, height: number): MemoryCanvas {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("No 2D context");
  return { canvas, context };
}

/**
 * A picture that came from another page, as one of ours in memory; the one that came is closed.
 * Such a picture must never be drawn on a canvas people see: once the card went, the browser does
 * not notice that it is gone, as it does with one of this page, and only the process that draws
 * finds out. That one then throws away all that was drawn after it in the same go, without a word,
 * so that one lost thumbnail takes the rest of the timeline along.
 *
 * It can be gone by the time this reads it: whoever calls has to ask afterwards, see
 * `PageGraphics.intact`.
 */
export function inMemory(image: ImageBitmap): ImageBitmap {
  // Without canvases there is no card that any picture could be on, as in tests.
  if (typeof OffscreenCanvas !== "function") return image;
  const { canvas, context } = memoryCanvas(image.width, image.height);
  context.drawImage(image, 0, 0);
  image.close();
  return canvas.transferToImageBitmap();
}
