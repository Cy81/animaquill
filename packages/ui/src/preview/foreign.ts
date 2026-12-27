import {
  childFrameIndex,
  childFrameOf,
  FOREIGN_MESSAGE_RULES,
  MessageBudget,
} from "@animaquill/scene";

/** How long until a sender gets reported again where nothing seems to have come of it. */
const REPORT_AGAIN_MS = 1000;

/** Where a message without a sender counts. */
const UNKNOWN = {};

/** Which frame of the compositor has to go. */
export interface Eviction {
  readonly index: number;
  /** How many there are: with others that came or went on the way there, this is another one. */
  readonly frames: number;
  /**
   * Counts those that had to go, from 1 on. What one wrote before it was gone goes on arriving here,
   * for seconds if it is a lot, and until then its frame seems to be there still. It gets reported
   * again meanwhile, and this tells the compositor that it is the same one.
   */
  readonly sender: number;
}

/** What the compositor was told of a sender last. */
interface Report extends Eviction {
  readonly at: number;
}

/**
 * Everything but the compositor that writes to this page. Nothing has any business doing that, and a
 * scene can reach `top` as easily as `parent`, so this is where a scene that means harm ends up.
 *
 * A message only gets built when somebody reads `event.data`. Reading one big one can take all the
 * memory of this page, and with it everything people are working on. So this never looks at what is
 * in them. It only counts, per sender, and tells the compositor which frame has to go.
 */
export class ForeignMessages {
  readonly #budgets = new WeakMap<object, MessageBudget>();
  readonly #reported = new WeakMap<object, Report>();
  readonly #compositor: () => Window | null;
  readonly #evict: (eviction: Eviction) => void;
  readonly #page: Window | undefined;
  #senders = 0;

  constructor(
    compositor: () => Window | null,
    evict: (eviction: Eviction) => void,
    page: Window | undefined = globalThis.window,
  ) {
    this.#compositor = compositor;
    this.#evict = evict;
    this.#page = page;
  }

  /**
   * Call this with the source of a message, and leave the rest of it alone. What counts is the frame
   * of the scene that sent it: a frame inside a scene costs nothing to make, so a sender that counts
   * on its own could make new ones for ever. Anything else counts by the frame of this page that it
   * is in, which also stops a frame that cannot be told apart from adding up to nothing.
   */
  note(source: MessageEventSource | null, now = performance.now()): void {
    const page = this.#compositor();
    const sender = source as Window | null;
    const scene = page ? childFrameOf(page, sender) : undefined;
    const around = this.#page && childFrameOf(this.#page, sender);
    const key: object = scene ?? around ?? sender ?? UNKNOWN;
    let budget = this.#budgets.get(key);
    if (!budget) {
      budget = new MessageBudget(now, FOREIGN_MESSAGE_RULES);
      this.#budgets.set(key, budget);
    }
    if (budget.admit(now) === "ok") return;
    const index = page && scene ? childFrameIndex(page, scene) : undefined;
    if (!page || index === undefined) return;
    const { length: frames } = page;
    const last = this.#reported.get(key);
    // With frames that came or went since, the one that was meant may not have been found.
    const isNews = !last || last.index !== index || last.frames !== frames;
    if (!isNews && now - last.at < REPORT_AGAIN_MS) return;
    const eviction = { index, frames, sender: last?.sender ?? (this.#senders += 1) };
    this.#reported.set(key, { ...eviction, at: now });
    this.#evict(eviction);
  }
}
