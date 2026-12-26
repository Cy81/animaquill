/**
 * Stopping a proxy on its way, also where a codec does not answer any more, as after the graphics
 * card went away: nothing it waits for keeps it, and it lets go of what it holds.
 */
import type * as Mediabunny from "mediabunny";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeProxy } from "./proxy.ts";

/** What does not answer in a test. */
let stuck: "decoder" | "encoder" | "flush" | "pause" | undefined;
const closed: string[] = [];
/** What the last decoder was asked for, and which codecs the processor decodes here. */
let decoding: unknown;
let inSoftware = true;

vi.mock("mediabunny", async (original) => ({
  ...(await original<typeof Mediabunny>()),
  Input: class {
    getPrimaryVideoTrack = async () => ({
      canDecode: async () => true,
      getDecoderConfig: async () => ({ codec: "hvc1.1.6.L153.B0" }),
      computeDuration: async () => 1,
    });
    dispose = () => void closed.push("input");
  },
}));
vi.mock("./from-start.ts", () => ({
  startOf: async () => 0,
  FramesFromStart: class {
    constructor(_: unknown, __: number, options: unknown) {
      decoding = options;
    }
    async *samples() {
      for (let index = 0; index < 30; index += 1) {
        if (stuck === "decoder" && index === 10) await new Promise(() => {});
        yield {
          timestamp: index / 30,
          duration: 1 / 30,
          displayWidth: 320,
          displayHeight: 180,
          draw() {},
          close() {},
        };
      }
    }
  },
}));
vi.mock("./video-file.ts", () => ({
  VideoFileWriter: {
    start: async () => ({
      add: async () => {},
      finish: async () => {},
      cancel: async () => void closed.push("file"),
    }),
  },
}));

class FakeEncoder extends EventTarget {
  static isConfigSupported = async () => ({ supported: true });
  state = "unconfigured";
  encodeQueueSize = 0;
  configure() {
    this.state = "configured";
  }
  encode() {
    if (stuck === "encoder") this.encodeQueueSize += 1;
  }
  flush = () => (stuck === "flush" ? new Promise<void>(() => {}) : Promise.resolve());
  close() {
    this.state = "closed";
    closed.push("encoder");
  }
}

beforeEach(() => {
  closed.length = 0;
  vi.stubGlobal("VideoEncoder", FakeEncoder);
  vi.stubGlobal("VideoDecoder", {
    isConfigSupported: async ({ hardwareAcceleration }: VideoDecoderConfig) => ({
      supported: inSoftware || hardwareAcceleration !== "prefer-software",
    }),
  });
  vi.stubGlobal(
    "VideoFrame",
    class {
      close() {}
    },
  );
  vi.stubGlobal(
    "OffscreenCanvas",
    class {
      getContext = () => ({ drawImage() {} });
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

const make = (signal?: AbortSignal, softwareDecoding?: boolean) =>
  makeProxy(
    new Blob(["视频"]),
    { width: 160, height: 90, fps: { num: 30, den: 1 } },
    [{ codec: "avc1.64001F", width: 160, height: 90 }],
    { write: async () => {} },
    {
      ...(signal && { signal }),
      ...(softwareDecoding && { softwareDecoding }),
      whenFree: () => (stuck === "pause" ? new Promise(() => {}) : Promise.resolve()),
    },
  );

describe("stopping a proxy", () => {
  it("is made where everything answers", async () => {
    stuck = undefined;
    expect(await make(new AbortController().signal)).toMatchObject({ frames: 30, keys: 2 });
  });

  it.each(["decoder", "encoder", "flush", "pause"] as const)(
    "does not wait for the %s that does not answer",
    async (which) => {
      stuck = which;
      const stopper = new AbortController();
      const made = make(stopper.signal);
      const told = vi.fn();
      made.catch(told);
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(told).not.toHaveBeenCalled();
      const reason = new Error("Enough");
      stopper.abort(reason);
      await vi.waitFor(() => expect(told).toHaveBeenCalledWith(reason), { timeout: 1000 });
      expect(closed).toEqual(["encoder", "file", "input"]);
    },
  );
});

describe("the decoder of a proxy", () => {
  it("is on the processor where that is asked for, and the usual one where it has none", async () => {
    stuck = undefined;
    await make();
    expect(decoding).toBeUndefined();
    await make(undefined, true);
    expect(decoding).toEqual({ hardwareAcceleration: "prefer-software" });
    // As with HEVC, which browsers only decode on the graphics card.
    inSoftware = false;
    await make(undefined, true);
    expect(decoding).toBeUndefined();
  });
});
