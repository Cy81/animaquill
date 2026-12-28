import { Emitter } from "../workbench/emitter.ts";

/** How far back the count looks. */
export const FRAME_RATE_WINDOW_MS = 1000;
/** How often what people see changes. More often only makes the number flicker. */
export const FRAME_RATE_EVERY_MS = 1000;
/** Below this share of the project frame rate, playback no longer looks smooth. */
export const SHORT_OF_RATE = 0.9;
/** Less than this to go on says nothing yet. */
const LEAST_SPAN_MS = 250;

export interface FrameRateReading {
  /** Frames of new places on the timeline that reached the canvas, per second. */
  readonly painted: number;
  /** What there is to show: the frame rate of the project, and less in slow motion, see `newPlaces`. */
  readonly fps: number;
  /** Frames there were to show in that time that never did. */
  readonly dropped: number;
  /** Whether people would see it. */
  readonly short: boolean;
  /** Slower than normal: keeping up with that says nothing about keeping up with normal speed. */
  readonly slowed?: true;
}

export type FrameRateSnapshot =
  /** No preview anywhere, so there is nothing to count. */
  | { readonly state: "none" }
  | { readonly state: "paused" }
  /** Without a reading for the first moment of playing. */
  | { readonly state: "playing"; readonly reading: FrameRateReading | undefined };

/**
 * How many new frames of the timeline a second of playing gets to. Slower than normal the playhead
 * stays on each for longer, so that fewer are missing nothing, and fewer pixels would not bring any
 * more of them. Rounded down, because of seven and a half a second gets to be seven every other time.
 */
const newPlaces = (fps: number, rate: number): number =>
  Math.abs(rate) < 1 ? Math.floor(fps * Math.abs(rate)) : fps;

/**
 * The two numbers of a reading as people see them, rounded the way the frame rate of the project is
 * shown. `painted` is a whole number and 29.97 is not, which would make it more than there is.
 */
export function shownRates({ painted, fps }: Pick<FrameRateReading, "painted" | "fps">) {
  const shown = Number(fps.toFixed(2));
  return { painted: Math.min(painted, shown), fps: shown };
}

/**
 * When frames reached the canvas, by the clock of the editor. The compositor says how long ago, so
 * the two clocks never have to agree, and what it said is complete up to when it was heard.
 */
export class PaintWindow {
  #times: number[] = [];
  #heard = Number.NEGATIVE_INFINITY;

  add(now: number, ago: readonly number[]): void {
    for (const before of ago) {
      if (Number.isFinite(before) && before >= 0) this.#times.push(now - before);
    }
    this.#times.sort((a, b) => a - b);
    this.#heard = Math.max(this.#heard, now);
    const keep = now - 2 * FRAME_RATE_WINDOW_MS;
    const first = this.#times.findIndex((time) => time > keep);
    this.#times = first === -1 ? [] : this.#times.slice(first);
  }

  /**
   * The last second of playing that started at `since`. The compositor only speaks when it drew
   * something, so silence for longer than the window means it drew nothing.
   */
  read(now: number, since: number, fps: number): FrameRateReading | undefined {
    const end = now - this.#heard > FRAME_RATE_WINDOW_MS ? now : Math.min(this.#heard, now);
    const start = Math.max(end - FRAME_RATE_WINDOW_MS, since);
    const span = end - start;
    if (span < LEAST_SPAN_MS || !(fps > 0)) return undefined;
    let count = 0;
    for (const time of this.#times) if (time > start && time <= end) count += 1;
    // One that the second before came short of can make it more than there is to show.
    const painted = Math.min(Math.round((count * 1000) / span), Math.ceil(fps));
    const dropped = Math.max(Math.round((fps * span) / 1000 - count), 0);
    return { painted, fps, dropped, short: painted < fps * SHORT_OF_RATE };
  }
}

/** What the meter needs to know about the timeline. */
export interface PlaybackSource {
  subscribe(listener: () => void): () => void;
  getSnapshot(): {
    readonly playing: boolean;
    /** Timeline seconds per second, negative backwards. */
    readonly rate: number;
    readonly model: { readonly rate: { readonly fps: number } } | undefined;
  };
}

/** What one preview tells the meter. */
export interface FrameRateFeed {
  painted(ago: readonly number[]): void;
  /**
   * Whether people see it move. Browsers draw nothing of what nobody sees, and a picture that a drag
   * holds has nothing new to draw, which says nothing about how it keeps up. After that it is as if
   * playing just started.
   */
  moves(on: boolean): void;
  dispose(): void;
}

const sameReading = (a: FrameRateReading | undefined, b: FrameRateReading | undefined) =>
  a === b ||
  (a !== undefined &&
    b !== undefined &&
    a.painted === b.painted &&
    a.fps === b.fps &&
    a.dropped === b.dropped);

/**
 * How many frames the preview really shows, for the status bar. Counting happens with every frame
 * and costs nothing; people hear about it once a second, and only while it plays.
 */
export class PreviewFrameRate {
  readonly #emitter = new Emitter();
  readonly #playback: PlaybackSource;
  readonly #now: () => number;
  /** The newest preview is the one being counted. */
  #feeds: { readonly window: PaintWindow; moves: boolean }[] = [];
  #since: number | undefined;
  #rate = 1;
  #timer: ReturnType<typeof setInterval> | undefined;
  #snapshot: FrameRateSnapshot = { state: "none" };
  readonly #readers = new Set<(reading: FrameRateReading | undefined) => void>();

