import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Emitter } from "../workbench/emitter.ts";
import { PaintWindow, PreviewFrameRate, shownRates } from "./frame-rate.ts";

/** Frames that reached the canvas evenly over the last `ms`, as the compositor tells it. */
const evenly = (count: number, ms: number) =>
  Array.from({ length: count }, (_, index) => (ms * index) / count);

describe("counting what reached the canvas", () => {
  it("counts the last second", () => {
    const window = new PaintWindow();
    window.add(10_000, evenly(57, 1000));
    expect(window.read(10_000, 0, 60)).toEqual({ painted: 57, fps: 60, dropped: 3, short: false });
  });

  it("forgets what is older than a second", () => {
    const window = new PaintWindow();
    window.add(9000, evenly(60, 1000));
    window.add(10_000, evenly(20, 1000));
    expect(window.read(10_000, 0, 60)).toMatchObject({ painted: 20, dropped: 40, short: true });
  });

  it("says it is short only well below the project frame rate", () => {
    const window = new PaintWindow();
    window.add(10_000, evenly(54, 1000));
    expect(window.read(10_000, 0, 60)?.short).toBe(false);
    const fewer = new PaintWindow();
    fewer.add(10_000, evenly(53, 1000));
    expect(fewer.read(10_000, 0, 60)?.short).toBe(true);
  });

  it("only counts since playing started", () => {
    const window = new PaintWindow();
    // Frames from moving the playhead before that are no part of it.
    window.add(9500, evenly(10, 400));
    window.add(10_000, evenly(15, 500));
    expect(window.read(10_000, 9500, 30)).toEqual({
      painted: 30,
      fps: 30,
      dropped: 0,
      short: false,
    });
  });

  it("says nothing with too little to go on", () => {
    const window = new PaintWindow();
    window.add(10_000, evenly(3, 100));
    expect(window.read(10_000, 9900, 30)).toBeUndefined();
  });

  it("goes by what was heard, which arrives a moment late", () => {
    const window = new PaintWindow();
    window.add(10_000, evenly(60, 1000));
    // The next word is on its way: what is between is not missing.
    expect(window.read(10_200, 0, 60)?.painted).toBe(60);
  });

  it("takes a compositor that went quiet for one that draws nothing", () => {
    const window = new PaintWindow();
    window.add(10_000, evenly(60, 1000));
    expect(window.read(11_500, 0, 60)).toMatchObject({ painted: 0, dropped: 60, short: true });
  });

  it("ignores what makes no sense", () => {
    const window = new PaintWindow();
    window.add(10_000, [Number.NaN, -5, Number.POSITIVE_INFINITY, 10]);
    expect(window.read(10_000, 0, 30)?.painted).toBe(1);
  });
});

describe("the two numbers people see", () => {
  it("are never more frames than there are to show, also at 29.97 of them", () => {
    expect(shownRates({ painted: 30, fps: 30_000 / 1001 })).toEqual({ painted: 29.97, fps: 29.97 });
    expect(shownRates({ painted: 29, fps: 30_000 / 1001 })).toEqual({ painted: 29, fps: 29.97 });
    expect(shownRates({ painted: 30, fps: 30 })).toEqual({ painted: 30, fps: 30 });
  });
});

