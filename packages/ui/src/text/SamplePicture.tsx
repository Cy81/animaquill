import { memo, useCallback, useRef, useState } from "react";
import { useCanvas } from "../graphics/use-canvas.ts";
import { textSamples, type Sample } from "./samples.ts";

const reducedMotion = () =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

interface SamplePictureProps {
  /** The same object for as long as it shows the same. */
  readonly sample: Sample;
  /** Goes through how it comes and goes, round and round. */
  readonly playing?: boolean;
  /** At rest it is half on its way, which is what tells one motion from another. */
  readonly halfway?: boolean;
  readonly className?: string | undefined;
}

/** A text in a look, drawn as it is on the picture, as large as its box. */
export const SamplePicture = memo(function SamplePicture({
  sample,
  playing = false,
  halfway = false,
  className,
}: SamplePictureProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState("");

  const measuring = useCallback((element: HTMLCanvasElement) => {
    const measure = () => {
      const width = Math.round(element.clientWidth * devicePixelRatio);
      const height = Math.round(element.clientHeight * devicePixelRatio);
      if (width > 0 && height > 0) setSize(`${width}x${height}`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const drawing = useCallback(
    (element: HTMLCanvasElement) => {
      const [width = 0, height = 0] = size.split("x").map(Number);
      if (!width || !height) return undefined;
      // Another size empties a canvas, which would show for as long as it waits for its turn.
      const fit = () => {
        if (element.width !== width) element.width = width;
        if (element.height !== height) element.height = height;
      };
      const still = () => {
        fit();
        return textSamples.draw(element, sample, halfway ? "half" : "still");
      };
      if (!playing || reducedMotion() || !textSamples.moves(sample)) return textSamples.soon(still);
      fit();
      const began = performance.now();
      const loop = { frame: 0 };
      const step = (now: number) => {
        textSamples.draw(element, sample, Math.max(now - began, 0));
        loop.frame = requestAnimationFrame(step);
      };
      loop.frame = requestAnimationFrame(step);
      return () => {
        cancelAnimationFrame(loop.frame);
        still();
      };
    },
    [sample, playing, halfway, size],
  );
  const begin = useCallback(
    (element: HTMLCanvasElement) => {
      const stops = [measuring(element), drawing(element)];
      return () => stops.forEach((stop) => stop?.());
    },
    [measuring, drawing],
  );
  const key = useCanvas(canvas, begin);

  return <canvas key={key} ref={canvas} className={className} aria-hidden />;
});
