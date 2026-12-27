import { StillFailed, type FromCompositor, type ToCompositor } from "@animaquill/render";
import { pageGraphics } from "../graphics/page-graphics.ts";
import type { CompositorProcess } from "../preview/process.ts";
import { sendAway, unseen } from "../preview/send-away.ts";
import { COMPOSITOR_RULES } from "../preview/watch.ts";

export interface HiddenCompositorOptions {
  readonly url: string;
  /** What it shares with all others of the page, see `CompositorProcess`. */
  readonly process?: CompositorProcess;
  /** A new one said hello: the first thing it gets told. */
  readonly onReady?: (frame: HTMLIFrameElement) => void;
  /**
   * It is there for pictures. One that lost what it had on the graphics card makes none any more and
   * says so once, whether anybody waits for it or not: it goes, and as pictures come from it, as
   * `sendAway` has it. Sounds take no graphics card.
   */
  readonly draws?: boolean;
}

/**
 * One that is there: where to ask, and what says that it went and nothing comes from it any more.
 * Where the graphics card took it, the reason of that is a `StillFailed` which says so.
 */
export interface HiddenFrame {
  readonly frame: HTMLIFrameElement;
  readonly gone: AbortSignal;
}

/** It did not come up. That says nothing of what it was wanted for. */
export class NoHiddenCompositor extends Error {
  constructor() {
    super("A compositor in the background did not come up");
  }
}

interface Current {
  readonly going: AbortController;
  /** Undefined when it had to go before it said hello. */
  readonly ready: Promise<HiddenFrame | undefined>;
  frame?: HTMLIFrameElement;
  /** Something is in there that hears what it is told. */
  saidHello: boolean;
}

/**
 * A compositor nobody sees, for what only a sandbox can do while the preview may not be open. It
 * starts when it is first needed and stays. One that does not come up, or stops answering, goes, and
 * whoever asks next gets a new one.
 */
export class HiddenCompositor {
  readonly #options: HiddenCompositorOptions;
  #current: Current | undefined;

  constructor(options: HiddenCompositorOptions) {
    this.#options = options;
    options.process?.onHang(() => this.#let(false));
  }

  /** The one there is, once it said hello. Rejects with `NoHiddenCompositor` when it never does. */
  async open(): Promise<HiddenFrame> {
    for (;;) {
      // oxlint-disable-next-line no-await-in-loop -- one that had to go makes room for the next
      const opened = await (this.#current ??= this.#start()).ready;
      if (opened) return opened;
    }
  }

  /** Nobody wants it any more. Nothing happens when another one took its place already. */
  drop({ frame }: Pick<HiddenFrame, "frame">, why?: StillFailed): void {
    if (this.#current?.frame === frame) this.#let(true, why);
  }

  /** `isFine` is for one that may still answer, and send pictures until it is told not to. */
  #let(isFine: boolean, why?: StillFailed): void {
    const current = this.#current;
    if (!current) return;
    this.#current = undefined;
    const { frame, saidHello, going } = current;
    if (frame && isFine && saidHello && this.#options.draws) {
      // The sandbox has no origin of its own to name.
      // oxlint-disable-next-line unicorn/require-post-message-target-origin -- see above
      const send = (message: ToCompositor) => frame.contentWindow?.postMessage(message, "*");
      const { process } = this.#options;
      sendAway({ frame, farewell: unseen, send, process, gone: () => {} });
    } else frame?.remove();
    going.abort(why);
  }

  #start(): Current {
    const going = new AbortController();
    const { promise: ready, resolve, reject } = Promise.withResolvers<HiddenFrame | undefined>();
    const current: Current = { going, ready, saidHello: false };
    going.signal.addEventListener("abort", () => resolve(undefined), { once: true });
    const begin = () => {
      if (going.signal.aborted) return;
      const frame = this.#frame(going.signal, () => {
        clearTimeout(timer);
        current.saidHello = true;
        this.#options.onReady?.(frame);
        resolve({ frame, gone: going.signal });
      });
      current.frame = frame;
      const timer = setTimeout(() => {
        reject(new NoHiddenCompositor());
        this.drop({ frame });
      }, COMPOSITOR_RULES.limitMs.hello);
      going.signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
    };
    const rest = this.#options.process?.restMs ?? 0;
    if (rest > 0) setTimeout(begin, rest);
    else begin();
    return current;
  }

  /** A new one in the page, which gets listened to for as long as it may stay. */
  #frame(going: AbortSignal, onHello: () => void): HTMLIFrameElement {
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts");
    frame.tabIndex = -1;
    frame.hidden = true;
    frame.title = "";
    let saidHello = false;
    // Anything can write to this page, and reading `data` is what builds a message.
    const onMessage = (event: MessageEvent<FromCompositor>) => {
      if (event.source !== frame.contentWindow) return;
      const { type } = event.data;
      if (type === "ready" && !saidHello) {
        saidHello = true;
        if (!this.#options.draws) removeEventListener("message", onMessage);
        onHello();
      } else if (type === "graphics-lost" && this.#options.draws) {
        pageGraphics.cutOff();
        this.drop({ frame }, new StillFailed({ reason: "graphics-lost" }));
      }
    };
    addEventListener("message", onMessage);
    going.addEventListener("abort", () => removeEventListener("message", onMessage), {
      once: true,
    });
    frame.src = this.#options.url;
    document.body.append(frame);
    return frame;
  }
}
