import { ProjectStore, type CommandCall } from "@animaquill/core";
import { StillFailed } from "@animaquill/render";
import { createProject } from "@animaquill/schema";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CurrentPictures,
  picturesPlan,
  type CurrentPicturesOptions,
  type WhereNow,
} from "./current-pictures.ts";

/** Red and green one after the other, blue after a gap, and a small white one on top of green. */
function project() {
  const store = ProjectStore.create(createProject({ name: "小图" }));
  const [timeline] = Object.keys(store.getState().timelines) as [string];
  const run = (type: string, params: object) => {
    const result = store.execute({ type, params: { timeline, ...params } } as CommandCall);
    if (!result.ok) throw new Error(JSON.stringify(result.error));
  };
  const [bottom] = Object.entries(store.getState().timelines[timeline]!.tracks)
    .filter(([, { kind }]) => kind === "video")
    .map(([id]) => id) as [string];
  run("track.add", { id: "top", kind: "video", name: "上面" });
  const add = (id: string, track: string, start: string, duration: string, color: string) =>
    run("clip.add", { id, track, start, duration, source: { kind: "color", color } });
  add("red", bottom, "0", "3", "#ff0000");
  add("green", bottom, "3", "3", "#00ff00");
  add("blue", bottom, "8", "2", "#0000ff");
  add("white", "top", "4", "1", "#ffffff");
  run("effect.add", { clip: "red", type: "blur" });
  run("property.edit", {
    edits: [{ owner: { clip: "red" }, path: "opacity", op: "set", value: 0.2 }],
  });
  const at = (seconds: number, ...selection: string[]): WhereNow => ({
    state: store.getState(),
    timeline,
    selection: new Set(selection),
    seconds,
  });
  return { store, at };
}

const clips = (where: WhereNow) => picturesPlan(where)?.plan.layers.map(({ id }) => id);

describe("which clips the small pictures are of", () => {
  it("is the one selected and the one after it, or the one in front at the playhead", () => {
    const { at } = project();
    expect(clips(at(1))).toEqual(["red", "green"]);
    expect(clips(at(4.5))).toEqual(["white"]);
    expect(clips(at(4.5, "red"))).toEqual(["red", "green"]);
    // The last of two that follow each other goes with the one before.
    expect(clips(at(4.5, "green"))).toEqual(["red", "green"]);
    expect(clips(at(7, "blue"))).toEqual(["blue"]);
  });

  it("shows them at the playhead or in their middle, without what is on them", () => {
    const { at } = project();
    const plan = picturesPlan(at(1));
    expect(plan).toMatchObject({ from: 1, to: 4.5 });
    const [red] = plan!.plan.layers;
    expect(red?.effects).toBeUndefined();
    expect(red?.channels["opacity"]).toBeUndefined();
    expect(red?.fit).toBe("cover");
    expect(plan?.clip).toBe("from");
    // The last of two that follow each other is the one after the cut, and the one people are at.
    const last = picturesPlan(at(4.5, "green"));
    expect(last).toMatchObject({ clip: "to", from: 1.5, to: 4.5 });
    expect(last?.key).not.toBe(plan?.key);
    // Moving on within a clip is no reason to draw it again.
    expect(picturesPlan(at(2))?.key).toBe(plan?.key);
    expect(picturesPlan(at(4))?.key).not.toBe(plan?.key);
  });
});

