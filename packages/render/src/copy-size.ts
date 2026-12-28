import type { RenderLayer, RenderPlan } from "@animaquill/core";
import { boxOf, fitIn, layerMatrix, multiply, rangeOf, viewMatrix } from "@animaquill/core/view";
import { pictureBytesOf, previewSizeOf } from "./frame-copy.ts";
import { framesThatWait } from "./reverse-reader.ts";
import { isTurned, standsStill } from "./turned-reader.ts";

/** So much of the size of a video, and never less: another size starts the reading over. */
const COPY_SIZES = [1 / 8, 1 / 4, 1 / 2, Math.SQRT1_2, 1];
/** At so many moments over a clip, how large it shows gets looked at. */
const SIZE_LOOKS = 8;
/** A clip that starts this soon after another gets ready while that one still shows. */
const SOON_SECONDS = 2;

interface Size {
  readonly width: number;
  readonly height: number;
}

/** A video that frames are copied of, as large as its file has it, see `VideoFrames`. */
export interface CopiedVideo extends Size {
  readonly standsFor?: Size | undefined;
}

/** How large copies of the frames of a clip have to be to be as sharp as ever on such a picture. */
export function sharpCopyOf(
  layer: RenderLayer,
  { width, height, standsFor }: CopiedVideo,
  plan: RenderPlan,
  picture: Size,
): Size {
  const shown = { ...plan, width: picture.width, height: picture.height };
  const asVideo = standsFor ?? { width, height };
  const { start, end } = rangeOf(layer);
  let most = 0;
  for (let index = 0; index <= SIZE_LOOKS; index += 1) {
    const seconds = start + ((end - start) * index) / SIZE_LOOKS;
    const box = boxOf(layer, seconds, asVideo, shown.stage);
    const toPicture = multiply(viewMatrix(shown, seconds), layerMatrix(layer, seconds, box));
    const [a, b, c, d] = multiply(toPicture, fitIn(layer.fit, asVideo, box).matrix);
    const scale = Math.max(Math.hypot(a, b), Math.hypot(c, d)) * (asVideo.width / width);
    if (Number.isFinite(scale)) most = Math.max(most, scale);
  }
  const scale = COPY_SIZES.find((size) => size >= most) ?? 1;
  return previewSizeOf({ width, height }, { width: width * scale, height: height * scale });
}

/** How large a picture is: once it stands still, while it moves, and as it would be exported. */
export interface PictureSizes {
  readonly still: Size;
  readonly moving: Size;
  readonly full: Size;
}

/**
 * Whether a picture that moves has fewer pixels than people would see of the export, which is what a
 * lower quality does. That it gets even more than those once it stands still, as on a dense screen,
 * says nothing about the quality.
 */
export const isLowered = ({ still, moving, full }: PictureSizes): boolean =>
  moving.width < Math.min(still.width, full.width);

/** How large the frames are that are kept, and whether being in time matters more for them. */
export interface KeptCopy extends Size {
  /** See `VideoPictureOptions`: for those that only ever show while the picture moves. */
  readonly quick: boolean;
}

/**
 * Tells copies from others that cannot stand in for them. Those that were shrunk quickly are not for a
 * picture that stands still, though they are as large.
 */
export const copyKeyOf = ({ width, height, quick }: KeptCopy): string =>
  `${width}x${height}${quick ? " quick" : ""}`;

/** How many clips that play backwards may be read while this one is, along with it. */
function readAlongWith(layer: RenderLayer, plan: RenderPlan): number {
  const { start, end } = rangeOf(layer);
  const along = plan.layers.filter((other) => {
    if (!isTurned(other) || standsStill(other)) return false;
    const range = rangeOf(other);
    return range.start < end + SOON_SECONDS && start < range.end + SOON_SECONDS;
  });
  return Math.max(along.length, 1);
}

/**
 * How large the frames are that are kept of a clip that plays backwards. As large as the picture
 * needs once it stands still, so that to stop and to go on keeps them. But where that leaves no room
 * for the frames between two key frames, playing decodes them over and over: then only as large as
 * the picture needs while it moves, and `SharpenedReader` gets the one it stops at.
 */
export function keptCopyOf(
  layer: RenderLayer,
  video: CopiedVideo & {
    /** The most frames there are from one key frame up to the next, as far as that is known. */
    readonly longest: number;
  },
  plan: RenderPlan,
  { limit, ...sizes }: PictureSizes & { readonly limit: number },
): KeptCopy {
  const { still, moving } = sizes;
  const sharp = { ...sharpCopyOf(layer, video, plan, still), quick: false };
  if (still.width === moving.width && still.height === moving.height) return sharp;
  const part = limit / readAlongWith(layer, plan);
  const room = Math.floor(part / pictureBytesOf(sharp.width, sharp.height));
  if (video.longest <= framesThatWait(room)) return sharp;
  const small = sharpCopyOf(layer, video, plan, moving);
  return { ...small, quick: small.width < sharp.width && isLowered(sizes) };
}
