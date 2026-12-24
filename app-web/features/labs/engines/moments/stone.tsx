/** The stone of unknown mass: a rough, broken lump with flat faces, tied both ways round with thread. Its top is at 0, 0. */
export function Stone() {
  return (
    <g className="mom-stone">
      <path d={OUTLINE} className="mom-stone__body" />
      <path d="M-12 3 L4 -1 L11 10 L-5 18 L-20 13 Z" className="mom-stone__lit" />
      <path d="M-20 13 L-5 18 L-10 35 L-25 40 L-31 25 Z" className="mom-stone__mid" />
      <path d="M4 -1 L19 4 L30 17 L15 24 L11 10 Z" className="mom-stone__shade" />
      <path d="M15 24 L30 17 L33 30 L23 42 L9 38 Z" className="mom-stone__deep" />
      <path d="M-10 35 L9 38 L23 42 L6 49 L-14 47 L-25 40 Z" className="mom-stone__deep" />
      <path d="M-13 9 l2 1 M4 6 l1 2 M-22 24 l2 1 M-16 32 l1 -1 M1 23 l2 1 M5 31 l1 1 M20 12 l2 1 M24 28 l1 2 M12 43 l2 -1 M-12 41 l2 1" className="mom-stone__speck" />
      <path d={OUTLINE} className="mom-stone__edge" />
      {TWINE.map((d) => (
        <g key={d}>
          <path d={d} className="mom-twine mom-twine--edge" />
          <path d={d} className="mom-twine" />
        </g>
      ))}
    </g>
  );
}

const OUTLINE = "M-12 3 L4 -1 L19 4 L30 17 L33 30 L23 42 L6 49 L-14 47 L-25 40 L-31 25 L-20 13 Z";
/** Once round each way, a loose end, and the knot the thread is tied off with. */
const TWINE = ["M-30 27 Q0 35 32 24", "M0 0 Q-6 24 3 49", "M0 -1 q6 1 9 -4", "M-2 -3 q3 -2 4 1 q-1 4 -4 2 Z"];
