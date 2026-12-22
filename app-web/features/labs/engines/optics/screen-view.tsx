"use client";

import { blurDisc, magnification, type OpticsBench } from "@/lib/domain/simulations/optics/model";

/** The card shows this much of the screen, cm from side to side. */
const FIELD = 6.2;
const SIZE = 240;
const PX = SIZE / FIELD;

/** The screen seen face on: the arrow's image, upside down, its true size for u and v, blurred by how far off focus it is. */
export function ScreenView({ bench, u, v }: { bench: OpticsBench; u: number; v: number }) {
  const m = magnification(u, v);
  const disc = blurDisc(u, v, bench);
  // A disc of light of width d looks much like a Gaussian of standard deviation d/4.
  const soft = (disc * PX) / 4;
  // The same light spread over a bigger image, or a wider blur, is dimmer.
  const light = Math.max(0.16, Math.min(1, 1.15 / (0.65 + 0.35 * m + disc * 1.4)));
  const s = m * PX;
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="opt-view" aria-hidden="true">
      <defs>
        <filter id="opt-blur" x="-150%" y="-150%" width="400%" height="400%">
          <feGaussianBlur stdDeviation={Math.min(40, soft)} />
        </filter>
        <clipPath id="opt-card">
          <rect x="4" y="4" width={SIZE - 8} height={SIZE - 8} rx="12" />
        </clipPath>
      </defs>
      <rect x="4" y="4" width={SIZE - 8} height={SIZE - 8} rx="12" className="opt-view__card" />
      <g clipPath="url(#opt-card)">
        <g filter="url(#opt-blur)" opacity={light}>
          <g transform={`translate(${SIZE / 2} ${SIZE / 2}) scale(${s} ${-s})`}>
            {/* The lit arrow with a cross-wire over it, 2 cm tall */}
            <path d="M0 -1 L.52 -.34 H.2 V1 H-.2 V-.34 H-.52 Z" className="opt-view__light" />
            <path d="M-.6 .3 H.6 M0 -1 V1" className="opt-view__wire" />
          </g>
        </g>
      </g>
      <rect x="4" y="4" width={SIZE - 8} height={SIZE - 8} rx="12" className="opt-view__edge" />
    </svg>
  );
}
