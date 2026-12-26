import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Shaders, blurLevels, blurred } from "./shaders.ts";

describe("a wide blur", () => {
  it("works on a smaller copy the wider it is, and comes out as wide as it should", () => {
    expect(blurLevels(2)).toEqual({ halvings: 0, rest: 2 });
    for (const sigma of [4.5, 8, 20, 60, 200, 800]) {
      const { halvings, rest } = blurLevels(sigma);
      // What is left to blur costs the same however wide the blur is.
      expect(rest).toBeLessThanOrEqual(4);
      expect(rest).toBeGreaterThan(1.5);
      const halved = (1.25 * (4 ** halvings - 1)) / 3;
      expect(Math.sqrt(halved + (rest * 2 ** halvings) ** 2)).toBeCloseTo(sigma, 6);
    }
  });
});

describe("without WebGL 2", () => {
  it("says that it does not work, and notes what went without", () => {
    const shaders = new Shaders();
    expect(shaders.works).toBe(false);
    expect(shaders.takeMissed()).toBe(false);
    const nothing = {} as OffscreenCanvasRenderingContext2D;
    expect(() => shaders.shade(nothing, 10, 10, () => {})).toThrow("No WebGL 2");
    expect(shaders.takeMissed()).toBe(true);
    expect(shaders.takeMissed()).toBe(false);
  });
});

