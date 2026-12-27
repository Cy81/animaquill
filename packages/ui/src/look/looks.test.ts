import { ProjectStore } from "@animaquill/core";
import { memoryChatImages } from "@animaquill/host";
import { StillFailed, type FullPicture, type LookedCell, type LookSpec } from "@animaquill/render";
import { createProject, writeProject } from "@animaquill/schema";
import type { LookRequest, RanObject } from "@animaquill/tools";
import { afterEach, describe, expect, it, vi } from "vitest";
import { losingOnce } from "../export/compositor-support.ts";
import { FrameLooks, lookPlan, type FrameLooksOptions } from "./looks.ts";

/**
 * Looking at frames for AI: it gives way to people playing and exporting, waits for the page to
 * show, renders each moment once at the size asked for, and says which moment failed.
 */

function openStore(): ProjectStore {
  const { store } = ProjectStore.open(writeProject(createProject({ name: "看" })));
  if (!store) throw new Error("no project");
  return store;
}

const request = (
  state = openStore().getState(),
  extra: Partial<LookRequest> = {},
): LookRequest => ({
  state,
  timeline: "main",
  format: undefined,
  kind: "frames",
  shots: [{ seconds: 1, label: "1", marks: [] }],
  size: undefined,
  texts: true,
  ...extra,
});

function setUp(extra: Partial<FrameLooksOptions> = {}) {
  let busy: "playing" | "exporting" | undefined;
  let hidden = false;
  const listeners = new Set<() => void>();
  const asked: LookSpec[] = [];
  const disposed = vi.fn();
  const look = vi.fn(async (spec: LookSpec) => {
    asked.push(spec);
    return {
      image: new Blob(["jpeg"], { type: "image/jpeg" }),
      width: 1024,
      height: 576,
      ...(spec.lossless && { lossless: new Blob(["png"], { type: "image/png" }) }),
      ...(spec.base && { diff: { image: new Blob(["d"], { type: "image/jpeg" }), ratio: 0.1 } }),
      cells: spec.cells.map((): LookedCell => ({ texts: [] })),
    };
  });
  const notify = vi.fn();
  const looks = new FrameLooks({
    compositor: () => ({ look, dispose: disposed }),
    images: memoryChatImages(),
    busy: () => busy,
    waitsForPlayback: () => true,
    size: () => "medium",
    hidden: () => hidden,
    watch: (changed) => {
      listeners.add(changed);
      return () => listeners.delete(changed);
    },
    notify,
    ...extra,
  });
  const change = (to: { busy?: typeof busy; hidden?: boolean }) => {
    if ("busy" in to) busy = to.busy;
    if (to.hidden !== undefined) hidden = to.hidden;
    for (const listener of listeners) listener();
  };
  return { looks, look, asked, disposed, notify, change };
}

describe("the pictures of a clip for the small ones of the lists", () => {
  const plan = { width: 160, height: 90 } as never;
  const full = { width: 1920, height: 1080, camera: {} };

  it("are there or not, but one that the graphics card took along is not just missing", async () => {
    const { looks, look, disposed } = setUp();
    const state = openStore().getState();
    look.mockRejectedValueOnce(new StillFailed({ reason: "failed", message: "broken" }));
    expect(await looks.views(state, plan, [1, 2], full)).toEqual([undefined, expect.any(Blob)]);
    look.mockRejectedValueOnce(new StillFailed({ reason: "graphics-lost" }));
    await expect(looks.views(state, plan, [1, 2], full)).rejects.toMatchObject({
      failure: { reason: "graphics-lost" },
    });
    expect(disposed).toHaveBeenCalledTimes(2);
    // What comes next is not held up.
    expect(await looks.views(state, plan, [1], full)).toEqual([expect.any(Blob)]);
  });
});

