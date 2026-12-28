import { describe, expect, it, vi } from "vitest";
import type { FrameRateReading, PreviewFrameRate } from "./frame-rate.ts";
import {
  AUTO_RULES,
  type AutoHints,
  AutoQuality,
  playedSize,
  PreviewQuality,
  QUALITY_SCALES,
  type QualityScale,
  smallerChoice,
} from "./quality.ts";

const at = (painted: number, fps = 60): FrameRateReading => ({
  painted,
  fps,
  dropped: Math.max(fps - painted, 0),
  short: painted < fps * 0.9,
});
const slow = at(40);
const smooth = at(60);
const almost = at(56);

/** What the scale was after each of these readings. */
function scales(
  auto: AutoQuality,
  readings: readonly (FrameRateReading | undefined)[],
  hints?: AutoHints,
) {
  return readings.map((reading) => {
    auto.note(reading, hints);
    return auto.scale;
  });
}

const times = <T>(count: number, value: T): T[] => Array.from({ length: count }, () => value);

/** Past the first moment of playing, which does not count. */
function started(): AutoQuality {
  const auto = new AutoQuality();
  scales(auto, times(AUTO_RULES.start, smooth));
  return auto;
}

describe("the automatic quality", () => {
  it("starts sharp and goes down a step once it falls behind for more than a moment", () => {
    const auto = started();
    expect(auto.scale).toBe(1);
    expect(scales(auto, [slow])).toEqual([1]);
    expect(scales(auto, [slow])).toEqual([0.5]);
  });

  it("takes one bad second for a hiccup", () => {
    const auto = started();
    expect(scales(auto, [slow, smooth, slow, smooth, slow])).toEqual(times(5, 1));
  });

  it("gives a change time to show what it does, before the next", () => {
    const auto = started();
    const steps = scales(auto, [slow, slow, ...times(AUTO_RULES.settle, slow), slow, slow]);
    expect(steps).toEqual([1, 0.5, 0.5, 0.5, 0.5, 0.25]);
  });

  it("goes no lower than a quarter", () => {
    const auto = started();
    expect(scales(auto, times(30, slow)).at(-1)).toBe(0.25);
  });

  it("goes back up only after keeping up for a while, and only with room to spare", () => {
    const auto = started();
    scales(auto, [slow, slow, ...times(AUTO_RULES.settle, smooth)]);
    expect(auto.scale).toBe(0.5);
    // Just about keeping up says there is no room for more.
    expect(scales(auto, times(20, almost)).at(-1)).toBe(0.5);
    const steps = scales(auto, times(AUTO_RULES.upAfter, smooth));
    expect(steps.at(-2)).toBe(0.5);
    expect(steps.at(-1)).toBe(1);
  });

  it("waits longer each time a step up fails, so it does not go back and forth", () => {
    const auto = started();
    const down = [slow, slow, ...times(AUTO_RULES.settle, smooth)];
    scales(auto, down);
    let wait: number = AUTO_RULES.upAfter;
    for (let round = 0; round < 3; round += 1) {
      // Not up any earlier than it has to wait now.
      expect(scales(auto, times(wait - 1, smooth)).at(-1)).toBe(0.5);
      expect(scales(auto, [smooth])).toEqual([1]);
      // Too much: it falls behind again soon after.
      scales(auto, [...times(AUTO_RULES.settle, smooth), slow, slow]);
      expect(auto.scale).toBe(0.5);
      scales(auto, times(AUTO_RULES.settle, smooth));
      wait *= 2;
    }
    let ups = 0;
    let last = auto.scale;
    for (const scale of scales(auto, times(100, smooth))) {
      if (scale > last) ups += 1;
      last = scale;
    }
    expect(ups).toBe(1);
  });

  it("goes back to what it kept up with when a step up fails, however little that saves", () => {
    // Just over half as large as the export on the screen: half of it is hardly less than all.
    for (const room of [0.5, 0.52, 0.556]) {
      const auto = started();
      scales(auto, [slow, slow, ...times(AUTO_RULES.settle, smooth)], { room: 1 });
      expect(auto.scale).toBe(0.5);
      expect(scales(auto, times(AUTO_RULES.upAfter, smooth), { room }).at(-1)).toBe(1);
      scales(auto, [...times(AUTO_RULES.settle, smooth), slow, slow], { room });
      expect(auto.scale).toBe(0.5);
    }
  });

  it("goes down for slow motion that falls behind, and never up for slow motion that does not", () => {
    // A quarter of 30 frames a second: 7 of them are all there is to show.
    const slowed = { ...at(7, 7), slowed: true } as const;
    const auto = started();
    scales(auto, [slow, slow, ...times(AUTO_RULES.settle, smooth)]);
    expect(auto.scale).toBe(0.5);
    // At normal speed it would be too much again, and that would only show then.
    expect(scales(auto, [undefined, ...times(60, slowed)]).at(-1)).toBe(0.5);
    // Not one of those counts for normal speed.
    expect(scales(auto, times(AUTO_RULES.upAfter - 1, smooth)).at(-1)).toBe(0.5);
    expect(scales(auto, [smooth])).toEqual([1]);
    // Nor does it say that the step up was fine: once it fails, the next try takes longer to come.
    scales(auto, times(60, slowed));
    scales(auto, [slow, slow, ...times(AUTO_RULES.settle, smooth)]);
    expect(auto.scale).toBe(0.5);
    expect(scales(auto, times(AUTO_RULES.upAfter, smooth)).at(-1)).toBe(0.5);
    const behind = { ...at(3, 7), slowed: true } as const;
    expect(scales(auto, times(2, behind)).at(-1)).toBe(0.25);
  });

  it("forgets about failed tries once a step up lasted", () => {
    const auto = started();
    const down = [slow, slow, ...times(AUTO_RULES.settle, smooth)];
    scales(auto, down);
    scales(auto, times(AUTO_RULES.upAfter, smooth));
    scales(auto, [...times(AUTO_RULES.settle, smooth), slow, slow]);
    // That one failed, so the next try waits twice as long, and lasts.
    scales(auto, times(AUTO_RULES.settle + AUTO_RULES.upAfter * 2, smooth));
    expect(auto.scale).toBe(1);
    scales(auto, times(AUTO_RULES.lasts, smooth));
    // Falling behind much later is another story, and the wait is short again.
    scales(auto, [slow, slow, ...times(AUTO_RULES.settle, smooth)]);
    expect(auto.scale).toBe(0.5);
    expect(scales(auto, times(AUTO_RULES.upAfter, smooth)).at(-1)).toBe(1);
  });

  it("starts the streaks over when playing starts again", () => {
    const auto = started();
    expect(scales(auto, [slow, undefined, slow])).toEqual([1, 1, 1]);
  });

  it("does not count the first moment of playing", () => {
    const auto = new AutoQuality();
    expect(scales(auto, [undefined, ...times(AUTO_RULES.start, slow), smooth, smooth])).toEqual(
      times(AUTO_RULES.start + 3, 1),
    );
  });

  it("goes back up in a film with a hiccup every few seconds", () => {
    const auto = started();
    scales(auto, [slow, slow, ...times(AUTO_RULES.settle, smooth)]);
    expect(auto.scale).toBe(0.5);
    const film = Array.from({ length: 40 }, (_, second) => (second % 4 === 0 ? slow : smooth));
    const steps = scales(auto, film);
    expect(steps.indexOf(1)).toBeGreaterThan(5);
    expect(steps.indexOf(1)).toBeLessThan(12);
    // And stays there: a hiccup on its own is no reason to go down.
    expect(steps.lastIndexOf(0.5)).toBeLessThan(steps.indexOf(1));
  });

  it("leaves out what would draw as much as now, where the picture is small on the screen", () => {
    const half = started();
    expect(scales(half, [slow, slow], { room: 0.4 })).toEqual([1, 0.25]);
    const small = started();
    expect(scales(small, times(20, slow), { room: 0.27 }).at(-1)).toBe(1);
  });

  it("stays sharp where reading a video is what takes long", () => {
    const auto = started();
    expect(scales(auto, times(20, slow), { decoding: true }).at(-1)).toBe(1);
    expect(scales(auto, [slow, slow]).at(-1)).toBe(0.5);
  });
});

