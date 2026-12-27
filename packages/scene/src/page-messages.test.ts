import { afterEach, describe, expect, it, vi } from "vitest";
import { guardPage, listenToPage } from "./page-messages.ts";

/**
 * A page with a frame in it, and a frame inside that one. Its listeners get called the way Chrome
 * does it for a window: in the order they came, whether they are for the way down or not.
 */
function aPage() {
  const listeners = new Map<string, ((event: unknown) => void)[]>();
  const of = (type: string) => listeners.get(type) ?? [];
  const page = {
    addEventListener: (type: string, listener: (event: unknown) => void) => {
      if (!of(type).includes(listener)) listeners.set(type, [...of(type), listener]);
    },
    removeEventListener: (type: string, listener: (event: unknown) => void) => {
      listeners.set(
        type,
        of(type).filter((each) => each !== listener),
      );
    },
  } as unknown as Window;
  const frame = { parent: page } as unknown as Window;
  const inner = { parent: frame } as unknown as Window;
  const stranger = {} as { parent: unknown };
  stranger.parent = stranger;
  const say = (source: unknown, type = "message") => {
    let isOver = false;
    const read = vi.fn();
    const event = {
      type,
      source,
      stopImmediatePropagation: () => (isOver = true),
      get data() {
        read();
        return {};
      },
    };
    for (const listener of of(type)) if (!isOver) listener(event);
    return read;
  };
  const count = () => of("message").length + of("messageerror").length;
  return { page, frame, inner, stranger, say, count };
}

const sources = (hears: ReturnType<typeof vi.fn>) =>
  hears.mock.calls.map(([event]) => (event as MessageEvent).source);

afterEach(() => vi.useRealTimers());

describe("messages to a page with a guard", () => {
  it("of strangers get to who counts them, and to nobody else", () => {
    const { page, inner, stranger, say } = aPage();
    guardPage(page);
    const other = vi.fn();
    const counts = vi.fn();
    // As the code editor does, which reads all of them, and is there before a new compositor.
    page.addEventListener("message", other);
    listenToPage(page, counts);
    const reads = [stranger, inner, null].map((source) => say(source));
    expect(sources(counts)).toEqual([stranger, inner, null]);
    expect(other).not.toHaveBeenCalled();
    for (const read of reads) expect(read).not.toHaveBeenCalled();
  });

  it("of the page itself and of a frame right in it get to everybody, once", () => {
    const { page, frame, say } = aPage();
    guardPage(page);
    const other = vi.fn();
    const counts = vi.fn();
    listenToPage(page, counts);
    page.addEventListener("message", other);
    say(page);
    say(frame);
    expect(sources(counts)).toEqual([page, frame]);
    expect(sources(other)).toEqual([page, frame]);
  });

  it("of a frame get to everybody also when who hears them first takes that frame away", () => {
    const { page, frame, say } = aPage();
    guardPage(page);
    const other = vi.fn();
    page.addEventListener("message", other);
    // As with a compositor that says it left, see `Farewell`.
    listenToPage(page, () => Object.assign(frame, { parent: null }));
    say(frame);
    expect(sources(other)).toEqual([frame]);
    say(frame);
    expect(other).toHaveBeenCalledOnce();
  });

  it("that cannot be read count as well, and end there", () => {
    const { page, inner, say } = aPage();
    guardPage(page);
    const other = vi.fn();
    const counts = vi.fn();
    page.addEventListener("messageerror", other);
    listenToPage(page, counts);
    say(inner, "messageerror");
    expect(sources(counts)).toEqual([inner]);
    expect(other).not.toHaveBeenCalled();
  });

  it("no longer get to who stopped, also in the middle of one", () => {
    const { page, inner, say } = aPage();
    guardPage(page);
    const second = vi.fn();
    const stops: (() => void)[] = [];
    const first = vi.fn(() => stops[1]?.());
    stops.push(listenToPage(page, first), listenToPage(page, second));
    say(inner);
    expect(first).toHaveBeenCalledOnce();
    expect(second).not.toHaveBeenCalled();
    stops[0]?.();
    say(inner);
    expect(first).toHaveBeenCalledOnce();
  });

  it("get to the next one and still end when one goes wrong", () => {
    const { page, inner, say } = aPage();
    guardPage(page);
    const later: (() => void)[] = [];
    vi.stubGlobal("queueMicrotask", (task: () => void) => later.push(task));
    try {
      const other = vi.fn();
      const counts = vi.fn();
      listenToPage(page, () => {
        throw new Error("wrong");
      });
      listenToPage(page, counts);
      page.addEventListener("message", other);
      say(inner);
      expect(counts).toHaveBeenCalledOnce();
      expect(other).not.toHaveBeenCalled();
      // It is not lost either.
      expect(() => later[0]?.()).toThrow("wrong");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("get to everybody again once the guard is gone, and to who still counts", () => {
    const { page, inner, say, count } = aPage();
    const takeBack = guardPage(page);
    const other = vi.fn();
    const counts = vi.fn();
    page.addEventListener("message", other);
    const stop = listenToPage(page, counts);
    takeBack();
    say(inner);
    expect(counts).toHaveBeenCalledOnce();
    expect(other).toHaveBeenCalledOnce();
    stop();
    say(inner);
    expect(counts).toHaveBeenCalledOnce();
    expect(count()).toBe(1);
  });
});

describe("messages to a page without a guard", () => {
  it("get to who counts them, those that cannot be read as well, until that stops", () => {
    const { page, inner, say, count } = aPage();
    const counts = vi.fn();
    const stop = listenToPage(page, counts);
    say(inner);
    say(inner, "messageerror");
    expect(sources(counts)).toEqual([inner, inner]);
    stop();
    say(inner);
    expect(counts).toHaveBeenCalledTimes(2);
    expect(count()).toBe(0);
  });
});
