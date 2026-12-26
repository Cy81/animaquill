import { expect, it, vi } from "vitest";
import { openAgain } from "./open-again.ts";

function setup() {
  const losses: (() => void)[] = [];
  const close = vi.fn();
  const end = openAgain((onLost) => {
    losses.push(onLost);
    return close;
  });
  return { losses, close, end };
}

it("opens again three times, and then stays closed", () => {
  const { losses, close } = setup();
  for (let round = 1; round <= 3; round += 1) {
    losses.at(-1)?.();
    expect(losses).toHaveLength(round + 1);
    expect(close).toHaveBeenCalledTimes(round);
  }
  losses.at(-1)?.();
  expect(losses).toHaveLength(4);
  expect(close).toHaveBeenCalledTimes(4);
});

it("hears nothing more of one that made way, and closes once", () => {
  const { losses, close, end } = setup();
  losses[0]?.();
  losses[0]?.();
  expect(losses).toHaveLength(2);
  end();
  end();
  expect(close).toHaveBeenCalledTimes(2);
});