describe("drawing them", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("gives the clip people are at, also the last of a row, and none once there is no clip", async () => {
    vi.useFakeTimers();
    const context = { drawImage: vi.fn() };
    vi.stubGlobal(
      "OffscreenCanvas",
      class {
        getContext() {
          return context;
        }
      },
    );
    vi.stubGlobal("createImageBitmap", async () => ({ width: 160, height: 90, close: () => {} }));
    const { at } = project();
    let where = at(4.5, "green");
    let changed = () => {};
    const pictures = new CurrentPictures({
      subscribe: (listener) => {
        changed = listener;
        return () => {};
      },
      now: () => where,
      views: async (_state, _plan, seconds) => seconds.map(() => new Blob()),
    });
    pictures.watch({ isConnected: true } as Element);
    await vi.advanceTimersByTimeAsync(1000);
    const last = pictures.getSnapshot();
    expect(last.clip).toBeDefined();
    expect(last.clip).toBe(last.to);
    expect(last.from).not.toBe(last.to);
    where = at(1, "red");
    changed();
    await vi.advanceTimersByTimeAsync(1000);
    const first = pictures.getSnapshot();
    expect(first.clip).toBeDefined();
    expect(first.clip).toBe(first.from);
    // Another project, with nothing on it yet.
    const empty = ProjectStore.create(createProject({ name: "空" })).getState();
    where = {
      state: empty,
      timeline: Object.keys(empty.timelines)[0]!,
      selection: new Set(),
      seconds: 0,
    };
    changed();
    await vi.advanceTimersByTimeAsync(1000);
    expect(pictures.getSnapshot()).toEqual({});
  });

  it("tries again where the graphics card went away, a few times and not for ever", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal(
      "OffscreenCanvas",
      class {
        getContext = () => ({ drawImage: () => {} });
      },
    );
    vi.stubGlobal("createImageBitmap", async () => ({ width: 160, height: 90, close: () => {} }));
    const { at } = project();
    let where = at(1, "red");
    let losses = 1;
    const views = vi.fn(async (_state: unknown, _plan: unknown, seconds: readonly number[]) => {
      losses -= 1;
      if (losses >= 0) throw new StillFailed({ reason: "graphics-lost" });
      return seconds.map(() => new Blob());
    });
    let changed = () => {};
    const pictures = new CurrentPictures({
      subscribe: (listener) => {
        changed = listener;
        return () => {};
      },
      now: () => where,
      views,
    });
    const element = { isConnected: true } as Element;
    const stop = pictures.watch(element);
    const pass = async (ms: number) => {
      await vi.advanceTimersByTimeAsync(ms);
      return views.mock.calls.length;
    };
    expect(await pass(400)).toBe(1);
    changed();
    expect(await pass(4900)).toBe(1);
    expect(await pass(100)).toBe(2);
    expect(pictures.getSnapshot().clip).toBeDefined();
    // One that takes the card down each time, or a browser that holds WebGL back for two minutes.
    losses = Number.POSITIVE_INFINITY;
    where = at(4.5, "green");
    changed();
    expect(await pass(400)).toBe(3);
    expect(await pass(5000)).toBe(4);
    expect(await pass(120_000)).toBe(4);
    // Another clip does not wait for that.
    where = at(9, "blue");
    changed();
    expect(await pass(400)).toBe(5);
    expect(await pass(5000)).toBe(6);
    // Nothing is left to run once no tab shows them, and coming back goes on with the same wait.
    stop();
    expect(vi.getTimerCount()).toBe(0);
    expect(await pass(60_000)).toBe(6);
    pictures.watch(element);
    expect(await pass(69_900)).toBe(6);
    expect(await pass(100)).toBe(7);
    expect(await pass(600_000)).toBe(7);
    expect(pictures.getSnapshot()).toEqual({});
  });

  it("waits just as long where the tab went and came back while it was drawing", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { at } = project();
    const from = Date.now();
    const tries: number[] = [];
    const pictures = new CurrentPictures({
      subscribe: () => () => {},
      now: () => at(1, "red"),
      views: async () => {
        tries.push(Date.now() - from);
        await new Promise((drawn) => setTimeout(drawn, 2000));
        throw new StillFailed({ reason: "graphics-lost" });
      },
    });
    const element = { isConnected: true } as Element;
    const stop = pictures.watch(element);
    await vi.advanceTimersByTimeAsync(8000);
    expect(tries).toEqual([400, 7400]);
    stop();
    pictures.watch(element);
    await vi.advanceTimersByTimeAsync(600_000);
    // The second one ended at 9400, and the last one comes 130 seconds after that.
    expect(tries).toEqual([400, 7400, 139_400]);
  });

  it("shows the samples and not those of something else for as long as it has to wait", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "OffscreenCanvas",
      class {
        getContext() {
          return { drawImage: () => {} };
        }
      },
    );
    vi.stubGlobal("createImageBitmap", async () => ({ width: 160, height: 90, close: () => {} }));
    const { at } = project();
    let where = at(1, "red");
    let changed = () => {};
    const views = vi.fn<CurrentPicturesOptions["views"]>(async (_state, _plan, seconds) =>
      seconds.map(() => new Blob()),
    );
    const pictures = new CurrentPictures({
      subscribe: (listener) => {
        changed = listener;
        return () => {};
      },
      now: () => where,
      views,
    });
    const goTo = async (next: WhereNow) => {
      where = next;
      changed();
      await vi.advanceTimersByTimeAsync(1000);
    };
    pictures.watch({ isConnected: true } as Element);
    await vi.advanceTimersByTimeAsync(1000);
    const red = pictures.getSnapshot();
    expect(red.clip).toBeDefined();
    // The preview starts over, and people are where they were.
    await goTo({ ...at(1, "red"), waits: true });
    expect(pictures.getSnapshot()).toBe(red);
    await goTo({ ...at(7, "blue"), waits: true });
    expect(pictures.getSnapshot()).toEqual({});
    expect(views).toHaveBeenCalledOnce();
    await goTo(at(7, "blue"));
    expect(pictures.getSnapshot().clip).toBeDefined();
    expect(views).toHaveBeenCalledTimes(2);
  });

  it("waits for a moment, draws a clip once, and nothing while no tab shows them", async () => {
    vi.useFakeTimers();
    const { at } = project();
    let where: WhereNow | undefined = at(1);
    const views = vi.fn(async () => [undefined, undefined]);
    let changed = () => {};
    const pictures = new CurrentPictures({
      subscribe: (listener) => {
        changed = listener;
        return () => {};
      },
      now: () => where,
      views,
    });
    const element = { isConnected: true } as Element;
    const stop = pictures.watch(element);
    changed();
    changed();
    expect(views).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(views).toHaveBeenCalledTimes(1);
    where = at(2);
    changed();
    await vi.advanceTimersByTimeAsync(1000);
    expect(views).toHaveBeenCalledTimes(1);
    where = undefined;
    changed();
    await vi.advanceTimersByTimeAsync(1000);
    expect(views).toHaveBeenCalledTimes(1);
    where = at(9);
    changed();
    await vi.advanceTimersByTimeAsync(1000);
    expect(views).toHaveBeenCalledTimes(2);
    where = at(1);
    changed();
    stop();
    await vi.advanceTimersByTimeAsync(1000);
    expect(views).toHaveBeenCalledTimes(2);
  });
});
