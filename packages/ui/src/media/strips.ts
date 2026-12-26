import { StillFailed, type FromCompositor, type ToCompositor } from "@animaquill/render";
import { inMemory, memoryCanvas } from "../graphics/memory.ts";
import { pageGraphics } from "../graphics/page-graphics.ts";
import type { CompositorProcess } from "../preview/process.ts";
import { HiddenCompositor, type HiddenFrame } from "./hidden-compositor.ts";

/** Long enough for a large file on a slow computer. Without it a stuck frame would block all others. */
const TIMEOUT_MS = 60_000;

/** How often a video is asked for after the compositor went: it may be the one to blame. */
const MOST_ROUNDS = 3;

export const STRIP_HEIGHT = 54;

/** Frames in a strip: about one per second, within limits that keep it one reasonable image. */
export const stripCount = (seconds: number | undefined): number =>
  Math.min(Math.max(Math.ceil(seconds ?? 0), 8), 30);

/**
 * Asks a compositor of its own for frames of a video. Video only gets decoded in a sandbox, and the
 * preview panel may not be open, so this one lives hidden and starts when it is first needed.
 */
export class StripMaker {
  readonly #compositor: HiddenCompositor;
  #nextRequest = 0;

  constructor(url: string, process?: CompositorProcess) {
    this.#compositor = new HiddenCompositor({ url, draws: true, ...(process && { process }) });
  }

  /**
   * Resolves to undefined when the video cannot be read here, and rejects when there is nothing to
   * read it with now, which says nothing of the video. The strip lasts, see `inMemory`.
   */
  make(file: Blob, count: number): Promise<ImageBitmap | undefined> {
    return pageGraphics.intact(
      async () => {
        const strip = await this.#made(file, count);
        return strip && inMemory(strip);
      },
      (lost) => lost?.close(),
    );
  }

  async #made(file: Blob, count: number): Promise<ImageBitmap | undefined> {
    let lost: StillFailed | undefined;
    for (let round = 0; round < MOST_ROUNDS; round += 1) {
      // oxlint-disable-next-line no-await-in-loop -- once more, where the compositor had to go
      const there = await this.#compositor.open();
      // oxlint-disable-next-line no-await-in-loop -- see above
      const answer = await this.#ask(there, file, count);
      if (answer !== "gone") return answer;
      const { reason } = there.gone as { readonly reason: unknown };
      if (reason instanceof StillFailed) lost = reason;
    }
    // Only one that was there for each hang is to blame, and the graphics card goes by itself.
    if (lost) throw lost;
    return undefined;
  }

  #ask(there: HiddenFrame, file: Blob, count: number): Promise<ImageBitmap | "gone" | undefined> {
    const { frame, gone } = there;
    this.#nextRequest += 1;
    const request = this.#nextRequest;
    return new Promise((resolve) => {
      const finish = (answer: ImageBitmap | "gone" | undefined) => {
        clearTimeout(timer);
        removeEventListener("message", onMessage);
        gone.removeEventListener("abort", onGone);
        resolve(answer);
      };
      const onGone = () => finish("gone");
      gone.addEventListener("abort", onGone);
      const timer = setTimeout(() => {
        finish(undefined);
        // What holds it up may do so for good. The next video gets a new one.
        this.#compositor.drop(there);
      }, TIMEOUT_MS);
      const onMessage = (event: MessageEvent<FromCompositor>) => {
        if (event.source !== frame.contentWindow) return;
        const { data } = event;
        if (data.type === "strip" && data.request === request) finish(data.image);
      };
      addEventListener("message", onMessage);
      const message: ToCompositor = {
        type: "strip",
        request,
        file,
        count,
        height: STRIP_HEIGHT,
      };
      // The sandbox has no origin of its own to name.
      // oxlint-disable-next-line unicorn/require-post-message-target-origin -- see above
      frame.contentWindow?.postMessage(message, "*");
    });
  }
}

/**
 * For saving: a picture of this size is small as WebP. All of it happens in memory, where nothing of
 * it can be lost on the way: an empty one that is kept would stay empty for good.
 */
export async function encodeStrip(image: ImageBitmap): Promise<Blob> {
  const { canvas, context } = memoryCanvas(image.width, image.height);
  context.drawImage(image, 0, 0);
  return canvas.convertToBlob({ type: "image/webp", quality: 0.7 });
}
