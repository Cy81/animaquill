import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isCardToBlame, whileItMoves } from "./encoding.ts";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("waiting for an encoder", () => {
  it("gives up once nothing moved for thirty looks, as a failure of the encoder", async () => {
    const failed = vi.fn();
    whileItMoves(new Promise(() => {}), () => ({ given: 3, queued: 5 })).catch(failed);
    await vi.advanceTimersByTimeAsync(29_500);
    expect(failed).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(failed.mock.calls[0]?.[0]).toMatchObject({ failure: { reason: "encoder" } });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("goes on for as long as frames come out or the queue gets shorter, however slowly", async () => {
    const failed = vi.fn();
    const at = { given: 0, queued: 9 };
    const work = Promise.withResolvers<string>();
    const waiting = whileItMoves(work.promise, () => ({ ...at }));
    waiting.catch(failed);
    for (let step = 0; step < 6; step += 1) {
      await vi.advanceTimersByTimeAsync(25_000);
      if (step % 2 === 0) at.given += 1;
      else at.queued -= 1;
    }
    expect(failed).not.toHaveBeenCalled();
    work.resolve("done");
    await expect(waiting).resolves.toBe("done");
    await vi.advanceTimersByTimeAsync(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not take a computer that slept for an encoder that is stuck", async () => {
    const failed = vi.fn();
    whileItMoves(new Promise(() => {}), () => ({ given: 0, queued: 5 })).catch(failed);
    await vi.advanceTimersByTimeAsync(5000);
    vi.setSystemTime(Date.now() + 3_600_000);
    await vi.advanceTimersByTimeAsync(5000);
    expect(failed).not.toHaveBeenCalled();
  });
});

describe("what a failure is blamed on", () => {
  const encoder = { reason: "encoder", message: "Encoding error." } as const;

  it("is the graphics card where that is found gone, right away or a moment later", async () => {
    await expect(isCardToBlame(encoder, () => true)).resolves.toBe(true);
    let lost = false;
    const blamed = isCardToBlame(encoder, () => lost);
    await vi.advanceTimersByTimeAsync(100);
    lost = true;
    await vi.advanceTimersByTimeAsync(400);
    await expect(blamed).resolves.toBe(true);
  });

  it("is the encoder where the card is still there after a moment", async () => {
    const blamed = isCardToBlame(encoder, () => false);
    await vi.advanceTimersByTimeAsync(500);
    await expect(blamed).resolves.toBe(false);
  });

  it("does not wait for what no card has a part in", async () => {
    const font = { reason: "font", layer: "a", font: "黑体" } as const;
    await expect(isCardToBlame(font, () => false)).resolves.toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});
