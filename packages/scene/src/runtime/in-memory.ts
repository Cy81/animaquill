type Copy = (canvas: HTMLCanvasElement) => ImageBitmap;

/**
 * Makes pictures of a canvas that are in memory, for `SceneLoad.inMemory`: they are drawn on another
 * canvas, which the browser keeps there because it is one to read from. That has the page wait for
 * the graphics card each time.
 *
 * Call this before code of the project runs. That can replace all of these later, and what the
 * runtime does with a canvas must not look like something that the project did, see `watchWebGl`.
 */
export function memoryCopies(): Copy {
  const Canvas = OffscreenCanvas;
  const { getContext, transferToImageBitmap } = Canvas.prototype;
  const context2d = OffscreenCanvasRenderingContext2D.prototype;
  const { drawImage } = context2d;
  const composite = Object.getOwnPropertyDescriptor(context2d, "globalCompositeOperation")?.set;
  // Without a prototype, where the project could put settings that are not given here, as `alpha`.
  const settings: CanvasRenderingContext2DSettings = Object.assign(Object.create(null), {
    willReadFrequently: true,
  });

  const make = (width: number, height: number) => {
    const canvas = new Canvas(width, height);
    const context = getContext.call(
      canvas,
      "2d",
      settings,
    ) as OffscreenCanvasRenderingContext2D | null;
    if (!context) throw new Error("No canvas in memory");
    // What a picture that failed left there would show through the next one otherwise.
    composite?.call(context, "copy");
    return { canvas, context, width, height };
  };
  let made: ReturnType<typeof make> | undefined;

  return (from) => {
    const { width, height } = from;
    // Giving a picture away empties the canvas, and it stays good for the next one of that size.
    if (made?.width !== width || made.height !== height) made = make(width, height);
    drawImage.call(made.context, from, 0, 0, width, height, 0, 0, width, height);
    return transferToImageBitmap.call(made.canvas);
  };
}
