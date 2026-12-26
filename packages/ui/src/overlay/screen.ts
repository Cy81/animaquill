import {
  multiply,
  viewMatrix,
  type Matrix,
  type Rect,
  type RenderPlan,
  type Size,
} from "@animaquill/core";
import type { PictureSizes } from "../preview/quality.ts";

/**
 * Where the picture of the preview goes in its frame, in CSS pixels: as large as there is room for,
 * never larger than the full resolution, in the middle, keeping its shape. This is the one place that
 * works it out. The compositor puts its canvas there, see its "view" message, and everything drawn
 * over the picture and every pointer on it goes by the same numbers.
 *
 * How many pixels are drawn has no say in it, or the picture would move a little whenever that
 * changes. Its edges are on pixels of the screen, of which `ratio` go into a CSS pixel: between two
 * of them all of it would be blurred.
 */
export function placePicture(frame: Size, { full }: Pick<PictureSizes, "full">, ratio = 1): Rect {
  const scale = Math.min(frame.width / full.width, frame.height / full.height, 1);
  const onPixels = (length: number) => Math.round(length * ratio) / ratio;
  const width = onPixels(full.width * scale);
  const height = onPixels(full.height * scale);
  return {
    x: onPixels((frame.width - width) / 2),
    y: onPixels((frame.height - height) / 2),
    width,
    height,
  };
}

/** How many pixels of the screen the picture covers there. */
export const pixelsOn = ({ width, height }: Size, ratio: number): Size => ({
  width: Math.round(width * ratio),
  height: Math.round(height * ratio),
});

/** What the preview shows, as far as where things go on it. */
export interface ScreenSizes extends PictureSizes {
  /** The frame of the compositor, in CSS pixels. */
  readonly frame: Size;
  /** How many pixels of the screen go into a CSS pixel. */
  readonly ratio?: number;
}

/**
 * From the world to the frame of the compositor, in CSS pixels: the view of the compositor, at the
 * pixels it draws, and those pixels where its picture is. Undefined while there is no picture.
 */
export function worldToScreen(
  plan: Pick<RenderPlan, "camera">,
  { frame, full, shown, ratio }: ScreenSizes,
  time: number,
): Matrix | undefined {
  if (!(frame.width > 0 && frame.height > 0 && shown.width > 0 && shown.height > 0))
    return undefined;
  const rect = placePicture(frame, { full }, ratio);
  const toScreen: Matrix = [
    rect.width / shown.width,
    0,
    0,
    rect.height / shown.height,
    rect.x,
    rect.y,
  ];
  const view = viewMatrix({ width: shown.width, height: shown.height, camera: plan.camera }, time);
  return multiply(toScreen, view);
}
