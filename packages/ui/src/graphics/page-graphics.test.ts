import { StillFailed } from "@animaquill/render";
import { describe, expect, it, vi } from "vitest";
import { PageGraphics } from "./page-graphics.ts";

/** A graphics card that a test takes away. As the real one, a watch sees only the first loss. */
function setup() {
  let now = 0;
  const watches: {
    lose: () => void;
    /** It goes, and the page is too busy to hear of it. */
    loseUnheard: () => void;
    dispose: ReturnType<typeof vi.fn>;
  }[] = [];
  const looks = vi.fn();
  const graphics = new PageGraphics({
    now: () => now,
    watch: (onLost) => {
      const dispose = vi.fn();
      let isLost = false;
      let isGone = false;
      const lose = () => {
        if (isLost) return;
        isLost = true;
        onLost();
      };
      watches.push({ dispose, lose, loseUnheard: () => (isGone = true) });
      return {
        isLost: () => {
          looks();
          if (isGone) lose();
          return isLost;
        },
        dispose,
      };
    },
  });
  const lose = () => watches.at(-1)?.lose();
  return { graphics, watches, looks, lose, pass: (ms: number) => (now += ms) };
}

it("makes something once when all is well", async () => {
  const { graphics } = setup();
  const make = vi.fn(async () => "made");
  expect(await graphics.intact(make)).toBe("made");
  expect(make).toHaveBeenCalledTimes(1);
});

it("makes it again when the card went meanwhile, and drops the one before", async () => {
  const { graphics, lose, watches } = setup();
  const drop = vi.fn();
  let round = 0;
  const make = async () => {
    round += 1;
    if (round === 1) lose();
    return round;
  };
  expect(await graphics.intact(make, drop)).toBe(2);
  expect(drop.mock.calls).toEqual([[1]]);
  expect(watches[0]?.dispose).toHaveBeenCalled();
});

it("makes it again when it failed because of that, but not when it failed by itself", async () => {
  const { graphics, lose } = setup();
  const make = vi.fn(async (): Promise<string> => {
    if (make.mock.calls.length > 1) return "made";
    lose();
    throw new Error("Encoding failed");
  });
  expect(await graphics.intact(make)).toBe("made");
  const broken = vi.fn(async () => {
    throw new Error("Broken");
  });
  await expect(graphics.intact(broken)).rejects.toThrow("Broken");
  expect(broken).toHaveBeenCalledTimes(1);
});

it("gives up after three times, and says why", async () => {
  const { graphics, lose } = setup();
  const make = vi.fn(async () => lose());
  const error = await graphics.intact(make).catch((reason: unknown) => reason);
  expect(error).toBeInstanceOf(StillFailed);
  expect((error as StillFailed).failure).toEqual({ reason: "graphics-lost" });
  expect(make).toHaveBeenCalledTimes(3);
});

it("tells of each loss, and is unsure for three minutes after it", () => {
  const { graphics, lose, pass } = setup();
  const lost = vi.fn();
  graphics.onLost(lost);
  expect(graphics.isUnsure).toBe(false);
  expect(graphics.losses).toBe(0);
  lose();
  lose();
  expect(lost).toHaveBeenCalledTimes(2);
  expect(graphics.losses).toBe(2);
  expect(graphics.isUnsure).toBe(true);
  expect(graphics.forSetup()).toEqual({ isCardUnsure: true });
  pass(3 * 60_000);
  expect(graphics.isUnsure).toBe(false);
  expect(graphics.forSetup()).toEqual({});
});

it("looks after it made something and not before, also when the card had gone by then", async () => {
  const { graphics, watches, looks } = setup();
  const looked: number[] = [];
  const make = vi.fn(async () => looked.push(looks.mock.calls.length));
  await graphics.intact(make);
  expect(looked).toEqual([0]);
  watches.at(-1)?.loseUnheard();
  await graphics.intact(make);
  expect(looked).toEqual([0, 1, 2]);
});