describe("WebGL 2 that a browser holds back for a while", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const heldBack = () => {
    let resets = 0;
    const state = { asked: 0, isThere: false, reset: () => void (resets += 1) };
    const context = () => {
      const madeAt = resets;
      const isContextLost = () => resets > madeAt;
      return new Proxy(
        {},
        { get: (_, key) => (key === "isContextLost" ? isContextLost : () => ({})) },
      );
    };
    vi.stubGlobal(
      "OffscreenCanvas",
      class {
        getContext() {
          state.asked += 1;
          return state.isThere ? context() : null;
        }
      },
    );
    return state;
  };

  it("is asked for every ten seconds, and what went without hears once it is there", () => {
    const state = heldBack();
    const onThere = vi.fn();
    const shaders = new Shaders({ onThere });
    for (let frame = 0; frame < 5; frame += 1) expect(shaders.works).toBe(false);
    expect(state.asked).toBe(1);
    vi.advanceTimersByTime(110_000);
    expect(state.asked).toBe(12);
    expect(shaders.works).toBe(false);
    expect(onThere).not.toHaveBeenCalled();
    state.isThere = true;
    vi.advanceTimersByTime(10_000);
    expect(onThere).toHaveBeenCalledOnce();
    expect(shaders.works).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("is asked for by each run after a reset, and what went without hears once it is there", async () => {
    const state = heldBack();
    state.isThere = true;
    const onThere = vi.fn();
    const shaders = new Shaders({ onThere });
    expect(shaders.works).toBe(true);
    state.reset();
    expect(shaders.works).toBe(true);
    await vi.advanceTimersByTimeAsync(0);
    // It was never without.
    expect(onThere).not.toHaveBeenCalled();
    for (const isAsked of [false, true]) {
      state.reset();
      state.isThere = false;
      state.asked = 0;
      for (let run = 0; run < 3; run += 1) expect(shaders.works).toBe(false);
      expect(state.asked).toBe(3);
      state.isThere = true;
      onThere.mockClear();
      // oxlint-disable-next-line no-await-in-loop -- one after the other
      if (isAsked) await vi.advanceTimersByTimeAsync(10_000);
      else {
        expect(shaders.works).toBe(true);
        expect(onThere).not.toHaveBeenCalled();
        // oxlint-disable-next-line no-await-in-loop -- one after the other
        await vi.advanceTimersByTimeAsync(0);
      }
      expect(onThere).toHaveBeenCalledOnce();
      expect(vi.getTimerCount()).toBe(0);
      expect(shaders.works).toBe(true);
    }
  });

  it("is not waited for longer than that after a reset either, but may still come back", () => {
    const state = heldBack();
    state.isThere = true;
    const onNone = vi.fn();
    const shaders = new Shaders({ onNone });
    expect(shaders.works).toBe(true);
    state.reset();
    state.isThere = false;
    expect(shaders.works).toBe(false);
    vi.advanceTimersByTime(179_000);
    expect(onNone).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(onNone).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
    state.isThere = true;
    expect(shaders.works).toBe(true);
  });

  it("is missing once three minutes went by, and nothing asks any more", () => {
    const state = heldBack();
    const onNone = vi.fn();
    const shaders = new Shaders({ onNone });
    expect(shaders.works).toBe(false);
    vi.advanceTimersByTime(180_000);
    expect(state.asked).toBe(19);
    expect(onNone).toHaveBeenCalledOnce();
    state.isThere = true;
    vi.advanceTimersByTime(600_000);
    expect(shaders.works).toBe(false);
    expect(state.asked).toBe(19);
  });
});

/** A graphics card that only counts the memory of the textures that are there. */
function countingGraphics() {
  const sizes = new Map<object, number>();
  let bound: object = {};
  const own: Record<string, unknown> = {
    RGBA16F: "fine",
    isContextLost: () => false,
    getProgramParameter: () => true,
    getExtension: () => ({}),
    createTexture: () => ({}),
    bindTexture: (_kind: unknown, texture: object) => {
      bound = texture;
    },
    texImage2D: (...given: unknown[]) => {
      // Of a picture without sizes, or empty with them.
      const [, , format, width, height] = given;
      const picture = given.at(-1) as { width: number; height: number } | null;
      const pixels = picture ? picture.width * picture.height : Number(width) * Number(height);
      sizes.set(bound, pixels * (format === "fine" ? 8 : 4));
    },
    deleteTexture: (texture: object) => sizes.delete(texture),
  };
  const gl = new Proxy(own, { get: (target, key) => target[key as string] ?? (() => ({})) });
  vi.stubGlobal(
    "OffscreenCanvas",
    class {
      constructor(
        public width: number,
        public height: number,
      ) {}
      getContext() {
        return gl;
      }
    },
  );
  return {
    megabytes: () => [...sizes.values()].reduce((sum, bytes) => sum + bytes, 0) / 2 ** 20,
    textures: () => sizes.size,
  };
}

describe("the memory of steps", () => {
  afterEach(() => vi.unstubAllGlobals());
  const onto = new Proxy({}, { get: () => () => {}, set: () => true }) as never;
  const frame = (shaders: Shaders, width: number, height: number) => {
    shaders.shade(onto, width, height, (run) => {
      const picture = run.picture({ width, height } as ImageBitmap);
      const soft = blurred(run, picture, 40);
      run.finish("", { picture: run.step("", { soft }, width, height, true) });
    });
    shaders.end();
  };

  it("stays within bounds while a clip takes another size with every frame", () => {
    const graphics = countingGraphics();
    const shaders = new Shaders();
    let most = 0;
    for (let at = 0; at < 300; at += 1) {
      const scale = 1 + (0.3 * at) / 300;
      frame(shaders, Math.round(1920 * scale), Math.round(1080 * scale));
      most = Math.max(most, graphics.megabytes());
    }
    // What the largest frame takes, what waits, and no more. Without a bound it was thousands.
    expect(most).toBeLessThan(200);
  });

  it("is taken again by the next frame of the same size, and goes when none takes it", () => {
    const graphics = countingGraphics();
    const shaders = new Shaders();
    frame(shaders, 3840, 2160);
    const [textures, megabytes] = [graphics.textures(), graphics.megabytes()];
    for (let at = 0; at < 20; at += 1) frame(shaders, 3840, 2160);
    expect([graphics.textures(), graphics.megabytes()]).toEqual([textures, megabytes]);
    for (let at = 0; at < 400; at += 1) shaders.end();
    expect(graphics.textures()).toBe(0);
  });
});
