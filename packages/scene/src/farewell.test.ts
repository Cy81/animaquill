import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MessageBudget, MESSAGE_RULES } from "./budget.ts";
import { Farewell, LONGEST_MS, sendsNoPictures, type LeavingPage } from "./farewell.ts";

type Listener = (event: unknown) => void;

/** The page around, with what listens to its messages. */
function around() {
  const listeners = new Set<Listener>();
  const view = {
    addEventListener: (_type: string, listener: Listener) => listeners.add(listener),
    removeEventListener: (_type: string, listener: Listener) => listeners.delete(listener),
  };
  const document = { defaultView: view, activeElement: undefined as unknown };
  const say = (source: unknown, data: unknown) => {
    let reads = 0;
    const event = {
      source,
      get data() {
        reads += 1;
        return data;
      },
    };
    for (const listener of listeners) listener(event);
    return reads;
  };
  return { view, document, listeners, say };
}

type Around = ReturnType<typeof around>;

function pageIn({ view, document, say }: Around, more: Partial<LeavingPage> = {}) {
  const order: string[] = [];
  let told: number | undefined;
  const contentWindow = { parent: view };
  const element = {
    contentWindow,
    ownerDocument: document,
    dataset: { compositor: "clips", shown: "" } as Record<string, string>,
    style: {} as Record<string, string>,
    inert: false,
    blur: () => order.push("blur"),
    remove: () => order.push("removed"),
  };
  const page: LeavingPage = {
    element: element as unknown as HTMLIFrameElement,
    tell: (nonce) => {
      order.push("told");
      told = nonce;
    },
    gone: () => order.push("gone"),
    ...more,
  };
  /** It says that it left. */
  const answer = (source: unknown = contentWindow) => say(source, { type: "left", nonce: told });
  return { page, element, contentWindow, order, answer, isGone: () => order.includes("removed") };
}

const picture = () => ({ type: "frame", frame: 1, image: { close: vi.fn() } });

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => vi.useRealTimers());

