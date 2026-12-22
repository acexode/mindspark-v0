/**
 * The things in the tray, drawn as the things themselves: standing with their tips up, as in a pencil case. The tip
 * takes the colour in use through `currentColor`. Everything else comes from the board's own tokens.
 */
const lead = "var(--bd-lead)";
const steel = "var(--bd-steel)";
const steel2 = "var(--bd-steel-2)";
const brass = "var(--bd-brass)";
const edge = "var(--bd-ruler-edge)";

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <svg className="bd-tool__art" viewBox="0 0 40 84" width="40" height="84" aria-hidden focusable="false">
      {children}
    </svg>
  );
}

export function PenArt() {
  return (
    <Frame>
      <path d="M20 3c1.2 0 1.9 1 2.3 2.4L26 20H14l3.7-14.6C18.1 4 18.8 3 20 3z" fill="currentColor" />
      <path d="M13.4 19h13.2l1.6 8H11.8z" fill={steel} stroke={steel2} strokeWidth="1" />
      <path d="M11 27h18v60H11z" fill={lead} />
      <path d="M14 27h3.4v60H14z" fill={steel2} opacity=".45" />
      <path d="M11 45h18v4H11z" fill="currentColor" />
    </Frame>
  );
}

export function MarkerArt() {
  return (
    <Frame>
      <path d="M14.5 9.5 25.5 4v12h-11z" fill="currentColor" />
      <path d="M12.6 16h14.8v8H12.6z" fill={steel} stroke={steel2} strokeWidth="1" />
      <path d="M8 31c0-4 2-7 4.6-7h14.8c2.6 0 4.6 3 4.6 7v56H8z" fill="currentColor" />
      <path d="M12 30h4v57h-4z" fill="var(--n-0)" opacity=".34" />
      <path d="M8 46h24v14H8z" fill={lead} opacity=".82" />
    </Frame>
  );
}

export function RubberArt() {
  return (
    <Frame>
      <path d="M9 16c0-4 2.6-6 6-6h10c3.4 0 6 2 6 6v18H9z" fill="var(--bd-rubber)" />
      <path d="M13 14h4v20h-4z" fill="var(--n-0)" opacity=".35" />
      <path d="M7.5 33h25v54h-25z" fill="var(--bd-rubber-2)" />
      <path d="M7.5 38h25v3h-25z" fill="var(--n-0)" opacity=".7" />
      <path d="M12 33h4v54h-4z" fill="var(--n-0)" opacity=".18" />
    </Frame>
  );
}

/** A plastic stencil, for the ready-made shapes. */
export function StencilArt() {
  return (
    <Frame>
      <path
        fillRule="evenodd"
        d="M7 13a4 4 0 0 1 4-4h18a4 4 0 0 1 4 4v74H7zm13 4.5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM13.5 38v12h13V38zM20 56l7.5 13h-15z"
        fill="var(--bd-ruler)"
        stroke={edge}
        strokeWidth="1.4"
      />
    </Frame>
  );
}

/** A sharp pencil, for marking exact points. */
export function PencilArt() {
  return (
    <Frame>
      <path d="m20 4 8.4 21H11.6z" fill="var(--bd-wood)" />
      <path d="m20 4 3 7.6h-6z" fill="currentColor" />
      <path d="M11.6 25c1.4 2.4 3.6 2.4 4.8 0 1.4 2.4 5.8 2.4 7.2 0 1.2 2.4 3.4 2.4 4.8 0v62H11.6z" fill={brass} />
      <path d="M16.4 27h7.2v60h-7.2z" fill={edge} opacity=".3" />
    </Frame>
  );
}

export function RulerArt() {
  return (
    <Frame>
      <path d="M9 10a3 3 0 0 1 3-3h16a3 3 0 0 1 3 3v77H9z" fill="var(--bd-ruler)" stroke={edge} strokeWidth="1.4" />
      <path d="M9 14h9M9 19h5M9 24h5M9 29h5M9 34h9M9 39h5M9 44h5M9 49h5M9 54h9M9 59h5M9 64h5M9 69h5M9 74h9" stroke={edge} strokeWidth="1.3" strokeLinecap="round" />
    </Frame>
  );
}

export function CompassArt() {
  return (
    <Frame>
      <path d="M18.4 5h3.2v11h-3.2z" fill={steel2} />
      <path d="M18 22 9 66l-1.4 14L12 67l9.4-43z" fill={steel} stroke={steel2} strokeWidth="1" strokeLinejoin="round" />
      <path d="M22 22 28.4 54l5-1L26 21z" fill={steel} stroke={steel2} strokeWidth="1" strokeLinejoin="round" />
      <path d="m27.6 46 6-1.2 4.4 24-5.8 1.2z" fill={brass} stroke={edge} strokeWidth="1" />
      <path d="m32.2 70 5.8-1.2-1 11z" fill="var(--bd-wood)" />
      <path d="m35.6 75.6 1.8-.4L37 80z" fill={lead} />
      <circle cx="20" cy="21" r="6.4" fill={brass} stroke={edge} strokeWidth="1.2" />
      <circle cx="20" cy="21" r="1.9" fill={edge} />
    </Frame>
  );
}

export function SetSquareArt() {
  return (
    <Frame>
      <path fillRule="evenodd" d="M5 8v74h30zm6.4 24v43.6h17.4z" fill="var(--bd-ruler)" stroke={edge} strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M5 74h7v8" fill="none" stroke={edge} strokeWidth="1.2" />
    </Frame>
  );
}

/** Small line drawings for the choices beside a tool. */
export function KindMark({ kind }: { kind: string }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const dot = (cx: number, cy: number) => <circle cx={cx} cy={cy} r="2.3" fill="currentColor" stroke="none" />;
  const art: Record<string, React.ReactNode> = {
    line: <path d="M5 19 19 5" {...common} />,
    arrow: <path d="M5 19 19 5M10.5 5H19v8.5" {...common} />,
    rect: <rect x="4" y="6" width="16" height="12" rx="1.2" {...common} />,
    ellipse: <ellipse cx="12" cy="12" rx="8.4" ry="6.6" {...common} />,
    segment: <><path d="M5 18 19 6" {...common} />{dot(5, 18)}{dot(19, 6)}</>,
    ray: <><path d="M4 19 21 5" {...common} />{dot(4.5, 18.6)}{dot(13.6, 11.1)}</>,
    infinite: <><path d="M2 21 22 3" {...common} />{dot(8, 15.6)}{dot(16, 8.4)}</>,
    compass: <><path d="M4 16A10 10 0 0 1 20 9" {...common} />{dot(13, 18)}</>,
    circle: <><circle cx="12" cy="12" r="8" {...common} />{dot(12, 12)}{dot(20, 12)}</>,
    perp: <path d="M3 19h18M12 19V4M12 15h4v4" {...common} />,
    parallel: <path d="M3 17h18M3 8h18M11 5.5 13.5 8 11 10.5M11 14.5l2.5 2.5-2.5 2.5" {...common} />,
    mid: <><path d="M3 12h18M7 9.5v5M17 9.5v5" {...common} />{dot(12, 12)}</>,
  };
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden focusable="false">
      {art[kind]}
    </svg>
  );
}
