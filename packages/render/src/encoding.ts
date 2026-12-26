import { StillFailed } from "./still.ts";

/** How often an encoder gets looked at while something waits for it. */
const LOOK_EVERY_MS = 1000;
/** So many looks in a row without anything having moved, and it is not going to. */
const MOST_QUIET_LOOKS = 30;

/** How far an encoder is: how much came out of it, and how much waits in it. */
export interface EncoderProgress {
  readonly given: number;
  readonly queued: number;
}

/**
 * Waits for something of an encoder, for as long as that goes on giving frames or taking them from
 * its queue. One that is stuck, as after its driver was reset, says nothing at all, and then this
 * rejects as if it had failed. It counts looks and not time: a computer that slept for an hour, or a
 * page the browser hardly ever wakes, says nothing about the encoder.
 */
export function whileItMoves<T>(work: Promise<T>, progress: () => EncoderProgress): Promise<T> {
  return new Promise((resolve, reject) => {
    let last = progress();
    let quiet = 0;
    const timer = setInterval(() => {
      const now = progress();
      quiet = now.given !== last.given || now.queued < last.queued ? 0 : quiet + 1;
      last = now;
      if (quiet < MOST_QUIET_LOOKS) return;
      clearInterval(timer);
      reject(new StillFailed({ reason: "encoder", message: "The encoder stopped answering" }));
    }, LOOK_EVERY_MS);
    void work.then(resolve, reject).finally(() => clearInterval(timer));
  });
}
