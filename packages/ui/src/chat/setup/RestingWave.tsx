/** How far the line goes to each side of its middle, and how high the wave in it is. */
const REACH = 100;
const HEIGHT = 15;

/** The same to both sides, so that it stands on the middle of what is under it. */
const PATH = Array.from({ length: REACH * 2 + 1 }, (_, index) => {
  const x = index - REACH;
  const y = HEIGHT * Math.exp(-((x / 24) ** 2)) * Math.cos(x / 3.6);
  return `${index === 0 ? "M" : "L"}${x} ${(-y).toFixed(2)}`;
}).join("");

/**
 * The line of AI (see `Signal`) before there is one: a wave that stands still, without colour, which
 * is for AI at work. A picture only.
 */
export function RestingWave(props: { readonly className?: string | undefined }) {
  return (
    <svg
      className={props.className}
      width={REACH * 2}
      height={HEIGHT * 2 + 4}
      viewBox={`${-REACH} ${-HEIGHT - 2} ${REACH * 2} ${HEIGHT * 2 + 4}`}
      aria-hidden="true"
    >
      <path d={PATH} />
    </svg>
  );
}
