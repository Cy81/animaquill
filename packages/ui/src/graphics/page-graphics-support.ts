import { vi } from "vitest";
import { PageGraphics, pageGraphics } from "./page-graphics.ts";

/**
 * Has `pageGraphics` count what compositors say from the start, with a clock of its own, until the
 * test restores its mocks: what it found out stays with the page otherwise, for all tests after it.
 */
export function freshPageGraphics(): { readonly pass: (ms: number) => void } {
  let now = 0;
  const fresh = new PageGraphics({
    now: () => now,
    watch: () => ({ isLost: () => false, dispose: () => {} }),
  });
  vi.spyOn(pageGraphics, "cutOff").mockImplementation(() => fresh.cutOff());
  vi.spyOn(pageGraphics, "forSetup").mockImplementation(() => fresh.forSetup());
  return { pass: (ms) => (now += ms) };
}
