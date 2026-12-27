/**
 * Says when more or fewer pixels of the screen go into a CSS pixel: the window moved to another
 * screen, or the zoom of the browser changed. Gives what ends it.
 */
export function watchPixelRatio(changed: () => void): () => void {
  let stop = () => {};
  const watch = () => {
    stop();
    // The query is about one value, so every change needs a new one.
    const query = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
    const onChange = () => {
      changed();
      watch();
    };
    query.addEventListener("change", onChange);
    stop = () => query.removeEventListener("change", onChange);
  };
  watch();
  return () => stop();
}
