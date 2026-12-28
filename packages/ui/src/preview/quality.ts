import type { SettingsStore } from "@animaquill/host";
import type { PlayedSecond } from "@animaquill/render";
import { Emitter } from "../workbench/emitter.ts";
import { readSetting } from "../workbench/settings.ts";
import { drawSize } from "./draw-size.ts";
import type { FrameRateReading, PreviewFrameRate } from "./frame-rate.ts";

/** How much of the full resolution the preview draws, from sharpest to fastest. */
export const QUALITY_SCALES = [1, 0.5, 0.25] as const;
export type QualityScale = (typeof QUALITY_SCALES)[number];
export type QualityChoice = "auto" | "full" | "half" | "quarter";
export const QUALITY_CHOICES: readonly QualityChoice[] = ["auto", "full", "half", "quarter"];

const FIXED: Readonly<Record<Exclude<QualityChoice, "auto">, QualityScale>> = {
  full: 1,
  half: 0.5,
  quarter: 0.25,
};

/** The rules of the automatic choice, by readings of the meter, which come once a second. */
export const AUTO_RULES = {
  /** Playing just started: scenes come up, and that says nothing about how it goes on. */
  start: 2,
  /** Short this many times in a row is not one hiccup, as where another scene comes up. */
  downAfter: 2,
  /** Readings right after a change say more about the change than about the new resolution. */
  settle: 2,
  /** Over this share of the project frame rate, there would be room for more. */
  keepsUp: 0.97,
  /** Keeping up this many times is when the next sharper one gets a try. */
  upAfter: 7,
  /** Out of so many readings for each that has to keep up: a hiccup now and then is no reason. */
  upWithin: 10 / 7,
  /** A try that does not last this long failed, and the next one waits twice as long. */
  lasts: 10,
  /** However often it failed, it gets another try after this many. */
  upAfterAtMost: 80,
  /** Drawing this much of the width it had, or more, is not worth a picture that is less sharp. */
  gains: 0.9,
} as const;

/** The sharpest one that draws clearly less than what is drawn now, if any does. */
const lowerThan = (now: number) => QUALITY_SCALES.find((scale) => scale < now * AUTO_RULES.gains);

/** What else there is to know when a reading comes. */
export interface AutoHints {
  /** The share of the full resolution that there is room for on the screen: it never draws more. */
  readonly room?: number;
  /**
   * What held frames back was reading a video, and drawing alone kept up. Fewer pixels do not make
   * that any faster. Where drawing is late as well they do: it leaves more time for reading.
   */
  readonly decoding?: boolean;
}

/**
 * The automatic choice. It goes for the frame rate first, and goes back up once there is room. The
 * two directions ask for different things, and a try that fails makes the next one wait longer, so
 * it does not go back and forth.
 */
export class AutoQuality {
  #level = 0;
  #short = 0;
  /** Whether it kept up, for the last readings since the last change. */
  #kept: boolean[] = [];
  #settle: number = AUTO_RULES.start;
  #upAfter: number = AUTO_RULES.upAfter;
  /** Readings since the last step up, while it may still turn out to be too much. */
  #sinceUp: number | undefined;

