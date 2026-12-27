import { childFrameOf } from "./budget.ts";

/** What this needs of a page: the one it runs in, or a window of its own. */
export type PageAround = Pick<Window, "addEventListener" | "removeEventListener">;

export type HearsMessage = (event: MessageEvent) => void;

/**
 * Also those that this page cannot read: a message can hold what only works in the process it comes
 * from, such as a module of WebAssembly. It has no `data` then, and took as much to get here.
 */
const TYPES = ["message", "messageerror"] as const;

const listen = (page: PageAround, hears: HearsMessage) => {
  for (const type of TYPES) page.addEventListener(type, hears);
};
const stop = (page: PageAround, hears: HearsMessage) => {
  for (const type of TYPES) page.removeEventListener(type, hears);
};

/** Who hears of messages to a page with a guard, which is before anybody else. */
const first = new WeakMap<PageAround, Set<HearsMessage>>();

/**
 * All messages to a page, by whoever it is, for those who tell by the sender whether to read one:
 * reading `data` is what builds a message, and code of a project can write to any page. Everybody who
 * counts what comes from there listens through this. Returns how to stop.
 */
export function listenToPage(page: PageAround, hears: HearsMessage): () => void {
  const before = first.get(page);
  if (before) before.add(hears);
  else listen(page, hears);
  return () => {
    before?.delete(hears);
    stop(page, hears);
  };
}

/**
 * Ends every message that is neither from the page itself nor from a frame right in it, once those
 * who listen through `listenToPage` heard of it. Not all that listens in the editor is part of it:
 * the code editor, once it was opened, looks into each message that comes, whoever sent it.
 *
 * It has to be there before anything else listens. For a window, Chrome calls listeners in the order
 * they came, also those for the way down, so nothing that comes later gets past it. That is why those
 * who count do not listen by themselves: they would come after it, and count nothing. Returns what
 * takes it back.
 */
export function guardPage(page: Window = window): () => void {
  const before = new Set<HearsMessage>();
  first.set(page, before);
  const guard = (event: MessageEvent) => {
    // Asked first: who hears of it may take its frame out of the page, as with one that says it left.
    const sender = event.source as Window | null;
    const isOwn = sender === page || (sender && childFrameOf(page, sender) === sender);
    // One that hears it can end others that come after it.
    for (const hears of before) {
      try {
        hears(event);
      } catch (error) {
        // As between listeners: what goes wrong in one is no business of the next one, or of this.
        queueMicrotask(() => {
          throw error;
        });
      }
    }
    if (!isOwn) event.stopImmediatePropagation();
  };
  // On the way down as well, for browsers that call those first.
  for (const type of TYPES) page.addEventListener(type, guard, true);
  return () => {
    for (const type of TYPES) page.removeEventListener(type, guard, true);
    first.delete(page);
    // What is still on its way out goes on hearing.
    for (const hears of before) listen(page, hears);
  };
}
