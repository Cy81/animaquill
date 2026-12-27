import { describe, expect, it } from "vitest";
import { RunOrder, type SceneCode, type Unsettled } from "./run-order.ts";

/**
 * Which scenes a check runs first: what the checks before did not get to, so that each of them comes
 * to an end within a few checks, however slow the computer is and whatever hangs next to what.
 */

const code = (scene: string, revision = "1"): SceneCode => ({ scene, revision });

const names = (order: RunOrder, ...runs: readonly SceneCode[]) => {
  const { first, together, last } = order.turns(runs);
  return [first, together, last].map((turn) => turn.map(({ scene }) => scene).join(""));
};

const [a, b, c, d] = [code("a"), code("b"), code("c"), code("d")];
const how = (what: Partial<Unsettled>): Unsettled => ({
  needsAlone: false,
  tookAll: false,
  started: false,
  wentFirst: false,
  ...what,
});
const notReached = how({});
const crowded = how({ needsAlone: true, started: true });
const tookAll = how({ tookAll: true, started: true, wentFirst: true });
/** It ran by itself, and the time was over before it had the whole check. */
const cut = how({ started: true });
const cutAtFront = how({ started: true, wentFirst: true });

describe("the order of the scenes of a check", () => {
  it("is as asked where nothing is known", () => {
    expect(names(new RunOrder(), b, a, c)).toEqual(["", "bac", ""]);
  });

  it("has what is owed and runs by itself first, then the others, then the rest by itself", () => {
    const order = new RunOrder();
    order.unsettled(b, crowded);
    order.unsettled(d, crowded);
    order.unsettled(a, tookAll);
    expect(names(order, a, b, c, d)).toEqual(["bd", "c", "a"]);
  });

  it("goes by how long something is owed, not by the order asked for", () => {
    const together = new RunOrder();
    together.unsettled(d, notReached);
    together.unsettled(c, notReached);
    // It stays as long owed as it was.
    together.unsettled(d, notReached);
    expect(names(together, a, b, c, d)).toEqual(["", "dcab", ""]);
    const alone = new RunOrder();
    alone.unsettled(d, crowded);
    alone.unsettled(b, crowded);
    alone.unsettled(d, cut);
    expect(names(alone, a, b, c, d)).toEqual(["db", "ac", ""]);
  });

  it("starts with what is owed for longest, also where others have to run by themselves", () => {
    const order = new RunOrder();
    order.unsettled(c, notReached);
    order.unsettled(d, notReached);
    order.unsettled(a, crowded);
    expect(names(order, a, b, c, d)).toEqual(["ca", "db", ""]);
  });

  it("puts what a check started with, and was not done, behind the others it owes", () => {
    const order = new RunOrder();
    order.unsettled(a, crowded);
    order.unsettled(b, crowded);
    order.unsettled(a, cutAtFront);
    expect(names(order, a, b)).toEqual(["ba", "", ""]);
    // But not what only now turned out to have to run by itself: that turn is still to come.
    order.unsettled(c, notReached);
    order.unsettled(d, notReached);
    order.settled(a);
    order.settled(b);
    order.unsettled(c, how({ needsAlone: true, started: true, wentFirst: true }));
    expect(names(order, d, c)).toEqual(["c", "d", ""]);
  });

  it("keeps running by itself what once has to, also when it did not get its turn", () => {
    const order = new RunOrder();
    order.unsettled(a, crowded);
    order.unsettled(a, notReached);
    expect(names(order, b, a)).toEqual(["a", "b", ""]);
  });

  it("starts anew with new code, which still waits for its turn", () => {
    const order = new RunOrder();
    order.unsettled(a, crowded);
    order.unsettled(b, tookAll);
    // It may run next to others again, and goes in front of them.
    expect(names(order, c, code("b", "2"), code("a", "2"))).toEqual(["", "acb", ""]);
    order.unsettled(code("a", "2"), notReached);
    order.unsettled(d, notReached);
    expect(names(order, d, code("a", "2"))).toEqual(["", "ad", ""]);
    // What had a check to itself is owed one again as soon as it is other code.
    order.unsettled(code("b", "2"), notReached);
    expect(names(order, c, code("b", "2"))).toEqual(["", "bc", ""]);
  });

  it("lets the others go before new code once a check started with it, however often it changes", () => {
    const order = new RunOrder();
    const atFront = how({ needsAlone: true, started: true, wentFirst: true });
    order.unsettled(a, atFront);
    order.unsettled(d, notReached);
    expect(names(order, d, code("a", "2"))).toEqual(["", "ad", ""]);
    order.unsettled(code("a", "2"), atFront);
    order.unsettled(d, notReached);
    expect(names(order, code("a", "3"), d)).toEqual(["", "da", ""]);
    // As it is, it still has to run by itself.
    expect(names(order, code("a", "2"), d)).toEqual(["da", "", ""]);
  });

  it("forgets what is settled", () => {
    const order = new RunOrder();
    order.unsettled(b, crowded);
    order.unsettled(c, tookAll);
    order.settled(b);
    order.settled(c);
    expect(names(order, a, b, c)).toEqual(["", "abc", ""]);
  });

  it("does not owe a second check to what had one, and has those take turns at the end", () => {
    const order = new RunOrder();
    order.unsettled(a, tookAll);
    order.unsettled(b, crowded);
    expect(names(order, a, b)).toEqual(["b", "", "a"]);
    const hadAll = () => [a, b, c].filter((run) => order.hadAll(run)).map(({ scene }) => scene);
    expect(hadAll()).toEqual(["a"]);
    // The check of `b`, which leaves no time for `a`. What there is to say of `a` stays the same.
    order.unsettled(a, notReached);
    order.unsettled(b, tookAll);
    expect(names(order, b, a, c)).toEqual(["", "c", "ab"]);
    expect(hadAll()).toEqual(["a", "b"]);
    expect(order.hadAll(code("a", "2"))).toBe(false);
    // The next one gets to `a`, for a moment only.
    order.unsettled(a, cut);
    order.unsettled(b, notReached);
    expect(names(order, a, b)).toEqual(["", "", "ba"]);
  });

  it("says of one scene at most that the next check starts with it", () => {
    const order = new RunOrder();
    const next = () => [a, b, c].filter((run) => order.startsNext(run)).map(({ scene }) => scene);
    expect(next()).toEqual([]);
    order.unsettled(a, tookAll);
    expect(next()).toEqual([]);
    order.unsettled(b, notReached);
    order.unsettled(c, crowded);
    expect(next()).toEqual(["b"]);
    // Whoever hears that may well change its code before that check.
    expect(order.startsNext(code("b", "2"))).toBe(true);
    order.keepOnly((scene) => scene !== "b");
    expect(next()).toEqual(["c"]);
  });
});