  get scale(): QualityScale {
    return QUALITY_SCALES[this.#level] ?? 1;
  }

  /** What the meter said, or undefined when playing starts. True when the scale changed. */
  note(reading: FrameRateReading | undefined, { room = 1, decoding = false }: AutoHints = {}) {
    if (!reading) {
      // Playing started again: what came before is no streak any more.
      this.#short = 0;
      this.#kept = [];
      this.#settle = Math.max(this.#settle, AUTO_RULES.start);
      return false;
    }
    // Slow motion asks for less. Where even that is too much it goes down, and that is all it says.
    if (this.#sinceUp !== undefined && !reading.slowed) {
      this.#sinceUp += 1;
      if (this.#sinceUp >= AUTO_RULES.lasts) {
        this.#sinceUp = undefined;
        this.#upAfter = AUTO_RULES.upAfter;
      }
    }
    if (this.#settle > 0) {
      this.#settle -= 1;
      return false;
    }
    if (reading.short && !decoding) this.#short += 1;
    else this.#short = 0;
    if (this.#short >= AUTO_RULES.downAfter) {
      this.#kept = [];
      // A try that failed goes back to what was fine before it. Otherwise to what clearly saves.
      const lower = this.#sinceUp === undefined ? this.#lower(room) : this.#level + 1;
      if (lower === undefined) return false;
      if (this.#sinceUp !== undefined) {
        this.#upAfter = Math.min(this.#upAfter * 2, AUTO_RULES.upAfterAtMost);
        this.#sinceUp = undefined;
      }
      this.#go(lower);
      return true;
    }
    if (reading.slowed) return false;
    this.#kept.push(reading.painted >= reading.fps * AUTO_RULES.keepsUp);
    const within = Math.round(this.#upAfter * AUTO_RULES.upWithin);
    if (this.#kept.length > within) this.#kept.shift();
    if (this.#level === 0 || this.#kept.filter(Boolean).length < this.#upAfter) return false;
    this.#go(this.#level - 1);
    this.#sinceUp = 0;
    return true;
  }

  /** The next level that draws clearly less than this one, for this much room on the screen. */
  #lower(room: number): number | undefined {
    const lower = lowerThan(Math.min(this.scale, room));
    return lower === undefined ? undefined : QUALITY_SCALES.indexOf(lower);
  }

  #go(level: number): void {
    this.#level = level;
    this.#short = 0;
    this.#kept = [];
    this.#settle = AUTO_RULES.settle;
  }
}

interface Size {
  readonly width: number;
  readonly height: number;
}

export interface PictureSizes {
  /** What it draws. */
  readonly shown: Size;
  /** What an export gets. */
  readonly full: Size;
  /** How large that is on the screen, in pixels of the screen, where somebody knows. */
  readonly screen?: Size;
  /** The share of `full` which there is room for on the screen, all of it where nobody knows. */
  readonly room?: number;
  /** How many pixels of the screen go into a CSS pixel there. */
  readonly ratio?: number;
}

const sameSize = (a: Size, b: Size) => a.width === b.width && a.height === b.height;

const sameScreen = (a: PictureSizes, b: PictureSizes) =>
  a.screen === b.screen || (!!a.screen && !!b.screen && sameSize(a.screen, b.screen));

const sameSizes = (a: PictureSizes, b: PictureSizes) =>
  sameSize(a.shown, b.shown) &&
  sameSize(a.full, b.full) &&
  sameScreen(a, b) &&
  a.room === b.room &&
  a.ratio === b.ratio;

export interface QualitySnapshot {
  readonly choice: QualityChoice;
  /** What the preview draws at now. */
  readonly scale: QualityScale;
  /** The pixels of what the preview was last given, while there is one. */
  readonly size: PictureSizes | undefined;
}

/** The share of the full resolution that is drawn while it plays: never more than there is room for. */
export const playedShare = ({ scale, size }: Pick<QualitySnapshot, "scale" | "size">): number =>
  Math.min(scale, size?.room ?? 1);

/** What it would draw at this quality while it plays, as `PreviewLink` has it. */
export const playedSize = ({ full, screen }: PictureSizes, quality: QualityScale): Size =>
  drawSize({ full, quality, screen, moving: true });

/** The choice that would have it play with clearly fewer pixels than now, if there is one. */
export function smallerChoice(now: Pick<QualitySnapshot, "scale" | "size">) {
  const lower = lowerThan(playedShare(now));
  return QUALITY_CHOICES.find((choice) => choice !== "auto" && FIXED[choice] === lower);
}

const SETTINGS_KEY = "previewQuality";
const SETTINGS_VERSION = 1;

function parseSaved(value: unknown): QualityChoice | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { version, choice } = value as { version?: unknown; choice?: unknown };
  return version === SETTINGS_VERSION && QUALITY_CHOICES.includes(choice as QualityChoice)
    ? (choice as QualityChoice)
    : undefined;
}

/**
 * How sharp the preview is. Only the preview: what gets exported never hears of it. Every window
 * shares the choice, and each one follows its own frame rate when the choice is automatic.
 */
export class PreviewQuality {
  readonly #settings: SettingsStore;
  readonly #emitter = new Emitter();
  #auto = new AutoQuality();
  #decoding = false;
  #snapshot: QualitySnapshot = { choice: "auto", scale: 1, size: undefined };

  constructor(settings: SettingsStore, frameRate: PreviewFrameRate) {
    this.#settings = settings;
    frameRate.onReading((reading) => {
      if (!reading) this.#decoding = false;
      if (this.#snapshot.choice !== "auto") return;
      const { room = 1 } = this.#snapshot.size ?? {};
      if (this.#auto.note(reading, { room, decoding: this.#decoding })) this.#update();
    });
  }

  /** What a second of playing came to, which says what held frames back. */
  notePlayed({ judged, slow, drawsLate }: PlayedSecond): void {
    if (judged > 0) this.#decoding = slow[0]?.kind === "decode" && !drawsLate;
  }

  subscribe = this.#emitter.subscribe;
  getSnapshot = (): QualitySnapshot => this.#snapshot;

  async load(): Promise<void> {
    const reading = await readSetting(this.#settings, SETTINGS_KEY, parseSaved);
    if (reading.kind === "ok") this.#adopt(reading.value);
    this.#settings.listen(SETTINGS_KEY, (value) => {
      const choice = parseSaved(value);
      if (choice) this.#adopt(choice);
    });
  }

  choose(choice: QualityChoice): void {
    this.#adopt(choice);
    this.#settings
      .save(SETTINGS_KEY, { version: SETTINGS_VERSION, choice })
      .catch((error: unknown) => console.warn("Preview quality could not be saved", error));
  }

  /** What the preview got last, or undefined once it is gone. */
  noteSize(size: QualitySnapshot["size"]): void {
    const was = this.#snapshot.size;
    if (was === size || (was && size && sameSizes(was, size))) return;
    this.#set({ ...this.#snapshot, size });
  }

  #adopt(choice: QualityChoice): void {
    if (choice === this.#snapshot.choice) return;
    // Back to automatic starts from the sharpest, as if nothing was known.
    if (choice === "auto") this.#auto = new AutoQuality();
    this.#set({ ...this.#snapshot, choice });
    this.#update();
  }

  #update(): void {
    const { choice } = this.#snapshot;
    const scale = choice === "auto" ? this.#auto.scale : FIXED[choice];
    if (scale !== this.#snapshot.scale) this.#set({ ...this.#snapshot, scale });
  }

  #set(snapshot: QualitySnapshot): void {
    this.#snapshot = snapshot;
    this.#emitter.emit();
  }
}