function setup(saved?: unknown) {
  const readers: ((reading: FrameRateReading | undefined) => void)[] = [];
  const meter = {
    onReading: (reader: (reading: FrameRateReading | undefined) => void) => readers.push(reader),
  } as unknown as PreviewFrameRate;
  const read = (reading: FrameRateReading | undefined) => {
    for (const reader of readers) reader(reading);
  };
  const values = new Map<string, unknown>(saved ? [["previewQuality", saved]] : []);
  let elsewhere: (value: unknown) => void = () => {};
  const settings = {
    values,
    load: (key: string) => Promise.resolve(values.get(key)),
    save: vi.fn((key: string, value: unknown) => {
      values.set(key, value);
      return Promise.resolve();
    }),
    listen: (_key: string, listener: (value: unknown) => void) => {
      elsewhere = listener;
      return () => {};
    },
  };
  const quality = new PreviewQuality(settings, meter);
  return { quality, read, settings, fromElsewhere: (value: unknown) => elsewhere(value) };
}

describe("the quality people chose", () => {
  it("is automatic until somebody chooses", async () => {
    const { quality, read } = setup();
    await quality.load();
    expect(quality.getSnapshot()).toMatchObject({ choice: "auto", scale: 1 });
    for (const reading of [undefined, ...times(AUTO_RULES.start, smooth), slow, slow])
      read(reading);
    expect(quality.getSnapshot().scale).toBe(0.5);
  });

  it("goes by the room on the screen, and by what held frames back", () => {
    const { quality, read } = setup();
    const second = (kind: "decode" | "draw") => ({
      from: 0,
      to: 1,
      judged: 1,
      due: 30,
      asked: 30,
      drawn: 8,
      slow: [{ kind, ms: 500 }],
      scenes: [],
    });
    const full = { width: 1920, height: 1080 };
    quality.noteSize({ shown: full, full, room: 0.4 });
    read(undefined);
    quality.notePlayed(second("decode"));
    for (const reading of times(10, slow)) read(reading);
    expect(quality.getSnapshot().scale).toBe(1);
    quality.notePlayed(second("draw"));
    for (const reading of times(2, slow)) read(reading);
    expect(quality.getSnapshot().scale).toBe(0.25);
    // Without a graphics card, drawing with fewer pixels leaves more time for decoding.
    const other = setup();
    other.read(undefined);
    other.quality.notePlayed({ ...second("decode"), drawsLate: true });
    for (const reading of times(AUTO_RULES.start + 2, slow)) other.read(reading);
    expect(other.quality.getSnapshot().scale).toBe(0.5);
  });

  it("only offers a choice that would draw clearly less", () => {
    const smallerAt = (scale: QualityScale, room?: number) => {
      const full = { width: 1920, height: 1080 };
      return smallerChoice({ scale, size: { shown: full, full, ...(room && { room }) } });
    };
    expect([smallerAt(1), smallerAt(0.5), smallerAt(0.25)]).toEqual(["half", "quarter", undefined]);
    expect([smallerAt(1, 0.6), smallerAt(1, 0.4), smallerAt(1, 0.26)]).toEqual([
      "half",
      "quarter",
      undefined,
    ]);
  });

  it("stays where it was put, whatever the frame rate", async () => {
    const { quality, read, settings } = setup();
    await quality.load();
    quality.choose("quarter");
    expect(quality.getSnapshot()).toMatchObject({ choice: "quarter", scale: 0.25 });
    expect(settings.values.get("previewQuality")).toEqual({ version: 1, choice: "quarter" });
    for (const reading of times(20, smooth)) read(reading);
    expect(quality.getSnapshot().scale).toBe(0.25);
    quality.choose("full");
    for (const reading of times(20, slow)) read(reading);
    expect(quality.getSnapshot().scale).toBe(1);
  });

  it("comes back the way it was saved, and follows other windows", async () => {
    const { quality, fromElsewhere } = setup({ version: 1, choice: "half" });
    await quality.load();
    expect(quality.getSnapshot()).toMatchObject({ choice: "half", scale: 0.5 });
    fromElsewhere({ version: 1, choice: "full" });
    expect(quality.getSnapshot().scale).toBe(1);
    fromElsewhere({ version: 1, choice: "sharpest" });
    expect(quality.getSnapshot().scale).toBe(1);
  });

  it("ignores what it cannot read", async () => {
    const { quality } = setup({ version: 9, choice: "quarter" });
    await quality.load();
    expect(quality.getSnapshot()).toMatchObject({ choice: "auto", scale: 1 });
  });

  it("says what the preview draws, and nothing once it is gone", () => {
    const { quality } = setup();
    const heard = vi.fn();
    quality.subscribe(heard);
    const size = { shown: { width: 960, height: 540 }, full: { width: 1920, height: 1080 } };
    quality.noteSize(size);
    quality.noteSize({ shown: { width: 960, height: 540 }, full: { width: 1920, height: 1080 } });
    expect(heard).toHaveBeenCalledTimes(1);
    quality.noteSize(undefined);
    expect(quality.getSnapshot().size).toBeUndefined();
  });
});

describe("what a choice comes to while it plays", () => {
  const full = { width: 1080, height: 1920 };
  const sizesAt = (screen?: { width: number; height: number }) =>
    QUALITY_SCALES.map((scale) => {
      const { width, height } = playedSize({ shown: full, full, ...(screen && { screen }) }, scale);
      return `${width}×${height}`;
    });

  it("is the room on the screen where that is less, so that people see what makes no difference", () => {
    expect(sizesAt({ width: 306, height: 544 })).toEqual(["306×544", "306×544", "270×480"]);
    expect(sizesAt({ width: 2160, height: 3840 })).toEqual(["1080×1920", "540×960", "270×480"]);
  });

  it("is the share of the export where nobody knows the room", () => {
    expect(sizesAt()).toEqual(["1080×1920", "540×960", "270×480"]);
  });
});