describe("frames for AI", () => {
  it("are as large as the setting says, and a part of the picture fills one", () => {
    const base = { width: 1920, height: 1080, stage: { width: 1920, height: 1080 } } as never;
    expect(lookPlan(base, 1024)).toMatchObject({ width: 1024, height: 576 });
    const part = lookPlan(base, 1024, { x: -960, y: 0, width: 960, height: 540 });
    expect(part).toMatchObject({ width: 1024, height: 576 });
    expect(part.camera).toEqual({
      "camera.x": { kind: "still", value: -480 },
      "camera.y": { kind: "still", value: 270 },
      "camera.zoom": { kind: "still", value: 2 },
    });
    // A cell of an overview is as wide as asked for, also upright: the letters on it stay readable.
    expect(lookPlan(base, 384, undefined, true)).toMatchObject({ width: 384, height: 216 });
    const upright = { width: 1080, height: 1920, stage: { width: 1080, height: 1920 } } as never;
    expect(lookPlan(upright, 384, undefined, true)).toMatchObject({ width: 384 });
  });

  it("wait while people play or export, and go on once they stop", async () => {
    const { looks, look, change } = setUp();
    change({ busy: "playing" });
    const answer = looks.look(request(), true);
    await vi.waitFor(() => expect(looks.getSnapshot()).toEqual({ kind: "playing" }));
    expect(look).not.toHaveBeenCalled();
    change({ busy: "exporting" });
    await vi.waitFor(() => expect(looks.getSnapshot()).toEqual({ kind: "exporting" }));
    change({ busy: undefined });
    const done = await answer;
    expect(done).toMatchObject({ ok: true, sees: true, width: 1024, height: 576 });
    expect(look).toHaveBeenCalledTimes(1);
    expect(looks.getSnapshot()).toEqual({ kind: "idle" });
  });

  it("do not wait for playing where the settings say so, and still give way to an export", async () => {
    const { looks, look, change } = setUp({ waitsForPlayback: () => false });
    change({ busy: "playing" });
    await looks.look(request(), true);
    expect(look).toHaveBeenCalledTimes(1);
    change({ busy: "exporting" });
    const answer = looks.look(request(), true);
    await vi.waitFor(() => expect(looks.getSnapshot()).toEqual({ kind: "exporting" }));
    change({ busy: undefined });
    await answer;
    expect(look).toHaveBeenCalledTimes(2);
  });

  it("wait for the page to show, and tell people once", async () => {
    const { looks, look, change, notify } = setUp();
    change({ hidden: true });
    const answer = looks.look(
      request(undefined, {
        shots: [
          { seconds: 1, label: "1", marks: [] },
          { seconds: 2, label: "2", marks: [] },
        ],
      }),
      true,
    );
    await vi.waitFor(() => expect(looks.getSnapshot()).toEqual({ kind: "hidden" }));
    expect(notify).toHaveBeenCalledTimes(1);
    change({ hidden: false });
    await answer;
    expect(look).toHaveBeenCalledTimes(2);
  });

  it("stop with the task while they wait", async () => {
    const { looks, change } = setUp();
    change({ busy: "playing" });
    const controller = new AbortController();
    const answer = looks.look(request(), true, controller.signal);
    await vi.waitFor(() => expect(looks.getSnapshot()).toEqual({ kind: "playing" }));
    controller.abort();
    expect(await answer).toEqual({ ok: false, shot: 0, failure: { reason: "stopped" } });
  });

  it("render the frame before and compare with it, and keep nothing for a model that does not see", async () => {
    const { looks, asked } = setUp();
    const state = openStore().getState();
    const answer = await looks.look(request(state, { before: state }), false);
    expect(asked.map(({ lossless, base }) => [lossless === true, base !== undefined])).toEqual([
      [true, false],
      [false, true],
    ]);
    expect(answer).toMatchObject({ ok: true, sees: false, shots: [{ changed: { ratio: 0.1 } }] });
    expect(answer.ok && answer.shots[0]?.picture).toBeUndefined();
  });

  it("are of the picture as it would be exported, however small or close they are", async () => {
    const drawn: { width: number; camera: object; full: FullPicture }[] = [];
    const { looks, look } = setUp({
      compositor: (_, { width, camera }, full) => {
        drawn.push({ width, camera, full });
        return { look, dispose: () => {} };
      },
    });
    const state = openStore().getState();
    const region = { x: 0, y: 0, width: 480, height: 270 };
    await looks.look(request(state, { size: "small", region, before: state }), true);
    await looks.pictures({ before: state, after: state, timeline: "main", seconds: 0, side: 320 });
    expect(drawn).toHaveLength(4);
    for (const { width, full } of drawn) {
      expect(width).toBeLessThan(1920);
      expect(full).toEqual({ width: 1920, height: 1080, camera: {} });
    }
    expect(drawn[0]?.camera).toHaveProperty("camera.zoom");
  });

  it("share the moments of an overview out over pictures, and say which one failed", async () => {
    const shots = [0, 1, 2, 3, 4].map((seconds) => ({ seconds, label: `${seconds}`, marks: [] }));
    const sheet = { cell: 384, columns: 2, perPicture: 4 };
    const { looks, asked } = setUp();
    const answer = await looks.look(request(undefined, { kind: "sheet", shots, sheet }), true);
    expect(asked.map(({ cells, columns }) => [cells.length, columns])).toEqual([
      [4, 2],
      [1, 2],
    ]);
    expect(answer.ok && [answer.shots.length, answer.moments.length]).toEqual([2, 5]);
  });

  it("give the picture when the graphics card goes away once while it is made", async () => {
    const image = new Blob(["x"]);
    const { open, pages } = losingOnce((question) => ({
      type: "look",
      request: question.request,
      image,
      width: 10,
      height: 10,
      cells: [{ texts: [] }],
    }));
    const { looks } = setUp({ compositor: () => open() });
    const answer = await looks.look(
      request(undefined, { shots: [{ seconds: 1, label: "1", marks: [] }] }),
      true,
    );
    expect(answer.ok).toBe(true);
    expect(pages).toHaveLength(2);
  });

  it("say which moment has no picture, and why", async () => {
    const { looks } = setUp({
      compositor: () => ({
        look: async (spec) => {
          if (spec.cells[0]?.seconds === 2)
            throw new StillFailed({ reason: "missing-file", layer: "clip_a", file: "f" });
          return { image: new Blob(["x"]), width: 10, height: 10, cells: [] };
        },
        dispose: () => {},
      }),
    });
    const answer = await looks.look(
      request(undefined, {
        shots: [
          { seconds: 1, label: "1", marks: [] },
          { seconds: 2, label: "2", marks: [] },
        ],
      }),
      true,
    );
    expect(answer).toEqual({
      ok: false,
      shot: 1,
      failure: { reason: "missing-file", layer: "clip_a", file: "f" },
      problems: [],
    });
  });
});

