/**
 * The worker that makes proxies, when the graphics card goes away meanwhile: whatever that did to
 * the proxy, black frames or an error of a codec, it says that it was the card, and at once.
 */
import type { ByteSink } from "@animaquill/media";
import { ProxyFailed, type ProxyControl, type ProxyResult } from "@animaquill/media/proxy";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProxyAnswer, ProxyOrder } from "./proxy-worker.ts";

const RESULT: ProxyResult = { frames: 90, keys: 6, duration: 3, sourceDuration: 3 };

/** What makes the proxy, as the test says. */
let making: (sink: ByteSink, control: ProxyControl) => Promise<ProxyResult>;
vi.mock("@animaquill/media/proxy", async (original) => ({
  ...(await original<typeof import("@animaquill/media/proxy")>()),
  makeProxy: (_file: Blob, _shape: unknown, _encoders: unknown, sink: ByteSink, control = {}) =>
    making(sink, control),
}));

/** Canvases on a graphics card, as far as whether something is on them goes. */
const onCard: FakeCanvas[] = [];
class FakeCanvas extends EventTarget {
  alpha = 0;
  getContext(_: string, options?: { willReadFrequently?: boolean }) {
    if (!options?.willReadFrequently) onCard.push(this);
    return {
      fillRect: () => (this.alpha = 255),
      clearRect: () => (this.alpha = 0),
      drawImage: (source: FakeCanvas) => (this.alpha = Math.max(this.alpha, source.alpha)),
      getImageData: () => ({ data: [0, 0, 0, this.alpha] }),
    };
  }
}

/** What canvases hold is gone. */
const lose = () => {
  for (const canvas of onCard) canvas.alpha = 0;
};
/** The browser says so, a moment later. */
const tell = () => {
  for (const canvas of onCard) canvas.dispatchEvent(new Event("contextlost"));
};

let answers: ProxyAnswer[];
let order: (message: ProxyOrder) => void;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  answers = [];
  onCard.length = 0;
  vi.stubGlobal("OffscreenCanvas", FakeCanvas);
  vi.stubGlobal("postMessage", (answer: ProxyAnswer) => void answers.push(answer));
  vi.stubGlobal("addEventListener", (_: string, listen: (event: { data: ProxyOrder }) => void) => {
    order = (data) => listen({ data });
  });
  vi.resetModules();
  await import("./proxy-worker.ts");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const make = () =>
  order({
    kind: "make",
    job: 1,
    file: new Blob(["视频"]),
    spec: { width: 960, height: 540, fps: { num: 30, den: 1 } },
    encoders: [],
  });

/** Long enough for a second look, and short of anything else. */
const aMoment = () => vi.advanceTimersByTimeAsync(600);

/** Goes on until it is told to stop, as `makeProxy` does. */
const untilStopped = ({ signal }: ProxyControl) =>
  new Promise<never>((_, reject) => {
    signal?.addEventListener("abort", () => reject(signal.reason));
  });

describe("a proxy on its way when the graphics card goes away", () => {
  it("stops as soon as that is heard, where frames come out black without an error", async () => {
    making = (_, control) => untilStopped(control);
    make();
    await aMoment();
    expect(answers).toEqual([]);
    lose();
    tell();
    await aMoment();
    expect(answers).toMatchObject([{ kind: "failed", job: 1, reason: "graphics-lost" }]);
  });

  it("stops also while it waits for something that plays, and for the page to write", async () => {
    let written = false;
    making = async (sink, control) => {
      void sink.write(new Uint8Array(3), 0).then(() => (written = true));
      // Not before the test paused it.
      await Promise.resolve();
      await Promise.race([untilStopped(control), control.whenFree?.()]);
      return RESULT;
    };
    make();
    order({ kind: "pause", job: 1 });
    await aMoment();
    lose();
    tell();
    await aMoment();
    expect(answers.at(-1)).toMatchObject({ kind: "failed", reason: "graphics-lost" });
    // What waits for the page finds out that it is over, or it would hold on to the decoder.
    expect(written).toBe(true);
  });

  it.each([
    ["the encoder on it", new ProxyFailed("encoder", { acceleration: "hardware" })],
    ["the decoder on it", new ProxyFailed("read")],
  ])("is no failure of %s, which says so first", async (_, error) => {
    making = () => Promise.reject(error);
    make();
    // The canvases are found empty only a moment later.
    await vi.advanceTimersByTimeAsync(100);
    expect(answers).toEqual([]);
    lose();
    await aMoment();
    expect(answers).toHaveLength(1);
    expect(answers[0]).toMatchObject({ kind: "failed", reason: "graphics-lost" });
    expect(answers[0]).not.toHaveProperty("acceleration");
  });

  it("is not done, where that was after the last frame", async () => {
    making = async () => {
      lose();
      return RESULT;
    };
    make();
    await aMoment();
    expect(answers).toMatchObject([{ kind: "failed", reason: "graphics-lost" }]);
  });
});

describe("a proxy on its way while the graphics card stays", () => {
  it("is done, or fails as it says", async () => {
    making = async () => RESULT;
    make();
    await aMoment();
    expect(answers).toEqual([{ kind: "done", job: 1, result: RESULT }]);
    answers = [];
    making = () => Promise.reject(new ProxyFailed("encoder", { acceleration: "hardware" }));
    make();
    await aMoment();
    expect(answers).toMatchObject([
      { kind: "failed", reason: "encoder", acceleration: "hardware" },
    ]);
  });

  it("is cancelled when people stop it", async () => {
    making = (_, control) => untilStopped(control);
    make();
    order({ kind: "cancel", job: 1 });
    await aMoment();
    expect(answers).toMatchObject([{ kind: "failed", reason: "cancelled" }]);
  });
});
