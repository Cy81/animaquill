import { isHarm, type SceneStatus } from "@animaquill/render";
import type { SceneProblem } from "@animaquill/scene";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OpeningRecord } from "./opening-record.ts";
import { COMING_UP_AT_MOST_MS, PreviewStatus, type PreviewMessages } from "./status.ts";

function setup() {
  const problem = vi.fn<PreviewMessages["problem"]>();
  const stopped = vi.fn<PreviewMessages["stopped"]>();
  const restarted = vi.fn();
  const status = new PreviewStatus({ problem, stopped, revisions: () => {}, restarted });
  const emitted = vi.fn();
  status.subscribe(emitted);
  return { status, problem, stopped, restarted, emitted };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("origins where something hung", () => {
  it("are remembered, once each", () => {
    const { status } = setup();
    status.noteRetired("https://a.example");
    status.noteRetired("https://b.example");
    status.noteRetired("https://a.example");
    expect(status.retiredOrigins).toEqual(["https://a.example", "https://b.example"]);
  });

  it("are not forgotten by anything that starts a compositor again", () => {
    const { status } = setup();
    status.noteRetired("https://a.example");
    status.hung();
    status.restart();
    status.restart({ runScenes: false });
    status.forgetScenes();
    expect(status.retiredOrigins).toEqual(["https://a.example"]);
  });
});

describe("scenes that hung", () => {
  const scene = { scene: "s", revision: "r1", params: [] };
  const HUNG = { state: "stopped", reason: "silent", phase: "running" } as const;

  it("are remembered as they were, until people retry them and they are fine", () => {
    const { status } = setup();
    status.noteOutcome(scene, HUNG);
    status.restart();
    expect([...status.hungScenes.values()]).toEqual([HUNG]);
    // Such as in a preview that started over, which knows of none of them.
    status.noteOutcome(scene, { state: "ready" });
    expect(status.hungScenes.size).toBe(1);
    status.retryHung(scene);
    status.noteOutcome(scene, { state: "opening" });
    expect(status.hungScenes.size).toBe(1);
    status.noteOutcome(scene, { state: "ready" });
    expect(status.hungScenes.size).toBe(0);
  });

  it("do not run by themselves until then, which everybody hears of", () => {
    const { status, emitted } = setup();
    expect(status.runsByItself(scene)).toBe(true);
    status.noteOutcome(scene, HUNG);
    expect(status.runsByItself(scene)).toBe(false);
    // With other code it may not hang, and where people ask for it nothing holds it back.
    expect(status.runsByItself({ ...scene, revision: "r2" })).toBe(true);
    expect(status.heldBack(scene)).toBeUndefined();
    status.retryHung(scene);
    // Nobody can know yet, and whoever retried it can be gone before it hangs again.
    expect(status.runsByItself(scene)).toBe(false);
    emitted.mockClear();
    status.noteOutcome(scene, { state: "ready" });
    expect(status.runsByItself(scene)).toBe(true);
    status.noteOutcome(scene, { state: "ready" });
    expect(emitted).toHaveBeenCalledOnce();
  });

  it("are remembered again when the retry comes to the same", () => {
    const { status } = setup();
    status.noteOutcome(scene, HUNG);
    status.retryHung(scene);
    status.noteOutcome(scene, HUNG);
    status.noteOutcome(scene, { state: "ready" });
    expect(status.runsByItself(scene)).toBe(false);
  });

  it("have to be some for a retry to change anything", () => {
    const { status, emitted } = setup();
    status.retryHung(scene);
    status.noteOutcome(scene, { state: "ready" });
    expect(emitted).not.toHaveBeenCalled();
    // And that one is over: it is none of what happens later.
    status.noteOutcome(scene, HUNG);
    status.noteOutcome(scene, { state: "ready" });
    expect(status.runsByItself(scene)).toBe(false);
  });

  it("are not those that said they cannot run, or that never got to run any code", () => {
    const { status } = setup();
    status.noteOutcome(scene, { ...HUNG, reason: "failed" });
    status.noteOutcome(scene, { ...HUNG, phase: "hello" });
    status.noteOutcome(scene, { state: "ready" });
    expect(status.hungScenes.size).toBe(0);
  });

  const harm = ["flood", "focus", "oversized", "replay"] as const;
  const phases = ["hello", "open", "load", "running", undefined] as const;

  it.each(harm)("include those taken away for %s, whatever they were doing", (reason) => {
    for (const phase of phases) {
      const { status } = setup();
      const taken = { state: "stopped", reason, ...(phase && { phase }) } as SceneStatus;
      expect(isHarm(taken)).toBe(true);
      status.noteOutcome(scene, taken);
      expect([...status.hungScenes.values()]).toEqual([taken]);
    }
  });

  it.each(["silent", "stuck"] as const)("include %s ones only after hello", (reason) => {
    const { status } = setup();
    const stopped = { state: "stopped", reason } as const;
    expect(isHarm(stopped)).toBe(false);
    status.noteOutcome(scene, { ...stopped, phase: "hello" });
    expect(status.hungScenes.size).toBe(0);
    status.noteOutcome(scene, { ...stopped, phase: "running" });
    expect(status.hungScenes.size).toBe(1);
  });

  it.each(["failed", "no-origin"] as const)("do not include %s ones", (reason) => {
    const { status } = setup();
    status.noteOutcome(scene, { state: "stopped", reason, phase: "running" });
    expect(status.hungScenes.size).toBe(0);
  });
});

describe("a preview that is coming up", () => {
  /** One whose compositor said hello. */
  function there() {
    const made = setup();
    made.status.noteComing();
    made.status.noteHello();
    return made;
  }

  it("is none until a page for a compositor is there", () => {
    const { status } = setup();
    expect(status.isComingUp).toBe(false);
    status.noteComing();
    expect(status.isComingUp).toBe(true);
  });

  it("is still one after hello, until the first plan is answered", () => {
    const { status } = there();
    expect(status.isComingUp).toBe(true);
    status.noteAnswered();
    expect(status.isComingUp).toBe(false);
  });

  it("waits for every scene that is opening or starting again", () => {
    const { status } = there();
    for (const clip of ["a", "b", "c"]) status.noteScene(clip, { state: "opening" });
    status.noteAnswered();
    expect(status.isComingUp).toBe(true);
    status.noteScene("a", { state: "ready" });
    status.noteScene("b", { state: "retrying", reason: "silent" });
    status.noteScene("c", { state: "closed" });
    expect(status.isComingUp).toBe(true);
    status.noteScene("b", { state: "stopped", reason: "silent" });
    expect(status.isComingUp).toBe(false);
  });

  it.each([
    { state: "ready" },
    { state: "stopped", reason: "flood" },
    { state: "closed" },
  ] as const)("is over right when the last scene is $state", (last) => {
    const { status } = there();
    status.noteScene("a", { state: "opening" });
    status.noteAnswered();
    status.noteScene("a", last);
    expect(status.isComingUp).toBe(false);
  });

  it("does not start again with a scene that opens later", () => {
    const { status } = there();
    status.noteAnswered();
    status.noteScene("a", { state: "opening" });
    expect(status.isComingUp).toBe(false);
  });

  it("starts again with another compositor, or a page that loaded again", () => {
    const { status } = there();
    status.noteAnswered();
    status.noteComing();
    expect(status.isComingUp).toBe(true);
    status.noteGone();
    status.noteHello();
    expect(status.isComingUp).toBe(true);
  });

  it("is over some time after hello, also with a scene that is still opening", () => {
    const { status } = there();
    status.noteScene("a", { state: "opening" });
    status.noteAnswered();
    vi.advanceTimersByTime(COMING_UP_AT_MOST_MS - 1);
    expect(status.isComingUp).toBe(true);
    vi.advanceTimersByTime(1);
    expect(status.isComingUp).toBe(false);
  });

  it("is over that long after hello, also when the plan is never answered", () => {
    const { status, emitted } = there();
    vi.advanceTimersByTime(COMING_UP_AT_MOST_MS);
    expect(status.isComingUp).toBe(false);
    expect(emitted).toHaveBeenCalledTimes(1);
  });

  it("has no time limit of its own before hello", () => {
    const { status } = setup();
    status.noteComing();
    vi.advanceTimersByTime(COMING_UP_AT_MOST_MS * 10);
    expect(status.isComingUp).toBe(true);
  });

  it("is over when the compositor goes", () => {
    const { status } = setup();
    status.noteComing();
    status.noteGone();
    expect(status.isComingUp).toBe(false);
  });

  it("tells whoever waits that it is over, once", () => {
    const { status } = there();
    const heard: boolean[] = [];
    status.subscribe(() => heard.push(status.isComingUp));
    status.noteAnswered();
    vi.advanceTimersByTime(COMING_UP_AT_MOST_MS);
    status.noteGone();
    expect(heard).toEqual([false]);
  });

  it("tells that together with how the last scene is doing", () => {
    const { status } = there();
    status.noteScene("a", { state: "opening" });
    status.noteAnswered();
    const heard: boolean[] = [];
    status.subscribe(() => heard.push(status.isComingUp));
    status.noteScene("a", { state: "ready" });
    expect(heard).toEqual([false]);
  });

  it("is not ended by the time that counted for one before", () => {
    const { status } = there();
    vi.advanceTimersByTime(COMING_UP_AT_MOST_MS / 2);
    status.noteComing();
    vi.advanceTimersByTime(COMING_UP_AT_MOST_MS);
    expect(status.isComingUp).toBe(true);
  });

  it("counts the time anew from a second hello", () => {
    const { status } = there();
    vi.advanceTimersByTime(COMING_UP_AT_MOST_MS / 2);
    status.noteHello();
    vi.advanceTimersByTime(COMING_UP_AT_MOST_MS - 1);
    expect(status.isComingUp).toBe(true);
    vi.advanceTimersByTime(1);
    expect(status.isComingUp).toBe(false);
  });
});

describe("a compositor that lost the graphics card", () => {
  const ready = { state: "ready" } as const;

  it("makes way for another one, and nobody is told or blamed", () => {
    const { status, restarted, stopped } = setup();
    const others = vi.fn();
    status.process.onHang(others);
    status.noteScene("c", { state: "stopped", reason: "silent" });
    stopped.mockClear();
    status.lostGraphics();
    expect(status.getSnapshot()).toMatchObject({ compositor: "running", generation: 1, skip: [] });
    expect(status.getSnapshot().scenes.size).toBe(0);
    for (const told of [restarted, stopped, others]) expect(told).not.toHaveBeenCalled();
  });

  it("does not count as one that hung", () => {
    const { status } = setup();
    for (let loss = 0; loss < 4; loss += 1) status.lostGraphics();
    status.hung();
    expect(status.getSnapshot().compositor).toBe("restarting");
  });

  it("stays off at the fifth time within a minute, until somebody asks for it", () => {
    const { status, restarted } = setup();
    for (let loss = 1; loss < 5; loss += 1) {
      status.lostGraphics();
      status.worked();
      expect(status.getSnapshot()).toMatchObject({ compositor: "running", generation: loss });
    }
    status.lostGraphics();
    expect(status.getSnapshot()).toMatchObject({ compositor: "graphics-stopped", generation: 4 });
    expect(restarted).not.toHaveBeenCalled();
    status.restart();
    expect(status.getSnapshot()).toMatchObject({ compositor: "running", generation: 5 });
    // From there on it counts anew.
    status.noteScene("c", ready);
    status.lostGraphics();
    expect(status.getSnapshot()).toMatchObject({ compositor: "running", generation: 6 });
  });

  it("counts only those of the last minute, also where nothing answers in between", () => {
    const { status } = setup();
    // As behind another tab, where nobody asks the compositor whether it is there.
    for (let loss = 1; loss <= 12; loss += 1) {
      status.lostGraphics();
      expect(status.getSnapshot().compositor).toBe("running");
      vi.advanceTimersByTime(15_000);
    }
    // Each of them counts for a minute, whatever came before: four are within one here.
    for (const pause of [10_000, 10_000]) {
      vi.advanceTimersByTime(pause);
      status.lostGraphics();
    }
    expect(status.getSnapshot().compositor).toBe("running");
    vi.advanceTimersByTime(1000);
    status.lostGraphics();
    expect(status.getSnapshot().compositor).toBe("graphics-stopped");
  });
});

describe("a compositor that hangs", () => {
  it("that never came up is not started again, because that would not come up either", () => {
    const { status, restarted } = setup();
    status.hung("hello");
    expect(status.getSnapshot()).toMatchObject({ compositor: "unreachable", generation: 0 });
    expect(restarted).not.toHaveBeenCalled();
    status.restart();
    expect(status.getSnapshot()).toMatchObject({ compositor: "running", generation: 1 });
  });

  it("gets a new frame, and people hear about it", () => {
    const { status, restarted } = setup();
    status.hung();
    expect(status.getSnapshot()).toMatchObject({ compositor: "restarting", generation: 1 });
    expect(restarted).toHaveBeenCalledTimes(1);
  });

  it("takes all others in its process along, once those that give way did", () => {
    const { status, emitted } = setup();
    const others = vi.fn(() => expect(emitted).toHaveBeenCalled());
    status.process.onHang(others);
    status.hung();
    expect(others).toHaveBeenCalledTimes(1);
    // One that never came up says nothing of the others: it may be the network.
    status.hung("hello");
    expect(others).toHaveBeenCalledTimes(1);
  });

  it("is fine again when it answers", () => {
    const { status } = setup();
    status.hung();
    status.worked();
    expect(status.getSnapshot().compositor).toBe("running");
  });

  it("stays off after three times in a row, whatever it says in between", () => {
    const { status, restarted } = setup();
    status.hung();
    status.worked();
    status.hung();
    status.worked();
    status.hung();
    expect(status.getSnapshot()).toMatchObject({ compositor: "stopped", generation: 2 });
    expect(restarted).toHaveBeenCalledTimes(2);
  });

  it("gets a clean slate after it worked for a while", () => {
    const { status } = setup();
    status.hung();
    status.hung();
    vi.advanceTimersByTime(60000);
    status.worked();
    status.hung();
    expect(status.getSnapshot().compositor).toBe("restarting");
  });

  it("starts again when somebody asks, and counts from the start", () => {
    const { status } = setup();
    status.hung();
    status.hung();
    status.hung();
    status.restart();
    expect(status.getSnapshot()).toMatchObject({ compositor: "running", generation: 3 });
    status.hung();
    expect(status.getSnapshot().compositor).toBe("restarting");
  });

  it("can go on without scenes, and come back to them", () => {
    const { status } = setup();
    status.restart({ runScenes: false });
    expect(status.getSnapshot().runScenes).toBe(false);
    status.hung();
    expect(status.getSnapshot().runScenes).toBe(false);
    status.restart({ runScenes: true });
    expect(status.getSnapshot().runScenes).toBe(true);
  });

  it("forgets what it knew of scenes", () => {
    const { status } = setup();
    status.noteScene("a", { state: "stopped", reason: "flood" });
    status.hung();
    expect(status.getSnapshot().scenes.size).toBe(0);
  });
});

describe("how scenes are doing", () => {
  it("only keeps what is worth saying", () => {
    const { status } = setup();
    status.noteScene("a", { state: "opening" });
    status.noteScene("a", { state: "ready" });
    expect(status.getSnapshot().scenes.size).toBe(0);
    status.noteScene("a", { state: "stopped", reason: "silent" });
    expect(status.getSnapshot().scenes.get("a")).toMatchObject({ state: "stopped" });
    status.noteScene("a", { state: "closed" });
    expect(status.getSnapshot().scenes.size).toBe(0);
  });

  it("says nothing when nothing changed", () => {
    const { status, emitted } = setup();
    status.noteScene("a", { state: "ready" });
    status.forgetScenes();
    expect(emitted).not.toHaveBeenCalled();
  });

  const said: SceneProblem = { kind: "error", message: "oops", frame: 1 };
  const firsts = (problem: ReturnType<typeof setup>["problem"]) =>
    problem.mock.calls.map(([, , , first]) => first);

  it("passes on all problems, and says which one is the first of a state of a scene", () => {
    const { status, problem } = setup();
    for (let count = 0; count < 3; count += 1) status.noteProblem("a", "1", said);
    expect(firsts(problem)).toEqual([true, false, false]);
  });

  it("counts a new state of a scene as new, which no opening says", () => {
    const { status, problem } = setup();
    status.noteProblem("a", "1", said);
    status.noteProblem("a", "2", said);
    expect(firsts(problem)).toEqual([true, true]);
  });

  it("counts once for all clips of a scene, and starts over when it starts over in all", () => {
    const { status, problem } = setup();
    status.noteProblem("a", "1", said);
    status.noteProblem("b", "1", said);
    status.noteProblem("a", "1", said);
    status.noteScene("a", { state: "opening" });
    status.noteProblem("a", "1", said);
    for (const clip of ["a", "b"]) status.noteScene(clip, { state: "opening" });
    status.noteProblem("b", "1", said);
    status.noteProblem("a", "1", said);
    expect(firsts(problem)).toEqual([true, false, false, false, true, false]);
  });

  it("says which scenes stopped, and when that is over", () => {
    const { status, stopped } = setup();
    const failed = { state: "stopped", reason: "silent" } as const;
    status.noteScene("a", failed);
    status.noteScene("a", { state: "ready" });
    expect(stopped.mock.calls).toEqual([
      ["a", failed],
      ["a", undefined],
    ]);
  });
});

describe("scenes that took the page down the last time", () => {
  /** A project that opened with these held back, one clip with each. */
  async function held(...scenes: string[]) {
    const record = {
      open: vi.fn(() => Promise.resolve(scenes)),
      release: vi.fn(),
      hold: vi.fn(),
      answered: vi.fn(),
    };
    const messages = { problem: vi.fn(), stopped: vi.fn(), revisions: vi.fn(), restarted: vi.fn() };
    const status = new PreviewStatus(messages, record as unknown as OpeningRecord);
    await status.opening("p", { runScenes: true });
    const shows = new Map(scenes.map((scene) => [`clip-${scene}`, scene]));
    /** What a new compositor says at first. */
    const say = () => {
      for (const [clip, scene] of shows) {
        const skipped = status.getSnapshot().skip.includes(scene);
        status.noteScene(clip, skipped ? { state: "off", skipped: true } : { state: "opening" });
      }
    };
    say();
    /** Takes the playhead to a scene, as the workbench does. */
    const show = vi.fn((scene: string): string | undefined => `clip-${scene}`);
    return { status, record, messages, say, show };
  }
  const rest = () => vi.advanceTimersByTimeAsync(0);

  it("run nowhere by themselves meanwhile, as none does while scenes are off", async () => {
    const { status } = await held("a@1", "b@1");
    const scene = { scene: "a", revision: "1", params: [] };
    expect(status.heldBack(scene)).toBe("held");
    expect(status.runsByItself(scene)).toBe(false);
    status.openAll();
    expect(status.heldBack(scene)).toBeUndefined();
    expect(status.runsByItself(scene)).toBe(true);
    status.restart({ runScenes: false });
    expect(status.heldBack(scene)).toBe("off");
    expect(status.runsByItself(scene)).toBe(false);
  });

  it("wait until people open them, all at once", async () => {
    const { status, record } = await held("a@1", "b@1");
    expect(status.getSnapshot().skip).toEqual(["a@1", "b@1"]);
    status.openAll();
    expect(status.getSnapshot().skip).toEqual([]);
    expect(record.release).toHaveBeenCalledWith(["a@1", "b@1"]);
  });

  it("open one by one, the next once the one before shows something or stopped", async () => {
    const { status, messages, show } = await held("a@1", "b@1", "c@1");
    const opened = status.openOneByOne(["a@1", "b@1", "c@1"], show);
    await rest();
    expect(status.getSnapshot()).toMatchObject({
      skip: ["b@1", "c@1"],
      trying: { scene: "a@1", index: 1, count: 3 },
    });
    status.noteScene("clip-a@1", { state: "retrying", reason: "silent" });
    await rest();
    expect(status.getSnapshot().trying?.scene).toBe("a@1");
    const stopped = { state: "stopped", reason: "silent" } as const;
    status.noteScene("clip-a@1", stopped);
    await rest();
    expect(messages.stopped).toHaveBeenCalledWith("clip-a@1", stopped);
    expect(status.getSnapshot().trying?.scene).toBe("b@1");
    status.noteScene("clip-b@1", { state: "ready" });
    await rest();
    // One that never says anything holds up nobody for ever.
    expect(status.getSnapshot().trying?.scene).toBe("c@1");
    await vi.advanceTimersByTimeAsync(20_000);
    await opened;
    expect(status.getSnapshot()).toMatchObject({ skip: [], trying: undefined });
  });

  it("open one by one also when people are quicker than the compositor", async () => {
    const { status, say, show } = await held("a@1", "b@1");
    void status.openOneByOne(["a@1", "b@1"], show);
    await rest();
    // It is there only now, and begins with nothing.
    status.forgetScenes();
    await rest();
    expect(status.getSnapshot()).toMatchObject({ skip: ["b@1"], trying: { scene: "a@1" } });
    say();
    status.noteScene("clip-a@1", { state: "ready" });
    await rest();
    expect(status.getSnapshot()).toMatchObject({ skip: [], trying: { scene: "b@1" } });
    status.noteScene("clip-b@1", { state: "ready" });
    await rest();
    expect(status.getSnapshot().trying).toBeUndefined();
    // Nothing is on its way any more.
    status.forgetScenes();
    expect(status.getSnapshot().scenes.size).toBe(0);
  });

  it("wait again when they take the compositor along, and the next one opens in the new one", async () => {
    const { status, record, say, show } = await held("a@1", "b@1");
    void status.openOneByOne(["a@1", "b@1"], show);
    await rest();
    status.hung();
    expect(status.getSnapshot()).toMatchObject({ compositor: "restarting", generation: 1 });
    expect(record.hold).toHaveBeenCalledWith(["a@1"]);
    await rest();
    // Nothing opens before the new compositor answers.
    expect(status.getSnapshot().skip).toEqual(["b@1", "a@1"]);
    say();
    status.worked();
    await rest();
    expect(status.getSnapshot()).toMatchObject({ skip: ["a@1"], trying: { scene: "b@1" } });
    status.noteScene("clip-b@1", { state: "ready" });
    await rest();
    expect(status.getSnapshot()).toMatchObject({ skip: ["a@1"], trying: undefined });
  });

  it("go on to open in the next one when the graphics card went away", async () => {
    const { status, record, show } = await held("a@1", "b@1");
    void status.openOneByOne(["a@1", "b@1"], show);
    await rest();
    status.lostGraphics();
    await rest();
    expect(record.hold).not.toHaveBeenCalled();
    expect(status.getSnapshot()).toMatchObject({ skip: ["b@1"], trying: { scene: "a@1" } });
    status.noteScene("clip-a@1", { state: "ready" });
    await rest();
    expect(status.getSnapshot()).toMatchObject({ skip: [], trying: { scene: "b@1" } });
  });

  it("get the playhead one after the other, and one that is nowhere holds up nobody", async () => {
    const { status, show } = await held("a@1", "b@1", "c@1");
    // Nothing is known of scenes that are far from the playhead.
    status.forgetScenes();
    const skipped: (readonly string[])[] = [];
    show.mockImplementation((scene) => {
      skipped.push(status.getSnapshot().skip);
      return scene === "a@1" ? undefined : `clip-${scene}`;
    });
    const opened = status.openOneByOne(["a@1", "b@1", "c@1"], show);
    await rest();
    expect(show.mock.calls).toEqual([["a@1"], ["b@1"]]);
    // The playhead is there before the scene may run.
    expect(skipped[1]).toEqual(["b@1", "c@1"]);
    expect(status.getSnapshot()).toMatchObject({ skip: ["c@1"], trying: { scene: "b@1" } });
    // What the compositor says on the way there is not the end of it.
    status.noteScene("clip-b@1", { state: "off", skipped: true });
    status.noteScene("clip-b@1", { state: "opening" });
    await rest();
    expect(status.getSnapshot().trying?.scene).toBe("b@1");
    status.noteScene("clip-b@1", { state: "ready" });
    await rest();
    expect(status.getSnapshot().trying?.scene).toBe("c@1");
    status.noteScene("clip-c@1", { state: "ready" });
    await opened;
    expect(status.getSnapshot()).toMatchObject({ skip: [], trying: undefined });
  });

  it("stop opening when another project opens", async () => {
    const { status, record, show } = await held("a@1", "b@1");
    const opened = status.openOneByOne(["a@1", "b@1"], show);
    await rest();
    record.open.mockResolvedValue([]);
    await status.opening("q", { runScenes: false });
    await opened;
    expect(status.getSnapshot()).toMatchObject({ skip: [], trying: undefined, runScenes: false });
  });
});
