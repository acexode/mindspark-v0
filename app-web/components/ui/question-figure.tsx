import type { InlineMedia } from "@/lib/content/schema";

/**
 * The figure a question depends on (a graph, circuit, diagram). Figures are drawn in ink on a
 * transparent background, so dark mode inverts them rather than shipping a second copy. Colour
 * illustrations (tone "color") are never inverted; they keep a light panel in dark mode.
 */
export function QuestionFigure({ media }: { media: InlineMedia }) {
  return (
    <figure className="q-figure" data-tone={media.tone ?? "ink"}>
      {/* eslint-disable-next-line @next/next/no-img-element -- static SVG, sized by its own viewBox */}
      <img className="q-figure__img" src={media.src} alt={media.alt} loading="lazy" decoding="async" />
      {media.caption && <figcaption>{media.caption}</figcaption>}
    </figure>
  );
}
