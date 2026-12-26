import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { watchWebGl } from "./webgl.ts";

interface Held {
  readonly why: string;
  /** For the next time only. */
  readonly once?: boolean;
}

/** What a canvas gets here, and how many contexts are alive. */
let state: { held: Held | undefined; asked: number; alive: number };

/** It gives one kind of context for good, and none where too much is asked of it. */
class Canvas extends EventTarget {
  #kind: string | undefined;

  getContext(type: string, options?: { readonly tooMuch?: boolean }): object | null {
    state.asked += 1;
    if (this.#kind && this.#kind !== type) return null;
    if (type === "2d") {
      this.#kind = type;
      return {};
    }
    const { held } = state;
    if (held || options?.tooMuch) {
      const statusMessage = held?.why ?? "Too much";
      this.dispatchEvent(Object.assign(new Event("webglcontextcreationerror"), { statusMessage }));
      if (held?.once) state.held = undefined;
      return null;
    }
    this.#kind = type;
    state.alive += 1;
    return { getExtension: () => ({ loseContext: () => (state.alive -= 1) }) };
  }
}

const BLOCKED: Held = { why: "Web page caused context loss and was blocked" };

beforeEach(() => {
  vi.useFakeTimers();
  state = { held: undefined, asked: 0, alive: 0 };
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe.each(["HTMLCanvasElement", "OffscreenCanvas"] as const)("no WebGL on an %s", (kind) => {
  /** A page, with what is said of WebGL in it. */
  function page() {
    // Of this page alone: what gets watched is replaced.
    const Element = class extends Canvas {
      override getContext(...given: Parameters<Canvas["getContext"]>) {
        return super.getContext(...given);
      }
    };
    const Offscreen = class extends Canvas {
      override getContext(...given: Parameters<Canvas["getContext"]>) {
        return super.getContext(...given);
      }
    };
    vi.stubGlobal("HTMLCanvasElement", Element);
    vi.stubGlobal("OffscreenCanvas", Offscreen);
    vi.stubGlobal("document", { createElement: () => new Element() });
    const said: (boolean | "there")[] = [];
    watchWebGl({
      onNone: (blocked) => said.push(blocked),
      onThere: () => said.push("there"),
      later: (run, ms) => void setTimeout(run, ms),
    });
    return { said, canvas: () => new (kind === "OffscreenCanvas" ? Offscreen : Element)() };
  }

  it("is said once, with whether the browser holds it back", () => {
    for (const [held, blocked] of [
      [BLOCKED, true],
      [{ why: "WebGL is disabled" }, false],
    ] as const) {
      const { said, canvas } = page();
      state.held = held;
      expect(canvas().getContext("webgl2")).toBeNull();
      expect(canvas().getContext("webgl")).toBeNull();
      expect(said).toEqual([blocked]);
    }
  });

  it("is said where it was missing for a moment only, which the code has seen by then", () => {
    const { said, canvas } = page();
    state.held = { why: "Could not create a WebGL context", once: true };
    expect(canvas().getContext("webgl2")).toBeNull();
    expect(said).toEqual([false]);
    vi.advanceTimersByTime(1000);
    expect(said).toEqual([false, "there"]);
  });

  it("means nothing where the canvas has another context, or too much was asked", () => {
    const { said, canvas } = page();
    const used = canvas();
    used.getContext("2d");
    expect(used.getContext("webgl2")).toBeNull();
    expect(canvas().getContext("webgl", { tooMuch: true })).toBeNull();
    expect(said).toEqual([]);
    // What it took to find out went again, and is not done for each frame.
    expect(state.alive).toBe(0);
    state.asked = 0;
    expect(used.getContext("webgl2")).toBeNull();
    expect(state.asked).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("has nothing to do with other contexts and with WebGL that is there", () => {
    const { said, canvas } = page();
    expect(canvas().getContext("webgl2")).not.toBeNull();
    state.held = BLOCKED;
    const used = canvas();
    expect(used.getContext("2d")).not.toBeNull();
    expect(used.getContext("bitmaprenderer")).toBeNull();
    expect(said).toEqual([]);
  });

  it("is looked for until the page gets some, which it says once and keeps none of", () => {
    const { said, canvas } = page();
    state.held = BLOCKED;
    canvas().getContext("webgl2");
    vi.advanceTimersByTime(120_000);
    expect(said).toEqual([true]);
    state.held = undefined;
    vi.advanceTimersByTime(10_000);
    expect(said).toEqual([true, "there"]);
    expect(state.alive).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("is not looked for without end", () => {
    const { said, canvas } = page();
    state.held = BLOCKED;
    canvas().getContext("webgl2");
    vi.advanceTimersByTime(200_000);
    expect(said).toEqual([true]);
    expect(vi.getTimerCount()).toBe(0);
  });
});
