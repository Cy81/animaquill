import { childFrameOf, FOREIGN_MESSAGE_RULES, MessageBudget } from "./budget.ts";
import { cardCaughtUp } from "./card.ts";
import { randomNonce } from "./nonce.ts";
import { listenToPage } from "./page-messages.ts";
import { isRegistration } from "./protocol.ts";
import { WATCHDOG_RULES } from "./watchdog.ts";

/**
 * How long a page has to answer, unless it says otherwise: as long as a scene that runs. One that
 * is silent for longer counts as one that hangs, and that sends nothing any more.
 */
export const LONGEST_MS = WATCHDOG_RULES.limitMs.running;

/**
 * So many wait at most. Each of them takes memory, but usually answers right away, so only many that
 * draw for long, or hang, ever get here.
 */
const MOST_WAITING = 16;

/**
 * What a `Farewell` asks before a page goes that only draws on itself, as the preview does: nothing.
 * Asking has the page around stand still until the card has done all it has to do, and is only for
 * pictures that were sent to that page. A page that sends an `ImageBitmap` or a `VideoFrame` to the
 * page around, even now and then, has to go without this. What the pages in it send to it does not
 * count: it waits for those itself before it says that it left.
 */
export const sendsNoPictures = (): void => {};

/** A page that is not needed any more. */
export interface LeavingPage {
  readonly element: HTMLIFrameElement;
  /**
   * Tells it to leave, with this number. It sends no picture from then on and answers `left` with
   * the same number, which is what this waits for. So this is only for a page that can hear it.
   */
  readonly tell: (nonce: number) => void;
  /** The longest it has to answer. What it does after that nobody waits for. */
  readonly patienceMs?: number;
  /**
   * What a scene has left to say, together with all that is in it, by number and by size. A
   * compositor goes without: its own messages can be large, and what is in it has no business
   * writing to the page around that.
   */
  readonly budget?: MessageBudget;
  /** It is out of the page. */
  readonly gone: () => void;
}

interface Waiting {
  readonly page: LeavingPage;
  readonly view: Window | null;
  readonly stopListening: (() => void) | undefined;
  readonly nonce: number;
  /** For its own messages, and for those of what is in it. */
  readonly own: MessageBudget;
  readonly inner: MessageBudget;
  /** By then it goes in any case. */
  readonly timer: ReturnType<typeof setTimeout>;
}

/**
 * Takes away pages that send pictures. A picture is only a name for something on the graphics card,
 * which belongs to the process of the page that sent it until whoever got it is registered there,
 * too. The browser can end that process as soon as the page goes. Asked to register something that
 * went with it, the browser cuts the line between the card and the page around, and all canvases
 * there lose what they hold. So it goes in this order:
 *
 * 1. The page is told to leave, and answers that it did. No picture comes after that. Silence says
 *    nothing: one that draws for seconds is silent, and sends the picture at the end of that.
 * 2. The card gets asked whether it has all pictures that came, see `cardCaughtUp`. That they are
 *    here does not mean that it does, and no time to wait is long enough for a card that is busy.
 *    Only a page that never sends any goes without, see `sendsNoPictures`.
 * 3. The page goes, right then: nothing can come in between.
 *
 * One that never answers goes in the end without 2., which would have this page wait for whatever it
 * keeps the card busy with. Until it goes nobody sees it, hears it or gets the keyboard taken away.
 *
 * Code of a project can write here, too, but not that its scene left: it does not know the number.
 * One that goes to the trouble of finding out gets its page out sooner, and never keeps it for longer.
 *
 * That is for pages that end well. One that hangs or does harm has to go at once, without this.
 */
export class Farewell {
  readonly #most: number;
  readonly #askCard: () => void;
  /** The one that waits longest comes first. */
  readonly #waiting = new Map<HTMLIFrameElement, Waiting>();
  #onEmpty: (() => void)[] = [];

  constructor(most = MOST_WAITING, askCard = cardCaughtUp) {
    this.#most = most;
    this.#askCard = askCard;
  }

