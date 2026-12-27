import { ProjectStore } from "@animaquill/core";
import { createProject } from "@animaquill/schema";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Audition, type AuditionSound } from "./player.ts";

/** A sound card and a screen whose time only goes on when told. */
function clockwork() {
  let now = 1000;
  let frames: (() => void)[] = [];
  vi.stubGlobal("requestAnimationFrame", (each: () => void) => frames.push(each));
  vi.stubGlobal("cancelAnimationFrame", () => (frames = []));
  return {
    now: () => now,
    pass(ms: number) {
      now += ms;
      const due = frames;
      frames = [];
      for (const each of due) each();
    },
  };
}

function project() {
  const store = ProjectStore.create(createProject({ name: "试听" }));
  for (const [id, duration] of [
    ["one", "4"],
    ["two", "2"],
  ] as const) {
    const asset = { kind: "audio", path: `assets/${id}.wav`, info: { duration } } as const;
    store.execute({ type: "asset.add", params: { id, asset } });
  }
  const manifest = { name: "场景", entry: "index.html", runtime: 1 } as const;
  const files = { "index.html": "<p>动</p>" };
  store.execute({ type: "scene.add", params: { id: "scene", manifest, files } });
  return store.getState();
}

describe("playing something on its own", () => {
  let clock: ReturnType<typeof clockwork>;
  let made: boolean;
  const play = vi.fn<AuditionSound["play"]>();
  const stop = vi.fn<AuditionSound["stop"]>();
  const quiet = vi.fn<() => void>();
  let audition: Audition;
  const open = (id: string, loop = false) => {
    const player = audition.open({ kind: "asset", id }, { loop });
    if (!player) throw new Error("Nothing to play");
    return player;
  };
  const ready = () => new Promise((resolve) => setTimeout(resolve));

  beforeEach(() => {
    vi.clearAllMocks();
    clock = clockwork();
    made = true;
    const state = project();
    audition = new Audition({
      state: () => state,
      quiet,
      sound: { now: clock.now, ready: async () => made, play, stop },
    });
  });

  it("goes along with the clock of the sound, to its end, and starts over from there", async () => {
    const player = open("one");
    player.play();
    expect(player.getSnapshot()).toMatchObject({ playing: false, waiting: true });
    // The timeline stops: only one thing sounds at a time.
    expect(quiet).toHaveBeenCalledOnce();
    await ready();
    expect(play).toHaveBeenCalledWith(player.plan, 0, 1000);
    clock.pass(1500);
    expect(player.seconds).toBeCloseTo(1.5);
    clock.pass(3000);
    expect(player.seconds).toBe(4);
    expect(player.getSnapshot().playing).toBe(false);
    expect(stop).toHaveBeenCalled();
    expect(audition.current).toBeUndefined();
    player.play();
    await ready();
    expect(player.seconds).toBe(0);
  });

  it("stops what plays when something else starts", async () => {
    const one = open("one");
    const two = open("two");
    one.play();
    await ready();
    two.play();
    await ready();
    expect(one.getSnapshot().playing).toBe(false);
    expect(audition.current).toBe(two);
    audition.stop();
    expect(two.getSnapshot().playing).toBe(false);
  });

  it("goes round where it should, and where people put it", async () => {
    const player = open("two", true);
    player.play();
    await ready();
    clock.pass(2100);
    expect(player.getSnapshot().playing).toBe(true);
    expect(player.seconds).toBe(0);
    player.seek(1.25);
    expect(play).toHaveBeenLastCalledWith(player.plan, 1.25, clock.now());
    player.pause();
    player.seek(99);
    expect(player.seconds).toBe(2);
  });

  it("leaves the timeline and what sounds alone where a scene only moves aside", async () => {
    const one = open("one");
    one.play();
    await ready();
    quiet.mockClear();
    const scene = audition.open({ kind: "scene", id: "scene" }, { loop: true });
    scene?.play(true);
    await ready();
    expect(scene?.getSnapshot().playing).toBe(true);
    expect(quiet).not.toHaveBeenCalled();
    expect(one.getSnapshot().playing).toBe(true);
    scene?.dispose();
    // The sound is one for all of them: it goes on.
    expect(stop).not.toHaveBeenCalled();
    expect(audition.current).toBe(one);
    // Played by people, it takes over as anything does.
    scene?.play();
    expect(quiet).toHaveBeenCalledOnce();
    expect(one.getSnapshot().playing).toBe(false);
  });

  it("does not start any more once it is stopped while its sound is being made", async () => {
    const player = open("one");
    player.play();
    player.pause();
    await ready();
    expect(play).not.toHaveBeenCalled();
    expect(player.getSnapshot()).toEqual({ playing: false, waiting: false, failed: false });
  });

  it("says so where its sound could not be made", async () => {
    made = false;
    const player = open("one");
    player.play();
    await ready();
    expect(player.getSnapshot()).toEqual({ playing: false, waiting: false, failed: true });
    expect(play).not.toHaveBeenCalled();
  });

  it("tells the picture where it is, and that time goes on", async () => {
    const show = vi.fn<(seconds: number, playing: boolean, jump: boolean) => void>();
    const player = open("one");
    const detach = player.attach({ show, retry: () => true } as never);
    expect(show).toHaveBeenLastCalledWith(0, false, true);
    player.play();
    await ready();
    expect(show).toHaveBeenLastCalledWith(0, true, true);
    clock.pass(500);
    expect(show).toHaveBeenLastCalledWith(0.5, true, false);
    detach();
    show.mockClear();
    clock.pass(500);
    expect(show).not.toHaveBeenCalled();
  });

  /** What shows a scene, and how often people asked it for another try. */
  const screen = (canRun = true) => {
    const retry = vi.fn<() => boolean>(() => canRun);
    return { retry, link: { show: () => {}, retry } as never };
  };
  const openScene = () => {
    const player = audition.open({ kind: "scene", id: "scene" }, { loop: true });
    if (!player) throw new Error("Nothing to play");
    return player;
  };

  it("asks what shows it to try again when people play it", async () => {
    const player = openScene();
    const { retry, link } = screen();
    player.attach(link);
    expect(retry).not.toHaveBeenCalled();
    player.play();
    await ready();
    expect(retry).toHaveBeenCalledOnce();
  });

  it("asks what only comes after they pressed play, and only once", async () => {
    const player = openScene();
    player.play();
    const first = screen();
    const second = screen();
    player.attach(first.link);
    player.attach(second.link);
    await ready();
    expect(first.retry).toHaveBeenCalledOnce();
    expect(second.retry).not.toHaveBeenCalled();
  });

  it("never asks for the pointer that only passes, whether it is there yet or not", async () => {
    const there = openScene();
    const before = screen();
    there.attach(before.link);
    there.play(true);
    const coming = openScene();
    coming.play(true);
    const after = screen();
    coming.attach(after.link);
    await ready();
    expect(before.retry).not.toHaveBeenCalled();
    expect(after.retry).not.toHaveBeenCalled();
  });

  it("takes it back when people pause before there is anything to ask", () => {
    const player = openScene();
    player.play();
    player.pause();
    const { retry, link } = screen();
    player.attach(link);
    expect(retry).not.toHaveBeenCalled();
  });

  const FLOOD = { state: "stopped", reason: "flood" } as const;

  it("stops with its scene, says how that is doing, and plays from there once asked again", async () => {
    const player = openScene();
    player.attach(screen().link);
    player.play();
    await ready();
    player.noteScene({ state: "ready" });
    clock.pass(1500);
    player.noteScene(FLOOD);
    expect(player.getSnapshot()).toEqual({
      playing: false,
      waiting: false,
      failed: false,
      stopped: FLOOD,
    });
    expect(audition.current).toBeUndefined();
    expect(player.seconds).toBeCloseTo(1.5);
    player.play();
    expect(player.getSnapshot().stopped).toBeUndefined();
    await ready();
    expect(player.getSnapshot().playing).toBe(true);
    clock.pass(500);
    expect(player.seconds).toBeCloseTo(2);
  });

  it("says why it does not move before anybody plays it, until the scene opens after all", () => {
    const player = openScene();
    for (const state of ["off", "too-new", "unsupported"] as const) {
      player.noteScene({ state });
      expect(player.getSnapshot()).toMatchObject({ playing: false, stopped: { state } });
    }
    const changed = vi.fn();
    player.subscribe(changed);
    player.noteScene({ state: "opening" });
    expect(player.getSnapshot().stopped).toBeUndefined();
    expect(changed).toHaveBeenCalledOnce();
    // How it goes on from there is nothing that anybody has to hear of.
    player.noteScene({ state: "ready" });
    expect(changed).toHaveBeenCalledOnce();
  });

  it("goes on saying why where playing it is no use, and stops nothing else for it", async () => {
    const player = openScene();
    player.attach(screen(false).link);
    player.noteScene({ state: "off" });
    player.play();
    await ready();
    expect(player.getSnapshot()).toMatchObject({ playing: false, stopped: { state: "off" } });
    expect(quiet).not.toHaveBeenCalled();
  });
});
