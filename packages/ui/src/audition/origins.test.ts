import { expect, it } from "vitest";
import { AuditionOrigins } from "./origins.ts";

const all = ["s0", "s1", "s2", "s3", "s4", "s5"];
/** Where its scene goes first. */
const first = ({ origins }: { readonly origins: readonly string[] }) => origins[0];

it("has each audition on an origin of its own, between where the preview starts and the middle", () => {
  const origins = new AuditionOrigins(all);
  const places = [origins.take(), origins.take(), origins.take()];
  expect(places.map(first)).toEqual(["s2", "s1", "s0"]);
  // For another try after that one hung: first those that no other audition has.
  expect(places[1]?.origins).toEqual(["s1", "s0", "s5", "s4", "s3", "s2"]);
  places[0]?.give(false);
  expect(first(origins.take())).toBe("s2");
});

it("comes back last to where a scene had not said a word as it went", () => {
  const origins = new AuditionOrigins(all);
  origins.take().give(true);
  const places = Array.from({ length: 6 }, () => origins.take());
  expect(places.map(first)).toEqual(["s1", "s0", "s5", "s4", "s3", "s2"]);
});

it("stays away from where nothing starts any more, as long as there is another", () => {
  const origins = new AuditionOrigins(all);
  expect(first(origins.take(["s2", "s1"]))).toBe("s0");
  expect(first(origins.take(all))).toBe("s2");
});

it("shares once there are more auditions than origins, and has nothing to give without any", () => {
  const one = new AuditionOrigins(["s0"]);
  expect([one.take(), one.take()].map(first)).toEqual(["s0", "s0"]);
  const none = new AuditionOrigins([]).take();
  expect(none.origins).toEqual([]);
  expect(() => none.give(true)).not.toThrow();
});