describe("pictures before and after a change, for people", () => {
  it("render the moment of each state at the size asked for, keep nothing, and never wait", async () => {
    const images = memoryChatImages();
    const save = vi.spyOn(images, "save");
    const { looks, asked, disposed, change } = setUp({ images });
    change({ busy: "playing", hidden: true });
    const state = openStore().getState();
    const answer = await looks.pictures({
      before: state,
      after: state,
      timeline: "main",
      seconds: 2,
      side: 320,
    });
    expect(answer).toMatchObject({
      before: { ok: true, width: 1024, height: 576 },
      after: { ok: true, width: 1024, height: 576 },
    });
    expect(asked).toHaveLength(2);
    expect(asked.every((spec) => spec.cells[0]?.seconds === 2 && !spec.base)).toBe(true);
    expect(save).not.toHaveBeenCalled();
    expect(disposed).toHaveBeenCalledTimes(2);
    expect(looks.getSnapshot()).toEqual({ kind: "idle" });
  });

  it("say for each side whether it failed, and why", async () => {
    let calls = 0;
    const { looks } = setUp({
      compositor: () => ({
        look: async () => {
          calls += 1;
          if (calls === 1) throw new StillFailed({ reason: "missing-file", layer: "c", file: "h" });
          return { image: new Blob(["jpeg"]), width: 320, height: 180, cells: [] };
        },
        dispose: () => {},
      }),
    });
    const state = openStore().getState();
    const answer = await looks.pictures({
      before: state,
      after: state,
      timeline: "main",
      seconds: 1,
      side: 320,
    });
    expect(answer.before).toEqual({
      ok: false,
      failure: { reason: "missing-file", layer: "c", file: "h" },
    });
    expect(answer.after).toMatchObject({ ok: true, width: 320 });
    expect(
      await looks.pictures({
        before: state,
        after: state,
        timeline: "nope",
        seconds: 1,
        side: 320,
      }),
    ).toMatchObject({ before: { ok: false, failure: { reason: "failed" } } });
  });
});

