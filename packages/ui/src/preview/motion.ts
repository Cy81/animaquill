/** Nothing moved for this long: the picture stands still, and so does the edge of the panel. */
export const STILL_AFTER_MS = 150;

/**
 * Whether the picture moves, for how many pixels it is drawn with, see `drawSize`. It does while it
 * plays, and while somebody drags the playhead or holds an arrow key: that is when it moves again
 * before it stood still. A single step to another frame is looked at, and stays sharp. So do drags
 * of handles and sliders, which are no business of this.
 */
export class PictureMotion {
  readonly #changed: () => void;
  #playing = false;
  #moving = false;
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(changed: () => void) {
    this.#changed = changed;
  }

  get moving(): boolean {
    return this.#moving;
  }

  /** Playing starts or stops. The same again is no news. */
  play(on: boolean): void {
    if (on === this.#playing) return;
    this.#playing = on;
    clearTimeout(this.#timer);
    this.#timer = undefined;
    if (on) this.#set(true);
    else this.#wait();
  }

  /** The playhead is somewhere else, and not because time went on. */
  moved(): void {
    if (this.#playing) return;
    const again = this.#timer !== undefined;
    this.#wait();
    if (again) this.#set(true);
  }

  dispose(): void {
    clearTimeout(this.#timer);
    this.#timer = undefined;
  }

  #wait(): void {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => {
      this.#timer = undefined;
      this.#set(false);
    }, STILL_AFTER_MS);
  }

  #set(moving: boolean): void {
    if (moving === this.#moving) return;
    this.#moving = moving;
    this.#changed();
  }
}

/**
 * Something that can change many times in a row, as the size of the panel does while somebody drags
 * its edge. The first one counts at once, and later ones when no other comes for a moment: the
 * browser stretches the picture until then.
 */
export class Settled<Value> {
  readonly #changed: () => void;
  readonly #same: (a: Value, b: Value) => boolean;
  #value: Value | undefined;
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(changed: () => void, same: (a: Value, b: Value) => boolean) {
    this.#changed = changed;
    this.#same = same;
  }

  get value(): Value | undefined {
    return this.#value;
  }

  note(value: Value): void {
    clearTimeout(this.#timer);
    this.#timer = undefined;
    if (this.#value === undefined) {
      this.#value = value;
      this.#changed();
      return;
    }
    if (this.#same(this.#value, value)) return;
    this.#timer = setTimeout(() => {
      this.#timer = undefined;
      this.#value = value;
      this.#changed();
    }, STILL_AFTER_MS);
  }

  dispose(): void {
    clearTimeout(this.#timer);
    this.#timer = undefined;
  }
}
