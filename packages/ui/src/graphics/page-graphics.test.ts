import { StillFailed } from "@animaquill/render";
import { expect, it, vi } from "vitest";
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
