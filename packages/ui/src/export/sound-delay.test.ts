import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SoundEncoding } from "./sound.ts";

const RATE = 48_000;
const PACKET = 1024;
const micros = (samples: number) => Math.round((samples * 1e6) / RATE);

interface Pretended {
  /** How many samples the encoder adds at the start. */
  late: number;
  /** The time it gives its first packet, in samples: some encoders have moved it back themselves. */
  first: number;
  /** What each decoded sample becomes. */
  heard: (value: number, index: number) => number;
  fail: "encode" | "decode" | "configure" | "hang" | undefined;
}
let codec: Pretended;
let encoders: FakeEncoder[];
let decoders: FakeDecoder[];

interface FakePiece {
  readonly timestamp: number;
  readonly samples: Float32Array;
}

class FakeAudioData {
  readonly init: AudioDataInit;
  constructor(init: AudioDataInit) {
    this.init = init;
  }
  close() {}
}

class FakeCodec {
  state = "unconfigured";
  readonly error: (error: DOMException) => void;
  constructor({ error }: { error: (error: DOMException) => void }) {
    this.error = error;
  }
  configure() {
    if (codec.fail === "configure") throw new DOMException("no", "NotSupportedError");
    this.state = "configured";
  }
  close() {
    if (this.state === "closed") throw new DOMException("closed", "InvalidStateError");
    this.state = "closed";
  }
  /** As a real one does: it closes itself on an error, and its flush fails too. */
  break() {
    const error = new DOMException("broken", "EncodingError");
    this.state = "closed";
    this.error(error);
    return Promise.reject(error);
  }
}

class FakeEncoder extends FakeCodec {
  readonly #output: (chunk: FakePiece, meta: object) => void;
  #samples = new Float32Array(0);
  constructor(init: ConstructorParameters<typeof FakeCodec>[0] & { output: never }) {
    super(init);
    this.#output = init.output;
    encoders.push(this);
  }
  encode({ init }: FakeAudioData) {
    const data = init.data as Float32Array;
    this.#samples = new Float32Array(codec.late + init.numberOfFrames);
    this.#samples.set(data.subarray(0, init.numberOfFrames), codec.late);
  }
  flush() {
    if (codec.fail === "hang") return new Promise<void>(() => {});
    if (codec.fail === "encode") return this.break();
    for (let at = 0; at < this.#samples.length; at += PACKET) {
      const samples = this.#samples.slice(at, at + PACKET);
      const meta = at === 0 ? { decoderConfig: { codec: "mp4a.40.2" } } : {};
      this.#output({ timestamp: micros(at + codec.first), samples }, meta);
    }
    return Promise.resolve();
  }
}

class FakeDecoder extends FakeCodec {
  readonly #output: (data: object) => void;
  #seen = 0;
  constructor(init: ConstructorParameters<typeof FakeCodec>[0] & { output: never }) {
    super(init);
    this.#output = init.output;
    decoders.push(this);
  }
  decode({ timestamp, samples }: FakePiece) {
    const heard = samples.map((value, index) => codec.heard(value, this.#seen + index));
    this.#seen += samples.length;
    this.#output({
      timestamp,
      numberOfFrames: heard.length,
      copyTo: (into: Float32Array) => into.set(heard),
      close: () => {},
    });
  }
  flush() {
    return codec.fail === "decode" ? this.break() : Promise.resolve();
  }
}

const encodingOf = (channels = 2): SoundEncoding => ({
  codec: "aac",
  config: {
    codec: "mp4a.40.2",
    sampleRate: RATE,
    numberOfChannels: channels,
    bitrate: 192_000,
  },
});

const never = () => new AbortController().signal;
/** Every test starts with nothing measured yet. */
let soundDelay: typeof import("./sound-delay.ts").soundDelay;

beforeEach(async () => {
  codec = { late: 0, first: 0, heard: (value) => value, fail: undefined };
  encoders = [];
  decoders = [];
  vi.stubGlobal("AudioData", FakeAudioData);
  vi.stubGlobal("AudioEncoder", FakeEncoder);
  vi.stubGlobal("AudioDecoder", FakeDecoder);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.resetModules();
  ({ soundDelay } = await import("./sound-delay.ts"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const allClosed = () => [...encoders, ...decoders].every(({ state }) => state === "closed");

describe("how late an encoder has the sound", () => {
  it.each([0, 1, 1024, 2048, 2112])("is found to the sample: %i", async (late) => {
    codec.late = late;
    expect(await soundDelay(encodingOf(), never())).toBe(late);
    expect(allClosed()).toBe(true);
  });

  it("is found in sound that a codec changed a little, and in one channel", async () => {
    codec.late = 2112;
    codec.heard = (value, index) => value * 0.7 + 0.1 * Math.sin(index * 1.7);
    expect(await soundDelay(encodingOf(1), never())).toBe(2112);
  });

  it("is what is left where the encoder has part of it in its times", async () => {
    codec.late = 2112;
    codec.first = -2112;
    expect(await soundDelay(encodingOf(), never())).toBe(0);
    codec.first = -1024;
    expect(await soundDelay(encodingOf(1), never())).toBe(1088);
  });

  it.each<[string, Partial<Pretended>]>([
    ["the sound is too early", { first: -100 }],
    ["it is later than any encoder", { late: 7000 }],
    ["nothing comes back", { late: 2112, heard: () => 0 }],
    ["something else comes back", { late: 2112, heard: (_, index) => Math.sin(index * index) }],
  ])("is nothing where %s", async (_, changes) => {
    Object.assign(codec, changes);
    expect(await soundDelay(encodingOf(), never())).toBe(0);
    expect(allClosed()).toBe(true);
  });

  it.each(["configure", "encode", "decode"] as const)(
    "is nothing where it fails to %s, and is tried again the next time",
    async (fail) => {
      Object.assign(codec, { late: 2112, fail });
      expect(await soundDelay(encodingOf(), never())).toBe(0);
      codec.fail = undefined;
      expect(await soundDelay(encodingOf(), never())).toBe(2112);
    },
  );

  it("is nothing in a browser without a decoder", async () => {
    codec.late = 2112;
    vi.stubGlobal("AudioDecoder", undefined);
    expect(await soundDelay(encodingOf(), never())).toBe(0);
    expect(allClosed()).toBe(true);
  });

  it("is measured once for the same way of encoding", async () => {
    codec.late = 2112;
    await soundDelay(encodingOf(), never());
    expect(await soundDelay(encodingOf(), never())).toBe(2112);
    expect(encoders).toHaveLength(1);
    await soundDelay(encodingOf(1), never());
    expect(encoders).toHaveLength(2);
  });

  it("does not wait for an encoder that hangs, nor after people say stop", async () => {
    codec.fail = "hang";
    const stop = new AbortController();
    const stopped = soundDelay(encodingOf(), stop.signal);
    stop.abort();
    expect(await stopped).toBe(0);
    expect(allClosed()).toBe(true);

    vi.useFakeTimers();
    const waiting = soundDelay(encodingOf(), never());
    await vi.advanceTimersByTimeAsync(5000);
    expect(await waiting).toBe(0);
    expect(allClosed()).toBe(true);
  });

  it("is not measured for Opus, which says itself what to cut", async () => {
    codec.late = 312;
    const config = { ...encodingOf().config, codec: "opus" };
    expect(await soundDelay({ codec: "opus", config }, never())).toBe(0);
    expect(encoders).toHaveLength(0);
  });
});