/** So long a check is, and so many scenes run at a time in it, as in `FrameLooks`. */
const SECONDS = 30;
const AT_ONCE = 3;

/** A scene as a check meets it. */
interface Made extends SceneCode {
  /** How long it takes by itself: longer than a check for one that never gets done. */
  readonly seconds: number;
  /** After so long it hangs, and whatever runs next to it stops as well. */
  readonly hangs: boolean;
}

/** How it goes with a scene in a check that is not done with it. */
interface Going {
  needsAlone: boolean;
  tookAll: boolean;
  started: boolean;
  wentFirst: boolean;
}

/**
 * A check of `FrameLooks` in a time that is only counted, of which people take `delay` seconds
 * first: what it started, one after the other, and what came of it.
 */
function check(order: RunOrder, runs: readonly Made[], delay = 0) {
  const { first, together, last } = order.turns(runs);
  const started: Made[] = [];
  const stopped = new Set<Made>();
  const settled = new Set<Made>();
  const going = new Map(runs.map((run): [Made, Going] => [run, { ...notReached }]));
  let done = 0;
  let now = delay;
  const start = (run: Made): Going => {
    const its = going.get(run) as Going;
    its.wentFirst ||= done === 0;
    its.started = true;
    started.push(run);
    return its;
  };
  const alone = (run: Made) => {
    if (now >= SECONDS) return;
    const its = start(run);
    const hasAll = now < SECONDS / 10;
    now += run.seconds;
    if (now <= SECONDS) settled.add(run);
    else its.tookAll = hasAll;
    done += 1;
  };
  for (const run of first) alone(run);
  if (together.length === 1) for (const run of together) alone(run);
  else {
    const waiting = [...together];
    let running: { readonly run: Made; readonly begun: number; readonly end: number }[] = [];
    while (now < SECONDS) {
      while (running.length < AT_ONCE && waiting.length > 0) {
        const run = waiting.shift() as Made;
        start(run);
        running.push({ run, begun: now, end: now + run.seconds });
      }
      const next = running.toSorted((one, other) => one.end - other.end)[0];
      if (!next) break;
      now = next.end;
      const over = now > SECONDS;
      const ended = over || next.run.hangs ? running : [next];
      for (const { run, begun } of ended) {
        const its = going.get(run) as Going;
        if (over) its.needsAlone ||= begun < SECONDS / 10;
        else if (next.run.hangs) {
          its.needsAlone = true;
          stopped.add(run);
        } else settled.add(run);
        done += 1;
      }
      running = running.filter((each) => !ended.includes(each));
    }
  }
  for (const run of [...runs.filter((each) => stopped.has(each)), ...last]) alone(run);
  for (const run of runs) {
    if (settled.has(run)) order.settled(run);
    else order.unsettled(run, going.get(run) as Going);
  }
  return {
    started,
    settled,
    tookAll: runs.filter((run) => going.get(run)?.tookAll),
    next: runs.filter((run) => order.startsNext(run)),
  };
}

/** Numbers from 0 to 1 that are the same each time. */
function numbersFrom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 2 ** 32;
  };
}

