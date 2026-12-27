/** For how long something counts as in sight after the browser said that it is. */
const FRESH_MS = 1000;

/**
 * Whether an element is on the screen, as far as the page that it is in can tell. The browser looks
 * when it draws that page, so each time has to be asked for anew: what it said before nobody saw
 * the page any more would stay for as long as that lasts. The page's own frames say less: they go on
 * where nobody sees it, as long as the browser draws another page of the same kind.
 */
export class Sight {
  readonly #element: Element;
  #seenAt = Number.NEGATIVE_INFINITY;
  readonly #observer = new IntersectionObserver((entries, observer) => {
    observer.disconnect();
    if (entries.some(({ isIntersecting }) => isIntersecting)) this.#seenAt = performance.now();
  });

  constructor(element: Element) {
    this.#element = element;
  }

  /** Whether it was just now. Ask regularly: the first answer comes too early to be yes. */
  has(now: number): boolean {
    this.#observer.observe(this.#element);
    return now - this.#seenAt < FRESH_MS;
  }
}
