import { describe, expect, it } from "vitest";
import { stillHears, stillSays } from "./ending.ts";

const lost = { isLost: true, isLeaving: false };
const leaving = { isLost: false, isLeaving: true };
const both = { isLost: true, isLeaving: true };

describe("a compositor that comes to its end", () => {
  it("says and hears everything until then", () => {
    const neither = { isLost: false, isLeaving: false };
    expect([stillSays("still", neither), stillHears("plan", neither)]).toEqual([true, true]);
  });

  it("hears that it has to leave, and says that it did, also without a graphics card", () => {
    for (const ending of [lost, leaving, both]) {
      for (const type of ["ping", "focus-taken", "evict", "leave"] as const)
        expect(stillHears(type, ending)).toBe(true);
      for (const type of ["pong", "focus-checked", "left"] as const)
        expect(stillSays(type, ending)).toBe(true);
    }
  });

  it("gives and takes nothing else, but goes on with sounds where only the card went", () => {
    for (const ending of [lost, leaving, both]) {
      expect(stillSays("still", ending)).toBe(false);
      expect(stillSays("painted", ending)).toBe(false);
      expect(stillHears("plan", ending)).toBe(false);
      expect(stillHears("still", ending)).toBe(false);
      const goesOn = !ending.isLeaving;
      expect(stillSays("sound-done", ending)).toBe(goesOn);
      expect(stillHears("sound-make", ending)).toBe(goesOn);
      expect(stillHears("setup", ending)).toBe(goesOn);
    }
  });
});
