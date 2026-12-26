import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FromCompositor } from "./index.ts";
import { ReadFailures } from "./read-failures.ts";

const broken = new Error("Decoding failed");

function setup() {
  let isLost = false;
  const files = new Map<string, Blob>();
  const said: FromCompositor[] = [];
  const failures = new ReadFailures({
    isLost: () => isLost,
    fileOf: (id) => files.get(id),
    standInOf: () => 7,
    send: (message) => {
      if (!isLost) said.push(message);
    },
  });
  const file = new Blob(["video"]);
  files.set("v", file);
  return { failures, files, file, said, lose: () => (isLost = true) };
}

/** Longer than what draws takes to notice that the graphics card is gone. */
const later = () => vi.advanceTimersByTimeAsync(1000);

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("a file that could not be read", () => {
  it("is said to be broken, a stand-in as one, once", async () => {
    const { failures, file, said } = setup();
    failures.noVideo("v", file, false, broken);
    failures.noVideo("v", file, true, broken);
    failures.noVideo("v", file, true, broken);
    failures.noImage("v", file);
    await later();
    expect(said).toEqual([
      { type: "cannot-decode", id: "v" },
      { type: "stand-in-failed", id: "v", serial: 7 },
      { type: "cannot-decode", id: "v" },
    ]);
  });

  it("is not to blame where the graphics card went away, which canvases notice later", async () => {
    const { failures, file, said, lose } = setup();
    failures.noVideo("v", file, false, broken);
    failures.noVideo("v", file, true, broken);
    failures.noImage("v", file);
    void failures.answerStrip(1, Promise.reject(broken));
    await vi.advanceTimersByTimeAsync(100);
    lose();
    await later();
    expect(said).toEqual([]);
  });

  it("is of no interest once another one took its place", async () => {
    const { failures, files, file, said } = setup();
    failures.noVideo("v", file, false, broken);
    failures.noVideo("v", file, true, broken);
    failures.noImage("v", file);
    await vi.advanceTimersByTimeAsync(100);
    files.set("v", new Blob(["another"]));
    await later();
    expect(said).toEqual([]);
  });

  it("says so right away where this browser does not know its format", () => {
    const { failures, file, said } = setup();
    failures.noVideo("v", file, false);
    expect(said).toEqual([{ type: "cannot-decode", id: "v" }]);
  });

  it("is none where what read it was let go of", async () => {
    const { failures, file, said } = setup();
    const letGo = Object.assign(new Error("gone"), { name: "InputDisposedError" });
    failures.noVideo("v", file, true, letGo);
    await later();
    expect(said).toEqual([]);
  });
});

describe("the frames of a video, side by side", () => {
  it("are given, or said not to be there", async () => {
    const { failures, said } = setup();
    const image = {} as ImageBitmap;
    await failures.answerStrip(1, Promise.resolve(image));
    void failures.answerStrip(2, Promise.reject(broken));
    await later();
    expect(said).toEqual([
      { type: "strip", request: 1, image },
      { type: "strip", request: 2, image: undefined },
    ]);
  });
});
