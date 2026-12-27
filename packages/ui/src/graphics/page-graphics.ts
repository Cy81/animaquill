import { GraphicsWatch, StillFailed, type SceneSetup } from "@animaquill/render";
import { Emitter } from "../workbench/emitter.ts";

/** How often something is made in all, when the graphics card goes away each time it is. */
const MOST_ROUNDS = 3;
/**
 * For so long after a loss, a missing WebGL says nothing of this computer: a browser that lost the
 * card twice within two minutes keeps WebGL off until they are over.
 */
const UNSURE_MS = 3 * 60_000;
/** What comes within this time of each other has one cause. */
const SAME_MS = 1000;
/** Compositors are cut off so many times within so long before scenes send pictures from memory. */
const MOST_CUTS = 2;
const CUTS_WITHIN_MS = 10 * 60_000;

/** A time when compositors were cut off. */
interface Cut {
  /** When the last of them said so. */
  readonly at: number;
  /** This page lost its connection at that moment too. */
  readonly isCard: boolean;
}

type Watch = Pick<GraphicsWatch, "isLost" | "dispose">;

/** Where there are no such canvases, as in tests, there is nothing to lose. */
const watchCard = (onLost: () => void): Watch =>
  typeof OffscreenCanvas === "function"
    ? new GraphicsWatch(onLost)
    : { isLost: () => false, dispose: () => {} };

export interface PageGraphicsOptions {
  readonly watch?: (onLost: () => void) => Watch;
  readonly now?: () => number;
}

const isLoss = (error: unknown) =>
  error instanceof StillFailed && error.failure.reason === "graphics-lost";

/**
 * What the page of the editor knows of the graphics card: when it went away, and with it what the
 * canvases of the page held. One for the page, as all of it has one connection to the card.
 */
export class PageGraphics {
  readonly #options: PageGraphicsOptions;
  readonly #emitter = new Emitter();
  #watch: Watch | undefined;
  #losses = 0;
  #lostAt = Number.NEGATIVE_INFINITY;
  /** The last one is the latest. */
  #cuts: readonly Cut[] = [];
  /** It stays that way until the page is closed: what the browser does wrong does not go away. */
  #picturesInMemory = false;

  constructor(options: PageGraphicsOptions = {}) {
    this.#options = options;
  }

  get #now(): number {
    return (this.#options.now ?? (() => performance.now()))();
  }

  /** Calls back when what was drawn is gone. New canvases work from that moment on. */
  onLost(listener: () => void): () => void {
    this.watch();
    return this.#emitter.subscribe(listener);
  }

  /**
   * From now on it is known when the card goes, whoever asks later. This does not look, which would
   * have the page stand still until the card has drawn all of it, right while it opens.
   */
  watch(): void {
    this.#watch ??= this.#begin();
  }

  /** Whether it went a short while ago, so that what is not there may just not be there yet. */
  get isUnsure(): boolean {
    return this.#now - this.#lostAt < UNSURE_MS;
  }

  /** How often it went so far, as of right now: for whoever has to know whether it did meanwhile. */
  get losses(): number {
    return this.#look();
  }

  /** What a compositor that starts now has to know of it, as a part of its setup. */
  forSetup(): Pick<SceneSetup, "isCardUnsure" | "picturesInMemory"> {
    this.#picturesInMemory ||= this.#cuts.filter(({ isCard }) => !isCard).length >= MOST_CUTS;
    return {
      ...(this.isUnsure && { isCardUnsure: true }),
      ...(this.#picturesInMemory && { picturesInMemory: true }),
    };
  }

  /**
   * A compositor said that its connection to the card is gone. All of them share one process, and
   * each says so for itself. What it means is only worked out for the next one, in `forSetup`: when
   * the card itself went, this page may hear of it a little later, see `#lost`.
   */
  cutOff(): void {
    const at = this.#now;
    const last = this.#cuts.at(-1);
    const same = last && at - last.at < SAME_MS ? last : undefined;
    const isCard = same?.isCard === true || at - this.#lostAt < SAME_MS;
    this.#cuts = [...this.#cuts.filter((cut) => cut !== same), { at, isCard }].filter(
      (cut) => at - cut.at < CUTS_WITHIN_MS,
    );
  }

  /**
   * Makes something that goes through canvases, such as a file with a picture in it, and does so
   * again when the card went meanwhile: what comes out then has holes in it, or nothing. What
   * `make` draws from has to last, see `inMemory`, or be got anew each time. Rejects as a still
   * does that was lost, when it is lost time and again.
   */
  async intact<T>(make: () => Promise<T>, drop: (made: T) => void = () => {}): Promise<T> {
    for (let round = 1; ; round += 1) {
      // Without a look, which has the page stand still while the card is busy, as it is when a
      // project opens. If it went before this and nobody heard, that costs another round.
      this.watch();
      const before = this.#losses;
      const made = await make().then(
        (value) => ({ value }),
        (error: unknown) => ({ error }),
      );
      const isIntact = this.#look() === before;
      if ("value" in made) {
        if (isIntact) return made.value;
        drop(made.value);
      } else if (isIntact || isLoss(made.error)) throw made.error;
      if (round === MOST_ROUNDS) throw new StillFailed({ reason: "graphics-lost" });
    }
  }

  /** Looks whether it is still there, and says how often it went so far. */
  #look(): number {
    this.watch();
    this.#watch?.isLost();
    return this.#losses;
  }

  #begin(): Watch {
    return (this.#options.watch ?? watchCard)(this.#lost);
  }

  #lost = (): void => {
    this.#losses += 1;
    this.#lostAt = this.#now;
    // Kept with the cut itself, so that it stays known for as long as that counts.
    this.#cuts = this.#cuts.map((cut) =>
      this.#lostAt - cut.at < SAME_MS ? { ...cut, isCard: true } : cut,
    );
    this.#watch?.dispose();
    // One only ever sees the first loss. Its canvases work at once, also before the others do.
    this.#watch = this.#begin();
    this.#emitter.emit();
  };
}

export const pageGraphics = new PageGraphics();
