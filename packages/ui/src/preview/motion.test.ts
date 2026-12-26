import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PictureMotion, Settled, STILL_AFTER_MS } from "./motion.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("whether the picture moves", () => {
  it("does while it plays, and stands still a moment after", () => {
    const changed = vi.fn();
    const motion = new PictureMotion(changed);
    motion.play(true);
    expect(motion.moving).toBe(true);
    vi.advanceTimersByTime(10_000);
    expect(motion.moving).toBe(true);
    motion.play(false);
    vi.advanceTimersByTime(STILL_AFTER_MS - 1);
    expect(motion.moving).toBe(true);
    vi.advanceTimersByTime(1);
    expect(motion.moving).toBe(false);
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it("changes nothing when playing goes on right after it stopped", () => {
    const changed = vi.fn();
    const motion = new PictureMotion(changed);
    motion.play(true);
    motion.play(false);
    vi.advanceTimersByTime(STILL_AFTER_MS / 2);
    motion.play(true);
    vi.advanceTimersByTime(STILL_AFTER_MS * 2);
    expect(motion.moving).toBe(true);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it("stays sharp for single steps, however many", () => {
    const changed = vi.fn();
    const motion = new PictureMotion(changed);
    for (let step = 0; step < 5; step += 1) {
      motion.moved();
      vi.advanceTimersByTime(STILL_AFTER_MS + 1);
    }
    expect(changed).not.toHaveBeenCalled();
  });

  it("moves while the playhead is dragged, until it rests", () => {
    const motion = new PictureMotion(() => {});
    motion.moved();
    expect(motion.moving).toBe(false);
    for (let step = 0; step < 5; step += 1) {
      vi.advanceTimersByTime(30);
      motion.moved();
      expect(motion.moving).toBe(true);
    }
    vi.advanceTimersByTime(STILL_AFTER_MS);
    expect(motion.moving).toBe(false);
  });

  it("goes on moving when somebody moves the playhead while it plays", () => {
    const motion = new PictureMotion(() => {});
    motion.play(true);
    motion.moved();
    vi.advanceTimersByTime(STILL_AFTER_MS * 2);
    expect(motion.moving).toBe(true);
  });

  it("says nothing once it is gone", () => {
    const changed = vi.fn();
    const motion = new PictureMotion(changed);
    motion.play(true);
    motion.play(false);
    motion.dispose();
    vi.advanceTimersByTime(STILL_AFTER_MS * 2);
    expect(changed).toHaveBeenCalledTimes(1);
  });
});

describe("something that settles", () => {
  const same = (a: number, b: number) => a === b;

  it("counts at once the first time, and once at the end of a drag", () => {
    const changed = vi.fn();
    const width = new Settled<number>(changed, same);
    width.note(400);
    expect(width.value).toBe(400);
    for (let at = 401; at <= 450; at += 1) {
      width.note(at);
      vi.advanceTimersByTime(16);
    }
    expect(width.value).toBe(400);
    vi.advanceTimersByTime(STILL_AFTER_MS);
    expect(width.value).toBe(450);
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it("stays as it is when a drag ends where it began", () => {
    const changed = vi.fn();
    const width = new Settled<number>(changed, same);
    width.note(400);
    width.note(420);
    width.note(400);
    vi.advanceTimersByTime(STILL_AFTER_MS * 2);
    expect(width.value).toBe(400);
    expect(changed).toHaveBeenCalledTimes(1);
  });
});