describe("running code for a check", () => {
  /** A project with clips that show scenes, of which those `changed` have other code. */
  function withScenes(ids: readonly string[] = ["a", "b"], changed = "") {
    const store = openStore();
    const add = (id: string, start: string) => [
      {
        type: "scene.add",
        params: {
          id,
          manifest: { name: id, entry: "index.html", runtime: 1 },
          files: { "index.html": changed.includes(id) ? "<p>y</p>" : "<p>x</p>" },
        },
      },
      {
        type: "clip.add",
        params: {
          timeline: "main",
          track: Object.keys(store.getState().timelines.main?.tracks ?? {})[0],
          id: `clip_${id}`,
          start,
          duration: "1",
          source: { kind: "scene", scene: id },
        },
      },
    ];
    const done = store.executeBatch(ids.flatMap((id, index) => add(id, `${index}`)) as never);
    if (!done.ok) throw new Error(JSON.stringify(done.error));
    return store.getState();
  }
  const run = (id: string, start: number) => ({
    scene: id,
    timeline: "main",
    clip: `clip_${id}`,
    moments: [start, start + 0.5],
  });

  it("runs each scene by itself, and says which ran to the end", async () => {
    const checked = vi.fn();
    const { looks, asked, disposed } = setUp({ checked });
    const state = withScenes();
    const ran = await looks.run({
      state,
      scenes: [run("a", 0), run("b", 1)],
      sounds: [],
      within: 5,
      check: {},
    });
    expect(ran.map(({ id, ran: did }) => [id, did])).toEqual([
      ["a", true],
      ["b", true],
    ]);
    expect(asked).toHaveLength(2);
    expect(checked.mock.calls.map(([scene]) => scene).toSorted()).toEqual(["a", "b"]);
    expect(disposed).toHaveBeenCalled();
    expect(looks.getSnapshot()).toEqual({ kind: "idle" });
  });

  it("runs one again that did not say what text it shows", async () => {
    const checked = vi.fn();
    const { looks, look } = setUp({ checked });
    const picture = { image: new Blob(["jpeg"]), width: 1024, height: 576 };
    look.mockResolvedValueOnce({
      ...picture,
      cells: [{ texts: [] }, { texts: [], unsettled: true }],
    });
    const check = {
      state: withScenes(["a"]),
      scenes: [run("a", 0)],
      sounds: [],
      within: 5,
      check: {},
    };
    expect(await looks.run(check)).toMatchObject([
      { ran: true, moments: [{}, { unsettled: true }] },
    ]);
    expect(checked).not.toHaveBeenCalled();
    await looks.run(check);
    expect(checked).toHaveBeenCalledTimes(1);
  });

  it("does not wait for people for longer than it has, and does not call that a pass", async () => {
    const checked = vi.fn();
    const { looks, look, change } = setUp({ checked });
    change({ busy: "exporting" });
    const ran = await looks.run({
      state: withScenes(),
      scenes: [run("a", 0)],
      sounds: [],
      within: 0.05,
      check: {},
    });
    expect(ran).toEqual([
      expect.objectContaining({
        id: "a",
        ran: false,
        why: { reason: "time", busy: "exporting", startsNext: true },
      }),
    ]);
    expect(look).not.toHaveBeenCalled();
    expect(checked).not.toHaveBeenCalled();
  });

  it("says why a scene did not run, and why a sound was not made", async () => {
    const { looks } = setUp({
      makeSound: async () => "time",
      compositor: () => ({
        look: async () => {
          throw new StillFailed({
            reason: "scene",
            layer: "clip_a",
            status: { state: "stopped" },
          } as never);
        },
        dispose: () => {},
      }),
    });
    const ran = await looks.run({
      state: withScenes(),
      scenes: [run("a", 0)],
      sounds: ["ding"],
      within: 5,
      check: {},
    });
    expect(ran).toMatchObject([
      { ran: false, why: { reason: "failed", failure: { reason: "scene", state: "stopped" } } },
      { kind: "sound", ran: false, why: { reason: "sound-failed", message: "time" } },
    ]);
  });

  it("does not say of a sound that the next check starts with it", async () => {
    const { looks } = setUp({
      makeSound: (_state, _sound, over) =>
        new Promise((_, failed) =>
          over.addEventListener("abort", () => failed(new Error("too late"))),
        ),
    });
    const [ding] = await looks.run({
      state: withScenes(),
      scenes: [],
      sounds: ["ding"],
      within: 0.05,
      check: {},
    });
    expect(ding).toMatchObject({ id: "ding", ran: false });
    expect(ding && !ding.ran && ding.why).toEqual({ reason: "time" });
  });

  it("runs what stopped next to others once more by itself, and blames only the one that hangs", async () => {
    const heard = vi.fn();
    const checked = vi.fn();
    let running = 0;
    let most = 0;
    const alone: string[] = [];
    const stopped = vi.fn();
    const { looks } = setUp({
      heard,
      checked,
      stopped,
      compositor: (_, plan, _full, ears) => ({
        look: async (spec) => {
          const id = plan.layers[0]?.id as string;
          running += 1;
          most = Math.max(most, running);
          await new Promise((done) => setTimeout(done, 5));
          const isCrowded = running > 1 || most > 1;
          running -= 1;
          if (running === 0) most = 0;
          if (!isCrowded) alone.push(id);
          if (isCrowded || id === "clip_b") {
            const status = { state: "stopped", reason: "silent", target: 45 } as const;
            const { source } = plan.layers[0] ?? {};
            ears?.status(id, status, source?.kind === "scene" ? source : undefined);
            throw new StillFailed({ reason: "scene", layer: id, status } as never);
          }
          return {
            image: new Blob(["jpeg"]),
            width: 1,
            height: 1,
            cells: spec.cells.map(() => ({ texts: [] })),
          };
        },
        dispose: () => {},
      }),
    });
    const ask = () =>
      looks.run({
        state: withScenes(),
        scenes: [run("a", 0), run("b", 1)],
        sounds: [],
        within: 5,
        check: {},
      });
    const [a, b] = await ask();
    expect(alone).toEqual(["clip_a", "clip_b"]);
    expect(a).toMatchObject({ id: "a", ran: true });
    expect(b).toMatchObject({ id: "b", ran: false, why: { failure: { why: "silent" } } });
    // Which scene, which file, and why.
    expect(b?.problems).toMatchObject([
      {
        problem: {
          code: "scene-stopped",
          params: { reason: "silent" },
          subject: { kind: "scene", id: "b" },
          file: "scenes/b/index.html",
        },
      },
    ]);
    expect(checked.mock.calls.map(([scene]) => scene)).toEqual(["a"]);
    // The list of problems hears of the one that is to blame, and only that.
    expect(heard.mock.calls.map(([scene]) => scene)).toEqual(["b"]);
    expect(stopped.mock.calls.map(([source]) => source.scene)).toEqual(["b"]);
  });

  it("says of a scene that stopped before in this page how it did, and that it did is no news", async () => {
    const stopped = vi.fn();
    const status = { state: "stopped", reason: "flood" } as const;
    const { looks } = setUp({
      stopped,
      compositor: (_, plan, _full, ears) => ({
        look: async () => {
          const id = plan.layers[0]?.id as string;
          ears?.status(id, status);
          throw new StillFailed({ reason: "scene", layer: id, status } as never);
        },
        dispose: () => {},
      }),
    });
    const [a] = await looks.run({
      state: withScenes(),
      scenes: [run("a", 0)],
      sounds: [],
      within: 5,
      check: {},
    });
    expect(a?.problems).toMatchObject([{ problem: { params: { reason: "flood" } } }]);
    expect(stopped).not.toHaveBeenCalled();
  });

  /**
   * Checks whose time is over when the test says so, of scenes that are done at once, that go on
   * until they are taken away (`waits`), that do so too but stop whatever runs next to them, and
   * themselves with it, after `hangSeconds` (`hangs`), or of which the page knows that they stopped
   * before (`known`).
   */
  function checking(how: Record<string, "waits" | "hangs" | "known">, hangSeconds = 0) {
    const heard = vi.fn();
    const ids = ["a", "b", "c", "d", "e"];
    const state = withScenes(ids);
    /** What runs now, by scene, with what stops it. */
    const running = new Map<string, () => void>();
    const started: string[] = [];
    let now = 0;
    let time = new AbortController();
    vi.spyOn(performance, "now").mockImplementation(() => now);
    vi.spyOn(AbortSignal, "timeout").mockImplementation(() => time.signal);
    const parts = setUp({
      heard,
      compositor: (_, plan, _full, ears) => {
        const layer = plan.layers[0];
        const source = layer?.source;
        if (!layer || source?.kind !== "scene") throw new Error("no scene");
        const id = source.scene;
        let takeAway = () => {};
        return {
          look: (spec) =>
            new Promise((done, failed) => {
              const stop = (ran: boolean) => {
                const status = { state: "stopped", reason: "silent" } as const;
                running.delete(id);
                ears?.status(layer.id, status, ran ? source : undefined);
                failed(new StillFailed({ reason: "scene", layer: layer.id, status } as never));
              };
              takeAway = () => {
                running.delete(id);
                failed(new DOMException("Export stopped", "AbortError"));
              };
              if (how[id] === "known") {
                stop(false);
                return;
              }
              started.push(id);
              running.set(id, () => stop(true));
              if (how[id] === "waits") return;
              // Once all that run together have started.
              setTimeout(() => {
                if (!running.has(id)) return;
                if (how[id] === "hangs") {
                  if (running.size === 1) return;
                  now += hangSeconds * 1000;
                  for (const stopOne of running.values()) stopOne();
                  return;
                }
                running.delete(id);
                const cells = spec.cells.map(() => ({ texts: [] }));
                done({ image: new Blob(["jpeg"]), width: 1, height: 1, cells });
              });
            }),
          dispose: () => takeAway(),
        };
      },
    });
    const check = (scenes: string, signal?: AbortSignal, project = state) => {
      time = new AbortController();
      started.length = 0;
      const requests = [...scenes].map((id) => run(id, ids.indexOf(id)));
      return parts.looks.run(
        { state: project, scenes: requests, sounds: [], within: 30, check: {} },
        signal,
      );
    };
    return {
      ...parts,
      how,
      heard,
      started,
      check,
      /** Until these run, and nothing else. */
      until: (scenes: string) =>
        vi.waitFor(() => expect([...running.keys()].join("")).toBe(scenes)),
      /** Until so many have started, and before any of them is done or hangs: that takes a timer. */
      untilStarted: async (count: number) => {
        for (let turn = 0; started.length < count && turn < 1000; turn += 1)
          await Promise.resolve();
        expect(started).toHaveLength(count);
      },
      /** So many seconds go by on the clock. */
      pass: (seconds: number) => {
        now += seconds * 1000;
      },
      end: () => time.abort(),
    };
  }
  afterEach(() => vi.restoreAllMocks());

  const time = { reason: "time" } as const;
  const whys = (results: readonly RanObject[]) =>
    results.map((result) => (result.ran ? "ran" : result.why));

  it("starts with what stopped next to others and had no time to run by itself", async () => {
    const { how, started, check, until, end } = checking({ a: "hangs" });
    const answer = check("abc");
    await vi.waitFor(() => expect(started.join("")).toBe("abca"));
    end();
    const stopped = { ...time, crowded: true };
    expect(whys(await answer)).toEqual([
      { ...time, tookAll: true },
      { ...stopped, startsNext: true },
      stopped,
    ]);
    // Those two before anything else, one after the other, and that is all it takes.
    how["b"] = "waits";
    const next = check("abcd");
    await until("b");
    expect(started.join("")).toBe("b");
    end();
    // There was no time for `a` this time, and what is wrong with it is still the same.
    expect(whys(await next)).toEqual([
      { ...time, tookAll: true },
      { ...time, tookAll: true },
      { ...time, startsNext: true },
      time,
    ]);
    const last = check("cda");
    await until("a");
    expect(started.join("")).toBe("cda");
    end();
    expect(whys(await last)).toEqual(["ran", "ran", { ...time, tookAll: true }]);
  });

  it("starts by itself again with what stopped, ran by itself late and was not done", async () => {
    // The hang takes five seconds of the check, so that `a` does not have all of it after that.
    const { started, check, until, end } = checking({ a: "hangs" }, 5);
    const answer = check("ab");
    await vi.waitFor(() => expect(started.join("")).toBe("aba"));
    end();
    // `a` ran twice, the second time cut short, and `b` did not get to that.
    expect(whys(await answer)).toEqual([
      { ...time, crowded: true, cutShort: true, startsNext: true },
      { ...time, crowded: true },
    ]);
    const next = check("cab");
    await until("a");
    expect(started.join("")).toBe("a");
    end();
    await next;
  });

  it("runs what is owed one by one, and answers in the order asked for all the same", async () => {
    const { how, started, check, until, end } = checking({ a: "waits", b: "waits", c: "waits" });
    const answer = check("abcde");
    await until("abc");
    end();
    expect(whys(await answer)).toEqual([{ ...time, startsNext: true }, time, time, time, time]);
    for (const id of "abc") delete how[id];
    const ran = await check("edcba");
    expect(whys(ran)).toEqual(["ran", "ran", "ran", "ran", "ran"]);
    expect(started.join("")).toBe("abcde");
    expect(ran.map(({ id }) => id).join("")).toBe("edcba");
  });

  it("has what had no turn in front of the others that run together", async () => {
    const { looks, change, started, check, end } = checking({});
    change({ busy: "exporting" });
    const answer = check("cd");
    await vi.waitFor(() => expect(looks.getSnapshot()).toEqual({ kind: "exporting" }));
    end();
    const busy = { ...time, busy: "exporting" };
    expect(whys(await answer)).toEqual([{ ...busy, startsNext: true }, busy]);
    change({ busy: undefined });
    await check("abcde");
    expect(started.slice(0, 3).join("")).toBe("cda");
  });

  it("runs by itself what was not done when the time was over, before anything else", async () => {
    const { how, started, check, until, end } = checking({ b: "waits" });
    const answer = check("ab");
    await until("b");
    end();
    expect(whys(await answer)).toEqual(["ran", { ...time, startsNext: true }]);
    const next = check("acb");
    await until("b");
    expect(started.join("")).toBe("b");
    end();
    expect(whys(await next)).toEqual([
      { ...time, startsNext: true },
      time,
      { ...time, tookAll: true },
    ]);
    // It had its check: the others go first, and it comes after them.
    delete how["b"];
    expect(whys(await check("bac"))).toEqual(["ran", "ran", "ran"]);
    expect(started.join("")).toBe("acb");
  });

  it("owes a whole check to what started late in one, also for having waited in line", async () => {
    const { looks, change, check, until, pass, end } = checking({ a: "waits" });
    change({ busy: "exporting" });
    // A look is in front of it, and waits for the export.
    const look = looks.look(request(), true);
    const answer = check("a");
    await vi.waitFor(() => expect(looks.getSnapshot()).toEqual({ kind: "exporting" }));
    pass(3);
    change({ busy: undefined });
    await look;
    await until("a");
    end();
    expect(whys(await answer)).toEqual([{ ...time, startsNext: true }]);
    const next = check("a");
    pass(2.9);
    await until("a");
    end();
    expect(whys(await next)).toEqual([{ ...time, tookAll: true }]);
  });

  it("counts a scene that is the only one asked for as one that ran by itself", async () => {
    const { check, until, end } = checking({ a: "waits" });
    const answer = check("a");
    await until("a");
    end();
    expect(whys(await answer)).toEqual([{ ...time, tookAll: true }]);
  });

  it.each([
    ["the page went to the background", { hidden: true }, { hidden: false }],
    ["an export ran", { busy: "exporting" }, { busy: undefined }],
    ["people played", { busy: "playing" }, { busy: undefined }],
  ] as const)(
    "does not say that it ran the whole check where %s for a while",
    async (_, from, to) => {
      const { change, check, until, pass, end } = checking({ a: "waits" });
      const answer = check("a");
      await until("a");
      pass(1);
      change(from);
      pass(28);
      change(to);
      end();
      expect(whys(await answer)).toEqual([{ ...time, startsNext: true }]);
    },
  );

  it("says that the next check starts with it only of the one that it does start with", async () => {
    const { how, started, check, until, end } = checking({ a: "waits", b: "waits", c: "waits" });
    const said = async (answer: Promise<readonly RanObject[]>) =>
      (await answer)
        .filter((result) => !result.ran && "startsNext" in result.why)
        .map(({ id }) => id)
        .join("");
    const answer = check("abcde");
    await until("abc");
    end();
    expect(await said(answer)).toBe("a");
    const next = check("edcba");
    await until("a");
    expect(started.join("")).toBe("a");
    end();
    expect(await said(next)).toBe("b");
    // Another conversation asks for others in between, and one of those is not done either.
    how["e"] = "waits";
    const other = check("e");
    await until("e");
    end();
    expect(whys(await other)).toEqual([{ ...time, tookAll: true }]);
    const last = check("edcba");
    await until("b");
    expect(started.join("")).toBe("b");
    end();
    await last;
  });

  it("has those that had a whole check take turns, so that none keeps the others away", async () => {
    const { how, started, check, until, end } = checking({ a: "waits", b: "waits" });
    for (const id of ["a", "b"]) {
      const answer = check(id);
      await until(id);
      end();
      expect(whys(await answer)).toEqual([{ ...time, tookAll: true }]);
    }
    const again = check("ab");
    await until("a");
    end();
    expect(whys(await again)).toEqual([
      { ...time, tookAll: true },
      { ...time, tookAll: true },
    ]);
    expect(started.join("")).toBe("a");
    delete how["b"];
    const last = check("ab");
    await until("a");
    expect(started.join("")).toBe("ba");
    end();
    expect(whys(await last)).toEqual([{ ...time, tookAll: true }, "ran"]);
  });

  it("does not start with the same one again and again where people keep it waiting", async () => {
    const { looks, how, change, started, check, until, pass, end } = checking({
      a: "waits",
      b: "waits",
    });
    const first = check("ab");
    await until("ab");
    end();
    expect(whys(await first)).toEqual([{ ...time, startsNext: true }, time]);
    delete how["b"];
    const late = async () => {
      change({ busy: "exporting" });
      const answer = check("ab");
      await vi.waitFor(() => expect(looks.getSnapshot()).toEqual({ kind: "exporting" }));
      pass(4);
      change({ busy: undefined });
      await until("a");
      end();
      return whys(await answer);
    };
    expect(await late()).toEqual([time, { ...time, startsNext: true }]);
    expect(await late()).toEqual([{ ...time, startsNext: true }, "ran"]);
    expect(started.join("")).toBe("ba");
  });

  it("goes on running next to others what only started late", async () => {
    const { how, started, check, until, untilStarted, pass, end } = checking({
      a: "waits",
      b: "waits",
      d: "waits",
      e: "waits",
    });
    const answer = check("abcde");
    // `d` starts once `c` is done, and that takes a while.
    await untilStarted(3);
    pass(4);
    await until("abd");
    end();
    await answer;
    // `a` and `b` had the whole check, `d` had not.
    for (const id of "ab") delete how[id];
    const next = check("abde");
    await until("de");
    expect(started.join("")).toBe("abde");
    end();
    await next;
  });

  it("says of what stopped next to others that it did, also where people export after that", async () => {
    const { looks, change, check, untilStarted, end } = checking({ a: "hangs", b: "waits" });
    const answer = check("ab");
    await untilStarted(2);
    change({ busy: "exporting" });
    await vi.waitFor(() => expect(looks.getSnapshot()).toEqual({ kind: "exporting" }));
    end();
    expect(whys(await answer)).toEqual([
      { ...time, crowded: true, startsNext: true },
      { ...time, crowded: true },
    ]);
  });

  it("runs what just stopped next to others before what had a whole check once", async () => {
    const { started, check, until, untilStarted, end } = checking({ a: "hangs", c: "waits" });
    const alone = check("c");
    await until("c");
    end();
    expect(whys(await alone)).toEqual([{ ...time, tookAll: true }]);
    const answer = check("cab");
    await untilStarted(2);
    await vi.waitFor(() => expect(started).toHaveLength(3));
    expect(started.join("")).toBe("aba");
    end();
    await answer;
  });

  it("starts with what it said it would, also once that has other code", async () => {
    const { looks, change, started, check, end } = checking({});
    change({ busy: "exporting" });
    const answer = check("ab");
    await vi.waitFor(() => expect(looks.getSnapshot()).toEqual({ kind: "exporting" }));
    end();
    const busy = { ...time, busy: "exporting" };
    expect(whys(await answer)).toEqual([{ ...busy, startsNext: true }, busy]);
    change({ busy: undefined });
    await check("cba", undefined, withScenes(["a", "b", "c"], "a"));
    expect(started.join("")).toBe("abc");
  });

  it("does not keep the front of the line for a scene that is gone", async () => {
    const { looks, change, check, end } = checking({});
    change({ busy: "exporting" });
    const waits = () =>
      vi.waitFor(() => expect(looks.getSnapshot()).toEqual({ kind: "exporting" }));
    const busy = { ...time, busy: "exporting", startsNext: true };
    const first = check("a");
    await waits();
    end();
    expect(whys(await first)).toEqual([busy]);
    const next = check("b", undefined, withScenes(["b"]));
    await waits();
    end();
    expect(whys(await next)).toEqual([busy]);
  });

  it("remembers nothing of a check that the task stopped, but what is settled is", async () => {
    const { how, started, check, until, end } = checking({ b: "waits", c: "waits" });
    const first = check("bc");
    await until("bc");
    end();
    await first;
    // `b` is settled in the check that is stopped while `c` runs.
    delete how["b"];
    const controller = new AbortController();
    const answer = check("bcde", controller.signal);
    await until("c");
    controller.abort();
    const stopped = { reason: "stopped" };
    expect(whys(await answer)).toEqual(["ran", stopped, stopped, stopped]);
    delete how["c"];
    await check("abcde");
    // `c` is still owed from before that one. `d` and `e`, which had no turn in it, are not.
    expect(started.join("")).toBe("cabde");
  });

  it("takes what is known to stop for what it is, also next to others", async () => {
    const { heard, started, check } = checking({ a: "known" });
    const [a, b] = await check("ab");
    expect(a).toMatchObject({ ran: false, why: { reason: "failed", failure: { why: "silent" } } });
    expect(b).toMatchObject({ ran: true });
    // It was not started, and it is not tried once more by itself.
    expect(started.join("")).toBe("b");
    expect(heard.mock.calls.filter(([, , problem]) => problem)).toMatchObject([
      ["a", expect.any(String), { code: "scene-stopped" }],
    ]);
  });
});
