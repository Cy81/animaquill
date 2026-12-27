import type { Context2D } from "./compose.ts";

/** Something with pixels, that draws a part of itself onto a place of the target. */
export interface Drawable {
  readonly width: number;
  readonly height: number;
  draw(
    target: Context2D,
    sx: number,
    sy: number,
    sWidth: number,
    sHeight: number,
    dx: number,
    dy: number,
    dWidth: number,
    dHeight: number,
  ): void;
}

/** Half as large, but for a hair: rounding is no reason to go over a picture once more. */
const HAIR = 0.01;

/**
 * How many times to halve a picture before it is drawn this much smaller. A browser goes by the four
 * pixels around each point when it draws, so of a picture that gets less than half as large it leaves
 * some out: thin lines break and flicker as they move. Halved, each pixel is what four were, and what
 * is left to do is never less than half. Down to half there is nothing to do.
 */
export function halvingsOf(
  scale: number,
  { width, height }: Pick<Drawable, "width" | "height">,
): number {
  if (!(scale > 0) || scale >= 0.5) return 0;
  const most = Math.ceil(Math.log2(Math.max(width, height, 1)));
  return Math.min(Math.max(Math.ceil(-Math.log2(scale) - HAIR) - 1, 0), most);
}

const half = (size: number) => Math.max(Math.ceil(size / 2), 1);

const drawableOf = (image: CanvasImageSource, width: number, height: number): Drawable => ({
  width,
  height,
  draw: (target, ...where) => target.drawImage(image, ...where),
});

type Sheet = OffscreenCanvasRenderingContext2D;
type MakeSheet = (width: number, height: number) => Sheet;

const makeSheet: MakeSheet = (width, height) => {
  const context = new OffscreenCanvas(width, height).getContext("2d");
  if (!context) throw new Error("No 2D context");
  // Takes the place of what was there, see `PassingHalves`.
  context.globalCompositeOperation = "copy";
  return context;
};

function halve(from: Drawable, sheet: Sheet): void {
  const { width, height } = sheet.canvas;
  from.draw(sheet, 0, 0, from.width, from.height, 0, 0, width, height);
}

/**
 * Halves pictures that are there for one frame, such as those of a video: every time anew, on sheets
 * that are used again. What a frame of the picture took stays for the next one and the one after,
 * however much that is: to make a sheet takes longer than to draw on it.
 */
export class PassingHalves {
  readonly #make: MakeSheet;
  /** By their size, with the frame each was last used for. */
  readonly #sheets = new Map<string, { readonly sheet: Sheet; usedFor: number }>();
  #frame = 0;

  constructor(make: MakeSheet = makeSheet) {
    this.#make = make;
  }

  /** What it gives is only good until the next one. */
  of(from: Drawable, halvings: number): Drawable {
    let made = from;
    for (let left = halvings; left > 0; left -= 1) {
      const sheet = this.#sheet(half(made.width), half(made.height));
      halve(made, sheet);
      made = drawableOf(sheet.canvas, sheet.canvas.width, sheet.canvas.height);
    }
    return made;
  }

  /** How many sheets there are. */
  get held(): number {
    return this.#sheets.size;
  }

  /** A frame of the picture is done. */
  end(): void {
    for (const [key, { usedFor }] of this.#sheets) {
      if (usedFor < this.#frame - 1) this.#sheets.delete(key);
    }
    this.#frame += 1;
  }

  #sheet(width: number, height: number): Sheet {
    const key = `${width}x${height}`;
    const known = this.#sheets.get(key) ?? { sheet: this.#make(width, height), usedFor: 0 };
    known.usedFor = this.#frame;
    this.#sheets.set(key, known);
    return known.sheet;
  }
}

/** The halves of a picture that stays, each made once, when something is that small. */
export class KeptHalves {
  readonly #make: MakeSheet;
  /** The picture itself, a half of it, a quarter and so on. */
  readonly #made: Drawable[];
  readonly #bitmaps: ImageBitmap[] = [];

  constructor(picture: Drawable, make: MakeSheet = makeSheet) {
    this.#made = [picture];
    this.#make = make;
  }

  of(halvings: number): Drawable {
    for (let at = this.#made.length; at <= halvings; at += 1) {
      const from = this.#made[at - 1] as Drawable;
      const sheet = this.#make(half(from.width), half(from.height));
      halve(from, sheet);
      // Of a canvas a browser may take another copy each time it is drawn.
      const bitmap = sheet.canvas.transferToImageBitmap();
      this.#bitmaps.push(bitmap);
      this.#made.push(drawableOf(bitmap, bitmap.width, bitmap.height));
    }
    return this.#made[halvings] as Drawable;
  }

  /** They take a third of what the picture does. */
  close(): void {
    this.#made.length = 1;
    for (const bitmap of this.#bitmaps.splice(0)) bitmap.close();
  }
}

/** For all pictures of videos, animations and scenes of this page, which are drawn one at a time. */
export const passing = new PassingHalves();

/**
 * Draws a part of a picture, on the same pixels of whatever the matrix says, like `drawImage`: of the
 * picture itself, or of the smaller one that has all there is to see at that size. `unit` is how many
 * pixels of `picture` one of the numbers takes.
 */
export function drawPart(
  target: Context2D,
  picture: Drawable,
  halvesOf: (halvings: number) => Drawable,
  part: { readonly x: number; readonly y: number; readonly width: number; readonly height: number },
  unit: { readonly x: number; readonly y: number } = { x: 1, y: 1 },
): void {
  const { x, y, width, height } = part;
  const { a, b, c, d } = target.getTransform();
  // By the side where it stays larger, so that it is as sharp as it can be there.
  const scale = Math.max(Math.hypot(a, b) / unit.x, Math.hypot(c, d) / unit.y);
  const halvings = halvingsOf(scale, picture);
  const drawn = halvings === 0 ? picture : halvesOf(halvings);
  const across = unit.x * (drawn.width / picture.width);
  const down = unit.y * (drawn.height / picture.height);
  drawn.draw(target, x * across, y * down, width * across, height * down, x, y, width, height);
}
