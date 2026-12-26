import { afterEach, expect, it, vi } from "vitest";
import { cardCaughtUp } from "./card.ts";

afterEach(() => vi.unstubAllGlobals());

it("asks the card with a canvas of its own each time, and one that lives on the card", () => {
  const calls: unknown[] = [];
  vi.stubGlobal(
    "OffscreenCanvas",
    class {
      constructor() {
        calls.push("new");
      }
      getContext(...all: unknown[]) {
        calls.push(all);
        return {
          fillRect: () => calls.push("drawn"),
          getImageData: () => calls.push("read"),
        };
      }
    },
  );
  const once = ["new", ["2d"], "drawn", "read"];
  cardCaughtUp();
  expect(calls).toEqual(once);
  cardCaughtUp();
  expect(calls).toEqual([...once, ...once]);
});