  /** Tells the page to leave, and takes it away as soon as that is safe, see above. */
  leave(page: LeavingPage): void {
    const { element, budget, patienceMs = LONGEST_MS } = page;
    const nonce = randomNonce();
    page.tell(nonce);
    const now = performance.now();
    // For whoever counts pages, or looks for the one that shows something.
    delete element.dataset["compositor"];
    delete element.dataset["shown"];
    element.dataset["leaving"] = "";
    element.inert = true;
    element.style.pointerEvents = "none";
    element.style.visibility = "hidden";
    const view = element.ownerDocument.defaultView;
    const waiting: Waiting = {
      page,
      view,
      stopListening: view ? listenToPage(view, (event) => this.#heard(waiting, event)) : undefined,
      nonce,
      own: budget ?? new MessageBudget(now),
      inner: budget ?? new MessageBudget(now, FOREIGN_MESSAGE_RULES),
      timer: setTimeout(() => this.drop(element), patienceMs),
    };
    this.#waiting.set(element, waiting);
    this.#makeRoom();
  }

  /** Takes away one that waits right now, if it does. */
  drop(element: HTMLIFrameElement): void {
    const waiting = this.#waiting.get(element);
    if (!waiting) return;
    this.#waiting.delete(element);
    clearTimeout(waiting.timer);
    waiting.stopListening?.();
    element.remove();
    waiting.page.gone();
    if (this.#waiting.size > 0) return;
    for (const done of this.#onEmpty.splice(0)) done();
  }

  /** Over once none is waiting any more. */
  empty(): Promise<void> {
    if (this.#waiting.size === 0) return Promise.resolve();
    return new Promise((done) => this.#onEmpty.push(done));
  }

  /** The keyboard went to a page of this one. If that is one of those here, it has no more time. */
  focusTaken(): void {
    for (const element of this.#waiting.keys()) {
      if (element.ownerDocument.activeElement !== element) continue;
      element.blur();
      this.drop(element);
    }
  }

  /**
   * Somebody else found out that what sends this has to go: a scene can write to any page. Says
   * whether it was one of those here.
   */
  evict(source: MessageEventSource | null): boolean {
    for (const [element, { view }] of this.#waiting) {
      if (!view || !isIn(element, view, source)) continue;
      this.drop(element);
      return true;
    }
    return false;
  }

  /** The one that waits longest is the most likely to hang. */
  #makeRoom(): void {
    for (const element of this.#waiting.keys()) {
      if (this.#waiting.size <= this.#most) return;
      this.drop(element);
    }
  }

  /**
   * All it still has to say is that it left. Pictures have to be closed, or they stay in memory
   * until they get collected. As anywhere, `event.data` is only read once the budget allows for it.
   */
  #heard(waiting: Waiting, event: MessageEvent): void {
    const { page, view } = waiting;
    const { element, budget } = page;
    if (!view || !isIn(element, view, event.source)) return;
    const now = performance.now();
    const isOwn = event.source === element.contentWindow;
    if ((isOwn ? waiting.own : waiting.inner).admit(now) !== "ok") {
      this.drop(element);
      return;
    }
    if (!isOwn) return;
    const data: unknown = event.data;
    closePicture(data);
    if (budget && budget.weigh(data, now, isRegistration(data)) !== "ok") {
      this.drop(element);
      return;
    }
    if (!isAnswer(data, waiting.nonce)) return;
    try {
      this.#askCard();
    } catch {
      // No canvas to ask with. There is nothing else to wait for.
    }
    this.drop(element);
  }
}

const isIn = (element: HTMLIFrameElement, view: Window, source: MessageEventSource | null) =>
  source !== null && childFrameOf(view, source as Window) === element.contentWindow;

function isAnswer(data: unknown, nonce: number): boolean {
  if (typeof data !== "object" || data === null) return false;
  const { type, nonce: said } = data as { readonly type?: unknown; readonly nonce?: unknown };
  return type === "left" && said === nonce;
}

/**
 * Lets go of the picture in a message. A window of its own has classes of its own, so it goes by
 * what it can do: a function cannot be sent, only the browser puts one there.
 */
function closePicture(data: unknown): void {
  if (typeof data !== "object" || data === null) return;
  const { image } = data as { readonly image?: unknown };
  if (typeof image !== "object" || image === null || !("close" in image)) return;
  if (typeof image.close === "function") image.close();
}

/** For all scenes of this page. */
export const farewell = new Farewell();
