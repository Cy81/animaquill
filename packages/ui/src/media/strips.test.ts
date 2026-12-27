import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { freshPageGraphics } from "../graphics/page-graphics-support.ts";
import { pageGraphics } from "../graphics/page-graphics.ts";
import { CompositorProcess, REST_AFTER_HANG_MS } from "../preview/process.ts";
import { COMPOSITOR_RULES } from "../preview/watch.ts";
import { NoHiddenCompositor } from "./hidden-compositor.ts";
import { StripMaker } from "./strips.ts";

type Listener = (event: unknown) => void;

interface FakeFrame {
  readonly contentWindow: { postMessage: ReturnType<typeof vi.fn>; parent: unknown };
  readonly setAttribute: ReturnType<typeof vi.fn>;
  readonly remove: ReturnType<typeof vi.fn>;
  readonly ownerDocument: unknown;
  readonly dataset: Record<string, string>;
  readonly style: Record<string, string>;
}

let listeners: Listener[] = [];
/** Those that were put in the page, the last one last. */
let frames: FakeFrame[] = [];

const last = () => frames.at(-1) as FakeFrame;

beforeEach(() => {
  listeners = [];
  frames = [];
  const view = {
    addEventListener: (_: string, listener: Listener) => listeners.push(listener),
    removeEventListener: (_: string, listener: Listener) => {
      listeners = listeners.filter((known) => known !== listener);
    },
  };
  vi.stubGlobal("addEventListener", view.addEventListener);
  vi.stubGlobal("removeEventListener", view.removeEventListener);
  vi.stubGlobal("document", {
    createElement: (): FakeFrame => ({
      contentWindow: { postMessage: vi.fn(), parent: view },
      ownerDocument: { defaultView: view },
      dataset: {},
      style: {},
      setAttribute: vi.fn(),
      remove: vi.fn(),
    }),
    body: { append: (frame: FakeFrame) => frames.push(frame) },
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** A message that goes off when somebody looks at what is in it. */
function trap(source: unknown, data: unknown) {
  let reads = 0;
  const event = {
    source,
    get data() {
      reads += 1;
      return data;
    },
  };
  return { event, reads: () => reads };
}

const say = (event: unknown) => {
  for (const listener of listeners) listener(event);
};

/** What a compositor says, and what was said to it. */
const answer = (data: unknown, { contentWindow: source } = last()) => say({ source, data });
/** That it left, to what it was told. */
const answerLeft = (frame: FakeFrame) => {
  const [told] = frame.contentWindow.postMessage.mock.calls.at(-1) as [{ nonce?: number }];
  answer({ type: "left", nonce: told.nonce }, frame);
};
const asked = ({ contentWindow } = last()): { type: string; request: number }[] =>
  contentWindow.postMessage.mock.calls.map(([message]) => message);

describe("a strip maker waiting for its compositor", () => {
  it("leaves what comes from anybody else unread, because reading builds a message", async () => {
    void new StripMaker("/compositor.html").make(new Blob([]), 8);
    const { event, reads } = trap({}, { type: "ready" });
    say(event);
    expect(reads()).toBe(0);
    expect(listeners).toHaveLength(1);
  });

  it("goes on when its compositor said hello", async () => {
    const maker = new StripMaker("/compositor.html");
    const made = maker.make(new Blob([]), 8);
    answer({ type: "ready" });
    await vi.waitFor(() => expect(asked()).toHaveLength(1));
    const { event, reads } = trap({}, { type: "strip", request: 1, image: undefined });
    say(event);
    expect(reads()).toBe(0);
    answer({ type: "strip", request: 1, image: undefined });
    expect(await made).toBeUndefined();
  });

  it("gives up on one that does not come up, and the next video gets a new one", async () => {
    vi.useFakeTimers();
    const maker = new StripMaker("/compositor.html");
    const failed = maker.make(new Blob([]), 8).catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(COMPOSITOR_RULES.limitMs.hello);
    expect(await failed).toBeInstanceOf(NoHiddenCompositor);
    expect(last().remove).toHaveBeenCalled();
    const made = maker.make(new Blob([]), 8);
    expect(frames).toHaveLength(2);
    answer({ type: "ready" });
    await vi.advanceTimersByTimeAsync(0);
    const image = {};
    answer({ type: "strip", request: asked()[0]?.request, image });
    expect(await made).toBe(image);
  });
});

describe("a strip maker whose compositor lost the graphics card", () => {
  beforeEach(() => vi.useFakeTimers());

  it("asks a new one for the same right away", async () => {
    const made = new StripMaker("/compositor.html").make(new Blob([]), 8);
    answer({ type: "ready" });
    await vi.advanceTimersByTimeAsync(0);
    answer({ type: "graphics-lost" });
    await vi.advanceTimersByTimeAsync(0);
    expect(frames).toHaveLength(2);
    const [old] = frames as [FakeFrame];
    // It may still draw, and a strip on its way must not go with it.
    expect(asked(old).at(-1)?.type).toBe("leave");
    await vi.advanceTimersByTimeAsync(5000);
    expect(old.remove).not.toHaveBeenCalled();
    answerLeft(old);
    expect(old.remove).toHaveBeenCalled();
    answer({ type: "ready" });
    await vi.advanceTimersByTimeAsync(0);
    const image = {};
    answer({ type: "strip", request: asked()[0]?.request, image });
    expect(await made).toBe(image);
  });

  it("counts for scenes, which send pictures from memory after the second time", async () => {
    const { pass } = freshPageGraphics();
    try {
      void new StripMaker("/compositor.html").make(new Blob([]), 8);
      const setups: unknown[] = [];
      for (let time = 0; time < 2; time += 1) {
        answer({ type: "ready" });
        // oxlint-disable-next-line no-await-in-loop -- one after the other
        await vi.advanceTimersByTimeAsync(0);
        answer({ type: "graphics-lost" });
        // oxlint-disable-next-line no-await-in-loop -- see above
        await vi.advanceTimersByTimeAsync(0);
        pass(5000);
        setups.push(pageGraphics.forSetup());
      }
      expect(setups).toEqual([{}, { picturesInMemory: true }]);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("does not ask the one again that lost it while nobody waited", async () => {
    const maker = new StripMaker("/compositor.html");
    const first = maker.make(new Blob([]), 8);
    answer({ type: "ready" });
    await vi.advanceTimersByTimeAsync(0);
    answer({ type: "strip", request: asked()[0]?.request, image: undefined });
    await first;
    answer({ type: "graphics-lost" });
    answerLeft(last());
    expect(frames[0]?.remove).toHaveBeenCalled();
    void maker.make(new Blob([]), 8);
    expect(frames).toHaveLength(2);
  });
});

describe("a strip maker that runs out of tries", () => {
  beforeEach(() => vi.useFakeTimers());

  /** One compositor after the other goes, each once it was asked. */
  const goes = async (hows: readonly ("lost" | "hangs")[]) => {
    const process = new CompositorProcess();
    const made = new StripMaker("/compositor.html", process)
      .make(new Blob([]), 8)
      .catch((error: unknown) => error);
    for (const how of hows) {
      answer({ type: "ready" });
      // oxlint-disable-next-line no-await-in-loop -- one after the other
      await vi.advanceTimersByTimeAsync(0);
      if (how === "lost") answer({ type: "graphics-lost" });
      else process.hangs();
      // oxlint-disable-next-line no-await-in-loop -- see above
      await vi.advanceTimersByTimeAsync(REST_AFTER_HANG_MS);
    }
    return made;
  };

  it("says so where the graphics card went away, which says nothing of the video", async () => {
    const lost = { failure: { reason: "graphics-lost" } };
    expect(await goes(["lost", "lost", "lost"])).toMatchObject(lost);
    expect(frames).toHaveLength(3);
    // Fewer hangs than it takes to blame the video.
    expect(await goes(["hangs", "hangs", "lost"])).toMatchObject(lost);
    expect(await goes(["lost", "hangs", "hangs"])).toMatchObject(lost);
  });

  it("gives up on the video where each of them hung", async () => {
    expect(await goes(["hangs", "hangs", "hangs"])).toBeUndefined();
  });
});

describe("a strip maker whose compositor hangs along with the preview", () => {
  beforeEach(() => vi.useFakeTimers());

  it("takes it away at once, and asks a new one for the same once the process is gone", async () => {
    const process = new CompositorProcess();
    const maker = new StripMaker("/compositor.html", process);
    const made = maker.make(new Blob([]), 8);
    answer({ type: "ready" });
    await vi.advanceTimersByTimeAsync(0);
    expect(asked()).toHaveLength(1);
    process.hangs();
    expect(last().remove).toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(REST_AFTER_HANG_MS - 1);
    expect(frames).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(frames).toHaveLength(2);
    answer({ type: "ready" });
    await vi.advanceTimersByTimeAsync(0);
    const image = {};
    answer({ type: "strip", request: asked()[0]?.request, image });
    expect(await made).toBe(image);
  });

  it("does the same for one that did not come up yet", async () => {
    const process = new CompositorProcess();
    const made = new StripMaker("/compositor.html", process).make(new Blob([]), 8);
    process.hangs();
    expect(last().remove).toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(REST_AFTER_HANG_MS);
    answer({ type: "ready" });
    await vi.advanceTimersByTimeAsync(0);
    answer({ type: "strip", request: asked()[0]?.request, image: undefined });
    expect(await made).toBeUndefined();
  });

  it("leaves a video alone that was there each time it hung", async () => {
    const process = new CompositorProcess();
    const made = new StripMaker("/compositor.html", process).make(new Blob([]), 8);
    for (let round = 0; round < 3; round += 1) {
      answer({ type: "ready" });
      // oxlint-disable-next-line no-await-in-loop -- one hang after the other
      await vi.advanceTimersByTimeAsync(0);
      process.hangs();
      // oxlint-disable-next-line no-await-in-loop -- see above
      await vi.advanceTimersByTimeAsync(REST_AFTER_HANG_MS);
    }
    expect(await made).toBeUndefined();
    expect(frames).toHaveLength(3);
  });
});
