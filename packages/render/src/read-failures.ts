import { isCardToBlame } from "./graphics-watch.ts";
import type { FromCompositor } from "./index.ts";

/** What a read gets once what it reads was let go of, for another file: no failure of the file. */
const isLetGo = (error: unknown) => error instanceof Error && error.name === "InputDisposedError";

export interface ReadFailuresParts {
  /** Whether the graphics card went away since this page began. */
  isLost(): boolean;
  /** The file an id reads now. */
  fileOf(id: string): Blob | undefined;
  /** Which stand-in an id has now, by the number the editor gave it. */
  standInOf(id: string): number | undefined;
  /** Says something, unless the graphics card is gone. */
  send(message: FromCompositor, transfer?: Transferable[]): void;
}

/**
 * Tells the editor what could not be read. A decoder on the graphics card fails as soon as that goes
 * away, a moment before any canvas is found empty, and then nothing is wrong with the file: so a read
 * that failed is only told of after that moment, and only while the id still has the same file.
 */
export class ReadFailures {
  readonly #parts: ReadFailuresParts;
  /** Stand-ins that could not be read, which the editor hears of once. */
  readonly #standIns = new Set<Blob>();

  constructor(parts: ReadFailuresParts) {
    this.#parts = parts;
  }

  /**
   * The editor hears once that a stand-in cannot be read, and sends the video itself: that it cannot
   * be decoded is not something people need to hear about. A file that another one took the place of
   * meanwhile, as when people choose full quality, is none of that. Without an error it is the format
   * that this browser cannot decode, which takes no moment to be sure of.
   */
  noVideo(id: string, file: Blob, isStandIn: boolean, error?: unknown): void {
    if (isStandIn) {
      if (this.#parts.fileOf(id) !== file || isLetGo(error) || this.#standIns.has(file)) return;
      this.#standIns.add(file);
    }
    const say = () => {
      if (!isStandIn) this.#parts.send({ type: "cannot-decode", id });
      else {
        // Of the file the id reads, which is the one the editor sent last.
        const serial = this.#parts.standInOf(id) ?? -1;
        this.#parts.send({ type: "stand-in-failed", id, serial });
      }
    };
    if (error === undefined) say();
    else void this.#unlessCard(id, file, say);
  }

  noImage(id: string, file: Blob): void {
    void this.#unlessCard(id, file, () => this.#parts.send({ type: "cannot-decode", id }));
  }

  /** The frames of a video side by side, or that there are none: not where the card took them. */
  async answerStrip(request: number, made: Promise<ImageBitmap | undefined>): Promise<void> {
    let image: ImageBitmap | undefined;
    try {
      image = await made;
    } catch (error) {
      console.warn("No frames for this video", error);
      if (await isCardToBlame(() => this.#parts.isLost())) return;
    }
    this.#parts.send({ type: "strip", request, image }, image ? [image] : []);
  }

  async #unlessCard(id: string, file: Blob, say: () => void): Promise<void> {
    if (await isCardToBlame(() => this.#parts.isLost())) return;
    if (this.#parts.fileOf(id) === file) say();
  }
}
