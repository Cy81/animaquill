/**
 * Comes back once the graphics card has taken over every picture that this page got so far.
 *
 * A picture from another process has to be registered with the card by the page that gets it. That
 * waits in a line of this page, and then in one of the card, for seconds if that has much to do.
 * Making a canvas goes through the same lines, behind all of it, so once a pixel of a new canvas can
 * be read, the pictures from before are registered as well.
 *
 * It has to be a new canvas each time: one that is there already gets read without waiting for what
 * other pages wait for. And no `willReadFrequently`: that keeps the canvas in memory, and the card
 * never hears of it. This page stands still for it, usually for a millisecond or two.
 */
export function cardCaughtUp(): void {
  const context = new OffscreenCanvas(16, 16).getContext("2d");
  context?.fillRect(0, 0, 16, 16);
  context?.getImageData(0, 0, 1, 1);
}
