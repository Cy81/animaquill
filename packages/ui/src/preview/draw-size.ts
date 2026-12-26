import type { Size } from "@animaquill/core";

/** A picture that stands still is drawn with this many pixels at most: a frame of 4K, 33 MB. */
export const STILL_PIXELS = 3840 * 2160;

/** The pixels of a picture at this scale. Never none, which a canvas cannot have. */
export function scaledSize(width: number, height: number, scale: number): Size {
  return {
    width: Math.max(Math.round(width * scale), 1),
    height: Math.max(Math.round(height * scale), 1),
  };
}

export interface DrawSizeInput {
  /** The picture as it would be exported. */
  readonly full: Size;
  /** How much of that people chose, or the automatic choice is at. */
  readonly quality: number;
  /**
   * How large the picture is on the screen, in pixels of the screen. Without it the picture is drawn
   * at the quality, whatever room it has.
   */
  readonly screen?: Size | undefined;
  /** Whether it plays, or somebody drags the playhead, see `PictureMotion`. */
  readonly moving: boolean;
}

/**
 * How many pixels the preview draws. One that stands still gets the pixels of the screen, whatever
 * the quality: past the size of the export too, where that is not too much to draw, because text and
 * shapes get sharper there. A picture that moves gets the same, but no more than the quality says. So
 * wherever that is enough for the screen, playing and stopping change nothing.
 */
export function drawSize({ full, quality, screen, moving }: DrawSizeInput): Size {
  if (!screen || !(screen.width > 0 && screen.height > 0)) {
    return scaledSize(full.width, full.height, quality);
  }
  const onScreen = Math.max(screen.width / full.width, screen.height / full.height);
  const pixels = full.width * full.height;
  const most = moving ? Math.min(quality, 1) : Math.sqrt(Math.max(STILL_PIXELS, pixels) / pixels);
  if (onScreen > most) return scaledSize(full.width, full.height, most);
  // Just the pixels it covers, also where rounding would make it one more or less: one for one is
  // sharp, and anything else gets blurred on its way to the screen.
  return {
    width: Math.max(Math.round(screen.width), 1),
    height: Math.max(Math.round(screen.height), 1),
  };
}
