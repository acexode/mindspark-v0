/** The one tool open at the side of the page now (a sketch, or the calculator), as the way to put it away. */
let putAway: (() => void) | null = null;

/** Opens at the side, putting away whatever was there. Returns how to give the place up. */
export function takeTheSide(close: () => void): () => void {
  if (putAway !== close) putAway?.();
  putAway = close;
  return () => {
    if (putAway === close) putAway = null;
  };
}
