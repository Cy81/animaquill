/**
 * Watches whether the browser draws this page. Behind another panel, or in a tab that nobody looks
 * at, it draws nothing, and nothing tells the page so. What waits for the browser then waits in
 * vain, and nobody has to hear of that. So whoever waits asks for this first, and once it waited too
 * long, whether the page was drawn at all: to look only then would tell of another moment.
 */
export function watchScreen(onScreenFrame: (run: () => void) => void): () => boolean {
  let isDrawn = false;
  onScreenFrame(() => {
    isDrawn = true;
  });
  return () => isDrawn;
}
