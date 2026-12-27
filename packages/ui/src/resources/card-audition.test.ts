import type { SceneStatus } from "@animaquill/render";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuditionTarget } from "../audition/plan.ts";
import type { AuditionPlayer } from "../audition/player.ts";
import { CardAuditions, REST_MS, projectCards } from "./card-audition.ts";
import type { ResourceItem } from "./catalog.ts";
import type { Resource } from "./resources.ts";

const resource = (kind: "scene" | "asset", id: string, asset?: string) =>
  ({
    id: `${kind}:${id}`,
    data: { kind: "project", item: { kind, id, asset: { kind: asset } } },
  }) as unknown as Resource<ResourceItem>;
const song = resource("asset", "song", "audio");
const other = resource("asset", "other", "audio");
const picture = resource("asset", "picture", "image");
const scene = resource("scene", "scene");

describe("playing the cards of the assets tab", () => {
  const play = vi.fn<(id: string, aside: boolean) => void>();
  const dispose = vi.fn<(id: string) => void>();
  const said = vi.fn<(resource: string, status: SceneStatus) => void>();
  let cards: CardAuditions;
  /** Scenes that only run when people say so. */
  let waiting: ReadonlySet<string>;
  /** What the player that was opened last hears of its scene. */
  let noteScene: (status: SceneStatus) => void;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    waiting = new Set();
    const open = ({ id }: AuditionTarget) => {
      let playing = false;
      let stopped: SceneStatus | undefined;
      const listeners: (() => void)[] = [];
      noteScene = (status) => {
        [playing, stopped] = [false, status];
        for (const listener of listeners) listener();
      };
      return {
        subscribe: (listener: () => void) => listeners.push(listener),
        play: (aside = false) => {
          playing = true;
          play(id, aside);
        },
        pause: () => (playing = false),
        dispose: () => dispose(id),
        getSnapshot: () => ({ playing, waiting: false, failed: false, stopped }),
      } as unknown as AuditionPlayer;
    };
    cards = new CardAuditions(
      projectCards({ open } as never, (id) => !waiting.has(id)),
      ({ id }, status) => said(id, status),
    );
  });
  afterEach(() => vi.useRealTimers());

  it("is of one at a time, and of nothing for what does not play", () => {
    cards.toggle(song, "keys");
    expect(cards.getSnapshot()).toMatchObject({ resource: song.id, by: "keys" });
    // A picture has nothing to listen to: what plays goes on.
    cards.toggle(picture, "keys");
    expect(play).toHaveBeenCalledOnce();
    expect(cards.getSnapshot()?.resource).toBe(song.id);
    cards.toggle(other, "keys");
    expect(dispose).toHaveBeenCalledWith("song");
    cards.toggle(other, "keys");
    expect(cards.getSnapshot()).toBeUndefined();
  });

  it("moves a scene aside once the pointer rests on it, and people playing it do so for real", () => {
    cards.hover(scene);
    vi.advanceTimersByTime(REST_MS - 1);
    expect(play).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(play).toHaveBeenLastCalledWith("scene", true);
    cards.toggle(scene, "pointer");
    cards.toggle(scene, "pointer");
    expect(play).toHaveBeenLastCalledWith("scene", false);
    cards.hover(undefined);
    expect(cards.getSnapshot()).toBeUndefined();
  });

  it("leaves a scene alone that does not run by itself, until people play it", () => {
    waiting = new Set(["scene"]);
    cards.hover(scene);
    vi.advanceTimersByTime(REST_MS * 2);
    expect(play).not.toHaveBeenCalled();
    // The first click plays it: nothing is there that it could pause.
    cards.toggle(scene, "pointer");
    expect(play.mock.calls).toEqual([["scene", false]]);
  });

  const FLOOD: SceneStatus = { state: "stopped", reason: "flood" };

  it("gives a card its own picture back when its scene stops, and says why if people played it", () => {
    cards.hover(scene);
    vi.advanceTimersByTime(REST_MS);
    noteScene(FLOOD);
    expect(cards.getSnapshot()).toBeUndefined();
    expect(dispose).toHaveBeenCalledWith("scene");
    expect(said).not.toHaveBeenCalled();
    cards.toggle(scene, "pointer");
    noteScene(FLOOD);
    expect(cards.getSnapshot()).toBeUndefined();
    expect(said.mock.calls).toEqual([[scene.id, FLOOD]]);
  });

  it("says why as well once people go on with what the pointer started", () => {
    cards.hover(scene);
    vi.advanceTimersByTime(REST_MS);
    cards.toggle(scene, "pointer");
    cards.toggle(scene, "pointer");
    noteScene(FLOOD);
    expect(said).toHaveBeenCalledOnce();
  });

  it("does not hear of a scene whose card people have left", () => {
    cards.toggle(scene, "keys");
    const late = noteScene;
    cards.toggle(song, "keys");
    late(FLOOD);
    expect(cards.getSnapshot()?.resource).toBe(song.id);
    expect(said).not.toHaveBeenCalled();
  });

  it("lets what the keys play go on as the pointer passes", () => {
    cards.toggle(song, "keys");
    cards.hover(scene);
    vi.advanceTimersByTime(REST_MS * 2);
    cards.hover(undefined);
    expect(cards.getSnapshot()?.resource).toBe(song.id);
  });

  it("stops with the card it plays on, and with no other", () => {
    cards.toggle(song, "keys");
    const before = cards.playerOf(song.id) as AuditionPlayer;
    cards.toggle(other, "keys");
    // The card before goes only now: what plays is not its any more.
    cards.left(before);
    expect(cards.getSnapshot()?.resource).toBe(other.id);
    cards.left(cards.playerOf(other.id) as AuditionPlayer);
    expect(cards.getSnapshot()).toBeUndefined();
    expect(dispose).toHaveBeenLastCalledWith("other");
  });
});
