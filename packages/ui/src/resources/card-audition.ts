import type { SceneStatus } from "@animaquill/render";
import type { Audition, AuditionPlayer } from "../audition/player.ts";
import { Emitter } from "../workbench/emitter.ts";
import type { ResourceItem } from "./catalog.ts";
import type { Resource } from "./resources.ts";

export type StartedBy = "pointer" | "keys";

interface Playing {
  readonly resource: string;
  readonly player: AuditionPlayer;
  readonly by: StartedBy;
}

/** How long the pointer rests on a card before it plays: passing over it, nothing starts. */
export const REST_MS = 250;

const reducedMotion = () =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Whether there is anything to play of a resource: not of a picture or a font. */
export const plays = ({ data }: Resource<ResourceItem>): boolean =>
  data.kind === "project" &&
  (data.item.kind !== "asset" || ["video", "audio"].includes(data.item.asset.kind));

/** What the cards of a list play. */
export interface CardsThatPlay<T> {
  plays(resource: Resource<T>): boolean;
  /** Nothing where it cannot play now, `aside` where it goes on and on by itself. */
  open(resource: Resource<T>, aside: boolean): AuditionPlayer | undefined;
  /**
   * Whether it starts by itself once the pointer rests on it: "aside", without stopping what people
   * play, such as the timeline, which only what has no sound can, or "heard".
   */
  rests(resource: Resource<T>): "aside" | "heard" | undefined;
}

/**
 * What is in the project: a scene moves under the pointer, and the rest plays when people say so, as
 * a scene does that does not run by itself, see `PreviewStatus.runsByItself`.
 */
export const projectCards = (
  audition: Pick<Audition, "open">,
  runsByItself: (scene: string) => boolean,
): CardsThatPlay<ResourceItem> => ({
  plays,
  open: ({ data }, aside) => {
    if (data.kind !== "project") return undefined;
    const { kind, id } = data.item;
    return audition.open({ kind, id }, { loop: aside });
  },
  rests: ({ data }) => {
    if (data.kind !== "project" || data.item.kind !== "scene" || reducedMotion()) return undefined;
    return runsByItself(data.item.id) ? "aside" : undefined;
  },
});

/** Playing one card of the panel at a time, until the pointer or the keyboard goes elsewhere. */
export class CardAuditions<T = ResourceItem> {
  readonly #cards: CardsThatPlay<T>;
  readonly #stopped: ((resource: Resource<T>, status: SceneStatus) => void) | undefined;
  readonly #emitter = new Emitter();
  #playing: Playing | undefined;
  /** People said so, and it did not start by itself. */
  #isAsked = false;
  #timer: ReturnType<typeof setTimeout> | undefined;

  /** `stopped` hears why a scene that people play does not run, or not any more. */
  constructor(
    cards: CardsThatPlay<T>,
    stopped?: (resource: Resource<T>, status: SceneStatus) => void,
  ) {
    this.#cards = cards;
    this.#stopped = stopped;
  }

  subscribe = this.#emitter.subscribe;
  /** The one card that plays, if any does. */
  getSnapshot = (): Playing | undefined => this.#playing;

  playerOf(resource: string): AuditionPlayer | undefined {
    return this.#playing?.resource === resource ? this.#playing.player : undefined;
  }

  toggle(resource: Resource<T>, by: StartedBy): void {
    if (!this.#cards.plays(resource)) return;
    const player = this.playerOf(resource.id);
    if (!player) this.#start(resource, by, false);
    else if (!player.getSnapshot().playing) {
      this.#isAsked = true;
      player.play();
    } else if (by === "keys") this.stop();
    else player.pause();
  }

  /**
   * The pointer is on a card, or on none, and what it started stops. Some play by themselves then,
   * see `CardsThatPlay.rests`.
   */
  hover(resource: Resource<T> | undefined): void {
    this.stop("pointer");
    const rests = resource && this.#cards.rests(resource);
    if (!rests || this.#playing) return;
    this.#timer = setTimeout(() => this.#start(resource, "pointer", rests === "aside"), REST_MS);
  }

  /** Stops it, or only what the pointer or the keys started. */
  stop(by?: StartedBy): void {
    clearTimeout(this.#timer);
    const playing = this.#playing;
    if (!playing || (by !== undefined && playing.by !== by)) return;
    this.#playing = undefined;
    playing.player.dispose();
    this.#emitter.emit();
  }

  /**
   * The card it played on is not where people are any more, or not in the list, as when a search
   * leaves it out or it is deleted.
   */
  left(player: AuditionPlayer): void {
    if (this.#playing?.player === player) this.stop();
  }

  #start(resource: Resource<T>, by: StartedBy, aside: boolean): void {
    this.stop();
    const player = this.#cards.open(resource, aside);
    if (!player) return;
    this.#playing = { resource: resource.id, player, by };
    this.#isAsked = !aside;
    player.subscribe(() => {
      const { stopped } = player.getSnapshot();
      if (!stopped || this.#playing?.player !== player) return;
      // Nothing moves any more, so the card gets its own picture back.
      const isAsked = this.#isAsked;
      this.stop();
      if (isAsked) this.#stopped?.(resource, stopped);
    });
    this.#emitter.emit();
    player.play(aside);
  }
}