describe("the meter in the status bar", () => {
  let now = 0;
  const emitter = new Emitter();
  let playing = false;
  let rate = 1;
  const playback = {
    subscribe: emitter.subscribe,
    getSnapshot: () => ({ playing, rate, model: { rate: { fps: 30 } } }),
  };
  const play = (on: boolean, speed = 1) => {
    playing = on;
    rate = speed;
    emitter.emit();
  };
  /** Time goes on, with the compositor drawing this many frames a second. */
  const run = (feed: { painted(ago: readonly number[]): void }, ms: number, fps: number) => {
    for (let step = 0; step < ms; step += 250) {
      now += 250;
      feed.painted(evenly(Math.round(fps / 4), 250));
      vi.advanceTimersByTime(250);
    }
  };

  beforeEach(() => {
    vi.useFakeTimers();
    now = 0;
    playing = false;
    rate = 1;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("has nothing to say without a preview", () => {
    const meter = new PreviewFrameRate(playback, () => now);
    play(true);
    expect(meter.getSnapshot()).toEqual({ state: "none" });
    const feed = meter.attach();
    expect(meter.getSnapshot()).toEqual({ state: "playing", reading: undefined });
    feed.dispose();
    expect(meter.getSnapshot()).toEqual({ state: "none" });
  });

  it("says what it counted once a second while playing, and stops when it pauses", () => {
    const meter = new PreviewFrameRate(playback, () => now);
    const feed = meter.attach();
    expect(meter.getSnapshot()).toEqual({ state: "paused" });
    const heard = vi.fn();
    meter.subscribe(heard);
    play(true);
    heard.mockClear();
    run(feed, 1000, 28);
    expect(meter.getSnapshot()).toEqual({
      state: "playing",
      reading: { painted: 28, fps: 30, dropped: 2, short: false },
    });
    run(feed, 2000, 20);
    // Once a second at most, however often frames come.
    expect(heard).toHaveBeenCalledTimes(2);
    expect(meter.getSnapshot()).toEqual({
      state: "playing",
      reading: { painted: 20, fps: 30, dropped: 10, short: true },
    });
    play(false);
    expect(meter.getSnapshot()).toEqual({ state: "paused" });
    heard.mockClear();
    vi.advanceTimersByTime(5000);
    expect(heard).not.toHaveBeenCalled();
  });

  it("does not tell anybody when nothing changed", () => {
    const meter = new PreviewFrameRate(playback, () => now);
    const feed = meter.attach();
    play(true);
    run(feed, 1000, 28);
    const heard = vi.fn();
    meter.subscribe(heard);
    run(feed, 3000, 28);
    expect(heard).not.toHaveBeenCalled();
  });

  it("gives each reading to whoever counts them, also when nothing changed", () => {
    const meter = new PreviewFrameRate(playback, () => now);
    const feed = meter.attach();
    const read = vi.fn();
    const stop = meter.onReading(read);
    play(true);
    expect(read.mock.calls).toEqual([[undefined]]);
    read.mockClear();
    run(feed, 3000, 8);
    expect(read.mock.calls.map(([reading]) => reading?.painted)).toEqual([8, 8, 8]);
    play(false);
    run(feed, 2000, 8);
    expect(read).toHaveBeenCalledTimes(3);
    stop();
    play(true);
    expect(read).toHaveBeenCalledTimes(3);
  });

  it("counts the newest preview", () => {
    const meter = new PreviewFrameRate(playback, () => now);
    const old = meter.attach();
    const current = meter.attach();
    play(true);
    for (let step = 0; step < 4; step += 1) {
      now += 250;
      old.painted(evenly(7, 250));
      current.painted(evenly(5, 250));
      vi.advanceTimersByTime(250);
    }
    expect(meter.getSnapshot()).toMatchObject({ reading: { painted: 20 } });
  });

  it("counts nothing while nobody can see the preview, and starts anew once they do", () => {
    const meter = new PreviewFrameRate(playback, () => now);
    const feed = meter.attach();
    const read = vi.fn();
    meter.onReading(read);
    play(true);
    run(feed, 2000, 28);
    read.mockClear();
    feed.moves(false);
    // Not zero frames a second, which would be news.
    expect(meter.getSnapshot()).toEqual({ state: "playing", reading: undefined });
    now += 60_000;
    vi.advanceTimersByTime(60_000);
    expect(read).not.toHaveBeenCalled();
    expect(meter.getSnapshot()).toEqual({ state: "playing", reading: undefined });
    feed.moves(true);
    feed.moves(true);
    expect(read.mock.calls).toEqual([[undefined]]);
    run(feed, 1000, 28);
    // Of the time it was seen, and nothing of the minute before.
    expect(read.mock.calls.slice(1).map(([reading]) => reading?.painted)).toEqual([28]);
  });

  it("asks in slow motion only for the frames that come by then, and starts anew at each speed", () => {
    const meter = new PreviewFrameRate(playback, () => now);
    const feed = meter.attach();
    const read = vi.fn();
    meter.onReading(read);
    play(true, 0.25);
    run(feed, 1000, 8);
    expect(meter.getSnapshot()).toMatchObject({
      // The eighth is one that the second before came short of.
      reading: { painted: 7, fps: 7, dropped: 0, short: false, slowed: true },
    });
    play(true, -0.5);
    run(feed, 1000, 8);
    // That is half of what there was to show.
    expect(meter.getSnapshot()).toMatchObject({
      reading: { painted: 8, fps: 15, dropped: 7, short: true, slowed: true },
    });
    play(true, 2);
    run(feed, 1000, 28);
    expect(meter.getSnapshot()).not.toHaveProperty("reading.slowed");
    expect(read.mock.calls.map(([reading]) => reading?.fps)).toEqual([
      undefined,
      7,
      undefined,
      15,
      undefined,
      30,
    ]);
  });

  it("starts playing without anybody to see it, and counts once somebody does", () => {
    const meter = new PreviewFrameRate(playback, () => now);
    const feed = meter.attach();
    feed.moves(false);
    const read = vi.fn();
    meter.onReading(read);
    play(true);
    now += 5000;
    vi.advanceTimersByTime(5000);
    expect(read).not.toHaveBeenCalled();
    feed.moves(true);
    expect(read.mock.calls).toEqual([[undefined]]);
  });
});