describe("a page that is not needed any more", () => {
  it("is told to leave, and stays for as long as it does not say that it did", () => {
    const place = around();
    const { page, order, answer } = pageIn(place);
    new Farewell(16, () => order.push("card")).leave(page);
    expect(order).toEqual(["told"]);
    // Halfway through a picture that takes seconds to draw it says nothing at all.
    vi.advanceTimersByTime(LONGEST_MS - 1);
    expect(order).toEqual(["told"]);
    answer();
    expect(order).toEqual(["told", "card", "removed", "gone"]);
    expect(place.listeners.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("goes only once the card has the pictures it sent, which are let go of before", () => {
    const place = around();
    const { page, contentWindow, order, answer } = pageIn(place);
    new Farewell(16, () => order.push("card")).leave(page);
    const late = { type: "frame", frame: 1, image: { close: () => order.push("closed") } };
    place.say(contentWindow, late);
    // Nobody asks the card for a page that may still send more.
    expect(order).toEqual(["told", "closed"]);
    answer();
    expect(order).toEqual(["told", "closed", "card", "removed", "gone"]);
  });

  it("goes without a word to the card where it never sends any, once it left", () => {
    const canvas = vi.fn();
    vi.stubGlobal("OffscreenCanvas", canvas);
    try {
      const { page, order, answer } = pageIn(around());
      new Farewell(16, sendsNoPictures).leave(page);
      expect(order).toEqual(["told"]);
      answer();
      expect(order).toEqual(["told", "removed", "gone"]);
      expect(canvas).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("goes also where the card cannot be asked", () => {
    const { page, order, answer } = pageIn(around());
    const card = vi.fn(() => {
      throw new Error("No canvas here");
    });
    new Farewell(16, card).leave(page);
    answer();
    expect(card).toHaveBeenCalledOnce();
    expect(order).toEqual(["told", "removed", "gone"]);
  });

  it("goes also where the card went away just now, and what is asked of it fails or is empty", async () => {
    const empty = { fillRect: () => {}, getImageData: () => ({ data: new Uint8ClampedArray(4) }) };
    const gone = {
      ...empty,
      getImageData: () => {
        throw new DOMException("The context is lost", "InvalidStateError");
      },
    };
    try {
      for (const context of [null, empty, gone]) {
        vi.stubGlobal(
          "OffscreenCanvas",
          class {
            getContext = () => context;
          },
        );
        const farewell = new Farewell();
        const { page, answer, isGone } = pageIn(around());
        farewell.leave(page);
        answer();
        expect(isGone()).toBe(true);
        // What a compositor waits for before it says that it left itself.
        // oxlint-disable-next-line no-await-in-loop -- one after the other
        await farewell.empty();
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("goes without an answer in the end, and nobody asks the card, which it may keep busy", () => {
    const place = around();
    const card = vi.fn();
    const [one, slow] = [pageIn(place), pageIn(place, { patienceMs: LONGEST_MS * 2 })];
    const farewell = new Farewell(16, card);
    for (const { page } of [one, slow]) farewell.leave(page);
    for (let at = 500; at < LONGEST_MS; at += 500) {
      vi.advanceTimersByTime(500);
      // Pictures do not get it any more time.
      place.say(one.contentWindow, picture());
    }
    vi.advanceTimersByTime(499);
    expect(one.isGone()).toBe(false);
    vi.advanceTimersByTime(1);
    expect([one.isGone(), slow.isGone()]).toEqual([true, false]);
    vi.advanceTimersByTime(LONGEST_MS);
    expect(slow.isGone()).toBe(true);
    expect(card).not.toHaveBeenCalled();
  });

  it("is only believed with the number it was told", () => {
    const place = around();
    const { page, contentWindow, answer, isGone } = pageIn(place);
    new Farewell().leave(page);
    place.say(contentWindow, { type: "left" });
    place.say(contentWindow, { type: "left", nonce: 1 });
    place.say(contentWindow, null);
    expect(isGone()).toBe(false);
    answer({ parent: place.view });
    expect(isGone()).toBe(false);
    answer();
    expect(isGone()).toBe(true);
  });

  it("is not seen, does not take anything, and is not what a page looks for any more", () => {
    const { page, element } = pageIn(around());
    new Farewell().leave(page);
    expect(element.style).toEqual({ pointerEvents: "none", visibility: "hidden" });
    expect(element.inert).toBe(true);
    expect(element.dataset).toEqual({ leaving: "" });
  });

  it("makes room for others when too many wait, the one that waits longest first", () => {
    const place = around();
    const card = vi.fn();
    const farewell = new Farewell(2, card);
    const pages = [pageIn(place), pageIn(place), pageIn(place)];
    for (const { page } of pages) farewell.leave(page);
    expect(pages.map(({ isGone }) => isGone())).toEqual([true, false, false]);
    expect(pages[0]?.order).toEqual(["told", "removed", "gone"]);
    expect(card).not.toHaveBeenCalled();
  });

  it("says when none is left, for a page that goes after those in it", async () => {
    const place = around();
    const farewell = new Farewell();
    await farewell.empty();
    const pages = [pageIn(place), pageIn(place)];
    for (const { page } of pages) farewell.leave(page);
    const empty = vi.fn();
    void farewell.empty().then(empty);
    pages[0]?.answer();
    await vi.advanceTimersByTimeAsync(0);
    expect(empty).not.toHaveBeenCalled();
    pages[1]?.answer();
    await vi.advanceTimersByTimeAsync(0);
    expect(empty).toHaveBeenCalledOnce();
  });

  it("are sixteen at a time, unless somebody says otherwise", () => {
    const place = around();
    const farewell = new Farewell();
    const pages = Array.from({ length: 17 }, () => pageIn(place));
    for (const { page } of pages) farewell.leave(page);
    expect(pages.filter(({ isGone }) => isGone())).toEqual([pages[0]]);
  });

  it("can be told to go at once, and only once", () => {
    const { page, element, order } = pageIn(around());
    const farewell = new Farewell();
    farewell.leave(page);
    farewell.drop(element as unknown as HTMLIFrameElement);
    farewell.drop(element as unknown as HTMLIFrameElement);
    vi.advanceTimersByTime(LONGEST_MS * 2);
    expect(order).toEqual(["told", "removed", "gone"]);
  });
});

describe("a page on its way out that does harm", () => {
  const FEW = { ...MESSAGE_RULES, burstMessages: 3, messagesPerSecond: 0 };
  const scene = (place: Around) =>
    pageIn(place, { budget: new MessageBudget(performance.now(), FEW) });

  it("goes at once when it says too much, and no more of that gets read", () => {
    const place = around();
    const { page, contentWindow, isGone } = scene(place);
    const card = vi.fn();
    new Farewell(16, card).leave(page);
    const reads = [1, 2, 3, 4].map(() => place.say(contentWindow, 0));
    expect(reads).toEqual([1, 1, 1, 0]);
    expect(isGone()).toBe(true);
    expect(card).not.toHaveBeenCalled();
  });

  it("answers for what is in it, whose messages nobody reads", () => {
    const place = around();
    const { page, contentWindow, isGone } = scene(place);
    new Farewell().leave(page);
    const inner = { parent: contentWindow };
    const reads = [1, 2, 3, 4].map(() => place.say(inner, 0));
    expect(reads).toEqual([0, 0, 0, 0]);
    expect(isGone()).toBe(true);
  });

  it("goes at once when a message is too big, also next to a picture", () => {
    for (const data of [
      "x".repeat(MESSAGE_RULES.maxMessageBytes),
      { ...picture(), pad: "x".repeat(40_000) },
    ]) {
      const place = around();
      const { page, contentWindow, isGone } = scene(place);
      new Farewell().leave(page);
      place.say(contentWindow, data);
      expect(isGone()).toBe(true);
    }
  });

  it("may say large things as a compositor, and what is in that hardly anything", () => {
    const place = around();
    const { page, contentWindow, isGone } = pageIn(place);
    new Farewell().leave(page);
    for (let index = 0; index < 100; index += 1) {
      place.say(contentWindow, { type: "encoded", data: new ArrayBuffer(1024 * 1024) });
    }
    expect(isGone()).toBe(false);
    for (let index = 0; index < 11; index += 1) place.say({ parent: contentWindow }, 0);
    expect(isGone()).toBe(true);
  });

  it("does not pay for what others say", () => {
    const place = around();
    const { page, isGone } = scene(place);
    new Farewell().leave(page);
    for (let index = 0; index < 10; index += 1) {
      place.say({ parent: place.view }, 0);
      place.say(null, 0);
    }
    expect(isGone()).toBe(false);
  });

  it("goes at once when it takes the keyboard, and gives that back", () => {
    const place = around();
    const card = vi.fn();
    const farewell = new Farewell(16, card);
    const [one, other] = [pageIn(place), pageIn(place)];
    farewell.leave(one.page);
    farewell.leave(other.page);
    farewell.focusTaken();
    expect([one.isGone(), other.isGone()]).toEqual([false, false]);
    place.document.activeElement = other.element;
    farewell.focusTaken();
    expect(card).not.toHaveBeenCalled();
    expect(one.isGone()).toBe(false);
    expect(other.order).toEqual(["told", "blur", "removed", "gone"]);
  });

  it("goes at once when somebody else found out", () => {
    const place = around();
    const farewell = new Farewell();
    const [one, other] = [pageIn(place), pageIn(place)];
    farewell.leave(one.page);
    farewell.leave(other.page);
    const sender = { parent: other.contentWindow } as unknown as Window;
    expect(farewell.evict(sender)).toBe(true);
    expect([one.isGone(), other.isGone()]).toEqual([false, true]);
    expect(farewell.evict(sender)).toBe(false);
  });
});