  constructor(playback: PlaybackSource, now: () => number = () => performance.now()) {
    this.#playback = playback;
    this.#now = now;
    playback.subscribe(this.#follow);
  }

  subscribe = this.#emitter.subscribe;
  getSnapshot = (): FrameRateSnapshot => this.#snapshot;

  /**
   * Every reading, once a second while it plays, also one like the one before: whoever counts them
   * needs each. Undefined when playing starts, before the first one.
   */
  onReading(read: (reading: FrameRateReading | undefined) => void): () => void {
    this.#readers.add(read);
    return () => void this.#readers.delete(read);
  }

  /** A preview that came up. What it says counts until it goes. */
  attach(): FrameRateFeed {
    const feed = { window: new PaintWindow(), moves: true };
    this.#feeds.push(feed);
    this.#follow();
    return {
      painted: (ago) => feed.window.add(this.#now(), ago),
      moves: (on) => {
        feed.moves = on;
        this.#follow();
      },
      dispose: () => {
        this.#feeds = this.#feeds.filter((other) => other !== feed);
        this.#follow();
      },
    };
  }

  #follow = (): void => {
    const feed = this.#feeds.at(-1);
    const { playing, rate } = this.#playback.getSnapshot();
    const counts = feed?.moves === true && playing;
    // A second at two speeds says nothing about either.
    if (!counts || rate !== this.#rate) {
      this.#since = undefined;
      clearInterval(this.#timer);
      this.#timer = undefined;
    }
    this.#rate = rate;
    if (!counts) {
      if (!feed) this.#set({ state: "none" });
      else this.#set(playing ? { state: "playing", reading: undefined } : { state: "paused" });
      return;
    }
    if (this.#since !== undefined) return;
    this.#since = this.#now();
    this.#set({ state: "playing", reading: undefined });
    for (const read of this.#readers) read(undefined);
    this.#timer = setInterval(this.#read, FRAME_RATE_EVERY_MS);
  };

  #read = (): void => {
    const feed = this.#feeds.at(-1);
    const fps = this.#playback.getSnapshot().model?.rate.fps;
    if (!feed || this.#since === undefined || fps === undefined) return;
    const counted = feed.window.read(this.#now(), this.#since, newPlaces(fps, this.#rate));
    const reading =
      counted && Math.abs(this.#rate) < 1 ? { ...counted, slowed: true as const } : counted;
    const current = this.#snapshot;
    if (current.state !== "playing" || !sameReading(current.reading, reading))
      this.#set({ state: "playing", reading });
    if (reading) for (const read of this.#readers) read(reading);
  };

  #set(snapshot: FrameRateSnapshot): void {
    const current = this.#snapshot;
    if (current.state === snapshot.state) {
      if (snapshot.state !== "playing") return;
      if (current.state === "playing" && !current.reading && !snapshot.reading) return;
    }
    this.#snapshot = snapshot;
    this.#emitter.emit();
  }
}