/** Some that take a moment, some that take long, some that stop others and some that never end. */
function someScenes(random: () => number): Made[] {
  return Array.from({ length: 1 + Math.floor(random() * 12) }, (_, index): Made => {
    const kind = random();
    const seconds =
      kind < 0.4 ? 1 + random() * 4 : kind < 0.7 ? 10 + random() * 15 : 5 + random() * 10;
    return {
      ...code(`scene-${index}`),
      seconds: kind > 0.85 ? Infinity : seconds,
      hangs: kind >= 0.7 && kind <= 0.85,
    };
  });
}

const SEEDS = Array.from({ length: 300 }, (_, index) => index + 1);

describe("checking until each scene has come to an end", () => {
  it.each([
    ["asking for what no check is done with", false],
    ["asking for all of them each time", true],
  ])("takes a few checks, %s", (_, asksAll) => {
    for (const seed of SEEDS) {
      const runs = someScenes(numbersFrom(seed));
      const order = new RunOrder();
      const settled = new Set<Made>();
      const ended = new Set<Made>();
      for (let checks = 0; ended.size < runs.length; checks += 1) {
        expect(checks, `seed ${seed}: checks of ${runs.length}`).toBeLessThanOrEqual(
          runs.length + 2,
        );
        const went = check(
          order,
          runs.filter((run) => asksAll || !settled.has(run)),
        );
        for (const run of went.settled) settled.add(run);
        for (const run of [...went.settled, ...went.tookAll]) ended.add(run);
      }
    }
  });

  it("gets to all that can be done, also where each check is late to start", () => {
    for (const seed of SEEDS) {
      const runs = someScenes(numbersFrom(seed));
      const order = new RunOrder();
      const able = runs.filter(({ seconds }) => seconds <= SECONDS - 4);
      const settled = new Set<Made>();
      for (let checks = 0; able.some((run) => !settled.has(run)); checks += 1) {
        expect(checks, `seed ${seed}: checks of ${runs.length}`).toBeLessThanOrEqual(
          2 * runs.length + 2,
        );
        for (const run of check(
          order,
          runs.filter((each) => !settled.has(each)),
          4,
        ).settled)
          settled.add(run);
      }
    }
  });

  it("gets to the others while somebody works on those that are never done", () => {
    const isBroken = ({ seconds, hangs }: Made) => hangs || seconds > SECONDS;
    for (const seed of SEEDS) {
      const runs = someScenes(numbersFrom(seed));
      const order = new RunOrder();
      const ended = new Set<string>();
      const others = runs.filter((run) => !isBroken(run));
      for (let checks = 0; others.some(({ scene }) => !ended.has(scene)); checks += 1) {
        expect(checks, `seed ${seed}: checks of ${runs.length}`).toBeLessThanOrEqual(
          2 * runs.length + 2,
        );
        const changed = runs.map((run) =>
          isBroken(run) ? { ...run, revision: `before-${checks}` } : run,
        );
        const went = check(
          order,
          changed.filter((run) => isBroken(run) || !ended.has(run.scene)),
        );
        for (const { scene } of [...went.settled, ...went.tookAll]) ended.add(scene);
      }
    }
  });

  it("starts with what it said the next check would, whatever comes in between", () => {
    let kept = 0;
    for (const seed of SEEDS) {
      const random = numbersFrom(seed);
      const runs = someScenes(random);
      const order = new RunOrder();
      /** Of which a check said so, and which no check was asked for since. */
      const said = new Set<string>();
      for (let checks = 0; checks < 30; checks += 1) {
        // Somebody works on one of them, which may take another time after that, or hang.
        if (random() < 0.5) {
          const at = Math.floor(random() * runs.length);
          const [other] = someScenes(random);
          runs[at] = { ...(other as Made), ...code(`scene-${at}`, `after-${checks}`) };
        }
        // Two conversations that each know of some, and now and then one that asks for all.
        const part = Math.floor(random() * 3);
        const asked = runs.filter((_, index) => part === 2 || random() < 0.2 || index % 2 === part);
        if (asked.length === 0) continue;
        const went = check(order, asked, random() < 0.2 ? random() * 20 : 0);
        for (const { scene } of asked) {
          if (!said.delete(scene)) continue;
          expect(went.started[0]?.scene, `seed ${seed}: the first of check ${checks}`).toBe(scene);
          kept += 1;
        }
        for (const { scene } of went.next) said.add(scene);
      }
    }
    expect(kept).toBeGreaterThan(300);
  });

  it("takes no more checks than running all of them together, where nothing hangs", () => {
    const checksOf = (count: number, seconds: number) => {
      const runs = Array.from({ length: count }, (_, index): Made => ({
        ...code(`scene-${index}`),
        seconds,
        hangs: false,
      }));
      const order = new RunOrder();
      let left: readonly Made[] = runs;
      let checks = 0;
      for (; left.length > 0 && checks < 50; checks += 1) {
        const { settled } = check(order, left);
        left = left.filter((run) => !settled.has(run));
      }
      return checks;
    };
    expect([checksOf(12, 16), checksOf(20, 16), checksOf(8, 20)]).toEqual([4, 7, 3]);
  });
});
