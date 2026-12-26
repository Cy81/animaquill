/** How often something opens again that the graphics card took along: the card may be broken. */
const MOST_AGAIN = 3;

/**
 * Has something open that draws on the graphics card, and opens it again at once when the card went
 * away with what it had. After a few times it stays closed, and what stands behind it shows. `open`
 * puts it there, gets what to call when it was lost, and returns what takes it away. Returns what
 * ends it.
 */
export function openAgain(open: (onLost: () => void) => () => void): () => void {
  let close: (() => void) | undefined;
  let left = MOST_AGAIN;
  const start = () => {
    let isOver = false;
    close = open(() => {
      if (isOver) return;
      isOver = true;
      stop();
      left -= 1;
      if (left >= 0) start();
    });
  };
  const stop = () => {
    close?.();
    close = undefined;
  };
  start();
  return stop;
}