it("does not look while the page opens, only once somebody has to know", () => {
  const { graphics, watches, looks } = setup();
  graphics.watch();
  graphics.onLost(() => {});
  expect(watches).toHaveLength(1);
  expect(looks).not.toHaveBeenCalled();
  expect(graphics.losses).toBe(0);
  expect(looks).toHaveBeenCalledTimes(1);
});

it("knows of a loss before anybody asked for anything, once it watches", () => {
  const { graphics, watches, lose, pass } = setup();
  lose();
  expect(graphics.isUnsure).toBe(false);
  graphics.watch();
  graphics.watch();
  expect(watches).toHaveLength(1);
  lose();
  expect(graphics.isUnsure).toBe(true);
  pass(3 * 60_000);
  expect(graphics.isUnsure).toBe(false);
});

describe("compositors that are cut off from the card", () => {
  const MINUTE = 60_000;
  const IN_MEMORY = { picturesInMemory: true };

  it("has scenes send pictures from memory after the second time, for good", () => {
    const { graphics, pass } = setup();
    graphics.watch();
    expect(graphics.forSetup()).toEqual({});
    graphics.cutOff();
    expect(graphics.forSetup()).toEqual({});
    pass(9 * MINUTE);
    graphics.cutOff();
    expect(graphics.forSetup()).toEqual(IN_MEMORY);
    pass(24 * 60 * MINUTE);
    expect(graphics.forSetup()).toEqual(IN_MEMORY);
    graphics.cutOff();
    expect(graphics.forSetup()).toEqual(IN_MEMORY);
  });

  it("takes what several say at the same time as one", () => {
    const { graphics, pass } = setup();
    for (const ms of [0, 5, 900]) {
      pass(ms);
      graphics.cutOff();
    }
    expect(graphics.forSetup()).toEqual({});
    pass(1000);
    graphics.cutOff();
    expect(graphics.forSetup()).toEqual(IN_MEMORY);
  });

  it.each(["before", "after"])("leaves out when this page lost it too, a moment %s", (when) => {
    const { graphics, lose, pass } = setup();
    graphics.watch();
    for (let time = 0; time < 3; time += 1) {
      if (when === "before") lose();
      else graphics.cutOff();
      pass(900);
      if (when === "before") graphics.cutOff();
      else lose();
      expect(graphics.forSetup()).toEqual({ isCardUnsure: true });
      pass(MINUTE);
    }
    // Those that come by themselves count as before.
    graphics.cutOff();
    pass(MINUTE);
    expect(graphics.forSetup()).toEqual({ isCardUnsure: true });
    graphics.cutOff();
    expect(graphics.forSetup()).toEqual({ isCardUnsure: true, ...IN_MEMORY });
  });

  it.each(["before", "after"])(
    "still leaves those out when this page alone loses it much later, a moment %s",
    (when) => {
      const { graphics, lose, pass } = setup();
      graphics.watch();
      for (let time = 0; time < 2; time += 1) {
        if (when === "before") lose();
        graphics.cutOff();
        if (when === "after") lose();
        pass(3 * MINUTE);
      }
      pass(8 * MINUTE);
      lose();
      expect(graphics.forSetup()).toEqual({ isCardUnsure: true });
      // Nor do they add to the first that comes by itself.
      pass(MINUTE);
      graphics.cutOff();
      expect(graphics.forSetup()).toEqual({ isCardUnsure: true });
    },
  );

  it("leaves out those that follow one another, when the first of them came with this page's own", () => {
    const { graphics, lose, pass } = setup();
    graphics.watch();
    for (let time = 0; time < 2; time += 1) {
      lose();
      for (const ms of [900, 900]) {
        pass(ms);
        graphics.cutOff();
      }
      pass(MINUTE);
    }
    expect(graphics.forSetup()).toEqual({ isCardUnsure: true });
  });

  it("forgets one that is more than ten minutes ago", () => {
    const { graphics, pass } = setup();
    for (let time = 0; time < 4; time += 1) {
      graphics.cutOff();
      expect(graphics.forSetup()).toEqual({});
      pass(10 * MINUTE);
    }
  });
});
