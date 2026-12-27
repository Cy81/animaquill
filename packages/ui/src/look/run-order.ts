/**
 * Which scenes a check runs first, and which only with nothing next to them. A check has only so
 * much time, and one scene that hangs stops those next to it, so what a check did not get to the
 * next one starts with. It knows neither how scenes run nor the time: `FrameLooks` says how it went.
 */

/** The code of a scene, as a check runs it. */
export interface SceneCode {
  readonly scene: string;
  readonly revision: string | undefined;
}

/** What a check runs, in three parts, one after the other. */
export interface Turns<Run> {
  /** One at a time: what checks owe a run by itself, and whatever they owe for longest. */
  readonly first: readonly Run[];
  /** A few at a time, what checks owe in front. */
  readonly together: readonly Run[];
  /** One at a time, after whatever stopped while it ran `together`. */
  readonly last: readonly Run[];
}

/** How far a scene got of which nobody can say yet whether its code is fine. */
export interface Unsettled {
  /** It stopped with others next to it, or had the whole check next to them and was not done. */
  readonly needsAlone: boolean;
  /** It had a whole check to itself. */
  readonly tookAll: boolean;
  /** It got its turn, for however long. */
  readonly started: boolean;
  /** Nothing had its turn before it. */
  readonly wentFirst: boolean;
}

interface Known {
  readonly revision: string | undefined;
  /** It runs only by itself from now on. */
  readonly alone: boolean;
  /** Checks owe it a turn. One that is `alone` and not owed had a whole check to itself. */
  readonly owed: boolean;
  /** Its place in line: the lowest goes first. */
  readonly place: number;
}

export class RunOrder {
  /** Of each scene only its newest code: there is nothing to say of one that is not in here. */
  readonly #known = new Map<string, Known>();
  #places = 0;

  /**
   * What is known of code is over once it changes, but not that a scene waits for its turn: whoever
   * changed it heard that it is next, and would see it come after others for having done so.
   */
  #of({ scene, revision }: SceneCode): Known | undefined {
    const known = this.#known.get(scene);
    if (known?.revision === revision) return known;
    return known?.owed ? { ...known, revision, alone: false } : undefined;
  }

  /** Forgets the scenes that are gone: nobody will ask for those, and they would stay first in line. */
  keepOnly(isThere: (scene: string) => boolean): void {
    for (const scene of this.#known.keys()) if (!isThere(scene)) this.#known.delete(scene);
  }

  /**
   * Sorts what a check is asked to run into its turns. What is known of goes by its place in line,
   * as in the order given those at the end would never get their turn where each check asks for all.
   */
  turns<Run extends SceneCode>(runs: readonly Run[]): Turns<Run> {
    const isAlone = (run: Run) => this.#of(run)?.alone === true;
    const isOwed = (run: Run) => this.#of(run)?.owed === true;
    const place = (run: Run) => this.#of(run)?.place ?? Infinity;
    const inLine = runs.filter((run) => this.#of(run)).toSorted((a, b) => place(a) - place(b));
    const owed = inLine.filter(isOwed);
    // Whatever is first in line starts the check, or a few that never get done could keep it away.
    const first = owed.some(isAlone) ? owed.filter((run, at) => at === 0 || isAlone(run)) : [];
    return {
      first,
      together: [
        ...owed.filter((run) => !first.includes(run)),
        ...runs.filter((run) => !this.#of(run)),
      ],
      last: inLine.filter((run) => !isOwed(run)),
    };
  }

  /** It ran to its end, or failed because of itself: whatever it is asked for next, it starts anew. */
  settled({ scene }: SceneCode): void {
    this.#known.delete(scene);
  }

  /** The check is over and does not know of it. */
  unsettled(run: SceneCode, { needsAlone, tookAll, started, wentFirst }: Unsettled): void {
    const before = this.#of(run);
    const wasOwed = before?.owed !== false;
    const isChanged = this.#known.get(run.scene)?.revision !== run.revision;
    // Who had their turn goes to the end of the line. One that is owed had it only where the check
    // started with it: cut short after others, it would else be cut short after others for good.
    // And what has to run by itself from now on has yet to have that turn. Not so where its code
    // changed since the check before: a few that somebody works on, and that are never done, would
    // stay in front of all others for as long as that goes on.
    const hadTurn = tookAll || (started && (!wasOwed || (wentFirst && (!needsAlone || isChanged))));
    this.#known.set(run.scene, {
      revision: run.revision,
      alone: needsAlone || tookAll || before?.alone === true,
      // One that had a whole check is not owed another, also when a later one does not get to it.
      owed: wasOwed && !tookAll,
      place: before && !hadTurn ? before.place : (this.#places += 1),
    });
  }

  /**
   * Whether it had a whole check to itself, the one just now or one before, and was not done: that
   * is why others go first, and what there is to say of it for as long as its code stays.
   */
  hadAll(run: SceneCode): boolean {
    const known = this.#of(run);
    return known?.alone === true && !known.owed;
  }

  /**
   * Whether the next check that is asked for it starts with it, whatever else that one is asked for,
   * whatever other checks come before and whatever its code is by then. So it only is for the first
   * in the whole line.
   */
  startsNext(run: SceneCode): boolean {
    const known = this.#of(run);
    if (!known?.owed) return false;
    return [...this.#known.values()].every(({ owed, place }) => !owed || place >= known.place);
  }
}
