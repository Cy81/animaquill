import type { ToCompositor } from "@animaquill/render";
import { Farewell, WATCHDOG_RULES } from "@animaquill/scene";
import type { CompositorProcess } from "./process.ts";

/**
 * How long a compositor has to say that it left. It waits for its scenes first, and one that is
 * silent for longer than `running` hangs. Only without a graphics card a picture can take longer than
 * that, and there none of it is on a card that could be lost. No longer than this, either: one that
 * hangs keeps the next one in its process from starting, which counts as one that does not come up
 * when it said nothing for as long as `COMPOSITOR_RULES` has for `hello`.
 */
export const COMPOSITOR_PATIENCE_MS = WATCHDOG_RULES.limitMs.running + 5000;

/**
 * For those that nobody sees, which send pictures to this page: strips and stills. Only a few: each of them is a page with scenes or videos of its own,
 * and nobody waits for what it does.
 */
export const unseen = new Farewell(4);

export interface CompositorToSendAway {
  readonly frame: HTMLIFrameElement;
  /** Which others it waits with, how many of them, and whether they send pictures to this page. */
  readonly farewell: Farewell;
  /** Says something to it. Undefined for one that never said hello: nothing runs in that. */
  readonly send: ((message: ToCompositor) => void) | undefined;
  /** All compositors hang together, and one that is left in there keeps the next from starting. */
  readonly process?: CompositorProcess | undefined;
  /**
   * What it is in goes away with this: it moves to the end of the page first, without loading again.
   * This has to happen while it is still in the page, so in React from the cleanup of a layout effect.
   */
  readonly move?: boolean;
  /** It is out of the page, which can be before this is over. */
  readonly gone: () => void;
}

/**
 * Takes a compositor out of the page that nobody needs any more. It gets told to leave, and goes
 * once it said that all scenes in it are gone, see `Farewell`. Without anything in it, after a hang,
 * and where it cannot be moved, it goes right now.
 */
export function sendAway({
  frame,
  farewell,
  send,
  process,
  move = false,
  gone,
}: CompositorToSendAway): void {
  // After a hang all of that process has to go, before anything new can start in there.
  const hangs = (process?.restMs ?? 0) > 0;
  if (!send || hangs || (move && !moveOut(frame))) {
    frame.remove();
    gone();
    return;
  }
  const stopHang = process?.onHang(() => farewell.drop(frame));
  farewell.leave({
    element: frame,
    tell: (nonce) => send({ type: "leave", nonce }),
    patienceMs: COMPOSITOR_PATIENCE_MS,
    gone: () => {
      stopHang?.();
      gone();
    },
  });
}

/**
 * Says whether it could: a browser that cannot do that cannot capture scenes either, so nothing in
 * it sends pictures.
 */
function moveOut(frame: HTMLIFrameElement): boolean {
  const { body } = frame.ownerDocument;
  if (!frame.isConnected || typeof body.moveBefore !== "function") return false;
  const { width, height } = frame.getBoundingClientRect();
  body.moveBefore(frame, null);
  // As large as it was: nothing in it has to be laid out again.
  Object.assign(frame.style, {
    position: "fixed",
    inset: "0 auto auto 0",
    width: `${width}px`,
    height: `${height}px`,
  });
  return true;
}
